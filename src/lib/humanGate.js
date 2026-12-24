import { base44 } from '@/api/base44Client';

// The human check, in one place.
//
// The server decides everything. A normal browser on a normal network is
// cleared silently by the server and never sees anything, so this module only
// has to recognise the one answer that means "show the puzzle" (a 403 with code
// human_required) and give the modal a way to hand the result back.

const listeners = new Set();
let pending = null;

export function onHumanCheck(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function isHumanRequired(response) {
  const data = (response && response.data) || {};
  const status = (response && response.status) || 0;
  return status === 403 && data.code === 'human_required';
}

// Resolves true once the visitor has cleared the check, false if there is no
// modal to show (so the caller surfaces the original refusal instead of
// hanging).
export function requestHumanCheck() {
  if (pending) return pending;
  pending = new Promise((resolve) => {
    let shown = false;
    for (const listener of listeners) {
      shown = true;
      listener(resolve);
    }
    if (!shown) resolve(false);
  }).finally(() => {
    pending = null;
  });
  return pending;
}

async function call(action, payload = {}) {
  try {
    const response = await base44.functions.invoke('humanGate', { action, ...payload });
    return (response && response.data) || response || {};
  } catch (error) {
    const data = error && error.response && error.response.data;
    return data || { error: 'The check could not be completed' };
  }
}

export const humanStatus = () => call('status');
export const humanChallenge = () => call('challenge');
export const humanVerify = (payload) => call('verify', payload);