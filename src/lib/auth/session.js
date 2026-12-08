// The site's own account session. It is the same account the browser
// extension signs in with, so one email is one account everywhere.

const ACCOUNT_KEY = "sb_account";
const RECOVERY_KEY = "sb_recovery_code";

function readRaw() {
  try {
    return JSON.parse(localStorage.getItem(ACCOUNT_KEY) || "null");
  } catch {
    return null;
  }
}

export function getSession() {
  const saved = readRaw();
  return saved && saved.token ? saved : null;
}

export function saveSession(data, via) {
  if (!data?.token) return null;
  const session = {
    token: data.token,
    email: data.email || "",
    mustSetPassword: !!data.mustSetPassword,
    ...(via ? { via } : {}),
  };
  try {
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(session));
  } catch {
    /* private mode — this visit still works, it just is not remembered */
  }
  return session;
}

export function patchSession(patch) {
  const session = getSession();
  if (!session) return null;
  const next = { ...session, ...patch };
  try {
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

export function clearSession() {
  try {
    localStorage.removeItem(ACCOUNT_KEY);
  } catch {
    /* ignore */
  }
}

export function sessionToken() {
  return getSession()?.token || "";
}

// A recovery code is shown once, right after the account is created or a code
// is redeemed. It waits here for the account page to display it.
export function stashRecoveryCode(code) {
  if (!code) return;
  try {
    sessionStorage.setItem(RECOVERY_KEY, code);
  } catch {
    /* ignore */
  }
}

export function takeRecoveryCode() {
  try {
    const code = sessionStorage.getItem(RECOVERY_KEY) || "";
    sessionStorage.removeItem(RECOVERY_KEY);
    return code;
  } catch {
    return "";
  }
}