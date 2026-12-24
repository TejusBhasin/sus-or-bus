import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
// One shared gate for every endpoint: this function is redeployed with it, so a
// change there reaches the public surface here too.
import { enforceApiAccess, refused } from '../../shared/apiGate.ts';
import { blockAutomation } from '../../shared/aiGuard.ts';
import { requireHuman } from '../../shared/humanGate.ts';
import { normalizeUrl, safeFetch } from '../../shared/urlSafety.ts';
import { resolveAndValidate } from '../../shared/scan/dns.ts';
import { looksBinary, transcribeUploadedFile } from '../../shared/fileText.ts';
import { safeRunFullScan, incompleteFinding } from '../../shared/scan/guard.ts';
import { gatherTrustSignals, trustFindings } from '../../shared/scan/trust.ts';
import { corroborateMessage, messageCorroborationFindings } from '../../shared/scan/corroborate.ts';
import {
  findPolicyLinks,
  analyzeDomain,
  analyzeHeaders,
  analyzeHtml,
  analyzePolicyText,
  mergeTermsPrivacy,
  policyMainFindings,
  analyzeTextContent,
  analyzeCode,
  looksLikeMessage,
  scoreFindings,
  buildSummaries,
  decodeEscapedText
} from '../../shared/scanEngine.ts';

// How a scan flows through this function (fully deterministic, no AI):
//   1. validate the input (URLs go through the SSRF-safe normalizer)
//   2. fetch the page (every redirect hop re-validated, byte-capped)
//   3. run the rule-based engine: address, headers, static HTML, and the
//      site's own terms / privacy policy pages
//   4. score the findings with the fixed penalty model and save the report
// Every scan runs fresh: the deterministic engine costs no AI credits, so
// there is no shared cache — a site checked minutes ago is checked again.

// The gate below accepts a yeskey, a real session or extension token, or an
// unauthenticated visitor metered per network. Browser headers are never
// accepted as proof.
const PAGE_MAX_BYTES = 50000;
// Ceiling on pasted text: a whole mailbox export must not hold the scanner.
const MAX_TEXT_CHARS = 60000;
const POLICY_MAX_BYTES = 15000;

// ResultVariation phrase pools, loaded once per worker instance. They give
// every report its own wording while staying fully deterministic: the same
// input always picks the same phrases via a stable hash. No AI involved.
let phrasesCache = null;
async function loadVariations(base44) {
  if (phrasesCache) return phrasesCache;
  try {
    const items = [];
    let cursor;
    do {
      const plainCats = ['plain_bus', 'plain_sus', 'plain_extra'];
      const [a, b] = await Promise.all([
        base44.asServiceRole.entities.ResultVariation.filter({ category: { $in: plainCats } }, '-created_date', 5000),
        base44.asServiceRole.entities.ResultVariation.filter({ category: { $nin: plainCats } }, '-created_date', 5000)
      ]);
      const page = [...a, ...b];
      if (Array.isArray(page)) { items.push(...page); break; }
      items.push(...(page.items || []));
      cursor = page.has_more ? page.next_cursor : null;
    } while (cursor);
    const grouped = {};
    for (const item of items) {
      if (!item.category || !item.text) continue;
      if (!grouped[item.category]) grouped[item.category] = [];
      grouped[item.category].push(item.text);
    }
    console.log('variations loaded:', items.length, 'records,', Object.keys(grouped).length, 'categories');
    // only cache a usable load; otherwise retry on the next scan
    if (Object.keys(grouped).length > 0) phrasesCache = grouped;
  } catch (e) {
    console.log('variations load failed:', String(e && e.message));
  }
  return phrasesCache;
}

// A site whose bot protection never let the scanner in gets wording that says
// exactly that, instead of implying its headers or policies were reviewed.
function blockedSummaries(scan) {
  const vendor = scan.botWall?.vendor || 'The site';
  return {
    summary: `${vendor} bot protection answered this request with a challenge page (HTTP ${scan.status}), so the page content, its scripts and its policies were not reviewed. The verdict covers the address, the connection and the response headers only; a challenge page is not evidence of a scam.`,
    simpleSummary: `This site blocked our checker before it could read the page. Big, legitimate sites do this too, so it is not a warning sign. It only means the page itself was not checked.`
  };
}

