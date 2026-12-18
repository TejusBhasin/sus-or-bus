import { base44 } from '@/api/base44Client';

// Gated calls, kept in one place.
//
// The scanner meters an unauthenticated visitor on the server, per network per
// hour, and hands nothing back to the browser: there is no pass to hold, copy
// or replay. A signed-in visitor's session token travels with the call by
// itself, so their checks are metered to their account instead.
export async function gatedInvoke(name, payload = {}) {
  return base44.functions.invoke(name, payload);
}