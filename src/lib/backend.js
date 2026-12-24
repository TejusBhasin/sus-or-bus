import { base44 } from '@/api/base44Client';
import { isHumanRequired, requestHumanCheck } from '@/lib/humanGate';

// One way to reach a backend function. Some screens imported
// '@/functions/<name>', a path that does not exist in this app, so those
// modules failed to load and took their pages down with them.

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

// A call refused for human verification opens the check once, then the same
// request is retried once. A second refusal is surfaced, never looped.
export async function invoke(name, payload = {}) {
  const first = await send(name, payload);
  if (!isHumanRequired(first)) return first;
  const cleared = await requestHumanCheck();
  if (!cleared) return first;
  return send(name, payload);
}