// Stress harness for the scan engine.
//
// It runs the real pipeline over a slice of a public top-domains list (or an
// explicit list of addresses) and returns only aggregates and the failures, so
// a large sweep can be inspected without dumping thousands of records.
//
// It deliberately does not write reports: this is a diagnostic tool, and the
// same fetching is already available to the public through analyzeContent, so
// the exposure is unchanged. Trust, popularity and browser layers are skipped
// by default because they dominate runtime and are exercised separately.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { runFullScan } from '../../shared/scan/site.ts';
import { normalizeUrl } from '../../shared/scan/url.ts';
import { resolveAndValidate } from '../../shared/scan/dns.ts';
import { scrapePage } from '../../shared/scan/scrape.ts';
import { analyzeLogic } from '../../shared/scan/logic.ts';

const LIST_SOURCES = [
  'https://raw.githubusercontent.com/opendns/public-domain-lists/master/opendns-top-domains.txt'
];

const MAX_URLS = 300;
const MAX_DEADLINE_MS = 280_000;

let domainCache = { at: 0, list: [] };

async function loadDomains() {
  if (domainCache.list.length && Date.now() - domainCache.at < 6 * 60 * 60 * 1000) {
    return domainCache.list;
  }
  for (const source of LIST_SOURCES) {
    try {
      const res = await fetch(source, { signal: AbortSignal.timeout(15_000), headers: { Accept: 'text/plain' } });
      if (!res.ok) continue;
      const body = await res.text();
      const list = body
        .split(/\s+/)
        .map((line) => line.trim().toLowerCase())
        .filter((line) => /^[a-z0-9][a-z0-9.-]{1,251}\.[a-z]{2,}$/.test(line));
      if (list.length > 1000) {
        domainCache = { at: Date.now(), list };
        return list;
      }
    } catch (error) {
      console.log('stress: list source failed', source, String(error && error.message));
    }
  }
  return [];
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

async function scanOne(target, options) {
  const started = Date.now();
  let scan;
  let usedHttp = false;
  try {
    scan = await runFullScan(target, options);
  } catch (error) {
    // A great many domains only answer on plain HTTP. Retrying there measures
    // the engine instead of measuring how many sites bought a certificate.
    const plain = target.replace(/^https:\/\//, 'http://');
    if (plain === target) throw error;
    usedHttp = true;
    scan = await runFullScan(plain, options);
  }
  return {
    ms: Date.now() - started,
    usedHttp,
    verdict: scan.verdict,
    score: scan.score,
    findings: (scan.findings || []).length,
    badFindings: (scan.findings || []).filter((f) => f.level === 'bad').map((f) => f.title).slice(0, 4),
    warnCount: (scan.findings || []).filter((f) => f.level === 'warning').length,
    textLength: (scan.scraped && scan.scraped.text || '').length,
    hasTitle: !!(scan.scraped && scan.scraped.title),
    logicScore: scan.logic ? scan.logic.score : null,
    logicFailed: scan.logic ? (scan.logic.checks || []).filter((c) => c.status === 'fail').map((c) => c.id) : []
  };
}

const FUZZ = [
  '',
  '   ',
  '\n\n\t',
  'not a url at all',
  'http://',
  'https://',
  'https://.',
  'https://..',
  'https://localhost',
  'http://127.0.0.1:8080/admin',
  'http://[::1]/',
  'http://169.254.169.254/latest/meta-data/',
  'file:///etc/passwd',
  'javascript:alert(1)',
  'data:text/html,<h1>hi</h1>',
  'mailto:someone@example.com',
  'https://user:pass@example.com/',
  'https://example.com:99999/',
  'https://xn--80akhbyknj4f.xn--p1ai/',
  'https://пример.рф/путь?q=значение',
  'https://example.com/' + 'a'.repeat(2000),
  'https://' + 'a'.repeat(300) + '.com',
  'https://example.com/?x=' + encodeURIComponent('"<script>alert(1)</script>'),
  'HTTPS://EXAMPLE.COM/PATH',
  'https://example.com./',
  'https://exa mple.com',
  'https://example.com/#fragment',
  'https://192.168.1.1/',
  'https://10.0.0.1/',
  'https://0.0.0.0/'
];

const JUNK_HTML = [
  '',
  '<html',
  '<html><head><title>',
  '<!doctype html><title>x</title><script>var a = "</title>";</script>',
  '<div>&amp; &#x1F600; &#999999999;</div>',
  '<svg><style><h1>hidden</h1></style></svg><p>visible</p>',
  '<noscript>enable js</noscript><h1>Main</h1><p>Body text</p>',
  '<a href="javascript:void(0)">x</a><a href="#top">y</a><a href="//other.test/z">z</a>',
  '<form><input type="password" name="pw"><input name="card_number"></form>',
  '<meta name="description" content="quoted &quot;text&quot;">',
  '\u0000\u0001\u0002<p>null bytes</p>',
  '<p>' + 'word '.repeat(5000) + '</p>'
];

async function runFuzz() {
  const failures = [];
  let cases = 0;

  // The validator is supposed to reject junk; only an unexpected crash counts.
  const EXPECTED = /(not allowed|not permitted|unsupported protocol|malformed|no website address|invalid or missing|empty label|maximum allowable|prohibited|restricted)/i;

  const attempt = (label, fn, expectedToReject = false) => {
    cases += 1;
    try {
      fn();
      if (expectedToReject) failures.push({ case: label, error: 'expected a rejection but the input was accepted' });
    } catch (error) {
      const message = String(error && error.message || error);
      if (!expectedToReject && !EXPECTED.test(message)) failures.push({ case: label, error: message });
    }
  };

  for (const input of FUZZ) {
    attempt('normalize:' + input.slice(0, 40), () => normalizeUrl(input));
    attempt('logic:' + input.slice(0, 40), () => analyzeLogic({ text: input, host: input, url: input }));
  }
  for (const html of JUNK_HTML) {
    attempt('scrape:' + html.slice(0, 40), () => {
      const page = scrapePage(html, 'https://example.com/');
      if (typeof page.text !== 'string') throw new Error('text is not a string');
      if (typeof page.wordCount !== 'number') throw new Error('wordCount is not a number');
    });
    attempt('logic-html:' + html.slice(0, 40), () => {
      const page = scrapePage(html, 'https://example.com/');
      analyzeLogic({ text: page.text, host: 'example.com', links: page.links, forms: [] });
    });
  }

  // Internal and metadata addresses must never be reachable through a scan.
  for (const host of ['localhost', '127.0.0.1', '169.254.169.254', '10.0.0.1', '192.168.1.1', '0.0.0.0', '::1']) {
    cases += 1;
    try {
      await resolveAndValidate(host);
      failures.push({ case: 'ssrf:' + host, error: 'internal address was not blocked' });
    } catch (error) {
      const code = error && error.code;
      if (!['PROHIBITED_HOSTNAME', 'SSRF_BLOCKED', 'DNS_LOOKUP_FAILED', 'DNS_NO_RECORDS'].includes(code)) {
        failures.push({ case: 'ssrf:' + host, error: String(error && error.message || error) });
      }
    }
  }

  return { cases, failures, failed: failures.length };
}

export default async function (req) {
  try {
    const body = await req.json().catch(() => ({}));
    // Owner-only. The platform's own role decides: the platform issues it, an
    // app user cannot set their own, and a signed-up visitor never has it. So a
    // session of any other role, an extension token, a yeskey and an anonymous
    // caller are all refused here, whatever the scan gate would have allowed.
    const user = await createClientFromRequest(req).auth.me().catch(() => null);
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Owner access only' }, { status: 403 });
    }
    const mode = body.mode === 'random' ? 'random' : 'urls';

    if (mode === 'random') {
      return Response.json({ mode, ...(await runFuzz()) });
    }

    const deadline = Date.now() + Math.min(Number(body.budgetMs) || MAX_DEADLINE_MS, MAX_DEADLINE_MS);
    const concurrency = Math.max(1, Math.min(Number(body.concurrency) || 6, 6));
    const requested = Math.max(1, Math.min(Number(body.count) || 60, MAX_URLS));

    let targets = [];
    let total = 0;
    if (Array.isArray(body.urls) && body.urls.length) {
      targets = body.urls.slice(0, Math.min(body.urls.length, 60)).map((u) => String(u));
      total = targets.length;
    } else {
      const domains = await loadDomains();
      if (!domains.length) return Response.json({ error: 'the domain list could not be loaded' }, { status: 503 });
      total = domains.length;
      const offset = Math.max(0, Number(body.offset) || 0);
      // A stride samples the whole list instead of clustering at the top, which
      // is mostly ad and analytics hosts with no page of their own.
      const stride = Math.max(1, Number(body.stride) || 1);
      const skip = Math.max(0, Number(body.skip) || 0);
      let matched = 0;
      for (let i = offset; i < domains.length && targets.length < requested; i += stride) {
        matched += 1;
        if (matched <= skip) continue;
        targets.push(`https://${domains[i]}`);
      }
    }

    const scanOptions = {
      skipTrust: true,
      skipPopularity: body.popularity !== true,
      skipBrowser: true,
      skipPolicies: body.policies !== true,
      timeoutMs: Math.max(3000, Math.min(Number(body.timeoutMs) || 7000, 15000))
    };

    const started = Date.now();
    const durations = [];
    const verdicts = { bus: 0, sus: 0, other: 0 };
    const errorCodes = {};
    const errorSamples = [];
    const slowest = [];
    const logicFails = {};
    let completed = 0;
    let emptyText = 0;
    let noTitle = 0;
    let words = 0;
    let logicSum = 0;
    let logicCount = 0;
    let httpRetries = 0;
    const rows = [];

    for (let i = 0; i < targets.length; i += concurrency) {
      if (Date.now() > deadline) break;
      const batch = targets.slice(i, i + concurrency);
      const settled = await Promise.allSettled(batch.map((t) => scanOne(t, scanOptions)));
      settled.forEach((result, idx) => {
        completed += 1;
        if (result.status === 'fulfilled') {
          const value = result.value;
          durations.push(value.ms);
          if (value.verdict === 'BUS') verdicts.bus += 1;
          else if (value.verdict === 'SUS' || value.verdict === 'MILDLY SUS') verdicts.sus += 1;
          else verdicts.other += 1;
          if (value.usedHttp) httpRetries += 1;
          if (!value.textLength) emptyText += 1;
          if (!value.hasTitle) noTitle += 1;
          words += value.textLength;
          if (typeof value.logicScore === 'number') {
            logicSum += value.logicScore;
            logicCount += 1;
          }
          for (const id of value.logicFailed) logicFails[id] = (logicFails[id] || 0) + 1;
          slowest.push({ url: batch[idx], ms: value.ms, verdict: value.verdict });
          rows.push({ url: batch[idx], verdict: value.verdict, score: value.score, logic: value.logicScore, words: value.textLength, bad: value.badFindings, warn: value.warnCount });
        } else {
          const error = result.reason || {};
          const code = error.code || error.name || 'UNKNOWN';
          errorCodes[code] = (errorCodes[code] || 0) + 1;
          if (errorSamples.length < 12) {
            errorSamples.push({ url: batch[idx], code, message: String(error.message || error).slice(0, 160) });
          }
        }
      });
    }

    slowest.sort((a, b) => b.ms - a.ms);
    const avgMs = durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 0;

    return Response.json({
      ...(body.rows ? { rows: body.rows === 'sus' ? rows.filter((r) => r.verdict !== 'BUS') : rows } : {}),
      mode,
      total,
      requested,
      completed,
      nextOffset: (Number(body.offset) || 0) + completed,
      tookMs: Date.now() - started,
      verdicts,
      avgMs,
      p95Ms: percentile(durations, 95),
      httpRetries,
      slowest: slowest.slice(0, 5),
      errors: {
        count: Object.values(errorCodes).reduce((a, b) => a + b, 0),
        byCode: errorCodes,
        samples: errorSamples
      },
      scrape: {
        emptyText,
        noTitle,
        avgTextChars: completed ? Math.round(words / completed) : 0
      },
      logic: {
        avgScore: logicCount ? Math.round(logicSum / logicCount) : null,
        failedChecks: logicFails
      }
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}