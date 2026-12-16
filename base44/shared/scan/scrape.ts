// Page scraping: recover the readable text and the identity of a fetched page.
//
// The scan engine only needs a lowercased blob of words, but the report also
// shows the person what was actually read, so this keeps the original wording,
// decodes entities and preserves paragraph breaks.

const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  ldquo: "“",
  rdquo: "”",
  copy: "©",
  reg: "®",
  trade: "™",
  euro: "€",
  pound: "£",
  deg: "°",
  middot: "·",
  bull: "•"
};

export function decodeEntities(input) {
  if (!input) return "";
  return String(input)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
    })
    .replace(/&([a-z][a-z0-9]{1,10});/gi, (match, name) => {
      const hit = NAMED_ENTITIES[name.toLowerCase()];
      return hit === undefined ? match : hit;
    });
}

function metaContent(html, key) {
  const patterns = [
    new RegExp(`<meta[^>]+(?:name|property)=["']${key}["'][^>]*content=["']([^"']*)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:name|property)=["']${key}["']`, "i")
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m && m[1]) return decodeEntities(m[1]).trim();
  }
  return "";
}

function absoluteLinks(html, baseUrl) {
  const out = [];
  const re = /<a\b[^>]*href=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html)) !== null && out.length < 500) {
    const href = m[1].trim();
    if (!href || href.startsWith("#") || href.startsWith("javascript:") || href.startsWith("mailto:")) continue;
    try {
      out.push(new URL(href, baseUrl).href);
    } catch {
      // A malformed link is not worth failing a scan over.
    }
  }
  return out;
}

/**
 * Turns fetched HTML into the readable text, title, headings and links a
 * person can review, with scripts, styles and hidden blocks removed.
 */
export function scrapePage(html, url = "") {
  const raw = String(html || "");

  const titleTag = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleTag ? decodeEntities(titleTag[1].replace(/\s+/g, " ")).trim() : "";
  const description = metaContent(raw, "description") || metaContent(raw, "og:description");

  const stripped = raw
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|object|canvas)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(head|nav|footer|form)\b[\s\S]*?<\/\1>/gi, " ");

  const withBreaks = stripped
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6]|section|article|header|blockquote|table|dd|dt)>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  const text = decodeEntities(withBreaks)
    .replace(/\r/g, "")
    .replace(/[ \t\f\v\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const headings = [];
  const headingRe = /<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi;
  let h;
  while ((h = headingRe.exec(raw)) !== null && headings.length < 10) {
    const clean = decodeEntities(h[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")).trim();
    if (clean) headings.push(clean);
  }

  return {
    title,
    description,
    text,
    headings,
    links: url ? absoluteLinks(raw, url) : [],
    wordCount: text ? text.split(/\s+/).filter(Boolean).length : 0,
    htmlBytes: raw.length
  };
}

export function truncateText(text, limit) {
  const value = String(text || "");
  if (value.length <= limit) return value;
  return value.slice(0, limit).trimEnd() + " …";
}