import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { isEmail, isBlockedEmail, makeSalt, makeToken, hashPassword, issueRecoveryCode, findAccountByEmail } from '../../shared/accountAuth.ts';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!isEmail(email)) return Response.json({ error: 'Please enter a valid email address' }, { status: 400 });
    if (isBlockedEmail(email)) return Response.json({ error: 'This address cannot be used on Sus or Bus' }, { status: 403 });
    if (password.length < 8) return Response.json({ error: 'Password must be at least 8 characters' }, { status: 400 });

    const existing = await findAccountByEmail(base44, email);

    // An account first created by a social sign-in has no password yet.
    // Choosing a password here gives that same account email + password
    // sign-in, so one email always means one account.
    if (existing && existing.has_password === false) {
      const salt = makeSalt();
      const token = makeToken();
      await base44.asServiceRole.entities.ExtensionAccount.update(existing.id, {
        password_salt: salt,
        password_hash: await hashPassword(password, salt),
        token,
        has_password: true
      });
      return Response.json({
        token,
        email,
        whitelist: existing.whitelist || [],
        blacklist: existing.blacklist || []
      });
    }

    if (existing) return Response.json({ error: 'An account with this email already exists — sign in instead' }, { status: 409 });

    const salt = makeSalt();
    const token = makeToken();
    await base44.asServiceRole.entities.ExtensionAccount.create({
      email,
      password_salt: salt,
      password_hash: await hashPassword(password, salt),
      token,
      whitelist: [],
      blacklist: [],
      has_password: true
    });

    // Every account also gets a single-use recovery code (stored unencrypted
    // so the owner can always be given it) so a lost password never means a
    // lost account.
    const recoveryCode = await issueRecoveryCode(base44, email);

    return Response.json({ token, email, whitelist: [], blacklist: [], recoveryCode });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}