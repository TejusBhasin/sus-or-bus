// The account endpoints behind sign-in, account creation, recovery and the
// synced site lists. Each call resolves to the server's payload and throws an
// Error carrying the server's own message, so pages only show text.
import { loginAccount } from "@/functions/loginAccount";
import { registerAccount } from "@/functions/registerAccount";
import { recoveryCode } from "@/functions/recoveryCode";
import { accountLists } from "@/functions/accountLists";
import { setAccountPassword } from "@/functions/setAccountPassword";

async function call(fn, payload) {
  let res;
  try {
    res = await fn(payload);
  } catch (err) {
    throw new Error(
      err?.response?.data?.error || err?.message || "Something went wrong. Please try again."
    );
  }
  const data = res?.data || {};
  if (data.error) throw new Error(data.error);
  return data;
}

export function signIn(email, password) {
  return call(loginAccount, { email, password, source: "web" });
}

export function createAccount(email, password) {
  return call(registerAccount, { email, password, source: "web" });
}

export function redeemRecoveryCode(email, code, newPassword) {
  return call(recoveryCode, { action: "redeem", email, code, newPassword, source: "web" });
}

export function loadAccount(token) {
  return call(accountLists, { token, source: "web" });
}

export function saveLists(token, delta) {
  return call(accountLists, { token, source: "web", ...delta });
}

export function changePassword(token, newPassword) {
  return call(setAccountPassword, { token, newPassword });
}