// Certificate facts for website scans, read from the public certificate
// transparency logs.
//
// Why the log and not the socket: this runtime does not allow raw TLS
// connections, so the scanner cannot inspect the certificate a server hands
// over. The transparency logs are the same data published by the certificate
// authorities themselves: every certificate issued for the host, when it was
// issued, when it expires and who issued it. Both are plain page requests with
// no API key, no vendor account and no AI involved, asked in parallel, and the
// second is used only when the first is down.

const CT_TIMEOUT_MS = 6000;
const CT_MAX_CHARS = 400000;

const UA = 'Mozilla/5.0 (compatible; SusOrBusSafetyScanner/1.0)';

function organisationOf(dn) {
  const text = String(dn || '');
  const o = /O=([^,]+)/.exec(text);
  if (o) return o[1].trim();
  const cn = /CN=([^,]+)/.exec(text);
  return cn ? cn[1].trim() : text;
}

function isoOf(value) {
  const t = Date.parse(value);
  return Number.isNaN(t) ? '' : new Date(t).toISOString();
}

async function readCrtSh(hostname) {
  const res = await fetch(`https://crt.sh/?q=${encodeURIComponent(hostname)}&output=json`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(CT_TIMEOUT_MS)
  });
  if (!res.ok) return { ok: false, error: `the certificate log answered HTTP ${res.status}` };
  const text = await res.text();
  if (text.length > CT_MAX_CHARS) return { ok: false, error: 'the certificate log returned too many records to read' };
  let rows;
  try {
    rows = JSON.parse(text);
  } catch {
    return { ok: false, error: 'the certificate log returned an unreadable response' };
  }
  if (!Array.isArray(rows)) return { ok: false, error: 'the certificate log returned an unreadable response' };
  if (rows.length === 0) {
    return { ok: true, certificates: 0, firstIssued: '', latestIssued: '', latestExpiry: '', issuer: '' };
  }
  let first = null;
  let latest = null;
  let latestRow = null;
  const issuers = [];
  for (const row of rows) {
    const issued = Date.parse(row && row.not_before);
    if (Number.isNaN(issued)) continue;
    if (first === null || issued < first) first = issued;
    if (latest === null || issued > latest) {
      latest = issued;
      latestRow = row;
    }
    const org = organisationOf(row && row.issuer_name);
    if (org && !issuers.includes(org)) issuers.push(org);
  }
  if (first === null) return { ok: false, error: 'the certificate log listed no readable dates' };
  return {
    ok: true,
    certificates: rows.length,
    firstIssued: new Date(first).toISOString(),
    latestIssued: new Date(latest).toISOString(),
    latestExpiry: latestRow ? isoOf(latestRow.not_after) : '',
    issuer: issuers.slice(0, 2).join(', ')
  };
}

async function readCertSpotter(hostname) {
  const res = await fetch(
    `https://api.certspotter.com/v1/issuances?domain=${encodeURIComponent(hostname)}&include_subdomains=false&expand=dns_names`,
    { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(CT_TIMEOUT_MS) }
  );
  if (!res.ok) return { ok: false, error: `the certificate log answered HTTP ${res.status}` };
  let rows;
  try {
    rows = await res.json();
  } catch {
    return { ok: false, error: 'the certificate log returned an unreadable response' };
  }
  if (!Array.isArray(rows)) return { ok: false, error: 'the certificate log returned an unreadable response' };
  if (rows.length === 0) {
    return { ok: true, certificates: 0, firstIssued: '', latestIssued: '', latestExpiry: '', issuer: '' };
  }
  let first = null;
  let latest = null;
  let latestRow = null;
  for (const row of rows) {
    const issued = Date.parse(row && row.not_before);
    if (Number.isNaN(issued)) continue;
    if (first === null || issued < first) first = issued;
    if (latest === null || issued > latest) {
      latest = issued;
      latestRow = row;
    }
  }
  if (first === null) return { ok: false, error: 'the certificate log listed no readable dates' };
  return {
    ok: true,
    certificates: rows.length,
    firstIssued: new Date(first).toISOString(),
    latestIssued: new Date(latest).toISOString(),
    latestExpiry: latestRow ? isoOf(latestRow.not_after) : '',
    issuer: ''
  };
}

/** Reads the public certificate transparency records for this host. */
export async function probeCertificateLog(hostname) {
  const settled = await Promise.allSettled([readCrtSh(hostname), readCertSpotter(hostname)]);
  const results = settled.map((s) => (s.status === 'fulfilled' ? s.value : { ok: false, error: String((s.reason && s.reason.message) || s.reason) }));
  const primary = results[0];
  const secondary = results[1];
  if (primary.ok && (primary.certificates > 0 || !secondary.ok)) return primary;
  if (secondary.ok) return secondary;
  return { ok: false, error: primary.error || secondary.error || 'the certificate logs were not reachable' };
}