import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import {
  enforceApiAccess,
  generateYeskey,
  currentPeriod,
  refused,
  DOCS_URL,
  MONTHLY_LIMIT,
  YESKEY_LENGTH
} from '../../shared/apiGate.ts';

// The public Sus or Bus API.
//
//   POST /functions/developerApi
//   { "action": "signup", "email": "you@example.com" }   -> your yeskey
//   { "action": "usage",  "yeskey": "..." }              -> checks left this month
//   { "action": "scan",   "yeskey": "...", "type": "url" | "text" | "email", "content": "..." }
//
// One key per email, 1000 checks a calendar month. The scan itself is the app's
// own deterministic engine: this endpoint validates the key and then calls
// analyzeContent with it, so there is exactly one scan pipeline and one quota
// counter (analyzeContent's gate counts the check).

const SCAN_ENDPOINT = 'https://susbus.base44.app/functions/analyzeContent';
const PUBLIC_TYPES = ['url', 'text', 'email'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_CONTENT_CHARS = 60000;

function plan(record) {
  const period = currentPeriod();
  const used = record && record.period === period ? Number(record.checks_used || 0) : 0;
  return {
    limit: MONTHLY_LIMIT,
    used,
    remaining: Math.max(0, MONTHLY_LIMIT - used),
    resets: 'the 1st of next month'
  };
}

async function signup(base44, body) {
  const email = String(body.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 200) {
    return Response.json({ error: 'A valid email address is required' }, { status: 400 });
  }

  const found = await base44.asServiceRole.entities.ApiKey.filter({ email }, '-created_date', 1);
  const existing = Array.isArray(found) ? found[0] : null;
  if (existing) {
    // The email is the account: signing up again with the same address hands
    // back the same key, so a lost key is recoverable.
    return Response.json({
      created: false,
      email,
      yeskey: existing.yeskey,
      key_length: YESKEY_LENGTH,
      plan: plan(existing),
      message: 'This email already has a yeskey. It is the same key every time you sign up with this address.',
      docs: DOCS_URL
    });
  }

  const yeskey = generateYeskey();
  const record = await base44.asServiceRole.entities.ApiKey.create({
    email,
    yeskey,
    active: true,
    checks_used: 0,
    period: currentPeriod()
  });

  return Response.json({
    created: true,
    email,
    yeskey: record.yeskey || yeskey,
    key_length: YESKEY_LENGTH,
    plan: plan(record),
    message: 'Keep this key secret. It is your password to the API.',
    docs: DOCS_URL
  });
}

async function usage(base44, req, body) {
  const access = await enforceApiAccess(req, base44, body, { count: false });
  if (!access.ok) return refused(access);
  if (access.mode === 'app') {
    return Response.json({ mode: 'app', message: 'Called from the app itself; no yeskey needed.' });
  }
  return Response.json({ mode: 'yeskey', email: access.record?.email || '', plan: plan(access.record) });
}

async function scan(base44, req, body) {
  const type = String(body.type || body.inputType || '').trim().toLowerCase();
  if (!PUBLIC_TYPES.includes(type)) {
    return Response.json(
      { error: 'The public API checks three things: type "url", "text" or "email".', docs: DOCS_URL },
      { status: 400 }
    );
  }
  const content = String(body.content || '').trim();
  if (!content) {
    return Response.json({ error: 'content is required' }, { status: 400 });
  }
  if (content.length > MAX_CONTENT_CHARS) {
    return Response.json(
      { error: `content must be under ${MAX_CONTENT_CHARS} characters` },
      { status: 400 }
    );
  }

  // A yeskey is always required here: this is the public API, and the key is
  // what carries the quota. It is validated again (and counted) by the scanner.
  const headerKey = (req.headers.get('x-yeskey') || '').trim();
  const yeskey = headerKey || (typeof body.yeskey === 'string' ? body.yeskey.trim() : '');
  if (!yeskey) {
    return Response.json(
      { error: 'A yeskey is required. Sign up free in the developer docs (1000 checks a month).', docs: DOCS_URL },
      { status: 401 }
    );
  }

  const access = await enforceApiAccess(req, base44, { yeskey }, { count: true });
  if (!access.ok) return refused(access);

  let res;
  try {
    res = await fetch(SCAN_ENDPOINT, {
      method: 'POST',
      // The scanner sees this as the app calling itself, so the check is
      // counted once, here, and not a second time downstream.
      headers: { 'Content-Type': 'application/json', Origin: 'https://susorbus.com' },
      body: JSON.stringify({ inputType: type, content }),
      signal: AbortSignal.timeout(60000)
    });
  } catch (error) {
    console.log('api scan forward failed:', String(error && error.message));
    return Response.json({ error: 'The scan could not be completed. Try again.' }, { status: 502 });
  }

  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.error) {
    return Response.json(
      { error: (data && data.error) || 'The scan could not be completed', docs: DOCS_URL },
      { status: res.status === 200 ? 502 : res.status }
    );
  }

  return Response.json({
    type,
    verdict: data.verdict,
    score: data.score,
    summary: data.summary,
    simple_summary: data.simple_summary,
    points: Array.isArray(data.points) ? data.points : [],
    details: data.details || null,
    report_id: data.reportId || null,
    usage: { limit: MONTHLY_LIMIT, remaining: access.remaining }
  });
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);

    let body;
    try {
      const raw = await req.text();
      body = raw.trim() ? JSON.parse(raw) : {};
    } catch {
      return Response.json({ error: 'The request body was not valid JSON' }, { status: 400 });
    }

    const action = String(body.action || (body.content ? 'scan' : '')).trim().toLowerCase();

    if (action === 'signup') return await signup(base44, body);
    if (action === 'usage') return await usage(base44, req, body);
    if (action === 'scan') return await scan(base44, req, body);

    return Response.json(
      {
        error: 'Unknown action. Use "signup" to get a yeskey, "usage" to check your quota, or "scan" to check content.',
        docs: DOCS_URL
      },
      { status: 400 }
    );
  } catch (error) {
    console.log('developer api failed:', String(error && error.message));
    return Response.json({ error: 'The request could not be completed' }, { status: 500 });
  }
}