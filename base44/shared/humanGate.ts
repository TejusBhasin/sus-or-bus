// Human verification that stays out of the way.
//
// Three layers, cheapest first, so an ordinary visitor never sees a puzzle:
//   1. A signed clearance token in an HttpOnly cookie, issued once and kept 30
//      days (sliding after 15). Nothing is shown while it is valid.
//   2. A silent server-side check on every gated call: a browser user agent,
//      no automation markers, and a network that is not a known cloud range.
//      This is the "backend captcha": most real visitors pass it invisibly.
//   3. Only when both fail (a datacenter IP, a scripted client, a missing
//      cookie after a failure) the visible puzzle: server-generated, answer
//      hashed server-side, single use, five attempts, then a lockout.
//
// Honest limits: a user agent can be spoofed and a person driving a browser can
// solve any puzzle. This stops scripts, curl, simple bots and agent frameworks
// that skip the page. It is not proof that a visitor is a human.

import { safeEqual } from './accountAuth.ts';
import { ipOf } from './rateLimit.ts';
import { isDatacenterIp } from './ipIntel.ts';
import { looksAutomated } from './aiGuard.ts';

export const CHALLENGE_TTL_MS = 5 * 60 * 1000;
export const CLEARANCE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const CLEARANCE_RENEW_AFTER_MS = 15 * 24 * 60 * 60 * 1000;
export const MAX_ATTEMPTS = 5;
export const ALL_SCOPES = ['scan', 'yeskey_claim', 'signup', 'play'];
// The invisible layer never grants yeskey_claim: getting a key is the one thing
// that must always be solved by hand, so that scope only ever comes from a
// puzzle the visitor actually answered.
export const SILENT_SCOPES = ['scan', 'signup', 'play'];

const CLEARANCE_COOKIE = 'sob_hc';
const DEVICE_COOKIE = 'sob_dev';
const encoder = new TextEncoder();

function hex(bytes) {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomHex(count) {
  return hex(crypto.getRandomValues(new Uint8Array(count)));
}

export function makeDeviceId() {
  return randomHex(32);
}

function toB64url(bytes) {
  let binary = '';
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(value) {
  const padded = String(value).replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function hmacSha256(secret, data) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(String(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(String(data)));
  return toB64url(signature);
}

export async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(String(value)));
  return hex(digest);
}

export async function signToken(payload, secret) {
  const body = toB64url(encoder.encode(JSON.stringify(payload)));
  return `${body}.${await hmacSha256(secret, body)}`;
}

// Never throws on malformed input: an unreadable token is simply not clearance.
export async function verifyToken(token, secret) {
  try {
    if (typeof token !== 'string' || token.length < 20 || token.length > 4096) return null;
    const [body, signature] = token.split('.');
    if (!body || !signature) return null;
    const expected = await hmacSha256(secret, body);
    if (!safeEqual(signature, expected)) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(body)));
    if (!payload || payload.v !== 1) return null;
    const now = Date.now();
    if (typeof payload.iat !== 'number' || payload.iat > now + 60000) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= now) return null;
    return payload;
  } catch {
    return null;
  }
}

export function readCookie(req, name) {
  const header = req.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return '';
}

// A signing secret always exists: the app's secret when set, otherwise one
// generated once and kept server-side. Protected actions therefore never skip
// the gate just because a setting is missing.
const secretCache = new Map();

// The app's secret is read at call time and only if the runtime exposes it; a
// runtime without it is not an error, it just means the server-generated value
// below is used instead.
async function readAppSecret(name) {
  try {
    const runtime = await import('base44:runtime');
    const value = runtime && runtime.secrets ? runtime.secrets.get(name) : '';
    return value ? String(value) : '';
  } catch {
    return '';
  }
}

export async function getSecret(base44, name) {
  if (secretCache.has(name)) return secretCache.get(name);
  const configured = await readAppSecret(name);
  if (configured && configured.length >= 16) {
    secretCache.set(name, configured);
    return configured;
  }
  const store = base44.asServiceRole.entities.AppSecret;
  const read = async () => {
    const rows = await store.filter({ name }, '-created_date', 1).catch(() => []);
    return (Array.isArray(rows) ? rows : (rows && rows.items) || [])[0] || null;
  };
  const found = await read();
  if (found && found.value) {
    secretCache.set(name, found.value);
    return found.value;
  }
  const generated = randomHex(64);
  await store.create({ name, value: generated }).catch(() => {});
  const saved = await read();
  const value = (saved && saved.value) || generated;
  secretCache.set(name, value);
  return value;
}

