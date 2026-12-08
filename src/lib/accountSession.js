import { getAccessToken } from '@base44/sdk';
import { appParams } from '@/lib/app-params';
import { base44 } from '@/api/base44Client';
import { platformSignIn } from '@/functions/platformSignIn';

// Where the user was headed before a provider round-trip. Kept in session
// storage so the return address itself can stay a bare path.
const RETURN_KEY = 'sb_return_to';

export function rememberReturnTo(dest) {
  try {
    sessionStorage.setItem(RETURN_KEY, dest || '/');
  } catch {
    /* private mode */
  }
}

export function recallReturnTo(fallback = '/account') {
  try {
    const value = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
    return value || fallback;
  } catch {
    return fallback;
  }
}

// True when this page load is the provider sending the user back. The token it
// arrives with is removed from the URL by the SDK before this page runs, so the
// arrival is read from appParams, which saw it first.
export function cameFromProvider() {
  if (appParams.providerReturn) return true;
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash || '';
  return params.get('linked') === '1' || params.has('access_token') || hash.includes('access_token');
}

// The provider session token as it was when the page loaded — before the page
// tidies the URL — falling back to the SDK's current token. Sent to the server
// so the sign-in can never depend on how a request header was forwarded.
export function currentPlatformToken() {
  // The live token first: after a provider round-trip the SDK may have stored
  // it after this module was first read.
  return getAccessToken() || appParams.token || '';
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
// Asks the server for the Sus or Bus account behind the current platform
// session: the same email always leads to the same account, and an email with
// no account yet gets one. The SDK is allowed to settle the provider token
// that arrived with this page load first. Returns the full payload, or null.
export async function platformAccount() {
  await base44.auth.me().catch(() => null);
  const res = await platformSignIn({ platformToken: currentPlatformToken() });
  const data = res.data || {};
  return data.token ? data : null;
}

// Single flight: two pages linking at once would rotate the session token
// twice and the slower answer would leave a stale token behind.
let linkInFlight = null;

export async function linkPlatformSession() {
  if (linkInFlight) return linkInFlight;
  linkInFlight = (async () => {
    try {
      const data = await platformAccount();
      if (data) return saveAccount(data, 'provider');
    } catch {
      /* no account yet — the account page can create one */
    }
    return null;
  })();
  try {
    return await linkInFlight;
  } finally {
    linkInFlight = null;
  }
}

// Finishes a provider round-trip. The account link is what makes the site and
// the extension share one account, but a failed link must never trap a user
// who is already signed in with the provider: if the platform session is
// live, they continue either way.
export async function finishProviderLink(returnTo) {
  const dest = returnTo && returnTo !== '/' ? returnTo : '/account';
  const session = await linkPlatformSession();
  if (session) {
    window.location.href = dest;
    return true;
  }
  const signedIn = await base44.auth.isAuthenticated().catch(() => false);
  if (signedIn) {
    window.location.href = dest;
    return true;
  }
  return false;
}