// The one gate every backend function runs through.
//
// Three kinds of caller get in, and each one proves itself with something a
// script cannot simply type:
//   1. A developer holding a yeskey: a 5000-character alphanumeric key tied to
//      one account, capped at 1000 checks a calendar month.
//   2. A Sus or Bus account whose address a provider sign-in proved: the token
//      that account was issued, sent in the Authorization header (the browser
//      extension) or as `accountToken` in the body (the site's own pages).
//   3. An anonymous visitor, on the public scan only, metered on the server
//      per network per hour. No pass is issued: nothing a caller receives can
//      be replayed here or used on any other function.
//
// A platform session is NOT proof. Anyone can register a plain app user and
// hold a session, so a session alone never opens the scanner, the alternatives
// lookup or the diagnostics: it only matters at platformSignIn, where a
// verified platform identity is what marks the Sus or Bus account verified.
// Origin, Referer and Sec-Fetch headers are not proof of anything either: any
// HTTP client can set them. Everything else is refused with 401. A yeskey that
// is wrong, revoked or over quota is refused too: the key is never ignored.

import { findAccountByToken, isBlockedEmail } from './accountAuth.ts';
import { consume, ipOf } from './rateLimit.ts';

export { ipOf };

export const YESKEY_LENGTH = 5000;
export const MONTHLY_LIMIT = 1000;
export const DOCS_URL = 'https://susorbus.com/developers';

// Free checks one network gets in a rolling hour. This is the only way an
// unauthenticated caller reaches the scanner, and it is counted where the work
// happens, so there is no token to mint, copy or replay.
export const ANON_SCANS_PER_HOUR = 60;

