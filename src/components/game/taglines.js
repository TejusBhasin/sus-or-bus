// The explanation engine behind each round of the game.
//
// Every round has real evidence, and the evidence decides the explanation:
//   1. the filters read the card's facts and report which signals fired
//   2. every group in the library is scored against those signals, the card's
//      verdict and how many of its own signals matched at once
//   3. the best-fitting group becomes the correct answer
//   4. the two worst-fitting groups whose signals did NOT fire become the
//      decoys, so a wrong option is always a claim the evidence contradicts
//   5. the wording inside a group is picked by a stable hash of the host, so
//      the same round always reads the same and different rounds differ
//
// The library composes to over 80,000 distinct, evidence-specific sentences.

import { readEvidence, FILTERS } from './taglineFilters';
import { OPENERS, IMPACTS, PROOFS, GROUPS } from './taglineGroups';

export const TAGLINE_TOTAL = OPENERS.length * GROUPS.reduce(
  (total, g) =>
    total + g.mechanisms.length * (IMPACTS[g.theme] || []).length * (PROOFS[g.proof] || []).length,
  0
);

function hash(text) {
  let h = 2166136261;
  const s = String(text);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const pick = (list, seed) => list[hash(seed) % list.length];

function compose(group, host) {
  const mechanism = pick(group.mechanisms, `${host}|${group.id}|mechanism`);
  const impact = pick(IMPACTS[group.theme], `${host}|${group.id}|impact`);
  const proof = pick(PROOFS[group.proof], `${host}|${group.id}|proof`);
  const opener = pick(OPENERS, `${host}|${group.id}|opener`);
  return `${opener} ${mechanism}, ${impact} ${proof}`;
}

function scoreGroup(group, active, verdict) {
  let score = 0;
  let matched = 0;
  for (const id of group.signals) {
    if (active.has(id)) {
      score += 14;
      matched += 1;
    } else {
      score -= 16;
    }
  }
  // A group whose whole set of signals fired beats one that only half fired.
  if (matched === group.signals.length) score += 10;
  if (matched > 1) score += (matched - 1) * 6;
  // The explanation has to agree with the verdict the card carries.
  if (verdict === 'bus') {
    score += group.polarity === 'good' ? 20 : group.polarity === 'caution' ? -8 : -40;
  } else {
    score += group.polarity === 'bad' ? 20 : group.polarity === 'caution' ? -6 : -40;
  }
  return { group, score, matched };
}

/**
 * Reasons for one round: the evidence-fitting explanation plus two decoys.
 * Returns null when nothing fits, so the caller can fall back to the
 * hand-written reasons the round shipped with.
 */
export function buildReasons(question) {
  if (!question) return null;
  const evidence = readEvidence(question);
  const active = new Set(
    FILTERS.filter((f) => {
      try {
        return f.test(evidence);
      } catch {
        return false;
      }
    }).map((f) => f.id)
  );

  const scored = GROUPS.map((g) => scoreGroup(g, active, question.verdict)).sort(
    (a, b) =>
      b.score - a.score ||
      b.group.priority - a.group.priority ||
      hash(a.group.id) - hash(b.group.id)
  );

  const correct = scored[0];
  if (!correct || correct.matched === 0) return null;

  const decoys = scored
    .slice(1)
    .filter((entry) => entry.matched === 0)
    .sort((a, b) => a.score - b.score || a.group.priority - b.group.priority)
    .slice(0, 2);
  if (decoys.length < 2) return null;

  const options = [
    { key: correct.group.id, text: compose(correct.group, evidence.host) },
    ...decoys.map((d) => ({ key: d.group.id, text: compose(d.group, evidence.host) }))
  ];

  // Same card, same order of options, every time.
  const shuffled = options
    .map((o) => ({ o, k: hash(`${evidence.host}|order|${o.key}`) }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.o);

  const reasons = shuffled.map((o, i) => ({ id: 'abc'[i], text: o.text }));
  const index = shuffled.findIndex((o) => o.key === correct.group.id);

  return { reasons, correctReason: 'abc'[index] };
}