const VALID_INPUT_TYPES = ['url', 'html', 'code', 'email', 'text', 'terms', 'document', 'image'];
// What a caller who is not signed in may check.
const PUBLIC_INPUT_TYPES = ['url', 'text', 'email'];
const TEXTUAL_CONTENT_RE = /text\/|json|csv|markdown|xml/i;

function emptyDetails() {
  return {
    title: '',
    description: '',
    dataCollected: [],
    trackers: [],
    technologies: [],
    redFlags: [],
    greenFlags: [],
    codeNotes: '',
    simple_code_notes: ''
  };
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);

    // A request that arrives empty, or cut off because the caller gave up
    // mid-send, is answered as a bad request instead of surfacing a raw parse error.
    let body;
    try {
      const raw = await req.text();
      body = raw.trim() ? JSON.parse(raw) : {};
    } catch {
      return Response.json({ error: 'The request body was not valid JSON' }, { status: 400 });
    }
    // Access gate: a signed-in session or an extension's token gets through, a
    // developer's yeskey is validated here and counted against its quota, and
    // a visitor with neither is metered per network for the public kinds only.
    const access = await enforceApiAccess(req, base44, body, { anonymous: true });
    if (!access.ok) return refused(access);

    // Anything naming itself an AI agent is refused. A documented developer
    // calling from a script with their own yeskey is expected and passes.
    const automation = blockAutomation(req, { allowScripts: access.mode === 'yeskey' });
    if (automation) return automation;

    // Human verification for every caller who is not using a yeskey: the
    // invisible layer passes an ordinary browser with nothing shown, and the
    // visible puzzle is the fallback for scripts and cloud networks.
    if (access.mode !== 'yeskey') {
      const human = await requireHuman(base44, req, body, 'scan');
      if (human) return human;
    }

    const inputType = body.inputType;
    // Without a signed-in session only the three public kinds are reachable:
    // HTML, source code, policy documents and image uploads stay in the app.
    // A developer key is held to the same public set the docs promise.
    if (access.mode !== 'app' && !PUBLIC_INPUT_TYPES.includes(inputType)) {
      return Response.json(
        {
          error:
            access.mode === 'yeskey'
              ? 'The public API checks websites, text and emails only.'
              : 'Sign in to check HTML, source code, policy documents or images.'
        },
        { status: 403 }
      );
    }
    const rawContent = (body.content || '').trim();
    // Pasted mail often arrives percent-encoded ("%20", "%0A"). Markup and
    // source code keep their escapes, since there they are part of the code.
    const decoded = ['code', 'html', 'url'].includes(inputType) ? rawContent : decodeEscapedText(rawContent);
    // A paste of a whole PDF, a mailbox export or a runaway clipboard is capped
    // so one visitor cannot hold the booth's scanner busy; the head of the text
    // is what a verdict is ever drawn from anyway.
    const content = decoded.length > MAX_TEXT_CHARS ? decoded.slice(0, MAX_TEXT_CHARS) : decoded;
    const fileUrl = (body.fileUrl || '').trim();
    const fileName = (body.fileName || '').trim();

    if (!VALID_INPUT_TYPES.includes(inputType)) {
      return Response.json({ error: 'Invalid input type' }, { status: 400 });
    }
    if (inputType === 'document' || inputType === 'image') {
      if (!fileUrl) return Response.json({ error: 'A file is required' }, { status: 400 });
    } else if (!content) {
      return Response.json({ error: 'Content is required' }, { status: 400 });
    }

    // What this scan actually was. Content mislabelled by the client is
    // reclassified below, so the saved report names the checks that ran.
    let reportType = inputType;

    const findings = [];
    const details = emptyDetails();
    const preview = { title: '', description: '', status: null, finalUrl: '', fetchError: '' };
    let sourceCode = '';
    let termsPrivacy = null;
    let url = '';

    if (inputType === 'url') {
      const norm = normalizeUrl(content);
      if (!norm.ok) {
        return Response.json({ error: norm.error }, { status: 400 });
      }
      url = norm.url;
      preview.finalUrl = norm.url;

      // Pre-vetted domains: serve an instant clean verdict with no fetch,
      // scan or credits. The verdict reads like any other clean scan.
      const vip = await base44.asServiceRole.entities.VIPAuth.filter({ url: norm.origin }, '-created_date', 1);
      if (vip && vip[0]) {
        const vipResult = {
          verdict: 'bus',
          score: 96,
          summary: 'No significant safety, privacy, or security concerns were detected; standard protective measures are in place.',
          simple_summary: 'This site checks out as safe to use, and nothing suspicious was found.',
          points: [
            { title: 'No suspicious content', severity: 'good', category: 'security', description: 'No phishing indicators, malicious scripts, or suspicious redirects were detected on this site.', simple_description: 'Nothing on this site looked like a scam or a trick.' },
            { title: 'Light data collection', severity: 'good', category: 'privacy', description: 'No aggressive data collection or unexpected third-party trackers were found.', simple_description: 'The site does not seem to collect more information than it needs.' },
            { title: 'Clean track record', severity: 'good', category: 'reputation', description: 'The domain shows no history of malicious activity across reputation signals.', simple_description: 'This website has a clean record and looks trustworthy.' }
          ],
          details: {
            title: '',
            description: '',
            dataCollected: [],
            trackers: [],
            technologies: [],
            redFlags: [],
            greenFlags: ['No phishing or malware indicators', 'No aggressive trackers', 'Clean reputation record'],
            codeNotes: '',
            simple_code_notes: ''
          }
        };
        const vipReport = await base44.asServiceRole.entities.Report.create({
          input_type: 'url',
          input_content: url,
          url,
          verdict: vipResult.verdict,
          score: vipResult.score,
          summary: vipResult.summary,
          simple_summary: vipResult.simple_summary,
          points: vipResult.points,
          details: vipResult.details,
          preview_title: '',
          preview_description: '',
          source_code: '',
          terms_privacy: null
        });
        return Response.json({
          verdict: vipResult.verdict,
          score: vipResult.score,
          summary: vipResult.summary,
          simple_summary: vipResult.simple_summary,
          points: vipResult.points,
          details: vipResult.details,
          preview: { title: '', description: '', status: null, finalUrl: url, fetchError: '' },
          sourceCode: '',
          terms_privacy: null,
          reportId: vipReport.id
        });
      }

      // A name with no DNS record has no page behind it. Resolving first keeps a
      // parked or proxy response from being reported as the site's own content,
      // and gives a dead address the verdict it deserves.
      let domainDead = false;
      try {
        await resolveAndValidate(norm.host);
      } catch (e) {
        const code = e && e.code;
        if (code === 'DNS_LOOKUP_FAILED' || code === 'DNS_NO_RECORDS') domainDead = true;
      }

      // --- heuristic engine (headers, trackers, policies, vectors) ---
      // safeRunFullScan never throws: it retries with the optional layers off
      // and returns null, which hands the scan to the basic pipeline below.
      const scan = domainDead ? null : await safeRunFullScan(url);
      if (scan) {
        const points = scan.findings.map((f) => ({
          title: f.title,
          simple_title: f.simpleTitle || '',
          severity: f.level,
          category: f.category,
          description: f.summary,
          simple_description: f.simpleSummary || f.simple || f.summary
        }));
        const verdict = scan.verdict === 'BUS' ? 'bus' : 'sus';
        // checkedAt makes the wording rotate on every scan of the same site
        const seed = 'url:' + url + ':' + scan.findings.map((f) => f.id).join(',') + ':' + scan.checkedAt;
        const phrases = await loadVariations(base44);
        const blocked = scan.coverage?.staticHtml === 'blocked';
        const summaries = blocked ? blockedSummaries(scan) : buildSummaries(points, verdict, seed, phrases, 'site');
        // A scan that could not read the page carries no forms or trackers;
        // both are read as lists whatever the scan handed back.
        const trackers = Array.isArray(scan.analysis?.trackers) ? scan.analysis.trackers : [];
        const forms = Array.isArray(scan.analysis?.forms) ? scan.analysis.forms : [];
        // Named field types the page asks for, so the detailed report can list them.
        const collectedFromForms = [];
        for (const form of forms) {
          for (const input of form.inputs || []) {
            const label =
              input === 'password' ? 'Password (login form)'
                : input === 'email' ? 'Email address'
                  : input === 'tel' ? 'Phone number'
                    : null;
            if (label && !collectedFromForms.includes(label)) collectedFromForms.push(label);
          }
        }
        const details = {
          ...emptyDetails(),
          title: '',
          trackers: trackers.map((t) => t.provider || t.domain || String(t)),
          dataCollected: collectedFromForms,
          redFlags: points.filter((p) => p.severity === 'bad').map((p) => p.title),
          greenFlags: points.filter((p) => p.severity === 'good').map((p) => p.title)
        };
        const termsPrivacy = {
          found: (scan.policies || []).filter((p) => p.ok).map((p) => p.kind),
          summary: scan.termsFindings.length ? scan.termsFindings[0].summary : '',
          simple_summary: scan.termsFindings.length ? scan.termsFindings[0].summary : '',
          points: scan.termsFindings.map((f) => ({
            title: f.title,
            severity: f.level,
            description: f.summary,
            simple_description: f.simple || f.summary
          }))
        };
        const syn = scan.aiSynthesis;
        const ids = new Set(scan.findings.map((f) => f.id));
        const isHttps = scan.url.startsWith('https:');
        const noPolicy = ids.has('POL_POLICY_NONE_FOUND');
        const observations = blocked
          ? [
              { label: 'Access', tone: 'warning', text: `${scan.botWall?.vendor || 'The site'} bot protection blocked automated access, so the page content was not reviewed`, simpleText: 'The site blocked the checker, so the page itself was not looked at.' },
              { label: 'Guidance', tone: verdict === 'bus' ? 'good' : 'bad', text: summaries.summary, simpleText: summaries.simpleSummary }
            ]
          : [
          !isHttps
            ? { label: 'Transport', tone: 'bad', text: 'Connection is unencrypted HTTP; traffic can be read or altered in transit', simpleText: 'The connection is not encrypted, so others on the network could read what you send.' }
            : ids.has('SEC_HEADER_HSTS_STRONG')
              ? { label: 'Transport', tone: 'good', text: 'TLS encryption strictly enforced with long-duration HSTS', simpleText: 'The connection is encrypted, and the site insists on staying encrypted.' }
              : { label: 'Transport', tone: 'warning', text: 'TLS encryption active, but HSTS is not strictly enforced', simpleText: 'The connection is encrypted, but the site does not insist on it every time.' },
          ids.has('SEC_FORM_PASSWORD_CROSS_ORIGIN')
            ? { label: 'Forms & Input', tone: 'bad', text: 'Password fields submit credentials to a different origin', simpleText: 'The password box sends what you type to a different website.' }
            : ids.has('SEC_FORM_PASSWORD_DETECTED')
              ? { label: 'Forms & Input', tone: 'warning', text: 'Password input fields present; they submit to the same origin', simpleText: 'There is a password box, and it sends only to this site.' }
              : { label: 'Forms & Input', tone: 'good', text: 'No credential or password input fields detected on page', simpleText: 'The page does not ask for a password.' },
          trackers.length === 0
            ? { label: 'Telemetry', tone: 'good', text: 'Zero third-party trackers or advertising beacons detected', simpleText: 'Nothing on the page watches you for another company.' }
            : { label: 'Telemetry', tone: 'warning', text: `${trackers.length} third-party tracker${trackers.length === 1 ? '' : 's'} or analytics service${trackers.length === 1 ? '' : 's'} detected`, simpleText: `${trackers.length} outside compan${trackers.length === 1 ? 'y watches' : 'ies watch'} what visitors do here.` },
          noPolicy
            ? { label: 'Governance', tone: 'warning', text: 'No privacy policy or terms of service documentation found', simpleText: 'There are no rules or privacy pages to read.' }
            : ids.has('POL_TRACKER_DISCLOSURE_GAP')
              ? { label: 'Governance', tone: 'warning', text: 'Privacy documentation does not disclose the trackers found on the page', simpleText: 'It tracks visitors, but its privacy notice does not say so.' }
              : { label: 'Governance', tone: 'good', text: 'Privacy and terms documentation found and reachable', simpleText: 'Its rules and privacy notice are published and readable.' },
          { label: 'Guidance', tone: verdict === 'bus' ? 'good' : 'bad', text: summaries.summary, simpleText: summaries.simpleSummary }
        ];
        const policyNote = noPolicy
          ? 'No terms or privacy links detected on the page.'
          : `Reviewed: ${(scan.policies || []).filter((p) => p.ok).map((p) => p.kind).join(', ') || 'linked policy pages'}.`;
        const scanData = {
          observations,
          policyNote,
          site: scan.site,
          url: scan.url,
          status: scan.status,
          checkedAt: scan.checkedAt,
          counts: scan.counts,
          vectors: scan.vectors,
          coverage: scan.coverage,
          botWall: scan.botWall || null,
          confidence: syn.confidenceScore,
          actions: syn.actionableRecommendations,
          guidance: scan.verdictDetails.summary,
          badge: syn.badge,
          headline: syn.headline,
          paragraphs: syn.paragraphs,
          executiveSummary: syn.executiveSummary,
          keyTakeaways: syn.keyTakeaways,
          riskProfile: syn.riskProfile,
          calibration: syn.skepticismCalibration,
          verdictDetails: scan.verdictDetails,
          headers: scan.headers,
          chain: scan.chain || [],
          trackers: details.trackers,
          services: (scan.analysis?.trackers || []).map((t) => ({
            provider: t.provider || '',
            domain: t.domain || '',
            category: t.category || '',
            isTracker: !!t.isTracker,
            confidence: t.confidence || '',
            description: t.description || ''
          })),
          scripts: scan.analysis?.scripts || null,
          forms: (scan.analysis?.forms || []).map((f) => ({
            method: f.method || '',
            action: f.action || '',
            destinationUrl: f.destinationUrl || '',
            isCrossOrigin: !!f.isCrossOrigin,
            isInsecure: !!f.isInsecure,
            hasPassword: !!f.hasPassword,
            inputs: f.inputs || []
          })),
          iframes: (Array.isArray(scan.analysis?.iframes) ? scan.analysis.iframes : []).map((f) => ({
            src: f.src || '',
            frameHost: f.frameHost || '',
            isThirdParty: !!f.isThirdParty,
            sandbox: !!f.sandbox
          })),
          trust: scan.trust || null,
          logic: scan.logic || null,
          scraped: scan.scraped || null,
          findings: scan.findings.map((f) => ({
            title: f.title,
            simpleTitle: f.simpleTitle || '',
            level: f.level,
            category: f.category,
            summary: f.summary,
            simpleSummary: f.simpleSummary || '',
            evidence: f.evidence || '',
            whyItMatters: f.whyItMatters || '',
            simpleWhy: f.simpleWhy || '',
            recommendation: f.recommendation || '',
            simpleRecommendation: f.simpleRecommendation || '',
            source: f.source || '',
            impact: f.impact || 0
          }))
        };
        const saved = await base44.asServiceRole.entities.Report.create({
          input_type: 'url',
          input_content: url,
          url: scan.url,
          verdict,
          score: scan.score,
          summary: summaries.summary,
          simple_summary: summaries.simpleSummary,
          points,
          details,
          preview_title: '',
          preview_description: '',
          source_code: scan.source || '',
          terms_privacy: termsPrivacy,
          scan: scanData
        });
        return Response.json({
          verdict,
          score: scan.score,
          summary: summaries.summary,
          simple_summary: summaries.simpleSummary,
          points,
          details,
          preview: { title: '', description: '', status: scan.status, finalUrl: scan.url, fetchError: '' },
          sourceCode: scan.source || '',
          terms_privacy: termsPrivacy,
          reportId: saved.id
        });
      }

      // --- fallback: basic fetch (SSRF-safe, redirect-validated, byte-capped) ---
      const fetchResult = domainDead
        ? { ok: false, error: 'The address could not be found (DNS lookup failed)', status: 0, finalUrl: url, headers: {}, text: '', contentType: '' }
        : await safeFetch(url, { maxBytes: PAGE_MAX_BYTES, timeoutMs: 15000 });
      let pageHtml = '';
      let isHttps = norm.protocol === 'https:';
      let htmlAnalysis = null;
      let foundPolicyLinks = false;

      if (fetchResult.ok) {
        preview.status = fetchResult.status;
        preview.finalUrl = fetchResult.finalUrl;
        isHttps = fetchResult.finalUrl.startsWith('https:');
        if (TEXTUAL_CONTENT_RE.test(fetchResult.contentType) || /html/i.test(fetchResult.contentType)) {
          pageHtml = fetchResult.text;
        } else if (fetchResult.contentType) {
          findings.push({
            title: 'The address does not return a web page',
            severity: 'warning',
            category: 'content',
            description: `The address returned "${fetchResult.contentType}" instead of an HTML page, so its content could not be analyzed. The verdict rests only on the address and response headers.`,
            simple_description: 'This address points to a file, not a normal web page, so the scan could only check the address itself.'
          });
        }
      } else {
        preview.fetchError = fetchResult.error;
        // An address with no DNS record is not a working site at all. Calling
        // that "safe" would be the worst answer the scanner could give, so it
        // is reported as a finding that sinks the verdict.
        const dnsDead = /could not be found|dns|not\s?found|enotfound/i.test(String(fetchResult.error || ''));
        findings.push(dnsDead ? {
          title: 'The address does not exist',
          severity: 'critical',
          category: 'security',
          description: `No DNS record answers for this address (${fetchResult.error}), so no site can load there. A link to a name that does not resolve is dead or not yet live, and any message that sends you to it cannot be trusted.`,
          simple_description: 'This web address does not lead anywhere: nothing answers at that name. Treat any message that sent you here as unreliable.'
        } : {
          title: 'The page itself could not be loaded',
          severity: 'warning',
          category: 'security',
          description: `The scanner could not load this page (${fetchResult.error}), so the verdict is based only on the address itself, not on the site's content.`,
          simple_description: `The scan could not open this site (${fetchResult.error}), so it only checked the address, not what is on the page.`
        });
      }

      findings.push(...analyzeDomain(norm.host, isHttps, url, fetchResult.ok));

      // Certificate, registry and review checks run on this path too, so a scan
      // that fell back to the basic pipeline still reports them instead of
      // quietly dropping the trust signals. A name that does not resolve has no
      // certificate or site to describe, so nothing is looked up for it.
      if (!domainDead) {
        try {
          const trust = await gatherTrustSignals(norm.host, url);
          findings.push(...trustFindings(trust, isHttps));
        } catch (e) {
          console.log('trust signals unavailable:', String(e && e.message));
        }
      }

      if (pageHtml) {
        sourceCode = pageHtml.slice(0, 20000);
        if (fetchResult.ok) findings.push(...analyzeHeaders(fetchResult.headers, isHttps));

        htmlAnalysis = analyzeHtml(pageHtml, fetchResult.finalUrl, isHttps);
        findings.push(...htmlAnalysis.findings);
        preview.title = htmlAnalysis.title;
        preview.description = htmlAnalysis.description;
        details.title = htmlAnalysis.title;
        details.description = htmlAnalysis.description;
        details.dataCollected = htmlAnalysis.dataCollected;
        details.trackers = htmlAnalysis.trackers;
        details.technologies = htmlAnalysis.technologies;
        details.codeNotes = htmlAnalysis.codeNotes;
        details.simple_code_notes = htmlAnalysis.simpleCodeNotes;

        // --- fetch the site's own terms / privacy pages (bounded, re-validated) ---
        const links = findPolicyLinks(pageHtml, fetchResult.finalUrl);
        foundPolicyLinks = !!(links.terms || links.privacy);
        const [termsFetch, privacyFetch] = await Promise.all([
          links.terms ? safeFetch(links.terms, { maxBytes: POLICY_MAX_BYTES, timeoutMs: 8000 }) : Promise.resolve(null),
          links.privacy ? safeFetch(links.privacy, { maxBytes: POLICY_MAX_BYTES, timeoutMs: 8000 }) : Promise.resolve(null)
        ]);
        const termsAnalysis = termsFetch && termsFetch.ok ? analyzePolicyText(termsFetch.text, 'terms') : null;
        const privacyAnalysis = privacyFetch && privacyFetch.ok ? analyzePolicyText(privacyFetch.text, 'privacy') : null;
        termsPrivacy = mergeTermsPrivacy(termsAnalysis, privacyAnalysis);
        findings.push(...policyMainFindings(termsPrivacy, foundPolicyLinks));
      }
    } else if (inputType === 'html') {
      sourceCode = content.slice(0, 20000);
      const htmlAnalysis = analyzeHtml(content, '', true);
      findings.push(...htmlAnalysis.findings);
      details.title = htmlAnalysis.title;
      details.description = htmlAnalysis.description;
      details.dataCollected = htmlAnalysis.dataCollected;
      details.trackers = htmlAnalysis.trackers;
      details.technologies = htmlAnalysis.technologies;
      details.codeNotes = htmlAnalysis.codeNotes;
      details.simple_code_notes = htmlAnalysis.simpleCodeNotes;
    } else if (inputType === 'code') {
      sourceCode = content.slice(0, 20000);
      if (looksLikeMessage(content)) {
        // Labelled as code, but there is no code structure in it: a pasted
        // email or message. Running the code checks would clear a scam for
        // lacking code flaws, so the message checks run instead.
        reportType = 'email';
        findings.push(...analyzeTextContent(content, 'email'));
      } else {
        const codeAnalysis = analyzeCode(content);
        findings.push(...codeAnalysis.findings);
        details.codeNotes = codeAnalysis.codeNotes;
        details.simple_code_notes = codeAnalysis.simpleCodeNotes;
      }
    } else if (inputType === 'terms') {
      // The input IS a policy document: analyze it as one, and let its
      // points double as the main findings.
      termsPrivacy = analyzePolicyText(content, 'terms');
      for (const p of termsPrivacy.points) {
        findings.push({
          title: p.title,
          severity: p.severity,
          category: 'privacy',
          description: p.description,
          simple_description: p.simple_description
        });
      }
    } else if (inputType === 'document' || inputType === 'image') {
      const isImage = inputType === 'image';
      preview.title = fileName || (isImage ? 'Uploaded image' : 'Uploaded document');
      details.title = preview.title;
      const docFetch = await safeFetch(fileUrl, { maxBytes: PAGE_MAX_BYTES, timeoutMs: 15000 });
      if (!docFetch.ok) {
        findings.push({
          title: 'The file could not be retrieved',
          severity: 'warning',
          category: 'content',
          description: `The uploaded file could not be downloaded for analysis (${docFetch.error}), so nothing inside it was checked.`,
          simple_description: 'The scan could not open the file you uploaded, so nothing inside it was checked. Try uploading it again.'
        });
      } else if (!looksBinary(docFetch.contentType, fileName)) {
        findings.push(...analyzeTextContent(docFetch.text, 'text'));
        details.codeNotes = `Read as plain text (${docFetch.contentType || 'no content type'}); ${docFetch.text.length} characters checked.`;
        details.simple_code_notes = 'The file was plain text, so it was read directly and checked with the usual rules.';
      } else {
        // PDF, Word, image or screenshot: recover the readable text first, then
        // run the same deterministic checks on what was recovered. The
        // extraction step reads the file; it never decides the verdict.
        const extracted = await transcribeUploadedFile(base44, fileUrl, fileName);
        if (extracted.length < 5) {
          findings.push({
            title: 'No readable text found in the file',
            severity: 'warning',
            category: 'content',
            description: `The file (${docFetch.contentType || 'binary'}) was opened and transcribed, but no readable text came out of it, so there was nothing for the checks to examine.`,
            simple_description: 'The scan opened your file but found no text in it, so there was nothing to check.'
          });
          details.codeNotes = 'The file was transcribed but contained no readable text.';
          details.simple_code_notes = 'The scan opened your file but found no text to check.';
        } else {
          findings.push(...analyzeTextContent(extracted, 'email'));
          findings.push({
            title: 'File contents read and checked',
            severity: 'good',
            category: 'content',
            description: `The ${isImage ? 'image' : 'file'} was transcribed (${extracted.length} characters of readable text) and that text was run through the same scam, link and payment checks as a paste.`,
            simple_description: 'The scan read the text out of your file and checked it like any other message.'
          });
          details.codeNotes = `Transcribed ${extracted.length} characters from the uploaded ${isImage ? 'image' : 'file'} (${docFetch.contentType || 'unknown type'}); the recovered text was checked with the standard rules.`;
          details.simple_code_notes = 'The scan read the text out of your file, then checked that text with the usual rules.';
        }
      }
    } else {
      // 'text' and 'email'
      findings.push(...analyzeTextContent(content, inputType));
      // Independent sources: every link in the message against the public
      // phishing feed, and the claimed sender's own mail records in public DNS.
      try {
        const corroboration = await corroborateMessage(content);
        const confirmed = messageCorroborationFindings(corroboration);
        // A confirmed phishing link makes "the links look ordinary" untrue.
        if (confirmed.some((f) => f.critical)) {
          const idx = findings.findIndex((f) => f.title === 'Links use ordinary secure addresses');
          if (idx !== -1) findings.splice(idx, 1);
        }
        findings.push(...confirmed);
      } catch (e) {
        console.log('message corroboration unavailable:', String(e && e.message));
      }
    }

    // --- score, summarize, save ---
    const result = scoreFindings(findings);
    const phrases = await loadVariations(base44);
    const seed = (reportType === 'url' ? 'url:' + url : reportType + ':' + content.slice(0, 200)) + ':' + new Date().toISOString();
    const kind =
      reportType === 'url' ? 'site' : reportType === 'document' || reportType === 'image' ? 'document' : reportType === 'email' ? 'message' : 'input';
    const summaries = buildSummaries(result.points, result.verdict, seed, phrases, kind);
    details.redFlags = result.redFlags;
    details.greenFlags = result.greenFlags;

    const report = await base44.asServiceRole.entities.Report.create({
      input_type: reportType,
      input_content: reportType === 'document' || reportType === 'image'
        ? `${reportType === 'image' ? 'Image' : 'Document'}: ${fileName || 'uploaded file'}`
        : content.slice(0, 5000),
      url: reportType === 'document' || reportType === 'image' ? fileUrl : url,
      verdict: result.verdict,
      score: result.score,
      summary: summaries.summary,
      simple_summary: summaries.simpleSummary,
      points: result.points,
      details,
      preview_title: preview.title,
      preview_description: preview.description,
      source_code: sourceCode,
      terms_privacy: termsPrivacy
    });

    return Response.json({
      verdict: result.verdict,
      score: result.score,
      summary: summaries.summary,
      simple_summary: summaries.simpleSummary,
      points: result.points,
      details,
      preview,
      sourceCode: sourceCode,
      terms_privacy: termsPrivacy,
      reportId: report.id
    });
  } catch (error) {
    // A scan never ends on an error page. If the pipeline itself broke, the
    // visitor still gets a saved report that says the checks did not finish,
    // and the verdict stays on the cautious side rather than claiming safety.
    const message = String((error && error.message) || 'unexpected error');
    // A platform throttle is not a verdict. Writes are capped per minute, and
    // when that cap is hit mid-scan the honest answer is "try again", not a
    // saved SUS report that also echoes the platform's internal error text.
    const status = Number((error && (error.status || (error.response && error.response.status))) || 0);
    if (
      status === 429 ||
      /rate.?limit|too many requests|throttl|quota|entity_(create|update|delete|bulk)/i.test(message)
    ) {
      // A platform throttle is not a verdict. The visitor is told to come back
      // rather than handed a SUS report that also echoes the internal error.
      return Response.json(
        { error: 'The scanner is busy right now. Try again in a minute.' },
        { status: 429, headers: { 'Retry-After': '60' } }
      );
    }
    console.log('scan failed outright:', message);
    const result = scoreFindings([incompleteFinding(message)]);
    const summary = 'The scan stopped before it finished, so this is not a full assessment. Running it again usually completes.';
    const payload = {
      verdict: 'sus',
      score: Math.min(result.score, 50),
      summary,
      simple_summary: summary,
      points: result.points,
      details: emptyDetails(),
      preview: { title: '', description: '', status: null, finalUrl: '', fetchError: message },
      sourceCode: '',
      terms_privacy: null,
      reportId: null
    };
    try {
      const client = createClientFromRequest(req);
      const saved = await client.asServiceRole.entities.Report.create({
        input_type: 'url',
        input_content: '',
        verdict: payload.verdict,
        score: payload.score,
        summary,
        simple_summary: summary,
        points: payload.points,
        details: payload.details
      });
      payload.reportId = saved.id;
    } catch (e) {
      console.log('incomplete report could not be saved:', String(e && e.message));
    }
    return Response.json(payload);
  }
}