// Independent sources that confirm or refute what the scanner read for itself.
//
// Every source here is a public endpoint that needs no account, no API key and
// no AI model:
//   - OpenPhish's public feed: the phishing addresses its sensors caught in the
//     last day, published as a plain text list.
//   - DNS over HTTPS (Cloudflare, then Google): the domain's own mail records,
//     which say whether it can receive mail and whether it can be spoofed.
//   - The Wayback Machine's CDX index: the first time the Internet Archive ever
//     captured the site, an independent record of how long it has existed.
//
// A source that cannot be reached is reported as unavailable. Nothing here is
// guessed, and a clean result from a source is never called proof of safety.

import { registrableDomain } from './registry.ts';

const UA = 'Mozilla/5.0 (compatible; SusOrBusSafetyScanner/1.0)';
const TIMEOUT_MS = 7000;
const FEED_TTL_MS = 10 * 60 * 1000;

// Two mirrors of the same list, because either one occasionally lags.
const FEED_MIRRORS = [
  'https://openphish.com/feed.txt',
  'https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt'
];

const DOH_ENDPOINTS = ['https://cloudflare-dns.com/dns-query', 'https://dns.google/resolve'];

// Hosts where thousands of unrelated sites share one hostname, so matching the
// hostname alone would flag every page on them. A hit on these must match the
// path as well.
const SHARED_HOSTS = new Set([
  'sites.google.com', 'docs.google.com', 'drive.google.com', 'dropbox.com',
  'box.com', 'onedrive.live.com', 'facebook.com', 'instagram.com', 'linkedin.com',
  'youtube.com', 't.me', 'wa.me', 'x.com', 'twitter.com', 'medium.com',
  'notion.site', 'canva.site', 'wordpress.com', 'blogspot.com', 'tumblr.com'
]);

let feedCache: any = { at: 0, hosts: null, keys: null };

function tolerate(promise) {
  return promise.catch((e) => ({ ok: false, error: String((e && e.message) || e) }));
}

function parseUrl(raw) {
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const path = u.pathname.replace(/\/+$/, '');
    return { host, path, key: host + path };
  } catch {
    return null;
  }
}

