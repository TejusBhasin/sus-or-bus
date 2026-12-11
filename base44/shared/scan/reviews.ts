// Independent review sources, read as public web pages.
//
// Only sources that answer a plain page request are used: the review site's
// own profile page for the domain, with its published rating taken from the
// structured data the page carries. No review API, no key, no AI.
//
// Trustpilot refuses automated requests (HTTP 403), so it is not used and the
// report never claims to have read it.

const REVIEW_TIMEOUT_MS = 9000;
const MAX_CHARS = 600000;
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

/** Sitejabber publishes a profile per domain with an aggregate rating. */
async function probeSitejabber(hostname) {
  const url = `https://www.sitejabber.com/reviews/${hostname}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'text/html' },
    signal: AbortSignal.timeout(REVIEW_TIMEOUT_MS)
  });
  if (!res.ok) return { ok: false, source: 'Sitejabber', url, error: `HTTP ${res.status}` };
  const html = (await res.text()).slice(0, MAX_CHARS);
  const rating = /"ratingValue"\s*:\s*"?([0-9.]+)/.exec(html);
  const count = /"reviewCount"\s*:\s*"?([0-9]+)/.exec(html);
  if (!rating || !count) {
    return { ok: false, source: 'Sitejabber', url, error: 'no published rating for this domain' };
  }
  const value = Number(rating[1]);
  const total = Number(count[1]);
  if (!Number.isFinite(value) || !Number.isFinite(total) || total <= 0) {
    return { ok: false, source: 'Sitejabber', url, error: 'no published rating for this domain' };
  }
  return { ok: true, source: 'Sitejabber', url, rating: value, reviews: total };
}

/** Reads every review source that is reachable, and says which were not. */
export async function probeReviews(hostname) {
  const attempts = [await probeSitejabber(hostname).catch((e) => ({
    ok: false,
    source: 'Sitejabber',
    error: String((e && e.message) || e)
  }))];
  const found = attempts.filter((a) => a.ok);
  const missing = attempts.filter((a) => !a.ok);
  if (found.length === 0) {
    return {
      ok: false,
      sources: [],
      unavailable: missing.map((m) => ({ source: m.source, reason: m.error || 'not reachable' }))
    };
  }
  return { ok: true, sources: found, unavailable: missing.map((m) => ({ source: m.source, reason: m.error || 'not reachable' })) };
}