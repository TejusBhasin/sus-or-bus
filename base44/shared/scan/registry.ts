// Domain registration lookup through RDAP, the public registry protocol.
//
// RDAP is served by the registries themselves (Verisign for .com/.net, and the
// TLD operator for everything else), so there is no API key, no paid vendor
// and no AI in this path. The right registry for a TLD comes from IANA's
// public bootstrap file, which lists every registry that speaks RDAP.

const RDAP_TIMEOUT_MS = 9000;
const BOOTSTRAP_URL = 'https://data.iana.org/rdap/dns.json';
const UA = 'Mozilla/5.0 (compatible; SusOrBusSafetyScanner/1.0)';

// Public suffixes made of two labels, so the registrable domain is not
// mistaken for the suffix itself (example.co.uk, not co.uk).
const MULTI_LABEL_SUFFIXES = [
  'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'me.uk', 'ltd.uk', 'plc.uk',
  'co.nz', 'net.nz', 'org.nz', 'govt.nz',
  'com.au', 'net.au', 'org.au', 'id.au',
  'co.jp', 'ne.jp', 'or.jp', 'ac.jp',
  'com.br', 'com.mx', 'com.ar', 'com.co', 'com.pe', 'com.ve',
  'co.in', 'net.in', 'org.in', 'co.za', 'com.sg', 'com.tr', 'com.cn', 'com.tw',
  'com.hk', 'co.kr', 'com.my', 'com.ph', 'com.vn', 'com.pk', 'com.eg',
  'com.sa', 'com.ua', 'co.il', 'co.id', 'com.ng', 'com.gh'
];

let bootstrapCache = null;

export function registrableDomain(hostname) {
  const labels = String(hostname || '').toLowerCase().split('.').filter(Boolean);
  if (labels.length <= 2) return labels.join('.');
  const lastTwo = labels.slice(-2).join('.');
  if (MULTI_LABEL_SUFFIXES.includes(lastTwo)) return labels.slice(-3).join('.');
  return lastTwo;
}

async function loadBootstrap() {
  if (bootstrapCache) return bootstrapCache;
  try {
    const res = await fetch(BOOTSTRAP_URL, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(RDAP_TIMEOUT_MS)
    });
    if (res.ok) {
      const json = await res.json();
      const map = {};
      for (const service of json.services || []) {
        const tlds = service[0] || [];
        const urls = service[1] || [];
        const base = urls.find((u) => /^https:\/\//i.test(u)) || urls[0];
        if (!base) continue;
        const normalized = base.endsWith('/') ? base : base + '/';
        for (const tld of tlds) map[String(tld).toLowerCase()] = normalized;
      }
      if (Object.keys(map).length > 0) bootstrapCache = map;
    }
  } catch {
    // the .com/.net fallback below still covers the most common case
  }
  return bootstrapCache;
}

function registrarOf(data) {
  for (const entity of data.entities || []) {
    const roles = entity.roles || [];
    if (!roles.includes('registrar')) continue;
    const vcard = entity.vcardArray && entity.vcardArray[1];
    if (Array.isArray(vcard)) {
      for (const item of vcard) {
        if (item[0] === 'fn' && item[3]) return String(item[3]);
      }
    }
    if (entity.handle) return String(entity.handle);
  }
  return '';
}

/** Reads the registration record for this host's registrable domain. */
export async function probeRegistration(hostname) {
  const domain = registrableDomain(hostname);
  const tld = domain.split('.').pop();
  let base = null;
  if (tld === 'com' || tld === 'net') base = `https://rdap.verisign.com/${tld}/v1/`;
  if (!base) {
    const map = await loadBootstrap();
    base = map ? map[tld] : null;
  }
  if (!base) {
    return { ok: false, domain, error: `no public registration directory is published for .${tld}` };
  }
  try {
    const res = await fetch(`${base}domain/${encodeURIComponent(domain)}`, {
      headers: { 'User-Agent': UA, Accept: 'application/rdap+json' },
      signal: AbortSignal.timeout(RDAP_TIMEOUT_MS)
    });
    if (!res.ok) {
      return { ok: false, domain, error: `the registry answered HTTP ${res.status}` };
    }
    const data = await res.json();
    const events = {};
    for (const event of data.events || []) {
      if (event && event.eventAction) events[event.eventAction] = event.eventDate;
    }
    const registered = events.registration || '';
    const registeredMs = Date.parse(registered);
    const ageDays = Number.isNaN(registeredMs)
      ? null
      : Math.max(0, Math.round((Date.now() - registeredMs) / 86400000));
    return {
      ok: true,
      domain,
      registered,
      expires: events.expiration || '',
      updated: events['last changed'] || '',
      registrar: registrarOf(data),
      ageDays
    };
  } catch (e) {
    return { ok: false, domain, error: String((e && e.message) || e) };
  }
}