/** The public phishing feed, held in memory for a few minutes per instance. */
export async function loadPhishingFeed() {
  if (feedCache.hosts && Date.now() - feedCache.at < FEED_TTL_MS) return feedCache;
  for (const mirror of FEED_MIRRORS) {
    try {
      const res = await fetch(mirror, {
        headers: { 'User-Agent': UA, Accept: 'text/plain' },
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
      if (!res.ok) continue;
      const text = await res.text();
      const hosts = new Set();
      const keys = new Set();
      for (const line of text.split('\n')) {
        const entry = line.trim();
        if (!entry || entry.startsWith('#')) continue;
        const parsed = parseUrl(entry);
        if (!parsed) continue;
        keys.add(parsed.key);
        hosts.add(parsed.host);
      }
      if (keys.size > 0) {
        feedCache = { at: Date.now(), hosts, keys };
        return feedCache;
      }
    } catch {
      // try the next mirror
    }
  }
  return feedCache.hosts ? feedCache : null;
}

function feedHit(feed, rawUrl) {
  const parsed = parseUrl(rawUrl);
  if (!parsed) return null;
  if (feed.keys.has(parsed.key)) return { matched: parsed.key, basis: 'the exact address' };
  if (feed.hosts.has(parsed.host) && !SHARED_HOSTS.has(parsed.host)) {
    return { matched: parsed.host, basis: 'the site' };
  }
  if (SHARED_HOSTS.has(parsed.host) && parsed.path) {
    const prefix = parsed.host + parsed.path;
    for (const key of feed.keys) {
      if (key === prefix || key.startsWith(prefix + '/')) {
        return { matched: key, basis: 'this page on a shared host' };
      }
    }
  }
  return null;
}

/** Is this address on the live phishing feed right now? */
export async function checkPhishingFeed(rawUrl) {
  const feed = await tolerate(loadPhishingFeed());
  if (!feed || !feed.keys) {
    return { ok: false, error: 'the public phishing feed could not be reached' };
  }
  return {
    ok: true,
    checkedAt: new Date(feed.at).toISOString(),
    entries: feed.keys.size,
    hit: feedHit(feed, rawUrl)
  };
}

async function dohQuery(name, type) {
  for (const base of DOH_ENDPOINTS) {
    try {
      const res = await fetch(`${base}?name=${encodeURIComponent(name)}&type=${type}`, {
        headers: { Accept: 'application/dns-json', 'User-Agent': UA },
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
      if (!res.ok) continue;
      const json = await res.json();
      return { ok: true, answers: (json.Answer || []).map((a) => String(a.data || '')) };
    } catch {
      // try the next resolver
    }
  }
  return { ok: false, answers: [] };
}

/**
 * The domain's own mail posture, read from public DNS: whether it can receive
 * mail at all, and whether it tells receiving servers to reject forged mail
 * from its name.
 */
export async function readMailPosture(domain) {
  const [mx, txt, dmarcTxt] = await Promise.all([
    tolerate(dohQuery(domain, 'MX')),
    tolerate(dohQuery(domain, 'TXT')),
    tolerate(dohQuery(`_dmarc.${domain}`, 'TXT'))
  ]);
  if (!mx.ok && !txt.ok && !dmarcTxt.ok) {
    return { ok: false, domain, error: 'public DNS resolvers did not answer' };
  }
  const spf = (txt.answers || []).find((a) => /^"?v=spf1/i.test(a)) || '';
  const dmarc = (dmarcTxt.answers || []).find((a) => /^"?v=DMARC1/i.test(a)) || '';
  const policy = dmarc ? (/(?:^|;)\s*p\s*=\s*([a-z]+)/i.exec(dmarc) || [])[1] || '' : '';
  return {
    ok: true,
    domain,
    mailServers: (mx.answers || []).length,
    spf: spf || '',
    dmarc: dmarc || '',
    dmarcPolicy: policy.toLowerCase()
  };
}

/** The first time the Internet Archive captured this site. */
export async function readArchiveHistory(domain) {
  try {
    const url =
      `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(domain)}` +
      '&output=json&limit=1&fl=timestamp&filter=statuscode:200&collapse=timestamp:4';
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!res.ok) return { ok: false, error: `the archive answered HTTP ${res.status}` };
    const rows = await res.json();
    const stamp = Array.isArray(rows) && Array.isArray(rows[1]) ? String(rows[1][0] || '') : '';
    if (!/^\d{8,14}$/.test(stamp)) return { ok: true, archived: false, first: '' };
    return {
      ok: true,
      archived: true,
      first: `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}`
    };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

/** Everything the independent sources say about one address, in parallel. */
export async function corroborateUrl(fullUrl) {
  const parsed = parseUrl(fullUrl);
  if (!parsed) return null;
  const domain = registrableDomain(parsed.host);
  const [feed, archive, mail] = await Promise.all([
    tolerate(checkPhishingFeed(fullUrl)),
    tolerate(readArchiveHistory(domain)),
    tolerate(readMailPosture(domain))
  ]);
  return { domain, feed, archive, mail };
}

/** Links and sender domains pulled out of pasted text, capped so it stays cheap. */
export function domainsInMessage(content) {
  const links = [];
  const re = /https?:\/\/[^\s<>"')\]]+/gi;
  let m;
  while ((m = re.exec(content)) && links.length < 12) links.push(m[0]);
  const sender = (/^from:\s*(?:.*?<)?([a-z0-9.-]+@[a-z0-9.-]+)>?/im.exec(content) || [])[1] || '';
  const senderDomain = sender ? sender.split('@').pop().toLowerCase() : '';
  return { links, senderDomain };
}

/** The same checks for a pasted email or message: its links and its sender. */
export async function corroborateMessage(content) {
  const { links, senderDomain } = domainsInMessage(content);
  const targets = [...new Set(links.map((l) => parseUrl(l)).filter(Boolean).map((p) => p.host))];
  const [feed, mail] = await Promise.all([
    tolerate(loadPhishingFeed()),
    senderDomain ? tolerate(readMailPosture(registrableDomain(senderDomain))) : Promise.resolve(null)
  ]);
  const hits = [];
  if (feed && feed.keys) {
    for (const link of links) {
      const hit = feedHit(feed, link);
      if (hit && !hits.some((h) => h.matched === hit.matched)) hits.push(hit);
    }
  }
  return {
    senderDomain,
    linkCount: links.length,
    checkedLinks: targets.length,
    feed: feed && feed.keys
      ? { ok: true, checkedAt: new Date(feed.at).toISOString(), entries: feed.keys.size, hits }
      : { ok: false, error: (feed && feed.error) || 'the public phishing feed could not be reached' },
    mail
  };
}

// ---------------------------------------------------------------------------
// Findings

function mk(f) {
  const severity = f.level === 'bad' ? 'high' : f.level === 'warning' ? 'medium' : 'informational';
  return {
    id: f.id,
    category: f.category,
    subcategory: f.subcategory,
    title: f.title,
    simpleTitle: f.simpleTitle,
    summary: f.summary,
    simpleSummary: f.simpleSummary,
    evidence: f.evidence,
    whyItMatters: f.whyItMatters,
    simpleWhy: f.simpleWhy,
    recommendation: f.recommendation,
    simpleRecommendation: f.simpleRecommendation,
    severity,
    confidence: 'high',
    source: f.source,
    status: 'detected',
    level: f.level,
    simple: f.simpleSummary,
    nerd: f.evidence,
    critical: f.critical === true
  };
}

function dateLabel(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  return new Date(t).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function spanLabel(days) {
  if (days < 60) return `${days} day${days === 1 ? '' : 's'}`;
  if (days < 730) return `${Math.round(days / 30)} months`;
  return `${Math.round(days / 365)} years`;
}

function feedFinding(feed) {
  if (!feed || !feed.ok) return null;
  const checked = `Checked against ${feed.entries.toLocaleString('en-US')} addresses in the public phishing feed at ${dateLabel(feed.checkedAt)}.`;
  if (feed.hit) {
    return mk({
      id: 'CORR_PHISHING_FEED_HIT',
      level: 'bad',
      category: 'reputation',
      subcategory: 'scam',
      title: 'Address appears on a live phishing feed',
      simpleTitle: 'This is on a live scam list right now',
      summary: `OpenPhish publishes the addresses its sensors catch serving phishing pages, and ${feed.hit.basis} (${feed.hit.matched}) is on that list. This is an independent confirmation from outside this scan, not an inference drawn from the page.`,
      simpleSummary: 'This address is on a live list of confirmed scam pages. Do not use it.',
      evidence: checked,
      whyItMatters:
        'A feed listing means real victims were served a phishing page from this exact address, usually within the last day. It is the strongest external evidence available without an account with a reputation vendor.',
      simpleWhy: 'Independent monitors caught this address being used to scam people, recently.',
      recommendation: 'Do not open it, do not sign in, and do not enter payment details. If you already did, change that password now.',
      simpleRecommendation: 'Stay away from this address, and change any password you already typed there.',
      source: 'OpenPhish public phishing feed',
      critical: true
    });
  }
  return mk({
    id: 'CORR_PHISHING_FEED_CLEAR',
    level: 'good',
    category: 'reputation',
    subcategory: 'scam',
    title: 'Not on the live phishing feed',
    simpleTitle: 'Not on the live scam list',
    summary: `The address is not in the public phishing feed that OpenPhish publishes from its own sensors. The feed only covers addresses caught serving phishing pages in the last day, so this is a good sign rather than a clearance.`,
    simpleSummary: 'Independent monitors have not caught this address serving a scam page today.',
    evidence: checked,
    whyItMatters: 'It rules out the most common and most recent form of confirmed abuse for this exact address.',
    simpleWhy: 'It means nobody has reported this address as a scam recently, which is reassuring.',
    recommendation: 'None needed on this signal.',
    simpleRecommendation: 'Nothing to fix here.',
    source: 'OpenPhish public phishing feed'
  });
}

function archiveFinding(archive) {
  if (!archive || !archive.ok) return null;
  if (!archive.archived) {
    return mk({
      id: 'CORR_ARCHIVE_NONE',
      level: 'warning',
      category: 'reputation',
      subcategory: 'scam',
      title: 'No capture of this site in the Internet Archive',
      simpleTitle: 'No public history of this site',
      summary:
        'The Internet Archive has never stored a copy of this site. Plenty of small legitimate sites are never archived, but a site that has operated for years usually has at least one capture, so a total absence fits a recently created or deliberately short-lived site.',
      simpleSummary: 'There is no saved copy of this site anywhere in the public web archive, which is common for brand new sites.',
      evidence: 'The Wayback Machine CDX index returned no captures for this domain.',
      whyItMatters:
        'Archive captures are a public, third-party record of a site existing over time. Their complete absence removes one way to confirm the site is more than a few weeks old.',
      simpleWhy: 'Nobody has ever saved this site, so there is no record of it existing before now.',
      recommendation: 'Weigh this alongside the domain registration date, and be careful if the site asks for money or account details.',
      simpleRecommendation: 'Be careful if it asks for money or your details.',
      source: 'Internet Archive (Wayback Machine)'
    });
  }
  const days = Math.max(0, Math.round((Date.now() - Date.parse(archive.first)) / 86400000));
  const span = spanLabel(days);
  if (days < 120) {
    return mk({
      id: 'CORR_ARCHIVE_RECENT',
      level: 'warning',
      category: 'reputation',
      subcategory: 'scam',
      title: `First archived only ${span} ago`,
      simpleTitle: 'This site is very new to the public record',
      summary: `The earliest capture the Internet Archive holds for this domain is from ${dateLabel(archive.first)}, ${span} ago. A second, independent record agrees that the site is new.`,
      simpleSummary: `The public web archive only has copies of this site from ${dateLabel(archive.first)}, so it is very new.`,
      evidence: `Wayback Machine CDX first capture: ${archive.first}.`,
      whyItMatters:
        'Two independent records (the registry and the archive) agreeing on a short history is far stronger than either alone, and short histories are what throwaway fraud sites have.',
      simpleWhy: 'Two separate public records both say this site has only just appeared.',
      recommendation: 'Treat a site this new with care, especially around payments or account details.',
      simpleRecommendation: 'Be careful with payments or sign-ups on such a new site.',
      source: 'Internet Archive (Wayback Machine)'
    });
  }
  return mk({
    id: 'CORR_ARCHIVE_ESTABLISHED',
    level: 'good',
    category: 'reputation',
    subcategory: 'scam',
    title: `Publicly archived since ${dateLabel(archive.first)}`,
    simpleTitle: 'The site has a public history',
    summary: `The Internet Archive has captured this site since ${dateLabel(archive.first)}, ${span} ago. That is an independent record of the site existing over time, separate from the domain registry.`,
    simpleSummary: 'Public web archives have kept copies of this site for a long time, so it is not a throwaway page.',
    evidence: `Wayback Machine CDX first capture: ${archive.first}.`,
    whyItMatters: 'A third-party archive of the site over years is hard for a short-lived scam to fake.',
    simpleWhy: 'The site has been around long enough for others to have saved copies of it.',
    recommendation: 'None needed on this signal.',
    simpleRecommendation: 'Nothing to fix here.',
    source: 'Internet Archive (Wayback Machine)'
  });
}

function mailFinding(mail) {
  if (!mail || !mail.ok) return null;
  if (mail.dmarcPolicy === 'reject' || mail.dmarcPolicy === 'quarantine') {
    return mk({
      id: 'CORR_MAIL_HARDENED',
      level: 'good',
      category: 'security',
      subcategory: 'transport',
      title: `Domain publishes DMARC ${mail.dmarcPolicy}`,
      simpleTitle: 'The domain blocks forged email from its name',
      summary: `Public DNS shows ${mail.mailServers} mail server record${mail.mailServers === 1 ? '' : 's'} and a DMARC policy of "${mail.dmarcPolicy}", so other mail systems are told to reject or quarantine mail that forges this domain.`,
      simpleSummary: 'This domain is set up so that nobody can send fake email pretending to be it.',
      evidence: `MX records: ${mail.mailServers}. SPF: ${mail.spf ? 'published' : 'not published'}. DMARC: ${mail.dmarc}.`,
      whyItMatters:
        'DMARC is what stops a fraudster mailing your customers from a lookalike of your own domain name. Its presence is a concrete sign the operator maintains the domain properly.',
      simpleWhy: 'It shows the owners look after their domain and stop others impersonating them.',
      recommendation: 'None needed on this signal.',
      simpleRecommendation: 'Nothing to fix here.',
      source: 'Public DNS (DNS over HTTPS)'
    });
  }
  return null;
}

/** Findings for a website scan, in the shape the report pipeline expects. */
export function corroborationFindings(data) {
  if (!data) return [];
  return [feedFinding(data.feed), archiveFinding(data.archive), mailFinding(data.mail)].filter(Boolean);
}

/** Coverage chips for the report. */
export function corroborationCoverage(data) {
  const feedOk = !!(data && data.feed && data.feed.ok);
  const archiveOk = !!(data && data.archive && data.archive.ok);
  const mailOk = !!(data && data.mail && data.mail.ok);
  return {
    phishingFeed: feedOk ? 'completed' : 'unavailable',
    webArchive: archiveOk ? 'completed' : 'unavailable',
    mailRecords: mailOk ? 'completed' : 'unavailable'
  };
}

/** What the independent sources actually returned, for the technical appendix. */
export function corroborationSummary(data) {
  if (!data) return null;
  const feed = data.feed || {};
  const archive = data.archive || {};
  const mail = data.mail || {};
  return {
    domain: data.domain || '',
    phishingFeed: {
      status: feed.ok ? 'checked' : `unavailable: ${feed.error || 'not reachable'}`,
      entries: feed.entries || 0,
      checkedAt: feed.checkedAt || '',
      hit: feed.hit ? feed.hit.matched : ''
    },
    webArchive: {
      status: archive.ok ? (archive.archived ? 'captured' : 'no capture') : `unavailable: ${archive.error || 'not reachable'}`,
      firstCapture: archive.first || ''
    },
    mailRecords: {
      status: mail.ok ? 'read' : `unavailable: ${mail.error || 'not reachable'}`,
      mailServers: mail.mailServers || 0,
      spf: mail.spf || '',
      dmarc: mail.dmarc || '',
      dmarcPolicy: mail.dmarcPolicy || ''
    }
  };
}

// ---------------------------------------------------------------------------
// Message findings use the simpler shape the text pipeline scores.

function plain(f) {
  return {
    title: f.title,
    severity: f.level,
    category: f.category,
    description: f.summary,
    simple_description: f.simpleSummary,
    critical: f.critical === true
  };
}

/** Findings for a pasted email or message: its links and its claimed sender. */
export function messageCorroborationFindings(data) {
  if (!data) return [];
  const out = [];
  const feed = data.feed || {};

  if (feed.ok && feed.hits && feed.hits.length > 0) {
    const listed = feed.hits.map((h) => h.matched).slice(0, 3).join(', ');
    out.push(
      plain({
        title: 'A link in this message is on a live phishing feed',
        level: 'bad',
        category: 'email',
        summary: `OpenPhish lists ${listed} as serving phishing pages, and this message links to it. That is an independent confirmation from outside this scan: the link is not merely suspicious-looking, it is currently listed as a live phishing address.`,
        simpleSummary: 'A link in this message is on a live list of confirmed scam pages. Do not click it.',
        critical: true
      })
    );
  } else if (feed.ok && data.checkedLinks > 0) {
    out.push(
      plain({
        title: 'No link matches the live phishing feed',
        level: 'good',
        category: 'email',
        summary: `${data.checkedLinks} distinct link destination${data.checkedLinks === 1 ? '' : 's'} were checked against the ${(feed.entries || 0).toLocaleString('en-US')} addresses in the public phishing feed, and none matched. The feed only covers recently confirmed phishing, so a miss is not a clearance.`,
        simpleSummary: 'None of the links in this message are on the live scam list.'
      })
    );
  }

  const mail = data.mail;
  if (mail && mail.ok) {
    if (mail.mailServers === 0) {
      out.push(
        plain({
          title: 'The sender domain cannot receive email',
          level: 'bad',
          category: 'email',
          summary: `The message presents itself as coming from ${mail.domain}, but public DNS publishes no mail server for that domain, so no reply to this address could ever be delivered. A sender domain that cannot receive mail is the signature of a forged sender.`,
          simpleSummary: `It says it is from ${mail.domain}, but that address cannot receive email at all, so the sender name is fake.`
        })
      );
    } else if (mail.dmarcPolicy === 'reject' || mail.dmarcPolicy === 'quarantine') {
      out.push(
        plain({
          title: 'Sender domain is protected against forgery',
          level: 'good',
          category: 'email',
          summary: `Public DNS shows ${mail.domain} publishes ${mail.mailServers} mail server record${mail.mailServers === 1 ? '' : 's'} and a DMARC policy of "${mail.dmarcPolicy}", which makes it hard to send forged mail from that domain.`,
          simpleSummary: `The claimed sender domain, ${mail.domain}, is real and protected against impersonation.`
        })
      );
    } else {
      out.push(
        plain({
          title: 'Sender domain can be impersonated',
          level: 'warning',
          category: 'email',
          summary: `Public DNS shows ${mail.domain} has mail servers but publishes no DMARC policy that rejects forged mail${mail.dmarcPolicy ? ` (it only sets "${mail.dmarcPolicy}")` : ''}. Anyone can send mail that appears to come from that domain, so the visible sender address is weak evidence of who really wrote this.`,
          simpleSummary: `The sender's domain does not stop other people faking its name, so the "from" line here proves very little.`
        })
      );
    }
  }
  return out;
}