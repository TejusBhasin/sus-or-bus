import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { makeToken, hashPassword, issueRecoveryCode, findAccountByIdentity, sanitizeList, isBlockedEmail } from '../../shared/accountAuth.ts';

// Reads the platform user behind a request. A signed-out or rejected session
// returns null instead of throwing, and the browser can hand over the session
// token it holds as a fallback — that token is still verified by the platform,
// so the identity never comes from a client-supplied email.
async function resolveUser(req, fallbackToken) {
  const read = (client) =>
    client.auth.me().catch((e) => (e.status === 401 || e.status === 403 ? null : Promise.reject(e)));

  const direct = await read(createClientFromRequest(req));
  if (direct && direct.email) return direct;
  if (typeof fallbackToken !== 'string' || fallbackToken.length < 10) return null;

  try {
    const headers = new Headers(req.headers);
    headers.set('authorization', `Bearer ${fallbackToken}`);
    return await read(createClientFromRequest(new Request(req.url, { method: 'GET', headers })));
  } catch {
    return null;
  }
}

// Signs the caller into their Sus or Bus account using their platform
// provider session (Google / Microsoft / Apple). The account matches on the
// caller's email — as the account's primary address OR as any provider
// identity previously connected to it — so every linked provider reaches the
// same account.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const user = await resolveUser(req, body.platformToken);
    if (!user || !user.email) {
      return Response.json({ error: 'Sign in with Google, Microsoft, or Apple first' }, { status: 401 });
    }
    // Only the platform's own record of a verified address may mark an account
    // verified. The user record carries no provider field, so which provider
    // issued the session cannot be read here and is never inferred from what
    // the client claims; the platform's verification is the proof that exists.
    // A service account is never a person.
    const proven = user.is_verified === true && user.is_service !== true;
    // Which provider issued the platform session is not on the user record, and
    // a label in the body is only what the caller says about itself. So no
    // provider is taken from the request: the identity is stored as a plain
    // platform identity, and the email is what links an account. Nothing here
    // depends on the label, and it can no longer be fabricated by a POST.
    const provider = 'platform';

    const email = String(user.email).trim().toLowerCase();
    if (isBlockedEmail(email)) {
      return Response.json({ error: 'This address cannot be used on Sus or Bus' }, { status: 403 });
    }
    const existing = await findAccountByIdentity(base44, email);

    if (existing) {
      // Existing account (created here, in the extension, by email + password,
      // or via another provider): the sign-in email IS the account, so this
      // session is linked to it by rotating the token and recording the
      // provider identity that just signed in.
      const token = makeToken();
      const identities = (existing.linked_identities || []).filter(
        (i) => !(i && String(i.email || '').toLowerCase() === email && i.provider === provider)
      );
      identities.push({ provider, email });
      const linkedEmails = [...new Set([...(existing.linked_emails || []), email])];
      const patch: any = { token, linked_identities: identities, linked_emails: linkedEmails };
      // A verified platform identity is what stops the scan gate metering this
      // account. An unverified one never sets the flag, and never clears it.
      if (proven) patch.verified = true;
      await base44.asServiceRole.entities.ExtensionAccount.update(existing.id, patch);
      return Response.json({
        token,
        email: existing.email,
        whitelist: sanitizeList(existing.whitelist, []),
        blacklist: sanitizeList(existing.blacklist, []),
        mustSetPassword: existing.has_password === false,
        hasPassword: existing.has_password !== false,
        identities
      });
    }

    // New provider account: no password is set yet (the user picks one right
    // after on the site so the extension can sign in too), and a single-use
    // recovery code is issued so the account is never lost.
    const token = makeToken();
    const salt = makeToken().slice(0, 32);
    const lockout = makeToken(); // unknown value: password sign-in stays impossible until the user sets one
    await base44.asServiceRole.entities.ExtensionAccount.create({
      email,
      password_salt: salt,
      password_hash: await hashPassword(lockout, salt),
      token,
      whitelist: [],
      blacklist: [],
      has_password: false,
      verified: proven,
      linked_identities: [{ provider, email }],
      linked_emails: [email]
    });

    const recoveryCode = await issueRecoveryCode(base44, email);

    return Response.json({
      token,
      email,
      whitelist: [],
      blacklist: [],
      mustSetPassword: true,
      hasPassword: false,
      identities: [{ provider, email }],
      recoveryCode
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}