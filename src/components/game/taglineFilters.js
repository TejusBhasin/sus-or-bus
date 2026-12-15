// The filters that read a round's evidence.
//
// Each filter looks at one thing a scan actually produced — the shape of the
// address, the connection, the trackers, the outside record, how old the
// domain is, the headers, the certificate log — and answers a single yes/no
// question. Everything downstream (which explanation is correct, which ones
// are decoys) is decided by which of these fire.

const valueOf = (facts, label) => {
  const row = (facts || []).find(([l]) => l === label);
  return row ? String(row[1] || '') : '';
};

const firstNumber = (text, re) => {
  const m = re.exec(String(text || ''));
  return m ? Number(m[1]) : null;
};

export function readEvidence(question) {
  const facts = question?.facts || [];
  return {
    host: String(question?.host || '').toLowerCase(),
    address: valueOf(facts, 'Address'),
    connection: valueOf(facts, 'Connection'),
    trackers: valueOf(facts, 'Trackers'),
    reviews: valueOf(facts, 'Independent reviews'),
    age: valueOf(facts, 'Domain registered'),
    protections: valueOf(facts, 'Browser protections'),
    certificate: valueOf(facts, 'Certificate log')
  };
}

export const FILTERS = [
  // --- the address itself ---
  { id: 'address_plain', test: (e) => /plain|no dashes|natural-looking|short, ordinary/i.test(e.address) },
  { id: 'address_brand', test: (e) => /brand/i.test(e.address) },
  { id: 'address_free_host', test: (e) => /free hosting|subdomain|github\.io|pages\.dev|netlify|wixsite|blogspot/i.test(e.address) },
  { id: 'address_bait', test: (e) => /"secure"|secure|verify|login|account-check|extra words|bolted on/i.test(e.address) },
  { id: 'address_risky_tld', test: (e) => /cheap \.|\.top\b|\.xyz\b|\.click\b|\.zip\b|\.icu\b/i.test(e.address) },
  { id: 'address_gov', test: (e) => /government|\.gov\b/i.test(e.address) },
  { id: 'address_dashes', test: (e) => /dash/i.test(e.address) },
  { id: 'address_numbers', test: (e) => /number/i.test(e.address) },

  // --- connection and certificate ---
  { id: 'conn_https', test: (e) => /https/i.test(e.connection) },
  { id: 'conn_no_https', test: (e) => /plain http|unencrypted|no https|http only/i.test(e.connection) },
  { id: 'conn_hsts', test: (e) => /hsts/i.test(e.connection) && !/no hsts/i.test(e.connection) },
  { id: 'conn_no_hsts', test: (e) => !/hsts/i.test(e.connection) },
  { id: 'conn_young_cert', test: (e) => /issued \d+\s*(day|week)/i.test(e.connection) },
  { id: 'cert_expired', test: (e) => /expired|lapsed/i.test(e.certificate) },

  // --- trackers ---
  { id: 'trackers_none', test: (e) => /none found|^0\b|no trackers/i.test(e.trackers) },
  { id: 'trackers_some', test: (e) => { const n = firstNumber(e.trackers, /(\d+)/); return n !== null && n > 0 && n < 4; } },
  { id: 'trackers_many', test: (e) => { const n = firstNumber(e.trackers, /(\d+)/); return n !== null && n >= 4; } },

  // --- the outside record ---
  { id: 'reviews_none', test: (e) => /no profile|none/i.test(e.reviews) },
  { id: 'reviews_mixed', test: (e) => { const n = firstNumber(e.reviews, /([0-5](?:\.\d)?)\s*out of 5/); return n !== null && n < 4; } },
  { id: 'reviews_good', test: (e) => { const n = firstNumber(e.reviews, /([0-5](?:\.\d)?)\s*out of 5/); return n !== null && n >= 4; } },

  // --- how old the name is ---
  { id: 'age_young_days', test: (e) => /(\d+)\s*days? ago/i.test(e.age) && firstNumber(e.age, /(\d+)\s*days? ago/i) < 90 },
  { id: 'age_young_months', test: (e) => /weeks? ago|months? ago/i.test(e.age) },
  { id: 'age_old', test: (e) => { const n = firstNumber(e.age, /(\d+)\s*years?/i); return n !== null && n >= 15 && !/platform|hosting/i.test(e.age); } },
  { id: 'age_platform', test: (e) => /github\.io registered|platform|hosting/i.test(e.age) },

  // --- browser protections ---
  { id: 'headers_full', test: (e) => /content-security-policy and|content-security-policy set/i.test(e.protections) },
  { id: 'headers_none', test: (e) => /none of the usual|no content-security-policy|no csp/i.test(e.protections) },
  { id: 'headers_partial', test: (e) => /referrer-policy set, no content-security-policy/i.test(e.protections) },

  // --- what the address is used for ---
  { id: 'host_library', test: (e) => /wikipedia|gutenberg|openlibrary|archive|library/i.test(e.host) },
  { id: 'host_news', test: (e) => /news|times|post|herald|daily/i.test(e.host) },
  { id: 'host_prize', test: (e) => /free|robux|gift|prize|winner|claim|reward/i.test(e.host) },
  { id: 'host_docs', test: (e) => /docs|doc|share|file|pdf/i.test(e.host) },
  { id: 'host_payment', test: (e) => /pay|bank|card|wallet|account|billing/i.test(e.host) },
  { id: 'host_gov_report', test: (e) => /report|fraud|complaint/i.test(e.host) }
];