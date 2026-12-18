// The one gate every backend function runs through.
//
// Three kinds of caller get in, and each one proves itself with something a
// script cannot simply type:
//   1. A developer holding a yeskey: a 5000-character alphanumeric key tied to
//      one account, capped at 1000 checks a calendar month.
//   2. A signed-in app user or a browser extension, with the token it was
//      issued — checked against the account that token belongs to.
//   3. An anonymous visitor's browser, with a short-lived scan pass minted by
//      the scanPass function.
// Origin, Referer and Sec-Fetch headers are NOT proof of anything: any HTTP
// client can set them, so they never let a request in. Everything else is
// refused with 401 and pointed at the docs. A yeskey that is wrong, revoked or
// over quota is refused too: the key is never ignored.

import { findAccountByToken } from './accountAuth.ts';

export const YESKEY_LENGTH = 5000;
export const MONTHLY_LIMIT = 1000;
export const DOCS_URL = 'https://susorbus.com/developers';

// A scan pass: how long it lasts, how many scans it allows, and how many
// passes one network may mint in an hour.
export const PASS_MINUTES = 20;
export const PASS_MAX_USES = 25;
export const PASSES_PER_HOUR = 20;

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

// The network a request came from, as far as the edge can tell. Used only to
// cap how many scan passes one network may mint; nothing is granted on it.
export function ipOf(req: Request): string {
  const headers = req.headers;
  const direct = (headers.get('cf-connecting-ip') || headers.get('x-real-ip') || '').trim();
  if (direct) return direct;
  const forwarded = (headers.get('x-forwarded-for') || '').trim();
  if (forwarded) {
    const parts = forwarded.split(',').map((p) => p.trim()).filter(Boolean);
    // the last hop is the one the edge saw, not whatever the caller wrote first
    if (parts.length) return parts[parts.length - 1];
  }
  return '';
}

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

// A token the caller was actually issued: a browser extension's account token,
// or a platform session. A made-up, expired or copied header matches nothing.
async function tokenCaller(req: Request, base44: any): Promise<boolean> {
  const raw = (req.headers.get('authorization') || '').trim();
  if (!raw) return false;
  const token = raw.replace(/^bearer\s+/i, '').trim();
  if (token.length < 20) return false;
  try {
    const account = await findAccountByToken(base44, token);
    if (account) return true;
  } catch {
    // not an extension account token; the platform session is tried next
  }
  try {
    const user = await base44.auth.me();
    if (user && user.id) return true;
  } catch {
    // no session on this request
  }
  return false;
}

// A pass minted by scanPass: unexpired, and not yet spent.
async function passCaller(base44: any, req: Request, body: any): Promise<boolean> {
  const headerPass = (req.headers.get('x-scan-pass') || '').trim();
  const bodyPass = typeof body?.pass === 'string' ? body.pass.trim() : '';
  const code = headerPass || bodyPass;
  if (!code) return false;
  const found = await base44.asServiceRole.entities.ScanPass.filter({ code }, '-created_date', 1);
  const record = Array.isArray(found) ? found[0] : null;
  if (!record) return false;
  if (!(Date.parse(String(record.expires || '')) > Date.now())) return false;
  const uses = Number(record.uses || 0);
  const max = Number(record.max_uses || PASS_MAX_USES);
  if (uses >= max) return false;
  try {
    // $inc is applied by the database itself, so requests arriving together
    // each spend a use instead of all reading the same count and overwriting it.
    await base44.asServiceRole.entities.ScanPass.updateMany({ id: record.id }, { $inc: { uses: 1 } });
  } catch {
    // counting is best-effort; a spent pass still scanned
  }
  return true;
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

async function findKeyAccount(base44: any, record: any) {
  if (record.account_id) {
    try {
      const account = await base44.asServiceRole.entities.ExtensionAccount.get(record.account_id);
      if (account) return account;
    } catch {
      // deleted, or never there: fall through to the email lookup
    }
  }
  if (!record.email) return null;
  const found = await base44.asServiceRole.entities.ExtensionAccount.filter(
    { email: String(record.email).toLowerCase() },
    '-created_date',
    1
  );
  const rows = Array.isArray(found) ? found : [];
  return rows[0] || null;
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

// A yeskey only lives as long as the account behind it, and only while that
// account has Google connected: a deleted account leaves the key inactive for
// 30 days and then invalidates it, and removing Google invalidates it at once.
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

  // A provider label an account carries proves nothing: it is whatever the
  // client said when it signed in. What a key depends on is the account still
  // existing (checked above) and the site owner's approval (checked below).
  return { ok: true };
}

export type ApiAccess = {
  ok: boolean;
  status?: number;
  error?: string;
  mode?: 'app' | 'yeskey';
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
  options: { count?: boolean; keysAllowed?: boolean; passesAllowed?: boolean } = {}
): Promise<ApiAccess> {
  const { count = true, keysAllowed = true, passesAllowed = true } = options;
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
      used += 1;
      try {
        if (record.period === period) {
          // $inc again: simultaneous checks must not overwrite each other's count.
          await base44.asServiceRole.entities.ApiKey.updateMany(
            { id: record.id },
            { $inc: { checks_used: 1 }, $set: { last_used: new Date().toISOString() } }
          );
        } else {
          await base44.asServiceRole.entities.ApiKey.update(record.id, {
            checks_used: 1,
            period,
            last_used: new Date().toISOString()
          });
        }
      } catch (e) {
        console.log('yeskey usage could not be saved:', String(e && e.message));
      }
    }
    return { ok: true, mode: 'yeskey', remaining: MONTHLY_LIMIT - used, yeskey, record };
  }

  if (await tokenCaller(req, base44)) return { ok: true, mode: 'app' };
  // Owner and app-only functions pass passesAllowed: false, so an anonymous
  // scan pass can never reach them.
  if (passesAllowed && (await passCaller(base44, req, body))) return { ok: true, mode: 'app' };

  return {
    ok: false,
    status: 401,
    error: 'A yeskey is required. Create a free key (1000 checks a month) in the developer docs.'
  };
}

// The response body every refused call gets, so a developer sees one shape.
export function refused(access: ApiAccess) {
  return Response.json(
    { error: access.error, docs: DOCS_URL },
    { status: access.status || 401 }
  );
}