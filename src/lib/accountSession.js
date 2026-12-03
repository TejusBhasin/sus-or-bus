import { getAccessToken } from '@base44/sdk';
import { appParams } from '@/lib/app-params';
import { platformSignIn } from '@/functions/platformSignIn';

// The provider session token as it was when the page loaded — before the page
// tidies the URL — falling back to the SDK's current token. Sent to the server
// so the sign-in can never depend on how a request header was forwarded.
export function currentPlatformToken() {
  return appParams.token || getAccessToken() || '';
}

// The site's own account session (the same one the browser extension uses).
export const ACCOUNT_KEY = 'sb_account';

export function saveAccount(data, via) {
  if (!data?.token) return null;
  const session = {
    token: data.token,
    email: data.email,
    mustSetPassword: !!data.mustSetPassword,
    ...(via ? { via } : {})
  };
  try {
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(session));
  } catch {
    /* private mode — the visit still works, it just will not be remembered */
  }
  return session;
}

// Once a platform session exists (Google, Microsoft, Apple, or the owner's
// email login), link it to the matching Sus or Bus account so the site and
// the extension are signed in with it. A new provider identity creates the
// account. Returns the saved session, or null when it could not be linked.
export async function linkPlatformSession() {
  try {
    const res = await platformSignIn({ platformToken: currentPlatformToken() });
    const data = res.data || {};
    if (data.token) return saveAccount(data, 'provider');
  } catch {
    /* no account yet — the account page can create one */
  }
  return null;
}

// Finishes a provider round-trip started from an auth page with ?linked=1.
export async function finishProviderLink(returnTo) {
  const session = await linkPlatformSession();
  if (!session) return false;
  window.location.href = returnTo && returnTo !== '/' ? returnTo : '/account';
  return true;
}