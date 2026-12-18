import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { consume, ipOf } from '../../shared/rateLimit.ts';

// The leaderboard takes scores from anyone, so one network may only post a
// handful an hour: a real run takes minutes, a script takes none.
const SCORES_PER_HOUR = 30;
const HOUR_MS = 60 * 60 * 1000;

// Public endpoint: the game is playable without an account, so the name is
// screened here before it reaches the leaderboard. Records themselves are
// created with the service role, which is why the entity keeps writes
// admin-only and the screen is the only way in.

const BLOCKED_TOKENS = [
  'ass', 'asshole', 'arse', 'bastard', 'bitch', 'bollocks', 'boner', 'bullshit', 'cock',
  'cocksucker', 'crap', 'cum', 'cunt', 'dick', 'dickhead', 'dildo', 'douche', 'fag',
  'faggot', 'fuck', 'fucker', 'fucking', 'goddamn', 'hoe', 'homo', 'jackass', 'jizz',
  'kike', 'nigga', 'nigger', 'paki', 'piss', 'prick', 'pussy', 'retard', 'retarded',
  'sex', 'shit', 'slut', 'spastic', 'tits', 'titties', 'twat', 'vagina', 'wank',
  'wanker', 'whore', 'stfu', 'kys', 'rape', 'rapist', 'pedo', 'paedo', 'pedophile',
  'molest', 'nazi', 'hitler', 'kkk', 'isis', 'terrorist', 'chink', 'spic', 'wetback',
  'tranny', 'dyke', 'coon', 'gook', 'beaner'
];

// High-confidence fragments, matched anywhere once the name is flattened to
// letters. Kept to strings that are not part of ordinary names.
const BLOCKED_PARTS = [
  'nigg', 'faggot', 'cunt', 'rape', 'kys', 'nazi', 'hitler', 'kkk', 'molest',
  'tranny', 'wetback', 'beaner', 'pedo', 'paedo', 'shit', 'bitch', 'whore', 'slut',
  'fuck', 'asshole', 'bastard', 'wanker'
];

// Lowercase, decode the usual letter swaps, then collapse repeated characters
// so "shiiiit" and "5h1t" read the same as the word they are hiding.
function normalize(raw) {
  const leet = String(raw || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/8/g, 'b')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's')
    .replace(/!/g, 'i')
    .replace(/\+/g, 't');
  return leet.replace(/(.)\1{2,}/g, '$1$1');
}

export default async function(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawName = String(body.name || '').trim().replace(/\s+/g, ' ');
    const score = Number(body.score);
    const correct = Number(body.correct);
    const mode = ['easy', 'medium', 'hard'].includes(body.mode) ? body.mode : 'medium';
    const rawTime = Number(body.time);
    const time = Number.isFinite(rawTime) ? Math.min(3600, Math.max(0, Math.round(rawTime))) : 0;

    if (rawName.length < 2 || rawName.length > 16) {
      return Response.json({ error: 'name_length' }, { status: 400 });
    }
    if (!/^[A-Za-z0-9 ._-]+$/.test(rawName)) {
      return Response.json({ error: 'name_characters' }, { status: 400 });
    }
    if (!Number.isFinite(score) || score < 0 || score > 450 || !Number.isFinite(correct) || correct < 0 || correct > 6) {
      return Response.json({ error: 'bad_score' }, { status: 400 });
    }

    const flat = normalize(rawName);
    const tokens = flat.split(/[^a-z0-9]+/).filter(Boolean);
    const letters = tokens.join('');
    const blocked = tokens.some((t) => BLOCKED_TOKENS.includes(t)) || BLOCKED_PARTS.some((p) => letters.includes(p));
    if (blocked) {
      return Response.json({ error: 'name_rejected' }, { status: 400 });
    }

    const base44 = createClientFromRequest(req);
    const slot = await consume(base44, 'game-score', ipOf(req), SCORES_PER_HOUR, HOUR_MS);
    if (!slot.ok) {
      return Response.json(
        { error: 'too_many_scores' },
        { status: 429, headers: { 'Retry-After': String(slot.retryAfter) } }
      );
    }
    const record = await base44.asServiceRole.entities.GameScore.create({
      name: rawName,
      score: Math.round(score),
      correct: Math.round(correct),
      mode,
      time
    });

    return Response.json({ id: record.id });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}