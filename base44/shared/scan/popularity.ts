// Independent popularity corroboration, from the Tranco research list.
//
// Tranco (tranco-list.eu) is free, needs no API key, and is rebuilt daily by
// combining independent popularity sources (Cisco Umbrella, Majestic and the
// Chrome UX Report). A rank there is evidence of a real, long-established,
// widely used service, which is exactly the context a static scan cannot see:
// Amazon can be missing a CSP header without being a scam, while a three week
// old lookalike cannot.
//
// One request per domain per six hours, cached per worker. A failed or
// rate-limited lookup adds nothing, so no scan depends on it.

import { registrableDomain } from "./registry.ts";

const TTL_MS = 6 * 60 * 60 * 1000;
const cache = new Map();

export async function lookupPopularity(hostname) {
  const domain = registrableDomain(hostname);
  if (!domain || !domain.includes(".")) return { status: "skipped" };

  const hit = cache.get(domain);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;

  let value;
  try {
    const res = await fetch(
      `https://tranco-list.eu/api/ranks/domain/${encodeURIComponent(domain)}`,
      { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(6000) }
    );
    if (res.ok) {
      const body = await res.json();
      const latest = Array.isArray(body?.ranks) ? body.ranks[0] : null;
      const rank = Number(latest?.rank);
      value = rank > 0
        ? { status: "ranked", domain, rank, asOf: latest?.date || "", list: "Tranco" }
        : { status: "not ranked", domain };
      cache.set(domain, { at: Date.now(), value });
      console.log("popularity:", domain, value.status, value.rank || "");
    } else {
      // Not cached: a rate-limited lookup should be retried by the next scan.
      value = { status: "unavailable", domain };
      console.log("popularity:", domain, "HTTP", res.status);
    }
  } catch (error) {
    value = { status: "unavailable", domain };
    console.log("popularity failed:", domain, String(error && error.message));
  }
  return value;
}

// The score floor a ranking earns: tiered, bounded, and only for domains that
// are genuinely well known. Anything outside the top 100,000 earns nothing.
export function reputationFloor(pop) {
  if (!pop || pop.status !== "ranked") return 0;
  if (pop.rank <= 1000) return 88;
  if (pop.rank <= 10000) return 82;
  if (pop.rank <= 100000) return 76;
  return 0;
}

export function popularityFindings(pop) {
  if (!pop || pop.status !== "ranked" || pop.rank > 100000) return [];
  return [
    {
      id: "CORR_POPULARITY_RANKED",
      category: "reputation",
      subcategory: "popularity",
      title: "Widely Used Site",
      simpleTitle: "One of the most visited sites online",
      summary: `Independent ranking data places ${pop.domain} at number ${pop.rank} of the most visited domains on the web (${pop.list}, ${pop.asOf}).`,
      simpleSummary:
        "Ranking data from an independent list shows this is one of the most visited sites online, which a scam cannot fake.",
      evidence: `${pop.list} rank ${pop.rank} for ${pop.domain} as of ${pop.asOf}.`,
      whyItMatters:
        "A domain near the top of an independent popularity ranking is a long-standing, widely used service. Missing hardening on such a site is a configuration gap, not evidence of fraud.",
      simpleWhy: "Millions of people use this site, so it is very unlikely to be a scam.",
      recommendation:
        "Still check the address in the browser bar, because lookalikes copy popular names.",
      simpleRecommendation: "Check the address matches the real site, then use it normally.",
      severity: "informational",
      confidence: "high",
      source: "Tranco list",
      status: "detected",
      level: "good",
      simple: "Millions of people use this site, so it is very unlikely to be a scam.",
      nerd: `${pop.list} rank ${pop.rank} (${pop.asOf}). Popularity is independent of the page's own claims.`
    }
  ];
}