import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import {
  CHALLENGE_TTL_MS,
  MAX_ATTEMPTS,
  ALL_SCOPES,
  SILENT_SCOPES,
  makeDeviceId,
  readCookie,
  issueClearance,
  readClearance,
  silentPass,
  challengeAnswerHash,
  makePuzzle,
  verifyPow
} from '../../shared/humanGate.ts';
import { consume, ipOf } from '../../shared/rateLimit.ts';
import { blockAutomation, readBody } from '../../shared/aiGuard.ts';

// The human gate's own endpoint.
//
//   { action: 'status' }    -> is this browser already cleared?
//   { action: 'challenge' } -> a puzzle, for a caller that failed the invisible check
//   { action: 'verify' }    -> the answer, checked here and nowhere else
//
// The invisible layer lives on the server: a browser on a normal network is
// cleared without being shown anything. This endpoint only exists so a script
// or a cloud network can be handed a puzzle and so a browser can ask what its
// standing is. Nothing here can be solved by reading the page.

const DEVICE_COOKIE = 'sob_dev';
const WINDOW_MS = 10 * 60 * 1000;

function respond(payload, cookies = [], status = 200) {
  const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  return new Response(JSON.stringify(payload), { status, headers });
}

function deviceCookie(deviceId) {
  return `${DEVICE_COOKIE}=${deviceId}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`;
}

