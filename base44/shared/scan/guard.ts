// The scanner's last line of defence.
//
// A visitor who pasted a link must always end up with a report. This guard
// wraps the whole pipeline: if any layer throws, or hands back something the
// report page cannot render, the scan is retried with the optional layers
// switched off, and finally reported as incomplete instead of failing.
//
// No AI is involved anywhere in this path.

import { runFullScan } from "./site.ts";

const VERDICTS = ["BUS", "MILDLY SUS", "SUS"];

// The shape the report page and analyzeContent depend on. Anything missing
// here would render an empty or broken report, which counts as a failure.
export function isUsableScan(scan) {
  return Boolean(
    scan &&
      typeof scan === "object" &&
      Array.isArray(scan.findings) &&
      typeof scan.score === "number" &&
      Number.isFinite(scan.score) &&
      VERDICTS.includes(scan.verdict) &&
      scan.aiSynthesis &&
      typeof scan.aiSynthesis === "object" &&
      scan.verdictDetails &&
      typeof scan.verdictDetails === "object"
  );
}

/**
 * Runs the full scan, and never throws. Returns a usable scan or null; a null
 * lets the caller fall back to the basic address-only pipeline.
 */
export async function safeRunFullScan(url, options = {}) {
  // The optional layers (policies, browser, popularity, trust) are the ones
  // that talk to other services, so they are what gets dropped on a retry.
  const lean = { ...options, skipPolicies: true, skipBrowser: true, skipPopularity: true };
  const barest = { ...lean, skipTrust: true };

  for (const attempt of [{ ...options }, lean, barest]) {
    try {
      const scan = await runFullScan(url, attempt);
      if (isUsableScan(scan)) return scan;
      console.log("scan returned an incomplete result, retrying with fewer layers");
    } catch (e) {
      const message = String(e && e.message);
      console.log("scan attempt failed:", message);
      // A timeout means the site is slow, not that a layer broke. Retrying
      // three times would only keep the visitor waiting, so hand it straight
      // to the basic pipeline.
      if (/timed out|timeout/i.test(message)) return null;
    }
  }
  return null;
}

/**
 * The one finding an incomplete scan carries. It never claims the site is
 * safe, and it never claims it is a scam: it says the check did not finish.
 */
export function incompleteFinding(message) {
  return {
    title: "The scan could not finish",
    severity: "warning",
    category: "content",
    description: `The checks stopped before they completed (${message}), so this is not a full assessment of the site. Scanning again usually completes.`,
    simple_description: `The scan stopped before it finished (${message}), so this result is not a full check. Try scanning again.`
  };
}