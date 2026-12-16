// Trust signals for website scans: the certificate history published in the
// public certificate transparency log, the domain's own registration record,
// and any independent review profile.
//
// Every signal comes from a plain request the scanner makes itself. Nothing
// here calls a paid API, a reputation vendor, or an AI model, and a check that
// could not run is reported as unavailable instead of being guessed.

import { probeCertificateLog } from './tls.ts';
import { probeRegistration, registrableDomain } from './registry.ts';
import { probeReviews } from './reviews.ts';
import {
  corroborateUrl,
  corroborationFindings,
  corroborationCoverage,
  corroborationSummary
} from './corroborate.ts';

function tolerate(promise) {
  return promise.catch((e) => ({ ok: false, error: String((e && e.message) || e) }));
}

export async function gatherTrustSignals(hostname, fullUrl) {
  const [firstLog, registration, reviews, corroboration] = await Promise.all([
    tolerate(probeCertificateLog(hostname)),
    tolerate(probeRegistration(hostname)),
    tolerate(probeReviews(hostname)),
    tolerate(corroborateUrl(fullUrl || `https://${hostname}/`))
  ]);
  // A certificate is usually issued to the bare domain (example.com), not to
  // the www host, so an empty result is asked again for the registrable domain.
  let certificateLog = firstLog;
  if (certificateLog.ok && !certificateLog.certificates) {
    const base = registrableDomain(hostname);
    if (base && base !== hostname) {
      const retry = await tolerate(probeCertificateLog(base));
      if (retry.ok && retry.certificates > 0) certificateLog = retry;
    }
  }
  return { hostname, certificateLog, registration, reviews, corroboration };
}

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
    nerd: f.evidence
  };
}

