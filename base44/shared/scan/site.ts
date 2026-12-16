// Ported from https://github.com/TejusBhasin/SusOrBus-Basic-HC-Capitol (sus-or-bus/lib/site.js)
// Layer G: Orchestration API. Coordinates the full scan pipeline:
//   1. Input normalization
//   2. SSRF-hardened fetching
//   3. Static document analysis
//   4. Security header evaluation
//   5. Terms & privacy policy inspection
//   6. Headless browser behavior analysis (if configured)
//   7. Evidence-based scoring and deduplication against knowledge base

import { cleanTarget, normalizeUrl } from "./url.ts";
import { safeFetchPage, MAX_HTML_BYTES } from "./fetcher.ts";
import { detectBotWall, BROWSER_PROFILE } from "./bot-wall.ts";
import { analyzeStaticDocument } from "./static-analyzer.ts";
import { analyzeSecurityHeaders } from "./security-headers.ts";
import { extractPolicyLinks, inspectPolicies } from "./policy-analyzer.ts";
import { runBrowserAnalysis } from "./browser-client.ts";
import { normalizeAndDeduplicateFindings, calculateRiskScore } from "./scorer.ts";
import { matchSusKeywords, formatSusMatches } from "./susKeywords.ts";
import { generateAiSynthesis } from "./synthesizer.ts";
import { gatherTrustSignals, trustFindings, trustCoverage, trustSummary } from "./trust.ts";
import { lookupPopularity, popularityFindings, reputationFloor } from "./popularity.ts";
import { scrapePage, truncateText } from "./scrape.ts";
import { analyzeLogic } from "./logic.ts";
import { metadata, findings as kbFindings, renderTemplate } from "./knowledge/index.ts";

export const SOURCE_LIMIT = 20_000;

const findingMap = new Map();
for (const f of kbFindings.findings) {
  findingMap.set(f.id, f);
}

/**
 * Backward-compatible analyze function wrapping the upgraded static analyzer.
 */
export function analyze(html, host, finalUrl) {
  const result = analyzeStaticDocument(html, host, finalUrl);
  return result.findings;
}

/**
 * Backward-compatible fetchPage function using the SSRF-hardened fetcher.
 */
export async function fetchPage(input) {
  return safeFetchPage(input);
}

const SEC_HEADER_KEYS = [
  "content-security-policy",
  "strict-transport-security",
  "x-content-type-options",
  "x-frame-options",
  "referrer-policy",
  "permissions-policy",
  "server"
];

function pickSecurityHeaders(headers) {
  const out = {};
  for (const h of SEC_HEADER_KEYS) {
    const val = headers && headers[h];
    if (val) out[h] = Array.isArray(val) ? val.join(", ") : String(val);
  }
  return out;
}

/**
 * A site whose bot protection never lets the scanner in still gets an honest
 * report: one finding explaining the wall, and a verdict that covers only what
 * was actually observable (address, transport, response headers).
 */