function hex(bytes) {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// How many wrong answers this device has given recently: the proof-of-work gets
// one step harder after a few, which costs a person nothing and a script more.
async function recentFailures(base44, deviceId) {
  if (!deviceId) return 0;
  try {
    const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const rows = await base44.asServiceRole.entities.RateLimit.filter(
      { bucket: 'human-fail', key: `human-fail:${deviceId}`, created_date: { $gte: since } },
      '-created_date',
      10
    );
    return (Array.isArray(rows) ? rows : (rows && rows.items) || []).length;
  } catch {
    return 0;
  }
}

export default async function (req) {
  try {
    if (req.method !== 'POST') {
      return respond({ error: 'Method not allowed' }, [], 405);
    }
    const refused = blockAutomation(req);
    if (refused) return refused;

    const base44 = createClientFromRequest(req);
    const parsed = await readBody(req);
    if (parsed.response) return parsed.response;
    const body = parsed.body;
    const action = String(body.action || 'status').trim().toLowerCase();
    const ip = ipOf(req);

    if (action === 'status') {
      const slot = await consume(base44, 'human-status', ip, 60, WINDOW_MS);
      if (!slot.ok) return respond({ cleared: false }, [], 429);

      const clearance = await readClearance(base44, req, body, null);
      if (clearance.ok) {
        // Renewal keeps the scopes the token already carries: a clearance from a
        // solved puzzle keeps yeskey_claim, a silent one does not gain it.
        const cookies = clearance.renew
          ? (await issueClearance(
              base44,
              clearance.payload.deviceId,
              Array.isArray(clearance.payload.scopes) && clearance.payload.scopes.length
                ? clearance.payload.scopes
                : SILENT_SCOPES
            )).cookies
          : [];
        return respond(
          {
            cleared: true,
            expiresAt: new Date(clearance.payload.exp).toISOString(),
            renew: !!clearance.renew
          },
          cookies
        );
      }

      const deviceId = readCookie(req, DEVICE_COOKIE) || String(body.deviceId || '').trim() || makeDeviceId();
      // The invisible layer: a real browser on a normal network is cleared here
      // and never sees a puzzle.
      if (await silentPass(base44, req)) {
        const issued = await issueClearance(base44, deviceId, SILENT_SCOPES);
        return respond({ cleared: true, silent: true, expiresAt: issued.expiresAt }, issued.cookies);
      }
      return respond({ cleared: false }, [deviceCookie(deviceId)]);
    }

    if (action === 'challenge') {
      const ipSlot = await consume(base44, 'human-challenge', ip, 30, WINDOW_MS);
      if (!ipSlot.ok) return respond({ error: 'Too many challenges. Wait a few minutes.' }, [], 429);

      const deviceId = readCookie(req, DEVICE_COOKIE) || String(body.deviceId || '').trim() || makeDeviceId();
      const deviceSlot = await consume(base44, 'human-challenge-device', deviceId, 10, WINDOW_MS);
      if (!deviceSlot.ok) return respond({ error: 'Too many challenges. Wait a few minutes.' }, [], 429);

      const puzzle = makePuzzle();
      const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
      const powSeed = hex(crypto.getRandomValues(new Uint8Array(16)));
      const failures = await recentFailures(base44, deviceId);
      const difficulty = failures >= 3 ? 4 : 3;
      const now = Date.now();

      const record = await base44.asServiceRole.entities.HumanChallenge.create({
        device_id: deviceId,
        kind: 'visual',
        question: puzzle.question,
        answer_hash: await challengeAnswerHash(puzzle.answer, salt),
        salt,
        pow_seed: powSeed,
        pow_difficulty: difficulty,
        issued_at: new Date(now).toISOString(),
        expires_at: new Date(now + CHALLENGE_TTL_MS).toISOString(),
        attempts: 0,
        used: false
      });

      return respond(
        {
          challengeId: record.id,
          question: puzzle.question,
          deviceId,
          pow: { seed: powSeed, difficulty, algorithm: 'SHA-256', format: 'hex-zero-prefix' },
          expiresAt: record.expires_at
        },
        [deviceCookie(deviceId)]
      );
    }

    if (action === 'verify') {
      const ipSlot = await consume(base44, 'human-verify', ip, 30, WINDOW_MS);
      if (!ipSlot.ok) return respond({ error: 'Too many attempts. Wait a few minutes.' }, [], 429);

      const deviceId = readCookie(req, DEVICE_COOKIE) || String(body.deviceId || '').trim();
      if (deviceId) {
        // Five WRONG answers in fifteen minutes and this device waits, whatever
        // address it is coming from. Only failures are counted, so a person who
        // mistypes once and then gets it right is never locked out.
        const failures = await recentFailures(base44, deviceId);
        if (failures >= MAX_ATTEMPTS) {
          return respond({ error: 'Too many attempts. Wait fifteen minutes and try again.' }, [], 429);
        }
      }

      const challengeId = String(body.challengeId || '').trim();
      const challenge = challengeId
        ? await base44.asServiceRole.entities.HumanChallenge.get(challengeId).catch((error) =>
            error && error.status === 404 ? null : Promise.reject(error)
          )
        : null;

      const expired = !challenge || Date.parse(String(challenge.expires_at || '')) <= Date.now();
      const spent = challenge && (challenge.used === true || Number(challenge.attempts || 0) >= MAX_ATTEMPTS);
      if (!challenge || expired || spent) {
        // One message for every reason: which check failed is not the caller's
        // business.
        return respond({ error: 'Verification failed. Try again with a new challenge.' }, [], 400);
      }

      const answerHash = await challengeAnswerHash(body.answer, challenge.salt);
      const answerOk = answerHash === challenge.answer_hash;
      const powOk = await verifyPow(challenge.pow_seed, challenge.pow_difficulty, body.powNonce);
      if (!answerOk || !powOk) {
        if (deviceId) await consume(base44, 'human-fail', deviceId, 1000, 15 * 60 * 1000);
        await base44.asServiceRole.entities.HumanChallenge.update(challenge.id, {
          attempts: Number(challenge.attempts || 0) + 1
        }).catch(() => {});
        return respond({ error: 'Verification failed. Try again with a new challenge.' }, [], 400);
      }

      // Single use: the challenge is spent before clearance is handed out, so a
      // captured verify body can never be replayed.
      await base44.asServiceRole.entities.HumanChallenge.updateMany(
        { id: challenge.id, used: false },
        { $set: { used: true } }
      ).catch(() => {});
      const after = await base44.asServiceRole.entities.HumanChallenge.get(challenge.id).catch(() => null);
      if (!after || after.used !== true) {
        return respond({ error: 'Verification failed. Try again with a new challenge.' }, [], 400);
      }

      const targetDevice = deviceId || makeDeviceId();
      const issued = await issueClearance(base44, targetDevice, ALL_SCOPES);
      return respond(
        { ok: true, cleared: true, deviceId: targetDevice, expiresAt: issued.expiresAt },
        [deviceCookie(targetDevice), ...issued.cookies]
      );
    }

    return respond({ error: 'Unknown action' }, [], 400);
  } catch (error) {
    console.log('human gate failed:', String(error && error.message));
    return respond({ error: 'The request could not be completed' }, [], 500);
  }
}