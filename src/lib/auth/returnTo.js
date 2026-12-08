// Where a sign-in should send the user afterwards.
//
// ?returnTo= is resolved to a safe same-origin path. The same-origin check
// alone is not enough: a value like /.//evil.com parses same-origin but
// normalizes to a protocol-relative //evil.com when assigned to location.href,
// so the resolved path must be exactly one leading slash.
const STRIPPED = [
  "access_token",
  "clear_access_token",
  "app_id",
  "app_base_url",
  "functions_version",
  "from_url",
];

export function safeReturnTo() {
  const raw = new URLSearchParams(window.location.search).get("returnTo");
  if (!raw) return "/";
  try {
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin) return "/";
    for (const p of ["access_token", "clear_access_token", "app_id", "app_base_url", "functions_version", "from_url"]) {
      url.searchParams.delete(p);
    }
    const path = url.pathname + url.search;
    if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return "/";
    return path;
  } catch {
    return "/";
  }
}

// A provider returns to a bare path (the platform appends its own token), so
// the real destination is remembered here and restored on the way back.
const RETURN_KEY = "sb_return_to";

export function rememberReturnTo(dest) {
  try {
    sessionStorage.setItem(RETURN_KEY, dest || "/");
  } catch {
    /* private mode */
  }
}

export function recallReturnTo(fallback = "/") {
  try {
    const value = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
    return value || fallback;
  } catch {
    return fallback;
  }
}