export function clearanceCookie(token) {
  return `${CLEARANCE_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.floor(
    CLEARANCE_TTL_MS / 1000
  )}`;
}

export function deviceCookie(deviceId) {
  return `${DEVICE_COOKIE}=${deviceId}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`;
}

export async function issueClearance(base44, deviceId, scopes = ALL_SCOPES) {
  const secret = await getSecret(base44, 'HUMAN_CLEARANCE_SECRET');
  const now = Date.now();
  const payload = { v: 1, typ: 'human', deviceId, scopes, iat: now, exp: now + CLEARANCE_TTL_MS };
  const token = await signToken(payload, secret);
  return {
    token,
    expiresAt: new Date(payload.exp).toISOString(),
    cookies: [clearanceCookie(token), deviceCookie(deviceId)]
  };
}

export async function readClearance(base44, req, body, scope) {
  const secret = await getSecret(base44, 'HUMAN_CLEARANCE_SECRET');
  const token =
    readCookie(req, CLEARANCE_COOKIE) ||
    (req.headers.get('x-human-token') || '').trim() ||
    String((body && body.humanToken) || '').trim();
  if (!token) return { ok: false };
  const payload = await verifyToken(token, secret);
  if (!payload || payload.typ !== 'human') return { ok: false };
  if (scope && (!Array.isArray(payload.scopes) || !payload.scopes.includes(scope))) return { ok: false };
  const device = readCookie(req, DEVICE_COOKIE) || String((body && body.deviceId) || '').trim();
  if (device && payload.deviceId !== device) return { ok: false };
  const renew = Date.now() - Number(payload.iat || 0) > CLEARANCE_RENEW_AFTER_MS;
  return { ok: true, payload, renew };
}

// The invisible layer. A real browser on a normal network passes without being
// asked anything; anything else is what the visible puzzle is for.
export async function silentPass(base44, req) {
  const ua = (req.headers.get('user-agent') || '').trim();
  if (!ua || looksAutomated(ua)) return false;
  const ip = ipOf(req);
  if (ip && (await isDatacenterIp(base44, ip))) return false;
  return true;
}

// Returns a Response to send instead of doing the work, or null to continue.
//
// `silent: false` turns the invisible layer off for one action, so only a
// clearance from a solved puzzle counts. `maxAgeMs` then decides how fresh that
// clearance has to be: a yeskey claim wants a puzzle solved in the last ten
// minutes, not a cookie from a month ago.
export async function requireHuman(base44, req, body, scope, options = {}) {
  const { silent = true, maxAgeMs = 0 } = options;
  const clearance = await readClearance(base44, req, body, scope);
  if (clearance.ok && (!maxAgeMs || Date.now() - Number(clearance.payload.iat || 0) <= maxAgeMs)) return null;
  if (silent && (await silentPass(base44, req))) return null;
  return Response.json(
    { error: 'Human verification required', code: 'human_required' },
    { status: 403, headers: { 'Cache-Control': 'no-store' } }
  );
}

export function normalizeAnswer(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export async function challengeAnswerHash(answer, salt) {
  return sha256Hex(`${salt}:${normalizeAnswer(answer)}`);
}

// A small puzzle, generated server-side. The answer never leaves the server.
export function makePuzzle() {
  const bytes = crypto.getRandomValues(new Uint8Array(2));
  const a = 3 + (bytes[0] % 9);
  const b = 2 + (bytes[1] % 8);
  return { question: `What is ${a} + ${b}?`, answer: String(a + b) };
}

export async function verifyPow(seed, difficulty, nonce) {
  const value = String(nonce);
  if (!/^\d{1,12}$/.test(value)) return false;
  const digest = await sha256Hex(`${seed}:${value}`);
  const zeros = '0'.repeat(Math.max(1, Number(difficulty) || 4));
  return digest.startsWith(zeros);
}