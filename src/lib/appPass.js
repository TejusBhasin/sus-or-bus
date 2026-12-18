import { base44 } from '@/api/base44Client';
import { sessionToken } from '@/lib/auth/session';

// Gated calls, kept in one place.
//
// The scanner meters an unauthenticated visitor on the server, per network per
// hour, and hands nothing back to the browser: there is no pass to hold, copy
// or replay. A Sus or Bus account's own token travels with the call, and the
// server accepts it only once a provider sign-in has proved the address.
export async function gatedInvoke(name, payload = {}) {
  const token = sessionToken();
  return base44.functions.invoke(name, token ? { ...payload, accountToken: token } : payload);
}