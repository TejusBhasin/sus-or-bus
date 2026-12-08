// Google / Microsoft / Apple sign-in: starting it, recognising the return, and
// turning the platform session it brings into the site's own account.
import { getAccessToken } from "@base44/sdk";
import { appParams } from "@/lib/app-params";
import { platformSignIn } from "@/functions/platformSignIn";
import { signInWithProvider } from "@/lib/authMfaFlow";
import { rememberReturnTo, safeReturnTo } from "@/lib/auth/returnTo";
import { saveSession } from "@/lib/auth/session";

export const PROVIDERS = ["google", "microsoft", "apple"];

// Starts a provider sign-in. A provider returns to a bare path (the platform
// appends its own token), so the destination is remembered instead.
export function startProvider(provider, returnPath = "/login") {
  rememberReturnTo(safeReturnTo());
  return signInWithProvider(provider, returnPath);
}

// A provider hands its session token back in the URL, and the SDK removes it
// from the address before any page renders. appParams saw it first.
export function cameFromProvider() {
  if (appParams.providerReturn) return true;
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash || "";
  return params.get("linked") === "1" || params.has("access_token") || hash.includes("access_token");
}

// The platform session token this page load carries. Sent to the server so the
// sign-in never depends on how a request header was forwarded.
export function platformToken() {
  return getAccessToken() || appParams.token || "";
}

let linking = null;

// Opens the Sus or Bus account behind the live platform session (Google,
// Microsoft, Apple, or the owner's email sign-in), creating it when the email
// has no account yet. Saves the session and resolves to the payload, or null.
export function linkPlatformAccount() {
  if (!linking) {
    linking = (async () => {
      try {
        const res = await platformSignIn({ platformToken: platformToken() });
        const data = res?.data || {};
        if (!data.token) return null;
        saveSession(data, "provider");
        return data;
      } catch {
        return null;
      }
    })().finally(() => {
      linking = null;
    });
  }
  return linking;
}