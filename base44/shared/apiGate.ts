// The one gate every backend function runs through.
//
// Two kinds of caller get in:
//   1. The app itself — its own pages (any *.base44.app / susorbus.com origin),
//      the browser extensions, and any request carrying an app user token.
//   2. A developer holding a yeskey: a 5000-character alphanumeric key tied to
//      one email, capped at 1000 checks a calendar month.
// Everything else — a bare curl, another service, an unknown website — is
// refused with 401 and pointed at the docs. A yeskey that is wrong, revoked or
// over quota is refused too: the key is never ignored.

export const YESKEY_LENGTH = 5000;
export const MONTHLY_LIMIT = 1000;
export const DOCS_URL = 'https://susorbus.com/developers';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

// Hosts that are this app: the published site, every platform host (preview,
// editor, function URLs) and local development.
const APP_HOST_SUFFIXES = [
  'susorbus.com',
  'base44.app',
  'base44.com',
  'wix.com',
  'wixstatic.com',
  'editorx.io'
];
const APP_HOSTS = ['localhost', '127.0.0.1', '0.0.0.0'];
const EXTENSION_SCHEMES = ['chrome-extension:', 'moz-extension:', 'safari-web-extension:', 'safari-extension:'];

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

function hostOf(value: string): string {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function isAppHost(host: string): boolean {
  if (!host) return false;
  if (APP_HOSTS.includes(host)) return true;
  return APP_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith('.' + suffix));
}

// The app's own surfaces are recognised from what only a browser or the
// platform can send: the app origin, an extension origin, an app user token, or
// the browser's own Sec-Fetch headers. A plain HTTP client sends none of them.
export function isAppCaller(req: Request): boolean {
  const origin = req.headers.get('origin') || '';
  const referer = req.headers.get('referer') || '';
  const authorization = req.headers.get('authorization') || '';

  if (authorization.trim().length > 20) return true;

  // A browser always names its origin on a cross-origin POST. If it names one
  // that is not this app and not an extension, the answer is no: another
  // website's page is a stranger, not the app.
  const named = origin && origin !== 'null' ? origin : referer;
  if (named && named !== 'null') {
    if (EXTENSION_SCHEMES.some((scheme) => named.toLowerCase().startsWith(scheme))) return true;
    if (isAppHost(hostOf(named))) return true;
    return false;
  }

  // No origin at all: an extension worker or a same-origin call. A browser
  // still adds Sec-Fetch-Mode; a script or a server does not.
  if (req.headers.get('sec-fetch-mode')) return true;

  return false;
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

  const hasGoogle = (account.linked_identities || []).some((i: any) => i && i.provider === 'google');
  if (!hasGoogle) {
    await save({ active: false, invalidated_at: now.toISOString(), invalidated_reason: 'google_removed' });
    return { ok: false, error: 'This yeskey was invalidated because Google is no longer connected to its account.' };
  }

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
  options: { count?: boolean; keysAllowed?: boolean } = {}
): Promise<ApiAccess> {
  const { count = true, keysAllowed = true } = options;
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
        await base44.asServiceRole.entities.ApiKey.update(record.id, {
          checks_used: used,
          period,
          last_used: new Date().toISOString()
        });
      } catch (e) {
        console.log('yeskey usage could not be saved:', String(e && e.message));
      }
    }
    return { ok: true, mode: 'yeskey', remaining: MONTHLY_LIMIT - used, yeskey, record };
  }

  if (isAppCaller(req)) return { ok: true, mode: 'app' };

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