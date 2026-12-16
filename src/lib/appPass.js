import { base44 } from '@/api/base44Client';

// The scanner's gate does not trust browser headers any more, because any
// script can set them. The app's own pages ask for a short-lived pass instead
// and send it with each gated call. One pass covers a visit; a fresh one is
// fetched when it runs out or the server turns it down.
let cached = { pass: '', expires: 0 };

async function fetchPass() {
  const res = await base44.functions.invoke('scanPass', {});
  const data = (res && res.data) || {};
  const pass = data.pass || '';
  if (!pass) throw new Error('Could not start the check. Try again.');
  const expires = Date.parse(data.expires || '') || Date.now() + 10 * 60 * 1000;
  cached = { pass, expires };
  return pass;
}

export async function getPass(force = false) {
  if (!force && cached.pass && Date.now() < cached.expires - 30 * 1000) return cached.pass;
  return fetchPass();
}

export async function gatedInvoke(name, payload = {}) {
  const pass = await getPass();
  try {
    return await base44.functions.invoke(name, { ...payload, pass });
  } catch (err) {
    if (err?.response?.status === 401) {
      const fresh = await getPass(true);
      return await base44.functions.invoke(name, { ...payload, pass: fresh });
    }
    throw err;
  }
}