function buildLimitedScan(page, wall, targetHost, trust, popularity) {
  const vendor = wall.vendor || "The site's own";
  const httpsWorked = page.url.startsWith("https:") && page.status > 0;
  const finding = {
    id: "SEC_BOT_WALL",
    legacyId: "bot-wall",
    category: "security",
    subcategory: "access",
    title: "Automated Access Blocked",
    simpleTitle: "The site blocked the checker",
    summary: `${vendor} bot protection answered this request with a challenge page instead of the page itself, so the page content could not be inspected.`,
    simpleSummary: "The site's bot protection stopped the scan before it could read the page.",
    evidence: `HTTP ${page.status} returned ${wall.reason || "a challenge page"}.`,
    whyItMatters:
      "A challenge page is not evidence of a scam: many large, reputable sites serve one to automated visitors. It does mean the page content, its scripts and its policies were not reviewed in this scan.",
    simpleWhy:
      "Big, legitimate sites do this too, so it is not a warning sign. It only means the page itself was not checked.",
    recommendation: "Nothing to fix for visitors. Open the site directly, or check it again later.",
    simpleRecommendation: "Nothing to fix. Open the site yourself, or try again later.",
    severity: "low",
    confidence: "high",
    source: "Network",
    status: "detected",
    limitations: "Content-based checks did not run for this scan.",
    level: "warning",
    simple: "The site's bot protection stopped the scan before it could read the page.",
    nerd: `HTTP ${page.status} challenge page (${wall.reason || "unnamed vendor"}).`
  };

  const findings = [finding, ...trustFindings(trust, httpsWorked), ...popularityFindings(popularity)];
  const { score, verdict, verdictDetails, counts, vectors } = calculateRiskScore(findings, {
    trackers: [],
    scoreFloor: reputationFloor(popularity)
  });

  const note = `${vendor} bot protection answered with a challenge page (HTTP ${page.status}), so the page itself could not be read. This verdict covers the address, the connection and the response headers only.`;
  const aiSynthesis = {
    badge: "HEURISTIC ENGINE — LIMITED SCAN",
    headline: `Limited check: ${targetHost} blocked automated access (${score}/100)`,
    executiveSummary: note,
    paragraphs: [note],
    keyTakeaways: [
      `Access: blocked by ${vendor} bot protection (HTTP ${page.status})`,
      "Coverage: address, transport and response headers only",
      "Content, scripts, trackers and policies were not reviewed"
    ],
    riskProfile: "LIMITED VISIBILITY",
    confidenceScore: 30,
    skepticismCalibration: "Zero-Trust Deterministic Heuristics",
    actionableRecommendations: []
  };

  return {
    site: targetHost,
    url: page.url,
    status: page.status,
    checkedAt: new Date().toISOString(),
    score,
    verdict,
    verdictDetails,
    counts,
    vectors,
    aiSynthesis,
    findings,
    policies: [],
    termsFindings: [],
    chain: page.chain || [],
    headers: pickSecurityHeaders(page.headers),
    source: "",
    logic: null,
    scraped: { title: "", description: "", text: "", wordCount: 0, headings: [], html: "" },
    coverage: {
      staticHtml: "blocked",
      securityHeaders: "blocked",
      redirects: "completed",
      trackers: "blocked",
      privacyPolicy: "blocked",
      termsOfService: "blocked",
      browserBehavior: "blocked",
      ...trustCoverage(trust, httpsWorked)
    },
    trust: trustSummary(trust, httpsWorked),
    botWall: { blocked: true, vendor, status: page.status, reason: wall.reason || "" },
    kbVersion: metadata.version,
    // Arrays, not empty objects: the report builder iterates these, and a
    // challenge page has nothing to put in them.
    analysis: { trackers: [], scripts: null, forms: [], iframes: [], browser: { status: "skipped" } }
  };
}

/**
 * Complete scan pipeline coordinating all layers.
 */
