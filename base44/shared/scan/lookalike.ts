// Lookalike address detection.
//
// Two tricks produce almost every impersonation domain, and neither changes a
// letter in a way the eye notices:
//   1. a digit or symbol standing in for a letter ("paypa1", "micros0ft")
//   2. a letter from another alphabet that renders the same ("pаypal" with a
//      Cyrillic а)
// Both fold back to the real brand here. Only those two are detected on
// purpose: guessing at plain typos would start flagging ordinary words that
// happen to sit one letter from a brand name.
//
// Fully deterministic: no network, no AI.

import { phishing } from "./knowledge/index.ts";
import { foldHomoglyphs } from "./normalize.ts";

const LEET = {
  "0": "o",
  "1": "l",
  "3": "e",
  "4": "a",
  "5": "s",
  "6": "g",
  "7": "t",
  "8": "b",
  "9": "g",
  "@": "a",
  $: "s",
  "!": "i",
  "|": "l"
};

const BASE = 36;
const TMIN = 1;
const TMAX = 26;
const SKEW = 38;
const DAMP = 700;
const INITIAL_BIAS = 72;
const INITIAL_N = 128;

function adapt(delta, numPoints, firstTime) {
  let d = firstTime ? Math.floor(delta / DAMP) : delta >> 1;
  d += Math.floor(d / numPoints);
  let k = 0;
  while (d > ((BASE - TMIN) * TMAX) >> 1) {
    d = Math.floor(d / (BASE - TMIN));
    k += BASE;
  }
  return k + Math.floor(((BASE - TMIN + 1) * d) / (d + SKEW));
}

function digitValue(ch) {
  const code = ch.charCodeAt(0);
  if (code >= 97 && code <= 122) return code - 97;
  if (code >= 65 && code <= 90) return code - 65;
  if (code >= 48 && code <= 57) return code - 48 + 26;
  return BASE;
}

// A browser reports an internationalized name in punycode ("xn--pypal-4ve").
// Decoding it is what makes the Cyrillic а visible again.
function decodePunycodeLabel(input) {
  const delimiter = input.lastIndexOf("-");
  const basic = delimiter > 0 ? input.slice(0, delimiter) : "";
  const rest = delimiter > 0 ? input.slice(delimiter + 1) : input;
  const output = basic.split("");
  let n = INITIAL_N;
  let i = 0;
  let bias = INITIAL_BIAS;
  let index = 0;
  while (index < rest.length) {
    const oldi = i;
    let weight = 1;
    for (let k = BASE; ; k += BASE) {
      if (index >= rest.length) return null;
      const digit = digitValue(rest[index]);
      index += 1;
      if (digit >= BASE) return null;
      i += digit * weight;
      const t = k <= bias ? TMIN : k >= bias + TMAX ? TMAX : k - bias;
      if (digit < t) break;
      weight *= BASE - t;
    }
    const length = output.length + 1;
    bias = adapt(i - oldi, length, oldi === 0);
    n += Math.floor(i / length);
    i %= length;
    output.splice(i, 0, String.fromCodePoint(n));
    i += 1;
  }
  return output.join("");
}

export function decodePunycodeHost(hostname) {
  return String(hostname || "")
    .toLowerCase()
    .split(".")
    .map((label) => {
      if (!label.startsWith("xn--")) return label;
      const decoded = decodePunycodeLabel(label.slice(4));
      return decoded || label;
    })
    .join(".");
}

function foldDigits(text, oneIsI) {
  if (!/[a-z]/i.test(text)) return text;
  return text.replace(/[0-9@$!|]/g, (c) => (c === "1" ? (oneIsI ? "i" : "l") : LEET[c] || c));
}

/**
 * Returns the brand this address imitates, or null.
 * `hostname` may be punycode or Unicode; both are handled.
 */
export function lookalikeBrand(hostname) {
  const host = decodePunycodeHost(String(hostname || "").replace(/^www\./i, ""));
  if (!host || !host.includes(".")) return null;
  const labels = host.split(".").slice(0, -1);
  const brands = (phishing && phishing.brands) || [];

  for (const label of labels) {
    // Hyphenated names are read part by part: "secure-paypa1" hides the brand
    // in its second half.
    const parts = label.split("-").filter(Boolean);
    for (const part of parts) {
      const folded = foldHomoglyphs(part);
      const disguised = folded !== part;
      const variants = [folded, foldDigits(folded, false), foldDigits(folded, true)];
      for (const candidate of variants) {
        if (candidate.length < 4) continue;
        for (const brand of brands) {
          if (!brand || brand.length < 4) continue;
          // The brand's own spelling is not a lookalike; only a disguise is.
          if (candidate !== brand || part === brand) continue;
          if (candidate === brand && (disguised || part !== brand)) {
            return { brand, disguised };
          }
        }
      }
    }
  }
  return null;
}