function dateLabel(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  return new Date(t).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function spanLabel(days) {
  if (days === null || days === undefined) return '';
  if (days < 60) return `${days} day${days === 1 ? '' : 's'}`;
  if (days < 730) return `${Math.round(days / 30)} months`;
  return `${Math.round(days / 365)} years`;
}

function daysUntil(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return Math.round((t - Date.now()) / 86400000);
}

function certificateFinding(trust, httpsWorked) {
  if (!httpsWorked) return null;
  const ct = trust.certificateLog || {};
  const issuer = ct.issuer || 'a public certificate authority';
  const evidence = [
    ct.certificates ? `${ct.certificates} certificate record${ct.certificates === 1 ? '' : 's'} in the transparency log` : '',
    ct.latestIssued ? `Most recent certificate issued ${dateLabel(ct.latestIssued)}` : '',
    ct.latestExpiry ? `expires ${dateLabel(ct.latestExpiry)}` : '',
    ct.ok ? '' : `Log unavailable: ${ct.error || 'not reachable'}`
  ]
    .filter(Boolean)
    .join(' • ');

  const left = ct.latestExpiry ? daysUntil(ct.latestExpiry) : null;
  if (left !== null && left < 0) {
    return mk({
      id: 'TRUST_CERT_EXPIRED',
      level: 'warning',
      category: 'security',
      subcategory: 'transport',
      title: 'Latest logged certificate has expired',
      simpleTitle: 'The site certificate may have lapsed',
      summary: `The most recent certificate in the transparency log for this host expired on ${dateLabel(ct.latestExpiry)}. If no newer certificate has been issued, visitors will see a browser warning.`,
      simpleSummary: 'The certificate on record for this site has run out, so browsers may warn you.',
      evidence,
      whyItMatters: 'An expired certificate means the identity of the site can no longer be verified, which is the condition an impersonation relies on.',
      simpleWhy: 'Without a current certificate nobody can confirm the site is who it says it is.',
      recommendation: 'If the browser shows a warning, do not enter personal or payment details.',
      simpleRecommendation: 'If your browser warns you, do not type anything personal here.',
      source: 'Certificate transparency log'
    });
  }
  if (left !== null && left <= 14) {
    return mk({
      id: 'TRUST_CERT_EXPIRING',
      level: 'warning',
      category: 'security',
      subcategory: 'transport',
      title: `Certificate expires in ${left} day${left === 1 ? '' : 's'}`,
      simpleTitle: 'The site certificate is about to run out',
      summary: `The most recent certificate logged for this host expires on ${dateLabel(ct.latestExpiry)}, ${left} days from this scan.`,
      simpleSummary: 'The site is properly encrypted, but its certificate runs out in about two weeks.',
      evidence,
      whyItMatters: 'Short-lived certificates are normal when renewal is automatic, but a lapsed certificate shows visitors a browser warning.',
      simpleWhy: 'If it lapses, visitors get a scary warning instead of the site.',
      recommendation: 'Nothing to do as a visitor. The site owner should confirm automatic renewal is working.',
      simpleRecommendation: 'Nothing you need to do.',
      source: 'Certificate transparency log'
    });
  }
  return mk({
    id: 'TRUST_CERT_VALID',
    level: 'good',
    category: 'security',
    subcategory: 'transport',
    title: ct.latestExpiry
      ? `Certificate on record is valid until ${dateLabel(ct.latestExpiry)}`
      : 'Encrypted connection with a valid public certificate',
    simpleTitle: 'The site has a valid security certificate',
    summary: `The page loaded over HTTPS, so the certificate chain validated for ${trust.hostname}. The transparency log shows certificates issued by ${issuer}${ct.latestExpiry ? `, the newest valid until ${dateLabel(ct.latestExpiry)}` : ''}.`,
    simpleSummary: 'The padlock is real: the site proved who it is with a current certificate.',
    evidence,
    whyItMatters: 'A certificate proves the site controls this address and that traffic is encrypted. It says nothing about whether the operator is honest.',
    simpleWhy: 'It means the site really is this address and your connection is private. It does not mean the site is trustworthy.',
    recommendation: 'None needed for the certificate itself.',
    simpleRecommendation: 'Nothing to fix here.',
    source: 'Certificate transparency log'
  });
}

function domainAgeFinding(trust) {
  const reg = trust.registration || {};
  const ct = trust.certificateLog || {};
  let days = null;
  let basis = '';
  let extra = '';
  if (reg.ok && typeof reg.ageDays === 'number') {
    days = reg.ageDays;
    basis = `the registry record shows ${reg.domain} was registered on ${dateLabel(reg.registered)}`;
    extra = [
      reg.registrar ? `Registrar: ${reg.registrar}` : '',
      reg.expires ? `Registration runs to ${dateLabel(reg.expires)}` : ''
    ]
      .filter(Boolean)
      .join(' • ');
  } else if (ct.ok && ct.firstIssued) {
    const first = Date.parse(ct.firstIssued);
    if (!Number.isNaN(first)) {
      days = Math.max(0, Math.round((Date.now() - first) / 86400000));
      basis = `the certificate transparency log shows the first certificate for this host was issued on ${dateLabel(ct.firstIssued)}`;
      extra = ct.certificates ? `${ct.certificates} certificate record${ct.certificates === 1 ? '' : 's'} in the log` : '';
    }
  }
  if (days === null) return null;

  const span = spanLabel(days);
  const evidence = [basis, extra].filter(Boolean).join(' • ');
  const source = reg.ok ? 'Domain registry (RDAP)' : 'Certificate transparency log';

  if (days < 30) {
    return mk({
      id: 'TRUST_DOMAIN_NEW',
      level: 'bad',
      category: 'reputation',
      subcategory: 'scam',
      title: `Domain is only ${span} old`,
      simpleTitle: 'This website is brand new',
      summary: `This domain has existed for ${span}: ${basis}. Fraud sites are usually days or weeks old, because they are abandoned once they are reported.`,
      simpleSummary: 'This website was only created recently. Most scam sites are brand new too.',
      evidence,
      whyItMatters:
        'Domain age is the strongest non-content signal available: an established business has an old registration, while a throwaway scam domain is registered shortly before it is used.',
      simpleWhy: 'Real businesses have usually owned their address for years. Scammers buy a new one, use it, and throw it away.',
      recommendation: 'Treat an unknown, newly registered domain with extra care, especially if it asks for money or account details.',
      simpleRecommendation: 'Be extra careful with this site, particularly if it asks for money or your details.',
      source
    });
  }
  if (days < 180) {
    return mk({
      id: 'TRUST_DOMAIN_RECENT',
      level: 'warning',
      category: 'reputation',
      subcategory: 'scam',
      title: `Domain is ${span} old`,
      simpleTitle: 'This website is fairly new',
      summary: `This domain has existed for ${span}: ${basis}. Newer domains carry more risk than established ones, though plenty of legitimate businesses are young.`,
      simpleSummary: 'This site has not been around very long. That is not a scam sign on its own, but stay alert.',
      evidence,
      whyItMatters: 'A short history means there is no track record to check: no years of reputation, reviews or complaints either way.',
      simpleWhy: 'There is not much history to judge it by yet.',
      recommendation: 'Look for a real address, contact details and independent reviews before trusting it with money.',
      simpleRecommendation: 'Check for a real address and reviews before you pay or sign up.',
      source
    });
  }
  return mk({
    id: 'TRUST_DOMAIN_ESTABLISHED',
    level: 'good',
    category: 'reputation',
    subcategory: 'scam',
    title: `Domain has existed for ${span}`,
    simpleTitle: 'This website has been around a while',
    summary: `This domain has existed for ${span}: ${basis}. Longevity is not proof of honesty, but throwaway fraud domains rarely last this long.`,
    simpleSummary: 'This site has been around for a while, which is a good sign.',
    evidence,
    whyItMatters: 'An old registration means the operator has kept the same identity for years, which is costly for a scam to fake.',
    simpleWhy: 'Scam sites are usually thrown away quickly. A long-lived address is a point in its favour.',
    recommendation: 'None needed on this signal.',
    simpleRecommendation: 'Nothing to fix here.',
    source
  });
}

function reviewFindings(trust) {
  const reviews = trust.reviews || {};
  if (!reviews.ok || !Array.isArray(reviews.sources)) return [];
  const out = [];
  for (const source of reviews.sources) {
    const rating = Number(source.rating);
    const total = Number(source.reviews);
    if (!Number.isFinite(rating) || !Number.isFinite(total) || total < 5) continue;
    const evidence = `${source.source}: ${rating.toFixed(1)} out of 5 from ${total.toLocaleString('en-US')} reviews (${source.url}).`;
    if (rating >= 4) {
      out.push(
        mk({
          id: 'TRUST_REVIEWS_POSITIVE',
          level: 'good',
          category: 'reputation',
          subcategory: 'scam',
          title: `Independent reviews average ${rating.toFixed(1)}/5`,
          simpleTitle: 'Independent reviews are positive',
          summary: `${total.toLocaleString('en-US')} reviews on ${source.source} average ${rating.toFixed(1)} out of 5. Reviews can be gamed, but a positive body of them is a real signal.`,
          simpleSummary: `People reviewing this site on ${source.source} rate it ${rating.toFixed(1)} out of 5.`,
          evidence,
          whyItMatters: 'An independent review profile is a public track record the operator cannot quietly erase.',
          simpleWhy: 'Other people have left reviews, so there is a history to look at.',
          recommendation: 'Read a few recent reviews yourself, especially the negative ones.',
          simpleRecommendation: 'Have a quick look at the reviews, especially the bad ones.',
          source: source.source
        })
      );
    } else if (rating <= 1.5) {
      out.push(
        // A complaint site collects complaints, so a low average there is
        // ordinary for a huge company and carries no weight in the verdict.
        mk({
          id: 'TRUST_REVIEWS_NEGATIVE',
          level: 'warning',
          category: 'reputation',
          subcategory: 'scam',
          title: `Independent reviews average ${rating.toFixed(1)}/5`,
          simpleTitle: 'Independent reviews are very poor',
          summary: `${total.toLocaleString('en-US')} reviews on ${source.source} average ${rating.toFixed(1)} out of 5. Complaint sites collect complaints, so a large business can sit low here however it behaves; treat it as context, not proof.`,
          simpleSummary: `On ${source.source}, people rate this site ${rating.toFixed(1)} out of 5. Sites like that mostly collect complaints, so read a few before judging.`,
          evidence,
          whyItMatters: 'A large body of near-universally negative reviews usually describes undelivered goods, refused refunds or fraud.',
          simpleWhy: 'Lots of people are saying it went badly. That is worth taking seriously.',
          recommendation: 'Read the most recent reviews before paying anything.',
          simpleRecommendation: 'Read the reviews before you pay anything.',
          source: source.source
        })
      );
    } else {
      out.push(
        mk({
          id: 'TRUST_REVIEWS_MIXED',
          level: 'warning',
          category: 'reputation',
          subcategory: 'scam',
          title: `Independent reviews are mixed (${rating.toFixed(1)}/5)`,
          simpleTitle: 'Independent reviews are mixed',
          summary: `${total.toLocaleString('en-US')} reviews on ${source.source} average ${rating.toFixed(1)} out of 5. Consumer review sites skew negative, so read the reviews rather than the score.`,
          simpleSummary: `Reviews on ${source.source} average ${rating.toFixed(1)} out of 5, so people have complaints. Read a few.`,
          evidence,
          whyItMatters: 'A middling score on a complaint-driven review site is common for ordinary businesses, but it does mean there are unhappy customers.',
          simpleWhy: 'Some customers were unhappy. Worth a look before you buy.',
          recommendation: 'Skim the recent reviews for patterns such as late delivery or refused refunds.',
          simpleRecommendation: 'Have a quick look at what the unhappy customers say.',
          source: source.source
        })
      );
    }
  }
  return out;
}

/** Findings for the trust signals that could actually be read. */
export function trustFindings(trust, httpsWorked) {
  if (!trust) return [];
  const out = [];
  out.push(...corroborationFindings(trust.corroboration));
  const cert = certificateFinding(trust, httpsWorked);
  if (cert) out.push(cert);
  const age = domainAgeFinding(trust);
  if (age) out.push(age);
  out.push(...reviewFindings(trust));
  return out;
}

/** Coverage states for the report's scan chips. */
export function trustCoverage(trust, httpsWorked) {
  return {
    tlsCertificate: httpsWorked ? 'completed' : 'not_found',
    certificateLog: trust && trust.certificateLog && trust.certificateLog.ok ? 'completed' : 'unavailable',
    domainRegistry: trust && trust.registration && trust.registration.ok ? 'completed' : 'unavailable',
    reviews: trust && trust.reviews && trust.reviews.ok ? 'completed' : 'not_found',
    ...corroborationCoverage(trust && trust.corroboration)
  };
}

/** Compact record of what was read, for the report's technical appendix. */
export function trustSummary(trust, httpsWorked) {
  if (!trust) return null;
  const ct = trust.certificateLog || {};
  const reg = trust.registration || {};
  const reviews = trust.reviews || {};
  return {
    encrypted: httpsWorked === true,
    certificate: {
      status: ct.ok ? 'read from the transparency log' : `unavailable: ${ct.error || 'not reachable'}`,
      issuer: ct.issuer || '',
      firstIssued: ct.firstIssued || '',
      latestIssued: ct.latestIssued || '',
      latestExpiry: ct.latestExpiry || '',
      records: ct.certificates || 0
    },
    registration: {
      status: reg.ok ? 'read from the domain registry' : `unavailable: ${reg.error || 'not reachable'}`,
      domain: reg.domain || '',
      registered: reg.registered || '',
      expires: reg.expires || '',
      updated: reg.updated || '',
      registrar: reg.registrar || '',
      ageDays: typeof reg.ageDays === 'number' ? reg.ageDays : null
    },
    reviews: {
      status: reviews.ok ? 'read' : `no profile found: ${(reviews.unavailable || []).map((u) => u.reason).join('; ') || 'not reachable'}`,
      sources: (reviews.sources || []).map((s) => ({ name: s.source, rating: s.rating, reviews: s.reviews, url: s.url })),
      unavailable: reviews.unavailable || []
    },
    corroboration: corroborationSummary(trust.corroboration)
  };
}