const HOUR_MS = 60 * 60 * 1000;

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export function generateYeskey(): string {
  const bytes = new Uint8Array(YESKEY_LENGTH);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

export function currentPeriod(): string {
  return new Date().toISOString().slice(0, 7);
}

// A token the caller was actually issued. Only an account whose address a
// provider sign-in proved counts: registering any made-up email hands back a
// token, so an unverified account is treated exactly like a visitor who has
// none, and a platform session is not accepted at all.
async function tokenCaller(req: Request, base44: any, body: any): Promise<boolean> {
  const header = (req.headers.get('authorization') || '').trim().replace(/^bearer\s+/i, '').trim();
  const fromBody = typeof body?.accountToken === 'string' ? body.accountToken.trim() : '';
  // Both are tried: the site's pages carry the platform session in the header
  // and their account token in the body, the extension carries the account
  // token in the header. Only a verified account token matches either.
  const candidates = [header, fromBody].filter((t) => t && t.length >= 20);
  for (const token of candidates) {
    try {
      const account = await findAccountByToken(base44, token);
      if (account && account.verified === true) return true;
    } catch {
      // not this one: try the next
    }
  }
  return false;
}

// The free allowance for one network, counted on the server in the hour the
// scans actually happen. Every request takes its slot before the window is
// counted, so a burst cannot all read the same number and slip past the cap.
async function anonScanCaller(base44: any, req: Request): Promise<{ ok: boolean; status?: number; error?: string }> {
  const ip = ipOf(req);
  // With no trustworthy address there is nothing to meter against, so the
  // request is refused instead of passing through uncounted.
  if (!ip) return { ok: false, status: 401, error: 'Sign in to Sus or Bus to continue.' };

  const slot = await consume(base44, 'anon-scan', ip, ANON_SCANS_PER_HOUR, HOUR_MS);
  if (slot.ok) return { ok: true };
  return {
    ok: false,
    status: 429,
    error: 'Too many checks from this network in the last hour. Sign in to keep checking.'
  };
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

// A key belongs to exactly one account. When the key names its account and that
// account is gone, the key is dead: it is never re-homed onto whatever account
// now answers for the same address.
async function findKeyAccount(base44: any, record: any) {
  if (record.account_id) {
    try {
      const account = await base44.asServiceRole.entities.ExtensionAccount.get(record.account_id);
      if (account) return account;
    } catch {
      // deleted: the key dies with it
    }
    return null;
  }
  // A legacy key with no account id: match the address, but only to an account
  // that is not newer than the key itself. Otherwise an address that was
  // deleted and registered again would inherit the old, approved key.
  if (!record.email) return null;
  const email = String(record.email).trim().toLowerCase();
  const found = await base44.asServiceRole.entities.ExtensionAccount.filter({ email }, '-created_date', 5);
  const rows = Array.isArray(found) ? found : (found && found.items) || [];
  const keyCreated = Date.parse(String(record.created_date || '')) || 0;
  const match = rows.find((account: any) => {
    if (String(account.email || '').trim().toLowerCase() !== email) return false;
    const created = Date.parse(String(account.created_date || '')) || 0;
    return !keyCreated || created <= keyCreated;
  });
  return match || null;
}

function invalidatedMessage(record: any) {
  if (record.invalidated_reason === 'google_removed') {
    return 'This yeskey was invalidated because Google is no longer connected to its account.';
  }
  if (record.invalidated_reason === 'account_deleted') {
    return 'This yeskey was invalidated because its account was deleted.';
  }
  return 'That yeskey has been turned off.';
}

// A yeskey only lives as long as the account behind it: a deleted account
// leaves the key inactive for 30 days and then invalidates it.
async function accountStanding(base44: any, record: any): Promise<{ ok: boolean; error?: string }> {
  const now = new Date();
  const save = (patch: any) =>
    base44.asServiceRole.entities.ApiKey.update(record.id, patch).catch(() => {});
  const account = await findKeyAccount(base44, record);

  if (!account) {
    const since = Date.parse(String(record.inactive_since || ''));
    if (!Number.isFinite(since)) {
      await save({ inactive_since: now.toISOString() });
      return {
        ok: false,
        error: 'The account behind this yeskey no longer exists. The key stays inactive for 30 days, then it is invalidated.'
      };
    }
    if (now.getTime() - since > THIRTY_DAYS_MS) {
      await save({ active: false, invalidated_at: now.toISOString(), invalidated_reason: 'account_deleted' });
      return { ok: false, error: 'This yeskey was invalidated because its account was deleted more than 30 days ago.' };
    }
    return {
      ok: false,
      error: 'This yeskey is inactive because its account was deleted. It is invalidated 30 days after the deletion.'
    };
  }

  // The account came back (for example a deletion that was undone).
  if (record.inactive_since) await save({ inactive_since: '' });

  // A blocked address, or an account whose address no provider ever proved,
  // does not keep a working key. The wording is deliberately generic: it says
  // nothing about the account behind the key.
  if (isBlockedEmail(account.email) || account.verified !== true) {
    return { ok: false, error: 'This yeskey is no longer active.' };
  }

  return { ok: true };
}

export type ApiAccess = {
  ok: boolean;
  status?: number;
  error?: string;
  mode?: 'app' | 'yeskey' | 'anon';
  remaining?: number;
  yeskey?: string;
  record?: any;
};

// Validates the yeskey in the body or the x-yeskey header, enforces the monthly
// cap, and counts the check when `count` is true.
export async function enforceApiAccess(
  req: Request,
  base44: any,
  body: any,
  options: { count?: boolean; keysAllowed?: boolean; anonymous?: boolean } = {}
): Promise<ApiAccess> {
  const { count = true, keysAllowed = true, anonymous = false } = options;
  const headerKey = (req.headers.get('x-yeskey') || '').trim();
  const bodyKey = typeof body?.yeskey === 'string' ? body.yeskey.trim() : '';
  const yeskey = headerKey || bodyKey;

  if (yeskey) {
    if (!keysAllowed) {
      return { ok: false, status: 401, error: 'This endpoint is app-only and does not accept a yeskey.' };
    }
    const found = await base44.asServiceRole.entities.ApiKey.filter({ yeskey }, '-created_date', 1);
    const record = Array.isArray(found) ? found[0] : null;
    if (!record) {
      return { ok: false, status: 403, error: 'That yeskey is not valid. Check it, or create a new one in the developer docs.' };
    }
    if (record.active === false) {
      return { ok: false, status: 403, error: invalidatedMessage(record) };
    }
    const standing = await accountStanding(base44, record);
    if (!standing.ok) return { ok: false, status: 403, error: standing.error };

    // The real gate on a key is the site owner approving it. Nothing the
    // caller says about itself — least of all a provider label — is proof, so
    // a key that was never approved does not work, whoever asked for it.
    if (record.approved !== true) {
      return {
        ok: false,
        status: 403,
        error: 'This yeskey is waiting for the site owner to approve it. It starts working once it is approved.'
      };
    }

    const period = currentPeriod();
    let used = record.period === period ? Number(record.checks_used || 0) : 0;
    if (used >= MONTHLY_LIMIT) {
      return {
        ok: false,
        status: 429,
        error: `Monthly limit reached: ${MONTHLY_LIMIT} checks per key per month. The counter resets on the 1st.`,
        remaining: 0
      };
    }
    if (count) {
      try {
        // The increment itself carries the cap: the update only matches while
        // the counter is still under it, so a burst of simultaneous checks can
        // never push the recorded count past 1000.
        if (record.period === period) {
          await base44.asServiceRole.entities.ApiKey.updateMany(
            { id: record.id, checks_used: { $lt: MONTHLY_LIMIT } },
            { $inc: { checks_used: 1 }, $set: { last_used: new Date().toISOString() } }
          );
        } else {
          // A new month: reset only if the period has not been rolled already.
          await base44.asServiceRole.entities.ApiKey.updateMany(
            { id: record.id, period: { $ne: period } },
            { $set: { checks_used: 1, period, last_used: new Date().toISOString() } }
          );
        }
        // Read back rather than trusting a return shape: the check only counts
        // if the counter actually moved.
        const after = await base44.asServiceRole.entities.ApiKey.get(record.id).catch(() => null);
        const nowUsed = Number((after && after.checks_used) || 0);
        if (after && after.period === period && nowUsed <= used) {
          return {
            ok: false,
            status: 429,
            error: `Monthly limit reached: ${MONTHLY_LIMIT} checks per key per month. The counter resets on the 1st.`,
            remaining: 0
          };
        }
      } catch (e) {
        console.log('yeskey usage could not be saved:', String(e && e.message));
      }
    }
    return { ok: true, mode: 'yeskey', remaining: Math.max(0, MONTHLY_LIMIT - used - 1), yeskey, record };
  }

  if (await tokenCaller(req, base44, body)) return { ok: true, mode: 'app' };

  // Only the public scan endpoint asks for this. Every other function leaves
  // it off, so an unauthenticated caller cannot reach it at all.
  if (anonymous) {
    const anon = await anonScanCaller(base44, req);
    if (anon.ok) return { ok: true, mode: 'anon' };
    return { ok: false, status: anon.status || 429, error: anon.error };
  }

  return { ok: false, status: 401, error: 'Sign in to Sus or Bus to continue.' };
}

// The response body every refused call gets, so a developer sees one shape.
export function refused(access: ApiAccess) {
  return Response.json(
    { error: access.error, docs: DOCS_URL },
    { status: access.status || 401 }
  );
}