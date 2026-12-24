// Which networks a request came from, so cloud and datacenter ranges can be
// treated with more suspicion than a home connection.
//
// The list is refreshed by refreshIpBlocklist (a workflow runs it every three
// weeks) from public cloud provider ranges: AWS, Google Cloud and Linode. It is
// stored in the IpBlocklist entity and cached in memory per worker for ten
// minutes, so a scan never waits on a lookup.
//
// This is a signal, not a verdict: a datacenter network is asked for human
// verification where a normal connection is not. A failed or empty list never
// blocks anyone.

const CACHE_MS = 10 * 60 * 1000;
let cache = { at: 0, v4: [], v6: [] };

export function normalizeIp(value) {
  const ip = String(value || '').trim().toLowerCase();
  if (!ip) return '';
  // IPv4-mapped IPv6 ("::ffff:1.2.3.4") is the same network as the IPv4 address.
  return ip.replace(/^::ffff:/, '');
}

function v4ToInt(ip) {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const part of parts) {
    const octet = Number(part);
    if (!Number.isInteger(octet) || octet < 0 || octet > 255) return null;
    n = n * 256 + octet;
  }
  return n;
}

function v4InCidr(ipInt, cidr) {
  const [base, bitsRaw] = String(cidr).split('/');
  const baseInt = v4ToInt(base);
  const bits = Number(bitsRaw);
  if (baseInt === null || !Number.isInteger(bits) || bits < 0 || bits > 32) return false;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return ((ipInt & mask) >>> 0) === ((baseInt & mask) >>> 0);
}

// IPv6 is compared on its first two groups ("2600:1f18"), which is how the
// provider ranges are stored: exact enough to recognise a cloud network
// without expanding every address.
function v6Key(ip) {
  const groups = ip.split(':');
  if (groups.length < 2) return '';
  return groups.slice(0, 2).join(':');
}

async function loadBlocklist(base44) {
  if (Date.now() - cache.at < CACHE_MS) return cache;
  try {
    const rows = await base44.asServiceRole.entities.IpBlocklist.filter({}, '-created_date', 1);
    const row = (Array.isArray(rows) ? rows : (rows && rows.items) || [])[0];
    const v4 = Array.isArray(row && row.ipv4) ? row.ipv4 : [];
    const v6 = Array.isArray(row && row.ipv6) ? row.ipv6 : [];
    cache = { at: Date.now(), v4, v6 };
  } catch {
    // A list that cannot be read blocks nobody: the gate has other layers.
    cache = { at: Date.now(), v4: [], v6: [] };
  }
  return cache;
}

export async function isDatacenterIp(base44, value) {
  const ip = normalizeIp(value);
  if (!ip) return false;
  const list = await loadBlocklist(base44);
  if (ip.includes(':')) return list.v6.includes(v6Key(ip));
  const ipInt = v4ToInt(ip);
  if (ipInt === null) return false;
  for (const cidr of list.v4) {
    if (v4InCidr(ipInt, cidr)) return true;
  }
  return false;
}

// --- refresh -------------------------------------------------------------

const SOURCES = [
  {
    name: 'aws',
    url: 'https://ip-ranges.amazonaws.com/ip-ranges.json',
    read: (json) => (json.prefixes || []).map((p) => p.ip_prefix).concat((json.ipv6_prefixes || []).map((p) => p.ipv6_prefix))
  },
  {
    name: 'gcp',
    url: 'https://www.gstatic.com/ipranges/cloud.json',
    read: (json) => (json.prefixes || []).map((p) => p.ipv4Prefix || p.ipv6Prefix).filter(Boolean)
  },
  {
    name: 'linode',
    url: 'https://geoip.linode.com/',
    read: (text) =>
      String(text || '')
        .split('\n')
        .map((line) => {
          try {
            return JSON.parse(line).ip || '';
          } catch {
            return '';
          }
        })
        .filter(Boolean)
  }
];

// Cloud lists carry thousands of prefixes. They are collapsed to /16 for IPv4
// and to the first two IPv6 groups, which keeps the stored list small and still
// recognises the network a request came from.
function collapse(prefixes) {
  const v4 = new Set();
  const v6 = new Set();
  for (const prefix of prefixes) {
    const value = String(prefix || '').trim();
    if (!value) continue;
    if (value.includes(':')) {
      const key = v6Key(value);
      if (key) v6.add(key);
      continue;
    }
    const [base] = value.split('/');
    const parts = base.split('.');
    if (parts.length !== 4) continue;
    v4.add(`${parts[0]}.${parts[1]}.0.0/16`);
  }
  return { ipv4: [...v4].sort(), ipv6: [...v6].sort() };
}

export async function refreshBlocklist(base44) {
  const collected = [];
  const used = [];
  for (const source of SOURCES) {
    try {
      const res = await fetch(source.url, {
        signal: AbortSignal.timeout(15000),
        headers: { 'User-Agent': 'SusOrBus-ip-list/1.0' }
      });
      if (!res.ok) continue;
      const text = await res.text();
      let parsed = text;
      if (source.name !== 'linode') {
        try {
          parsed = JSON.parse(text);
        } catch {
          continue;
        }
      }
      const prefixes = source.read(parsed) || [];
      if (prefixes.length) {
        collected.push(...prefixes);
        used.push(source.name);
      }
    } catch (error) {
      console.log('ip list source failed:', source.name, String(error && error.message));
    }
  }

  const { ipv4, ipv6 } = collapse(collected);
  if (ipv4.length < 50) {
    return { ok: false, reason: 'not enough ranges fetched', sources: used, ipv4: ipv4.length, ipv6: ipv6.length };
  }

  const existing = await base44.asServiceRole.entities.IpBlocklist.filter({}, '-created_date', 1);
  const row = (Array.isArray(existing) ? existing : (existing && existing.items) || [])[0];
  const record = {
    ipv4,
    ipv6,
    sources: used,
    count: ipv4.length + ipv6.length,
    fetched_at: new Date().toISOString()
  };
  if (row) {
    await base44.asServiceRole.entities.IpBlocklist.update(row.id, record);
  } else {
    await base44.asServiceRole.entities.IpBlocklist.create(record);
  }
  cache = { at: Date.now(), v4: ipv4, v6: ipv6 };
  return { ok: true, ...record };
}