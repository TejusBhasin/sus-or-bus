// Deterministic wording engine for scan summaries. No AI, no network calls:
// a large tagged phrase pool plus a scoring pass that picks the phrase which
// fits THIS scan best (which signals fired, how serious they are, what kind of
// input it was), with a stable hash as the tie-break so the same scan always
// reads the same and different scans read differently.

export type Phrase = {
  t: string;
  tags?: string[];
  i?: number; // intensity the phrase fits: 1 clean, 2 cautionary, 3 serious
  kinds?: string[];
};

const SEC: string[] = ["security"];
const HDR = ["security", "headers"];
const TRN = ["security", "transport"];
const FRM = ["security", "forms"];
const CDE = ["security", "code"];
const REP = ["reputation"];
const CNT = ["content"];
const POL = ["policy", "privacy"];
const TRK = ["privacy", "trackers"];

const PAGE_ONLY = new Set(["headers", "transport", "trackers", "code", "policy"]);

export const BUILT_IN: Record<string, Phrase[]> = {
  bus_lead: [
    { t: "Automated evidence scan of this {kind} returned a BUS verdict with {good} positive and {warn} cautionary signals.", tags: SEC },
    { t: "The rule engine found no high-severity indicators on this {kind}; the calibrated trust index sits above the safe threshold.", tags: SEC },
    { t: "Heuristic inspection of this {kind} is dominated by clean observations, with {bad} high-severity flags and {warn} cautions." },
    { t: "Deterministic checks on this {kind} produced a predominantly positive evidence set." },
    { t: "This {kind} passed the majority of the automated trust checks." },
    { t: "Signal balance for this {kind} leans safe: {good} positive observations against {warn} cautions." },
    { t: "The evidence ledger for this {kind} shows no decisive red flags." },
    { t: "Scan output for this {kind} is consistent with ordinary, low-risk web infrastructure.", tags: [...TRN, ...HDR] },
    { t: "Most risk vectors for this {kind} scored clean, and nothing in the page behaviour contradicts that." },
    { t: "Rule evaluation on this {kind} returned no disqualifying evidence." },
    { t: "Every check that could run on this {kind} came back inside normal bounds.", kinds: ["site"] },
    { t: "The heuristic pipeline rated this {kind} as low exposure after weighing all recorded signals." }
  ],
  sus_lead: [
    { t: "Automated evidence scan of this {kind} returned a SUS verdict with {bad} high-severity and {warn} cautionary signals.", tags: SEC },
    { t: "The rule engine flagged this {kind} on {bad} high-severity indicators.", tags: SEC },
    { t: "Heuristic inspection of this {kind} surfaced behaviour consistent with deceptive pages.", tags: [...CNT, ...FRM] },
    { t: "Deterministic checks on this {kind} produced a predominantly negative evidence set." },
    { t: "This {kind} failed several of the automated trust checks." },
    { t: "Signal balance for this {kind} leans unsafe: {bad} high-severity findings against {good} positives." },
    { t: "The evidence ledger for this {kind} contains decisive red flags." },
    { t: "Scan output for this {kind} matches patterns recorded on low-trust sites." },
    { t: "Multiple risk vectors for this {kind} scored badly, and the page behaviour agrees." },
    { t: "Rule evaluation on this {kind} produced evidence a visitor should act on." },
    { t: "The heuristic pipeline rated this {kind} as high exposure once the findings were weighed." },
    { t: "Nothing in this {kind} earned the benefit of the doubt." },
    { t: "The wording and structure of this {kind} match a documented fraud pattern.", tags: ["email", ...CNT] }
  ],
  good_note: [
    { t: "Positive signals include {good} clean observations across transport, content and governance." },
    { t: "Transport encryption and header hygiene both checked out.", tags: [...TRN, ...HDR] },
    { t: "No injected code, obfuscated payloads or deceptive forms were observed.", tags: [...CDE, ...FRM] },
    { t: "The page's own code stayed inside ordinary patterns.", tags: CDE },
    { t: "Transport and header configuration met the baseline the engine expects.", tags: [...TRN, ...HDR] },
    { t: "No brand impersonation or manufactured urgency appeared in the address or the copy.", tags: [...REP, ...CNT] },
    { t: "{good} checks came back clean, including the ones that matter most for stolen logins.", tags: FRM },
    { t: "The address itself followed ordinary naming conventions.", tags: REP },
    { t: "Nothing in the retrieved markup suggested a cloned or injected page.", tags: [...CDE, ...CNT] },
    { t: "Tracking exposure stayed limited and, where present, disclosed.", tags: TRK },
    { t: "Sign-in surfaces, where they exist, pointed at the same origin.", tags: FRM },
    { t: "No credential lure, payment demand or lookalike link appeared in this {kind}.", tags: ["email"] }
  ],
  caution_note: [
    { t: "{warn} cautionary signals were recorded, none of them decisive on their own." },
    { t: "Header hardening is incomplete, which is common but worth noting.", tags: HDR },
    { t: "Part of the defensive configuration is missing from the response.", tags: [...HDR, ...TRN] },
    { t: "The page loads outside code whose behaviour cannot be fully verified.", tags: CDE },
    { t: "Tracking was observed without matching disclosure in the site's own policy.", tags: TRK },
    { t: "Policy documentation is thin or partly unreachable.", tags: POL },
    { t: "{warn} observations sit in the grey zone between careless and careless enough to matter." },
    { t: "A sign-in surface exists, which always raises the stakes on address accuracy.", tags: FRM },
    { t: "A few infrastructure details are exposed that a hardened site would hide.", tags: HDR },
    { t: "There is not enough here to condemn the site, but enough to stay alert." },
    { t: "Payment is steered toward a channel that cannot be reversed.", tags: ["email"] },
    { t: "Details are collected by a person, off the record, rather than by a system you can trace.", tags: ["email"] }
  ],
  red_note: [
    { t: "{bad} high-severity findings were recorded and they drive the verdict." },
    { t: "Credentials appear to leave the origin they were entered on.", tags: FRM },
    { t: "Scrambled code builds and executes further code at runtime.", tags: CDE },
    { t: "The copy uses manufactured urgency or prize framing.", tags: CNT },
    { t: "The address borrows a well-known brand it does not belong to.", tags: REP },
    { t: "Transport is unencrypted, so everything sent is readable in transit.", tags: TRN },
    { t: "The page redirects itself before a visitor can read it.", tags: CNT },
    { t: "The evidence points at infrastructure built to deceive rather than to serve." },
    { t: "{bad} signals cross the line from careless to actively unsafe." },
    { t: "Taken together the findings describe a credential-harvesting pattern.", tags: [...FRM, ...CNT] },
    { t: "An offer is paired with an up-front payment demand, the advance-fee structure.", tags: ["email", ...CNT] }
  ],
  close_bus: [
    { t: "Reading or browsing is reasonable; treat anything that asks for money or a password with the usual care." },
    { t: "No action is needed beyond ordinary caution." },
    { t: "The site can be used, though automated checks never prove intent." },
    { t: "Keep the usual habit of checking the address before typing a password.", tags: FRM },
    { t: "This is a clean result, not a guarantee." },
    { t: "Proceed the way you would on any unfamiliar site." },
    { t: "Nothing here needs a follow-up." },
    { t: "If the site starts asking for unusual details, stop and re-check it." }
  ],
  close_sus: [
    { t: "Do not enter passwords, card numbers or personal details here." },
    { t: "Treat this {kind} as hostile until proven otherwise." },
    { t: "Close the page and reach the service through its official address.", tags: REP },
    { t: "No legitimate service needs you to act in a hurry.", tags: CNT },
    { t: "If you already entered a password, change it now and turn on two-factor authentication.", tags: FRM },
    { t: "Report the link rather than forwarding it on." },
    { t: "Assume anything entered here is collected." },
    { t: "Do not download anything from this page.", tags: CDE },
    { t: "Do not reply, send money, or share your address with this sender.", tags: ["email"] }
  ],
  caveat: [
    { t: "Automated heuristics cannot see intent, only evidence." },
    { t: "No automated scan is a guarantee of safety." },
    { t: "This is a static review; nothing was executed.", tags: CDE },
    { t: "Results reflect the page as it was served to the scanner." },
    { t: "Anything behind a login or a bot wall was not reviewed." },
    { t: "Absence of findings is not proof of honesty." }
  ],
  plain_bus: [
    { t: "The checks mostly came back clean, so this looks safe to use." },
    { t: "Nothing suspicious turned up when we looked at this {kind}." },
    { t: "This one looks fine. We found no signs of a scam." },
    { t: "The safety checks passed. No scan can catch everything, though." },
    { t: "It looks like a normal, honest site." },
    { t: "We did not find anything that would make us warn you." },
    { t: "Everything we could check looked normal." },
    { t: "This looks okay to open and read." }
  ],
  plain_sus: [
    { t: "Several checks failed, and what they found is the kind of thing scam pages do." },
    { t: "This one looks unsafe, so it is best to stay away." },
    { t: "We found real warning signs here, not just sloppiness." },
    { t: "Do not sign in, pay, or share anything on this page.", tags: FRM },
    { t: "The page behaves like a fake." },
    { t: "Too many things are wrong here to trust it." },
    { t: "This is the sort of page that takes people's details.", tags: FRM },
    { t: "Leave this one alone." },
    { t: "This message has the shape of a scam: something free, a fee, and a push to pay it.", tags: ["email"] }
  ],
  plain_extra: [
    { t: "A few things still looked off, so double-check before sharing information." },
    { t: "It is safe enough to read, but do not type a password without checking the address.", tags: FRM },
    { t: "Some parts looked careless, even if nothing was clearly dangerous." },
    { t: "Keep your guard up if it starts asking for personal details." }
  ]
};