export async function runFullScan(targetInput, options = {}) {
  // Layer A: URL Validation
  const normalized = normalizeUrl(targetInput);
  const targetHost = normalized.hostname;

  // Layer B: Secure Network Fetching
  let page = await safeFetchPage(normalized.href, options);

  // Layer B2: bot-wall handling. A challenge page is not the site, so the scan
  // asks again the way a real browser would; if the wall still holds it scores
  // only what actually came back instead of judging the interstitial.
  let wall = detectBotWall(page.status, page.html, page.headers);
  if (wall.blocked) {
    try {
      const retry = await safeFetchPage(normalized.href, { ...options, headers: BROWSER_PROFILE });
      if (!detectBotWall(retry.status, retry.html, retry.headers).blocked) {
        page = retry;
        wall = { blocked: false };
      }
    } catch {
      // Keep the first response; the limited scan below explains the wall.
    }
  }
  // Trust signals: the certificate records in the public transparency logs, the
  // domain's own registration record, and any independent review profile. They
  // come from plain public requests and do not depend on page content, so a
  // site that blocks the scanner still gets them.
  const httpsWorked = page.url.startsWith("https:") && page.status > 0;
  const [trust, popularity] = await Promise.all([
    options.skipTrust ? Promise.resolve(null) : gatherTrustSignals(targetHost, page.url),
    options.skipPopularity ? Promise.resolve(null) : lookupPopularity(targetHost)
  ]);

  if (wall.blocked) {
    return buildLimitedScan(page, wall, targetHost, trust, popularity);
  }

  // Layer C: Static Document Analysis
  const staticResult = analyzeStaticDocument(page.html, targetHost, page.url);

  // Layer I: Security Headers Analysis
  const headerFindings = analyzeSecurityHeaders(page.headers, page.url);

  // Layer E: Policy & Privacy Analysis
  const policyLinks = extractPolicyLinks(page.html, page.url);
  const { policies, termsFindings } = options.skipPolicies
    ? { policies: [], termsFindings: [] }
    : await inspectPolicies(policyLinks, staticResult.trackers);

  // Layer D: Isolated Browser Analysis (if available/configured)
  const browserResult = options.skipBrowser
    ? { status: "skipped", completed: false }
    : await runBrowserAnalysis(page.url, options);

  // Layer J: Logic consistency. Runs before scoring so a contradiction it finds
  // counts toward the verdict like any other piece of evidence.
  const scraped = scrapePage(page.html, page.url);
  const logic = analyzeLogic({
    host: targetHost,
    url: page.url,
    text: scraped.text,
    forms: staticResult.forms || [],
    policies,
    links: scraped.links || [],
    trust,
    popularity,
    httpsWorked
  });

  // Layer F: Consolidate & Deduplicate Findings
  const allFindings = [
    ...staticResult.findings,
    ...headerFindings,
    ...termsFindings,
    ...trustFindings(trust, httpsWorked),
    ...popularityFindings(popularity),
    ...logic.findings
  ];

  // A name is chosen on purpose: bait wording in the address ("free-iphone",
  // "claim-prize") is decisive on its own, however ordinary the page looks.
  // Only the name and the path are chosen by the site owner. A query string is
  // often the visitor's own words, so a search for "free prize winner" is not
  // read as the site's own bait wording.
  let addressForKeywords = page.url;
  try {
    const parsed = new URL(page.url);
    addressForKeywords = parsed.origin + parsed.pathname;
  } catch {
    // keep the raw address
  }
  const addressMatches = matchSusKeywords(addressForKeywords);
  if (addressMatches.length > 0) {
    const bait = formatSusMatches(addressMatches);
    allFindings.push({
      id: "ADDRESS_SCAM_WORDING",
      category: "reputation",
      subcategory: "domain",
      title: "The address itself uses scam wording",
      summary: `The address contains wording from the scam catalog (${bait}). Scam addresses are named after the bait they promise, so this is a direct warning sign that does not depend on what the page says.`,
      evidence: `Matched in the address: ${bait}.`,
      whyItMatters: "A name is chosen deliberately; a real business does not register bait wording.",
      recommendation: "Do not enter details or pay anything on this address.",
      severity: "high",
      confidence: "high",
      source: "Address Inspection",
      status: "detected",
      level: "bad",
      simpleTitle: "The name is built out of bait",
      simpleSummary: `The address itself uses words like ${formatSusMatches(addressMatches, 3)}, the bait scam sites are named after.`,
      simpleWhy: "Nobody names a real shop after a prize.",
      simpleRecommendation: "Leave the page and do not enter any details.",
      simple: `The address itself uses words like ${formatSusMatches(addressMatches, 3)}.`
    });
  }

  // If browser analysis found additional runtime issues, incorporate findings from knowledge base
  if (browserResult.completed && browserResult.observations) {
    const obs = browserResult.observations;
    if (obs.consoleErrors && obs.consoleErrors.length > 5) {
      const def = findingMap.get("CODE_BROWSER_CONSOLE_ERRORS");
      if (def) {
        const vars = { errorCount: obs.consoleErrors.length };
        const title = renderTemplate(def.titleTemplate, vars);
        const summary = renderTemplate(def.summaryTemplate, vars);
        const evidence = renderTemplate(def.evidenceTemplate, vars);

        allFindings.push({
          id: def.id,
          legacyId: def.legacyId || def.id,
          category: def.category,
          title,
          summary,
          evidence,
          whyItMatters: renderTemplate(def.whyItMattersTemplate, vars),
          recommendation: renderTemplate(def.recommendationTemplate, vars),
          severity: def.severity,
          confidence: def.confidence,
          source: def.source,
          status: "detected",
          level: "warning",
          simple: summary,
          nerd: evidence
        });
      }
    }
  }

  // An impersonation finding says the domain is not the brand's. Independent
  // popularity data settles that question: a domain inside the top 100,000 is
  // the established owner, and a lookalike is never ranked.
  // A domain that appears in the public popularity list is the established
  // owner of its own name, so a borrowed-brand warning cannot be right for it.
  // Any rank is enough: a lookalike is never ranked at all.
  let consolidated = allFindings;
  if (popularity && popularity.status === "ranked") {
    consolidated = allFindings.filter((f) => f && f.id !== "REP_BRAND_IMPERSONATION");
  }

  const deduplicatedFindings = normalizeAndDeduplicateFindings(consolidated);
  const { score, verdict, verdictDetails, counts, vectors } = calculateRiskScore(deduplicatedFindings, {
    trackers: staticResult.trackers,
    scoreFloor: reputationFloor(popularity)
  });

  // Extract security headers for technical summary display
  const secHeaders = {};
  for (const h of [
    "content-security-policy",
    "strict-transport-security",
    "x-content-type-options",
    "x-frame-options",
    "referrer-policy",
    "permissions-policy",
    "server"
  ]) {
    const val = page.headers && page.headers[h];
    if (val) secHeaders[h] = Array.isArray(val) ? val.join(", ") : String(val);
  }

  // Determine coverage across all analysis stages
  const hasPrivacy = policies.some(p => p.kind.includes("Privacy") && p.ok);
  const hasTerms = policies.some(p => p.kind.includes("Terms") && p.ok);

  const coverage = {
    staticHtml: "completed",
    securityHeaders: "completed",
    redirects: "completed",
    trackers: "completed",
    privacyPolicy: hasPrivacy ? "completed" : (policies.some(p => p.kind.includes("Privacy")) ? "unreachable" : "not_found"),
    termsOfService: hasTerms ? "completed" : (policies.some(p => p.kind.includes("Terms")) ? "unreachable" : "not_found"),
    browserBehavior: browserResult.status,
    ...trustCoverage(trust, httpsWorked)
  };

  const aiSynthesis = generateAiSynthesis({
    site: targetHost,
    url: page.url,
    score,
    verdict,
    verdictDetails,
    counts,
    findings: deduplicatedFindings,
    trackers: staticResult.trackers,
    policies,
    coverage,
    vectors
  });

  return {
    // Backward-compatible core response shape
    site: targetHost,
    url: page.url,
    status: page.status,
    checkedAt: new Date().toISOString(),
    score,
    verdict,
    verdictDetails,
    counts,
    vectors,
    aiSynthesis,
    findings: deduplicatedFindings,
    policies,
    termsFindings,
    chain: page.chain || [],
    headers: secHeaders,
    source: page.html.slice(0, SOURCE_LIMIT),
    trust: trustSummary(trust, httpsWorked),
    logic,
    scraped: {
      title: scraped.title,
      description: scraped.description,
      text: truncateText(scraped.text, 12_000),
      wordCount: scraped.wordCount,
      headings: scraped.headings,
      html: page.html.slice(0, SOURCE_LIMIT)
    },

    // Enriched modern schema fields
    coverage,
    kbVersion: metadata.version,
    analysis: {
      trackers: staticResult.trackers,
      scripts: staticResult.scripts,
      forms: staticResult.forms,
      iframes: staticResult.iframes,
      browser: browserResult
    }
  };
}

export { extractPolicyLinks };
export { inspectPolicies };
export { buildTermsFindings } from "./policy-analyzer.ts";
export { MAX_HTML_BYTES };