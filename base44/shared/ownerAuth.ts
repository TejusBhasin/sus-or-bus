// Owner-only access for the maintenance functions.
//
// Why role alone is not trusted: a platform user record carries its own `role`
// field, so "user.role === 'admin'" is only as good as the database row behind
// it. Here the caller must ALSO be a proven platform user (a provider-verified
// address, never a service account) and, once the allowlist is configured, be
// one of the owner's own addresses.
//
// OWNER_EMAILS (comma separated) is read server-side from the app's secrets.
// Until it is set, a proven platform admin is accepted and the function says so
// in the logs, so the owner is never locked out of their own maintenance tools
// by a missing setting. Set OWNER_EMAILS to switch to the strict allowlist.

import { isProvenPlatformUser } from './accountAuth.ts';

const FORBIDDEN = { error: 'Owner access only' };

async function ownerAllowlist() {
  let raw = '';
  try {
    const runtime = await import('base44:runtime');
    raw = String((runtime && runtime.secrets && runtime.secrets.get('OWNER_EMAILS')) || '');
  } catch {
    raw = '';
  }
  return raw
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
}

// Returns { user } when the caller is the owner, or { response } to send back.
export async function requireOwner(base44, req) {
  const user = await base44.auth.me().catch((error) => (error && error.status === 401 ? null : Promise.reject(error)));
  if (!user) return { response: Response.json({ error: 'Sign in first' }, { status: 401 }) };

  // Proof of a verified identity, not a label the caller can set.
  if (!isProvenPlatformUser(user)) {
    return { response: Response.json({ error: 'Verify this account first' }, { status: 403 }) };
  }

  const allow = await ownerAllowlist();
  const email = String(user.email || '').trim().toLowerCase();

  if (allow.length > 0) {
    if (!allow.includes(email)) return { response: Response.json(FORBIDDEN, { status: 403 }) };
    return { user };
  }

  // No allowlist configured yet: fall back to a proven platform admin, and say
  // so once per request in the logs so the gap is visible.
  if (user.role !== 'admin') return { response: Response.json(FORBIDDEN, { status: 403 }) };
  console.log('ownerAuth: OWNER_EMAILS is not set, accepting a proven platform admin');
  return { user };
}