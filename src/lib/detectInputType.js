// Decides which analysis mode a pasted block belongs to.
//
// A single regex is not enough: prose that happens to contain "import"
// ("Important:") or "let" ("complete") used to be read as source code, so a
// scam email was cleared by the code checks. This scores the real structure of
// the block instead, and message headers always win over loose word matches.

const CODE_SIGNALS = [
  [/^\s*import\s[^\n]*\bfrom\s*['"]/m, 4],
  [/^\s*from\s+[\w.]+\s+import\s/m, 4],
  [/\bfunction\s*\w*\s*\([^)]*\)\s*\{/, 4],
  [/\b(?:const|let|var)\s+\w+\s*=/, 3],
  [/=>/, 2],
  [/\b(?:def|class)\s+\w+\s*[:(]/, 3],
  [/^\s*(?:public|private|protected)\s+\w+[\w<>\[\]]*\s+\w+\s*\(/m, 3],
  [/<\?php|#include\s*<|^\s*package\s+\w+;/m, 4],
  [/\b(?:console\.log|printf|System\.out)\s*\(/, 2],
  [/\bSELECT\b[\s\S]{0,60}\bFROM\b/i, 3],
  [/;\s*$/m, 2],
  [/[{}]/, 1],
  [/\breturn\b/, 1],
  [/\/\/|\/\*|^\s*#\s/m, 1]
];

const EMAIL_SIGNALS = [
  [/^\s*(?:from|to|cc|bcc|subject|date|reply-to|return-path|sent)\s*:/gim, 3],
  [/-{2,}\s*original message\s*-{2,}/i, 4],
  [/\bunsubscribe\b/i, 2],
  [/\bwrote:\s*$/im, 2],
  [/\b(?:dear|hello|hi)\b[^.\n]{0,40},/i, 1],
  [/\b(?:regards|sincerely|best wishes|thanks|thank you)\b[,.]?\s*$/im, 1]
];

const POLICY_RE = /(terms of (?:service|use)|terms (?:and|&) conditions|privacy policy|cookie policy)/i;
const HTML_TAG_RE = /<\/?(?:html|head|body|div|script|style|p|a|span|table|section|main|form|iframe)\b[^>]*>/gi;

function score(text, signals) {
  let total = 0;
  for (const [re, weight] of signals) {
    if (!re.global) {
      if (re.test(text)) total += weight;
      continue;
    }
    const hits = text.match(re);
    if (hits) total += weight * hits.length;
  }
  return total;
}

export function detectInputType(raw) {
  const text = String(raw || '').trim();
  if (!text) return 'text';

  // A bare address is always a site check. The scheme alone counts too, so
  // typing "https://" does not get reclassified as text halfway through.
  if (/^https?:(\/\/?)?[^\s]*$/i.test(text)) return 'url';
  if (!/\s/.test(text) && /^(?:www\.)?[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(text)) return 'url';

  const codeScore = score(text, CODE_SIGNALS);
  const emailScore = score(text, EMAIL_SIGNALS);
  const tagCount = (text.match(HTML_TAG_RE) || []).length;

  if (tagCount >= 2 && codeScore < 6) return 'html';
  if (emailScore >= 4 && emailScore >= codeScore) return 'email';
  if (codeScore >= 4) return 'code';
  if (POLICY_RE.test(text) && text.length > 400) return 'terms';
  if (emailScore >= 2) return 'email';
  return 'text';
}

export default detectInputType;