// Shared helpers for the optional Sus or Bus account (extension + website).
// Account records live in the ExtensionAccount entity and are only ever
// touched by backend functions with the service role.

const encoder = new TextEncoder();

export function isEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Addresses and domains banned from Sus or Bus: no account, no yeskey, no
// sign-in. Two kinds live here:
//   - agentmail.to, an AI-agent inbox service (automated and AI access to this
//     site is prohibited), and every address at that domain;
//   - disposable inboxes, which exist to farm accounts and evade a block.
// Matching is on the exact domain, any subdomain of it, and with a "+tag"
// stripped from the local part, so no tag hides a blocked mailbox.
const BLOCKED_EMAILS = ['gorkie@agentmail.to'];
const BLOCKED_DOMAINS = [
  'agentmail.to',
  'mail.tm',
  'mail.gw',
  'guerrillamail.com',
  'guerrillamailblock.com',
  'sharklasers.com',
  'mailnesia.com',
  'mailinator.com',
  '10minutemail.com',
  'temp-mail.org',
  'tempr.email',
  'inboxkitten.com',
  'maildrop.cc',
  'yopmail.com',
  'trashmail.com',
  'dispostable.com',
  'grr.la',
  'pokemail.net',
  'spam4.me',
  'bccto.me'
];

export function isBlockedEmail(email) {
  const value = String(email || '').trim().toLowerCase().replace(/\.+$/, '');
  if (!value) return false;
  if (BLOCKED_EMAILS.includes(value)) return true;
  const [local, rawDomain] = value.split('@');
  const domain = String(rawDomain || '').replace(/\.+$/, '');
  if (!domain) return false;
  const bare = `${String(local || '').split('+')[0]}@${domain}`;
  if (BLOCKED_EMAILS.includes(bare)) return true;
  return BLOCKED_DOMAINS.some((blocked) => domain === blocked || domain.endsWith('.' + blocked));
}

export function makeSalt() {
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function makeToken() {
  return [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Constant-time comparison: a difference in how long a comparison takes must
// never tell a caller how close a guess was. Used for password hashes, recovery
// codes and every token signature.
export function safeEqual(a, b) {
  const left = String(a === undefined || a === null ? '' : a);
  const right = String(b === undefined || b === null ? '' : b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

// A platform user record is only proof of an address when the platform itself
// verified it. A service account is never a person, and `is_verified` is set by
// the platform, not by the caller.
export function isProvenPlatformUser(user) {
  return !!user && user.is_verified === true && user.is_service !== true;
}

// Passwords are hashed with PBKDF2-SHA-256: 210,000 iterations, 16-byte salt,
// 32-byte output, stored as "pbkdf2$<iterations>$<hex>". A salted SHA-256 value
// from before this change still verifies, and is quietly upgraded on the next
// successful sign-in, so no existing account is locked out.
const PBKDF2_ITERATIONS = 210000;
const PBKDF2_PREFIX = 'pbkdf2$';

function toHex(bytes) {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(String(password)), 'PBKDF2', false, [
    'deriveBits'
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: encoder.encode(String(salt)), iterations, hash: 'SHA-256' },
    key,
    256
  );
  return `${PBKDF2_PREFIX}${iterations}$${toHex(bits)}`;
}

export async function hashPassword(password, salt) {
  return pbkdf2(password, salt, PBKDF2_ITERATIONS);
}

// Constant-time check that understands both storage formats.
export async function verifyPassword(password, salt, stored) {
  const value = String(stored || '');
  if (value.startsWith(PBKDF2_PREFIX)) {
    const iterations = Number(value.split('$')[1]) || PBKDF2_ITERATIONS;
    const actual = await pbkdf2(password, salt, iterations);
    return safeEqual(actual, value);
  }
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(String(salt) + ':' + String(password)));
  return safeEqual(toHex(digest), value);
}

// True while the stored hash is the older format, so the next sign-in can
// upgrade it without ever asking the user to do anything.
export function needsPasswordRehash(stored) {
  return !String(stored || '').startsWith(PBKDF2_PREFIX);
}

export async function findAccountByEmail(base44, email) {
  const accounts = await base44.asServiceRole.entities.ExtensionAccount.filter({ email });
  return accounts.length > 0 ? accounts[0] : null;
}

export async function findAccountByToken(base44, token) {
  const accounts = await base44.asServiceRole.entities.ExtensionAccount.filter({ token });
  return accounts.length > 0 ? accounts[0] : null;
}

// Finds the account that owns an email — as its primary address or as any
// provider identity previously connected to it — so signing in with any
// linked provider reaches the same account.
export async function findAccountByIdentity(base44, email) {
  const linked = await base44.asServiceRole.entities.ExtensionAccount.filter({ linked_emails: email });
  if (linked.length > 0) return linked[0];
  return findAccountByEmail(base44, email);
}

// Site lists are http(s) origins, deduplicated, capped at 500 entries.
export function sanitizeList(value, fallback) {
  if (!Array.isArray(value)) return fallback;
  const out = [];
  for (const item of value) {
    const s = String(item || '').trim();
    if (s.length > 0 && s.length <= 200 && /^https?:\/\/[^\s/]+$/i.test(s) && !out.includes(s)) out.push(s);
    if (out.length >= 500) break;
  }
  return out;
}

// Recovery codes: high-entropy, single-use. Stored unencrypted so the
// account owner can always be given their code directly.
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export function makeRecoveryCode() {
  const groups = [];
  for (let g = 0; g < 4; g++) {
    const bytes = crypto.getRandomValues(new Uint8Array(5));
    let s = '';
    for (let i = 0; i < 5; i++) s += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    groups.push(s);
  }
  return groups.join('-');
}

// Creates a fresh single-use recovery code record for an account and returns
// the code. Every account keeps exactly one live code: a new one is issued at
// account creation and again each time the previous one is redeemed.
export async function issueRecoveryCode(base44, email) {
  const code = makeRecoveryCode();
  await base44.asServiceRole.entities.RecoveryCode.create({
    email,
    code,
    expires: new Date(Date.now() + 100 * 365 * 24 * 60 * 60 * 1000).toISOString(),
    used: false,
    attempts: 0
  });
  return code;
}