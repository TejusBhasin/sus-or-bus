import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { isEmail, isBlockedEmail, makeSalt, makeToken, hashPassword, issueRecoveryCode, findAccountByEmail } from '../../shared/accountAuth.ts';
import { consume, ipOf } from '../../shared/rateLimit.ts';
import { blockAutomation, readBody, honeypotTripped } from '../../shared/aiGuard.ts';
import { requireHuman } from '../../shared/humanGate.ts';
import { provenPlatformEmail } from '../../shared/platformIdentity.ts';

// Registration needs no proof of anything, so it is metered per network: a
// person signs up once, and an account farm is what a burst looks like.
const REGISTRATIONS_PER_HOUR = 20;
const HOUR_MS = 60 * 60 * 1000;

export default async function(req) {
  try {
    const refused = blockAutomation(req, { requireUserAgent: true });
    if (refused) return refused;

    const base44 = createClientFromRequest(req);
    const parsed = await readBody(req);
    if (parsed.response) return parsed.response;
    const body = parsed.body;

    // The hidden field a person never fills in: a filled one is a bot, answered
    // with the same generic error as any other bad input.
    if (honeypotTripped(body)) return Response.json({ error: 'Bad request' }, { status: 400 });

    const slot = await consume(base44, 'register', ipOf(req), REGISTRATIONS_PER_HOUR, HOUR_MS);
    if (!slot.ok) {
      return Response.json(
        { error: 'Too many sign-ups from this network. Try again in a little while.' },
        { status: 429, headers: { 'Retry-After': String(slot.retryAfter) } }
      );
    }
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!isEmail(email)) return Response.json({ error: 'Please enter a valid email address' }, { status: 400 });
    if (isBlockedEmail(email)) return Response.json({ error: 'This address cannot be used on Sus or Bus' }, { status: 403 });
    if (password.length < 8) return Response.json({ error: 'Password must be at least 8 characters' }, { status: 400 });

    // Signing up is a human action. A normal browser passes the invisible layer
    // without seeing anything; only a script or a cloud network gets the puzzle.
    const human = await requireHuman(base44, req, body, 'signup');
    if (human) return human;

    // The platform's own record of a verified address is the only proof that
    // whoever is asking controls this email. It is read server-side from the
    // session the caller carries, and it only counts when it names this same
    // address. A made-up email in the body proves nothing.
    const provenEmail = await provenPlatformEmail(req, body.platformToken);
    const emailProven = !!provenEmail && provenEmail === email;

    const existing = await findAccountByEmail(base44, email);

    // An account that already exists is never touched from here on the strength
    // of an email alone. Registration proves nothing about who is asking:
    // writing a password onto an existing account and handing back its token
    // let anyone who typed a victim's email take that account over. Setting a
    // password on an account created by a provider sign-in happens on the
    // account page, with that account's own session token (setAccountPassword),
    // never from a bare email. An address the platform itself has verified is
    // the one exception: the account this email already owns is marked verified
    // and handed back, so an account made before this check still gets in.
    if (existing) {
      if (!emailProven) {
        return Response.json({ error: 'An account with this email already exists — sign in instead' }, { status: 409 });
      }
      if (existing.verified !== true) {
        await base44.asServiceRole.entities.ExtensionAccount.update(existing.id, { verified: true });
      }
      return Response.json({
        token: existing.token,
        email: existing.email,
        whitelist: existing.whitelist || [],
        blacklist: existing.blacklist || [],
        verified: true,
        mustSetPassword: existing.has_password === false
      });
    }

    const salt = makeSalt();
    const token = makeToken();
    await base44.asServiceRole.entities.ExtensionAccount.create({
      email,
      password_salt: salt,
      password_hash: await hashPassword(password, salt),
      token,
      whitelist: [],
      blacklist: [],
      has_password: true,
      // The typed email proves nothing on its own, so the account is verified
      // only when the platform itself confirmed this same address: a sign-up
      // that has just entered its 6-digit code carries a session for a
      // verified address, and that is what `emailProven` reads. Without it the
      // account still signs in and syncs its lists, but scanning stays metered
      // like a visitor until the platform proves the address.
      verified: emailProven
    });

    // Every account also gets a single-use recovery code (stored unencrypted
    // so the owner can always be given it) so a lost password never means a
    // lost account.
    const recoveryCode = await issueRecoveryCode(base44, email);

    return Response.json({ token, email, whitelist: [], blacklist: [], verified: emailProven, recoveryCode });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}