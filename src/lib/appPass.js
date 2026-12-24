import { base44 } from '@/api/base44Client';
import { sessionToken } from '@/lib/auth/session';
import { isHumanRequired, requestHumanCheck } from '@/lib/humanGate';

// Gated calls, kept in one place.
//
// The scanner meters an unauthenticated visitor on the server, per network per
// hour, and hands nothing back to the browser: there is no pass to hold, copy
// or replay. A Sus or Bus account's own token travels with the call, and the
// server accepts it only once a provider sign-in has proved the address.
//
// A refusal for human verification opens the check once and retries once.

async function send(name, payload) {
  try {
    return await base44.functions.invoke(name, payload);
  } catch (error) {
    // Only a human-verification refusal is handed back as a response. Every
    // other failure keeps the shape screens already handle.
    const data = error && error.response && error.response.data;
    if (data && data.code === 'human_required') return error.response;
    throw error;
  }
}

export async function gatedInvoke(name, payload = {}) {
  const token = sessionToken();
  const body = token ? { ...payload, accountToken: token } : payload;
  const first = await send(name, body);
  if (!isHumanRequired(first)) return first;
  const cleared = await requestHumanCheck();
  if (!cleared) return first;
  return send(name, body);
}