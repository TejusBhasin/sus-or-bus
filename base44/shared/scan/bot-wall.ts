// Layer B2: anti-bot interstitial detection.
// Large sites answer automated visitors with a challenge page instead of the
// real document. Scoring that challenge as if it were the site is wrong: it
// has no terms page, no trackers, no scripts and few security headers, so the
// site gets punished for a page it never served. This module recognises the
// wall so the pipeline can retry as a browser and, when the wall still holds,
// score only what really came back.

export const BROWSER_PROFILE = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept":
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "Upgrade-Insecure-Requests": "1",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Sec-Fetch-User": "?1"
};

// A wall on its own: these strings only appear on an interstitial.
const STRONG_MARKERS: Array<[RegExp, string]> = [
  [/cf-browser-verification|cf_chl_opt|__cf_chl_|challenge-platform/i, "Cloudflare"],
  [/<title>\s*Just a moment\.\.\.\s*<\/title>/i, "Cloudflare"],
  [/<title>\s*Attention Required!?\s*\|\s*Cloudflare\s*<\/title>/i, "Cloudflare"],
  [/Enable JavaScript and cookies to continue/i, "Cloudflare"],
  [/Checking your browser before accessing/i, "Cloudflare"],
  [/Reference #\d+\.[0-9a-f]{6,}/i, "Akamai"],
  [/Request unsuccessful\.\s*Incapsula/i, "Imperva"],
  [/captcha-delivery\.com|datadome/i, "DataDome"],
  [/px-captcha|_pxhd|perimeterx/i, "PerimeterX"],
  [/ddos-guard\.net|sgcaptcha/i, "DDoS-Guard"],
  [/<title>\s*Are you a robot\??\s*<\/title>/i, "Bot check"]
];

// Only a wall when the server also answered with a blocking status.
const WEAK_MARKERS: Array<[RegExp, string]> = [
  [/g-recaptcha|h-captcha|hcaptcha\.com|recaptcha\/api/i, "CAPTCHA"],
  [/<title>\s*Access Denied\s*<\/title>/i, "Access denied"],
  [/verify (?:that )?you are (?:a )?human/i, "Bot check"]
];

const BLOCK_STATUS = new Set([401, 403, 409, 429, 503]);

/**
 * @returns {{ blocked: boolean, vendor?: string, status?: number, reason?: string }}
 */
export function detectBotWall(status, html = "", headers = {}) {
  const body = String(html || "");
  const head = {};
  for (const [k, v] of Object.entries(headers || {})) head[String(k).toLowerCase()] = String(v);

  if ((head["cf-mitigated"] || "").toLowerCase() === "challenge") {
    return { blocked: true, vendor: "Cloudflare", status, reason: "Cloudflare challenge header" };
  }

  for (const [re, vendor] of STRONG_MARKERS) {
    if (re.test(body)) {
      return { blocked: true, vendor, status, reason: `${vendor} challenge page` };
    }
  }

  if (BLOCK_STATUS.has(status)) {
    for (const [re, vendor] of WEAK_MARKERS) {
      if (re.test(body)) {
        return { blocked: true, vendor, status, reason: `${vendor} page with HTTP ${status}` };
      }
    }
    // A blocking status with almost no content is a wall too, even unnamed.
    if (body.length < 2000) {
      return { blocked: true, vendor: "the site", status, reason: `empty HTTP ${status} response` };
    }
  }

  return { blocked: false };
}