export function stableHash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export type PhraseContext = {
  tags: Set<string>;
  intensity: number;
  kind: string;
  good: number;
  warn: number;
  bad: number;
  lead: string;
  db: Record<string, string[]>;
};

// How well one phrase fits the scan that is being written up.
function fitScore(p: Phrase, ctx: PhraseContext) {
  let s = 0;
  for (const tag of p.tags || []) s += ctx.tags.has(tag) ? 6 : -4;
  // A fetched page has headers, transport and markup; a pasted message or a
  // document does not, so lines about those are wrong outside a site scan.
  if (ctx.kind !== "site" && (p.tags || []).some((t) => PAGE_ONLY.has(t))) s -= 10;
  if (p.i != null) s -= Math.abs(p.i - ctx.intensity) * 4;
  if (p.kinds && !p.kinds.includes(ctx.kind)) s -= 4;
  if (/\{lead\}/.test(p.t) && !ctx.lead) s -= 5;
  if (/\{good\}/.test(p.t) && ctx.good === 0) s -= 7;
  if (/\{warn\}/.test(p.t) && ctx.warn === 0) s -= 5;
  if (/\{bad\}/.test(p.t) && ctx.bad === 0) s -= 7;
  return s;
}

const opening = (t: string) => t.split(/\s+/).slice(0, 3).join(" ").toLowerCase();

/**
 * Picks the best-fitting phrase for a slot. Order of decisions:
 *   1. best fit for this scan's signals (tags, intensity, kind, placeholders)
 *   2. novelty — a phrase already used in this report, or one that opens with
 *      the same three words, is pushed down so a report never repeats itself
 *   3. a stable hash of the seed, so equal scores still resolve consistently
 */
export function selectPhrase(
  category: string,
  ctx: PhraseContext,
  seed: string,
  used: Set<string> = new Set()
) {
  const builtIn = BUILT_IN[category] || [];
  const fromDb: Phrase[] = (ctx.db[category] || []).map((t) => ({ t }));
  const pool = [...builtIn, ...fromDb];
  if (pool.length === 0) return null;

  const usedOpenings = new Set([...used].map(opening));

  const ranked = pool.map((p) => {
    let score = fitScore(p, ctx);
    if (used.has(p.t)) score -= 1000;
    else if (usedOpenings.has(opening(p.t))) score -= 8;
    return { p, score, tie: stableHash(`${seed}|${category}|${p.t}`) };
  });

  ranked.sort((a, b) => (b.score - a.score) || (a.tie - b.tie));
  const best = ranked[0];
  return best && best.score > -1000 ? best.p.t : null;
}