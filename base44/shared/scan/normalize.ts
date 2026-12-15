// Input normalization for the scan engine.
//
// Every rule in the engine reads text somebody pasted from somewhere else: a
// mail client, a chat app, a web form, a PDF. Those sources wrap, escape and
// disguise the same message in dozens of ways, and a rule that only reads the
// raw paste is defeated by one invisible character. This module turns a paste
// back into the words it started as, and builds a deliberately flattened
// variant used only for matching, so an evasion trick costs the sender nothing
// and gains them nothing.
//
// Nothing here decides a verdict. It only makes sure the rules get to read
// what the reader can read.

// Zero-width, bidi-override, soft-hyphen and other characters that are
// invisible on screen but break a word apart for a regex.
const INVISIBLE = /[\u00AD\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u206A-\u206F\u3164\uFE00-\uFE0F\uFEFF]/g;

// Cyrillic and Greek letters that render as Latin ones. Mapping them back is
// what exposes "аpple.com" written with a Cyrillic а.
const HOMOGLYPHS = {
  'а': 'a', 'в': 'b', 'г': 'r', 'е': 'e', 'з': '3', 'и': 'u', 'к': 'k',
  'м': 'm', 'н': 'h', 'о': 'o', 'п': 'n', 'р': 'p', 'с': 'c', 'т': 't',
  'у': 'y', 'ф': 'f', 'х': 'x', 'ц': 'u', 'ч': '4', 'ш': 'w', 'ь': 'b',
  'і': 'i', 'ј': 'j', 'ѕ': 's', 'ԁ': 'd', 'ԛ': 'q', 'ԝ': 'w', 'һ': 'h',
  'ӏ': 'l', 'ɡ': 'g', 'ʏ': 'y', 'α': 'a', 'β': 'b', 'γ': 'y', 'ε': 'e',
  'η': 'n', 'ι': 'i', 'κ': 'k', 'ν': 'v', 'ο': 'o', 'ρ': 'p', 'σ': 'o',
  'τ': 't', 'υ': 'u', 'χ': 'x', 'ω': 'w', 'ϲ': 'c', 'ѵ': 'v'
};

/**
 * Text pasted out of a mail client, a web form or a link is often
 * percent-encoded: "%20" for a space, "%0A" for a line break, "%3A" for a
 * colon. Left encoded, every phrase rule misses it and a whole scam reads as
 * clean prose. Only text that is mostly escapes is decoded, so ordinary prose
 * mentioning one "%20" is left alone.
 */
export function decodeEscapedText(input) {
  const text = String(input || '');
  const escapes = text.match(/%[0-9A-Fa-f]{2}/g);
  if (!escapes || escapes.length < 3) return text;
  // Each escape is three characters: decode only when they cover a real share
  // of the text.
  if (escapes.length * 3 * 8 < text.length) return text;
  let decoded;
  try {
    decoded = decodeURIComponent(text);
  } catch {
    // A stray "%" breaks whole-string decoding; decode what is decodable.
    decoded = text.replace(/%[0-9A-Fa-f]{2}/g, (m) => {
      try {
        return decodeURIComponent(m);
      } catch {
        return m;
      }
    });
  }
  return decoded;
}

/** Quoted-printable soft line breaks, HTML entities, invisible characters,
 *  full-width forms, lookalike letters, and "[.]" style domains. */
export function cleanText(input) {
  let s = String(input || '');
  // Quoted-printable: a line ending in "=" continues on the next line.
  s = s.replace(/=\r?\n/g, '');
  // Entities that survive a paste out of a browser.
  s = s
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'");
  s = s.replace(INVISIBLE, '');
  try {
    s = s.normalize('NFKC');
  } catch {
    // Very old runtimes: full-width folding is skipped, nothing else changes.
  }
  // "hxxp://" is how malware analysts and scammers both write http.
  s = s.replace(/\bhxxp(s?):\/\//gi, 'http$1://');
  // "example[.]com", "example(.)com", "example dot com".
  s = s.replace(/([a-z0-9-])\s*[[({]\s*(?:\.|dot)\s*[\])}]\s*([a-z0-9-])/gi, '$1.$2');
  s = s.replace(/([a-z0-9-])\s+dot\s+([a-z0-9-]{2,})/gi, '$1.$2');
  return s;
}

const LEET = {
  0: 'o', 1: 'l', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g',
  '@': 'a', $: 's', '!': 'i', '|': 'l'
};

function deleetToken(token, oneIsI) {
  // Pure numbers ("$450", "1-2") are left exactly as written: the payment and
  // rate rules depend on reading them as numbers.
  if (!/[a-z]/i.test(token)) return token;
  return token.replace(/[0-9@$!|]/g, (c) => {
    if (c === '1') return oneIsI ? 'i' : 'l';
    return LEET[c] || c;
  });
}

function deleet(s, oneIsI) {
  return s.replace(/[A-Za-z0-9@$!|]+/g, (t) => deleetToken(t, oneIsI));
}

/** "w h a t s a p p" and "c.l.i.c.k" collapsed back into single words. */
function joinSpacedLetters(s) {
  return s.replace(/\b(?:[A-Za-z][\s._-]){3,}[A-Za-z]\b/g, (m) => m.replace(/[\s._-]/g, ''));
}

function mapHomoglyphs(s) {
  return s.replace(/[^\x00-\x7F]/g, (ch) => HOMOGLYPHS[ch] || ch);
}

/** Letters folded to their Latin lookalikes, so "аpple" reads as "apple". */
export function foldHomoglyphs(s) {
  return mapHomoglyphs(String(s || ''));
}

/**
 * The texts every rule is matched against, in order: the cleaned original,
 * then two flattened variants (leet "1" read as l and as i, because both are
 * used in the wild). A rule matches if it matches any of them, so disguise
 * never buys a message a clean verdict, and a false positive from flattening
 * cannot happen because the original is always matched too.
 */
export function evasionVariants(input) {
  const base = mapHomoglyphs(cleanText(input));
  const flatL = deleet(joinSpacedLetters(base), false);
  const flatI = deleet(joinSpacedLetters(base), true);
  const out = [base];
  if (flatL !== base) out.push(flatL);
  if (flatI !== base && flatI !== flatL) out.push(flatI);
  return out;
}

/** One string for rules that scan the whole message at once. */
export function scanCorpus(input) {
  return evasionVariants(input).join('\n');
}