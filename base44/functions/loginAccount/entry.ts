import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import {
  isEmail,
  isBlockedEmail,
  hashPassword,
  verifyPassword,
  needsPasswordRehash,
  findAccountByEmail,
  safeEqual
} from '../../shared/accountAuth.ts';
import { consume, ipOf } from '../../shared/rateLimit.ts';
import { blockAutomation, readBody } from '../../shared/aiGuard.ts';
import { provenPlatformEmail } from '../../shared/platformIdentity.ts';

// Sign-in.
//
// Every failure that could say whether an address exists answers the same way:
// one 401 with one body. The work done is the same too — a hash is always
// computed, even when there is no account and even when the account has no
// password yet — so response timing does not leak what the message refuses to.
const ATTEMPTS_PER_WINDOW = 10;
const WINDOW_MS = 15 * 60 * 1000;
const DUMMY_SALT = '00000000000000000000000000000000';
const GENERIC = { error: 'Wrong email or password' };

export default async function (req) {
  try {
    const refused = blockAutomation(req, { requireUserAgent: true });
    if (refused) return refused;

    const base44 = createClientFromRequest(req);
    const parsed = await readBody(req);
    if (parsed.response) return parsed.response;
    const body = parsed.body;

    const slot = await consume(base44, 'login', ipOf(req), ATTEMPTS_PER_WINDOW, WINDOW_MS);
    if (!slot.ok) {
      return Response.json(
        { error: 'Too many sign-in attempts. Wait a few minutes and try again.' },
        { status: 429, headers: { 'Retry-After': String(slot.retryAfter) } }
      );
    }

    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!isEmail(email) || !password) {
      return Response.json({ error: 'Enter your email and password' }, { status: 400 });
    }

    // A blocked address is answered exactly like a wrong password.
    if (isBlockedEmail(email)) {
      await hashPassword(password, DUMMY_SALT);
      return Response.json(GENERIC, { status: 401 });
    }

    const account = await findAccountByEmail(base44, email);
    if (!account) {
      await hashPassword(password, DUMMY_SALT);
      return Response.json(GENERIC, { status: 401 });
    }

    // Account-key sign-in: the password field can hold the account's own
    // "salt-hash" key instead of a password. On an exact match the sign-in
    // succeeds, but the client is told to collect a new password.
    const keyLogin = /^[0-9a-f]{32}-[0-9a-f]{64}$/i.test(password);

    // An account created by a social sign-in has no password of its own yet.
    if (!keyLogin && account.has_password === false) {
      await hashPassword(password, DUMMY_SALT);
      return Response.json(GENERIC, { status: 401 });
    }

    let mustSetPassword = false;
    if (keyLogin) {
      const accountKey = `${account.password_salt}-${account.password_hash}`;
      if (!safeEqual(password.toLowerCase(), accountKey.toLowerCase())) {
        return Response.json({ error: 'That account key does not match this email' }, { status: 401 });
      }
      mustSetPassword = true;
    } else {
      const ok = await verifyPassword(password, account.password_salt, account.password_hash);
      if (!ok) return Response.json(GENERIC, { status: 401 });
      // An older hash is upgraded here, while the password is in hand. Nobody is
      // asked to do anything and no session is interrupted.
      if (needsPasswordRehash(account.password_hash)) {
        await base44.asServiceRole.entities.ExtensionAccount.update(account.id, {
          password_hash: await hashPassword(password, account.password_salt)
        }).catch(() => {});
      }
    }

    // A password proves the account, not the address. When the platform itself
    // reports this same address as verified, the account becomes verified too:
    // accounts made before that check existed get the same path. The email is
    // read from the platform's session, never from what the browser claims.
    if (account.verified !== true) {
      const provenEmail = await provenPlatformEmail(req, body.platformToken);
      if (provenEmail && provenEmail === email) {
        await base44.asServiceRole.entities.ExtensionAccount.update(account.id, { verified: true }).catch(() => {});
      }
    }

    // When the extension signs in, it merges the returned lists into its
    // local storage — so remember them as the extension's known view. The
    // website marks its own sign-ins with source: "web" and is skipped.
    if (body.source !== 'web') {
      await base44.asServiceRole.entities.ExtensionAccount.update(account.id, {
        last_synced_whitelist: account.whitelist || [],
        last_synced_blacklist: account.blacklist || []
      });
    }

    return Response.json({
      mustSetPassword,
      token: account.token,
      email: account.email,
      whitelist: account.whitelist || [],
      blacklist: account.blacklist || []
    });
  } catch (error) {
    console.log('sign-in failed:', String(error && error.message));
    return Response.json({ error: 'The request could not be completed' }, { status: 500 });
  }
}