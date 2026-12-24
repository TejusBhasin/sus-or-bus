import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { consume, ipOf } from '../../shared/rateLimit.ts';
import { requireHuman, getSecret, signToken, verifyToken, makeDeviceId } from '../../shared/humanGate.ts';
import { blockAutomation, readBody } from '../../shared/aiGuard.ts';

// The leaderboard.
//
// A score is only accepted with a play token the server issued when the round
// started, so a forged "450 in 1 second" is refused: the token is signed, it
// expires in ten minutes, it is single-use, and the score has to be reachable
// in the time that actually passed. A token is only issued to a caller that
// passed the human check, so a script cannot mint one for itself.
const SCORES_PER_HOUR = 30;
const STARTS_PER_HOUR = 40;
const HOUR_MS = 60 * 60 * 1000;
const PLAY_TTL_MS = 10 * 60 * 1000;
const MAX_SCORE = 450;

// The most points a run can earn per second of real elapsed time, per mode,
// plus a small grace for a very fast player. A perfect 450 needs roughly twenty
// seconds, which no instant submission can fake.
const POINTS_PER_SECOND = { easy: 20, medium: 25, hard: 30 };
const GRACE = 50;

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

function pickMode(value) {
  return ['easy', 'medium', 'hard'].includes(value) ? value : 'medium';
}

// A round is starting: hand out the signed token its score will need.
async function startRound(base44, req, body) {
  const human = await requireHuman(base44, req, body, 'play');
  if (human) return human;

  const slot = await consume(base44, 'game-start', ipOf(req), STARTS_PER_HOUR, HOUR_MS);
  if (!slot.ok) {
    return Response.json(
      { error: 'too_many_starts' },
      { status: 429, headers: { 'Retry-After': String(slot.retryAfter) } }
    );
  }

  const secret = await getSecret(base44, 'PLAY_TOKEN_SECRET');
  const now = Date.now();
  const payload = {
    v: 1,
    typ: 'play',
    sid: makeDeviceId(),
    mode: pickMode(body.mode),
    iat: now,
    exp: now + PLAY_TTL_MS,
    nonce: makeDeviceId().slice(0, 16)
  };
  return Response.json({
    playToken: await signToken(payload, secret),
    expiresAt: new Date(payload.exp).toISOString()
  });
}

export default async function (req) {
  try {
    const refused = blockAutomation(req);
    if (refused) return refused;

    const parsed = await readBody(req);
    if (parsed.response) return parsed.response;
    const body = parsed.body;
    const base44 = createClientFromRequest(req);

    if (String(body.action || '') === 'start') return await startRound(base44, req, body);

    const rawName = String(body.name || '').trim().replace(/\s+/g, ' ');
    const score = Number(body.score);
    const correct = Number(body.correct);
    const mode = pickMode(body.mode);
    const rawTime = Number(body.time);
    const time = Number.isFinite(rawTime) ? Math.min(3600, Math.max(0, Math.round(rawTime))) : 0;

    if (rawName.length < 2 || rawName.length > 16) {
      return Response.json({ error: 'name_length' }, { status: 400 });
    }
    if (!/^[A-Za-z0-9 ._-]+$/.test(rawName)) {
      return Response.json({ error: 'name_characters' }, { status: 400 });
    }

    const flat = normalize(rawName);
    const tokens = flat.split(/[^a-z0-9]+/).filter(Boolean);
    const letters = tokens.join('');
    const blocked = tokens.some((t) => BLOCKED_TOKENS.includes(t)) || BLOCKED_PARTS.some((p) => letters.includes(p));
    if (blocked) {
      return Response.json({ error: 'name_rejected' }, { status: 400 });
    }

    // The play token is the whole point: without a valid one there is no run.
    const playToken = String(body.playToken || '').trim();
    if (!playToken) return Response.json({ error: 'play_token_required' }, { status: 401 });

    const secret = await getSecret(base44, 'PLAY_TOKEN_SECRET');
    const token = await verifyToken(playToken, secret);
    if (!token || token.typ !== 'play' || !token.sid || token.mode !== mode) {
      return Response.json({ error: 'play_token_invalid' }, { status: 401 });
    }

    // A score has to be reachable in the time that actually passed.
    if (!Number.isFinite(score) || score < 0 || score > MAX_SCORE || !Number.isFinite(correct) || correct < 0 || correct > 6) {
      return Response.json({ error: 'Score rejected' }, { status: 400 });
    }
    const elapsed = Math.max(0, (Date.now() - Number(token.iat)) / 1000);
    const reachable = Math.min(MAX_SCORE, Math.ceil(elapsed * (POINTS_PER_SECOND[mode] || 25)) + GRACE);
    if (score > reachable) {
      return Response.json({ error: 'Score rejected' }, { status: 400 });
    }

    // Single use, atomically: the sid is spent before the score is written, so a
    // captured request cannot post twice.
    const spent = await consume(base44, 'play-used', token.sid, 1, PLAY_TTL_MS);
    if (!spent.ok) {
      return Response.json({ error: 'play_token_used' }, { status: 409 });
    }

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
    console.log('score submission failed:', String(error && error.message));
    return Response.json({ error: 'The score could not be saved' }, { status: 500 });
  }
}