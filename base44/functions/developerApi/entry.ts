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
// One shared gate for every endpoint: this function is redeployed with it, so a
// change there reaches the public surface here too.
import { findAccountByToken, isBlockedEmail } from '../../shared/accountAuth.ts';
import { blockAutomation } from '../../shared/aiGuard.ts';
import { requireHuman } from '../../shared/humanGate.ts';

// The public Sus or Bus API.
//
//   POST /functions/developerApi
//   { "action": "status",     "token": "..." }   -> whether the signed-in account has a key
//   { "action": "create",     "token": "..." }   -> a new yeskey, shown this once
//   { "action": "regenerate", "token": "..." }   -> a replacement yeskey, shown this once
//   { "action": "usage",      "yeskey": "..." }  -> checks left this month
//   { "action": "scan",       "yeskey": "...", "type": "url" | "text" | "email", "content": "..." }
//
// A yeskey belongs to a Sus or Bus account, never to a bare email: the account
// must exist, and the key only works once the site owner approves it — no
// provider label a caller claims about itself is treated as proof of anything.
// The key is shown once, when it is made; after that the
// owner regenerates it instead of signing up again. 1000 checks a calendar
// month. The scan itself is
// the app's own deterministic engine: this endpoint validates the key and then
// calls analyzeContent with it, so there is exactly one scan pipeline and one
// quota counter (analyzeContent's gate counts it).

// Key management needs the owner's own session; a scan needs the key itself.
// The canonical address is the custom domain, with the platform host kept as a
// fallback so a yeskey keeps working during the transition.
const SCAN_ENDPOINTS = [
  'https://susorbus.com/functions/analyzeContent',
  'https://susbus.base44.app/functions/analyzeContent'
];
const PUBLIC_TYPES = ['url', 'text', 'email'];
const MAX_CONTENT_CHARS = 60000;
// A yeskey is only minted straight after a puzzle was solved by hand.
const YESKEY_FRESH_MS = 10 * 60 * 1000;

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

function accountEmail(account) {
  return String((account && account.email) || '').trim().toLowerCase();
}

async function findKey(base44, account) {
  const byId = await base44.asServiceRole.entities.ApiKey.filter({ account_id: account.id }, '-created_date', 1);
  const rows = Array.isArray(byId) ? byId : [];
  if (rows[0]) return rows[0];
  const byEmail = await base44.asServiceRole.entities.ApiKey.filter({ email: accountEmail(account) }, '-created_date', 1);
  const older = Array.isArray(byEmail) ? byEmail : [];
  return older[0] || null;
}

// The account behind a key request, or the reason it cannot have one.
async function keyAccount(base44, body) {
  const token = String(body.token || '').trim();
  if (!token) return { status: 401, error: 'Sign in to your Sus or Bus account first.' };
  const account = await findAccountByToken(base44, token);
  if (!account) return { status: 401, error: 'Your session expired. Sign in again.' };
  const email = accountEmail(account);
  if (isBlockedEmail(email)) {
    return { status: 403, error: 'This address is not allowed to use Sus or Bus.' };
  }
  // A key belongs to an account whose address a provider sign-in proved.
  // Registration alone proves nothing, so an unverified account cannot mint
  // keys: that is what kept unapproved keys out of the owner's queue.
  if (account.verified !== true) {
    return {
      status: 403,
      error: 'Verify this account before creating a yeskey: sign in with Google, Microsoft or Apple once, then try again.'
    };
  }
  return { account, email };
}

async function status(base44, body) {
  const found = await keyAccount(base44, body);
  if (found.error) {
    return Response.json({ signed_in: false, error: found.error }, { status: found.status });
  }
  const key = await findKey(base44, found.account);
  return Response.json({
    signed_in: true,
    email: found.email,
    has_key: !!key,
    approved: key ? key.approved === true : false,
    active: key ? key.active !== false : false,
    invalidated_reason: (key && key.invalidated_reason) || '',
    plan: key ? plan(key) : plan(null)
  });
}

async function createKey(base44, req, body) {
  const found = await keyAccount(base44, body);
  if (found.error) return Response.json({ error: found.error }, { status: found.status });

  // Claiming a key is a human action, whatever route was used to get here. The
  // invisible layer is switched off for this one action: a puzzle has to be
  // solved, and solved in the last ten minutes, before a key is minted.
  const human = await requireHuman(base44, req, body, 'yeskey_claim', {
    silent: false,
    maxAgeMs: YESKEY_FRESH_MS
  });
  if (human) return human;

  const existing = await findKey(base44, found.account);
  if (existing) {
    return Response.json(
      { error: 'This account already has a yeskey. Regenerate it if you lost it.' },
      { status: 409 }
    );
  }

  const yeskey = generateYeskey();
  const record = await base44.asServiceRole.entities.ApiKey.create({
    email: found.email,
    account_id: found.account.id,
    yeskey,
    active: true,
    // A new key is not usable until the site owner approves it: that approval
    // is the gate, since anything the caller says about its own identity can
    // be forged.
    approved: false,
    checks_used: 0,
    period: currentPeriod()
  });

  return Response.json({
    created: true,
    email: found.email,
    yeskey: (record && record.yeskey) || yeskey,
    key_length: YESKEY_LENGTH,
    approved: false,
    plan: plan(record),
    message:
      'This is the only time the key is shown. Save it now. It starts working once the site owner approves it.',
    docs: DOCS_URL
  });
}

async function regenerateKey(base44, req, body) {
  const found = await keyAccount(base44, body);
  if (found.error) return Response.json({ error: found.error }, { status: found.status });

  const existing = await findKey(base44, found.account);
  if (!existing) return await createKey(base44, req, body);

  // A key that was matched only by email is not this account's key: it is a
  // leftover from an earlier account on the same address, and rotating it would
  // hand over whatever approval it carries.
  if (existing.account_id !== found.account.id) {
    return Response.json(
      { error: 'This key does not belong to this account. Ask the site owner to reset it.' },
      { status: 403 }
    );
  }

  const human = await requireHuman(base44, req, body, 'yeskey_claim', {
    silent: false,
    maxAgeMs: YESKEY_FRESH_MS
  });
  if (human) return human;

  // A key switched off in the datasets stays off: regenerating must not hand a
  // fresh key to an account the owner blocked on purpose.
  if (existing.active === false && !existing.invalidated_reason) {
    return Response.json(
      { error: 'This yeskey was turned off by the site owner and cannot be regenerated.' },
      { status: 403 }
    );
  }

  const yeskey = generateYeskey();
  await base44.asServiceRole.entities.ApiKey.update(existing.id, {
    email: found.email,
    account_id: found.account.id,
    yeskey,
    active: true,
    inactive_since: '',
    invalidated_at: '',
    invalidated_reason: ''
  });

  return Response.json({
    created: false,
    regenerated: true,
    email: found.email,
    yeskey,
    key_length: YESKEY_LENGTH,
    plan: plan(existing),
    message: 'The old key stopped working the moment this one was made. This is the only time it is shown.',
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
      { error: 'A yeskey is required. Create one free in the developer docs (1000 checks a month).', docs: DOCS_URL },
      { status: 401 }
    );
  }

  // Validated here without counting, then forwarded with the key itself: the
  // scanner's own gate is what counts the check, exactly once.
  const access = await enforceApiAccess(req, base44, { yeskey }, { count: false });
  if (!access.ok) return refused(access);

  let res = null;
  let lastError = null;
  let lastResponse = null;
  for (const endpoint of SCAN_ENDPOINTS) {
    try {
      const attempt = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-yeskey': yeskey },
        body: JSON.stringify({ inputType: type, content }),
        signal: AbortSignal.timeout(60000)
      });
      if (attempt.ok) {
        res = attempt;
        lastError = null;
        break;
      }
      // The custom domain can be answered by an edge challenge; the platform
      // host is tried next before giving up.
      lastResponse = attempt;
    } catch (error) {
      lastError = error;
    }
  }
  if (!res) {
    if (lastResponse) res = lastResponse;
    else {
      console.log('api scan forward failed:', String(lastError && lastError.message));
      return Response.json({ error: 'The scan could not be completed. Try again.' }, { status: 502 });
    }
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
    usage: { limit: MONTHLY_LIMIT, remaining: Math.max(0, Number(access.remaining ?? 1) - 1) }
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

    // A documented developer calling from a script with their own yeskey is
    // expected; anything that names itself an AI agent is refused either way.
    const hasYeskey = !!(req.headers.get('x-yeskey') || (typeof body.yeskey === 'string' && body.yeskey.trim()));
    const automation = blockAutomation(req, { allowScripts: hasYeskey });
    if (automation) return automation;

    const action = String(body.action || (body.content ? 'scan' : '')).trim().toLowerCase();

    if (action === 'status') return await status(base44, body);
    if (action === 'create') return await createKey(base44, req, body);
    if (action === 'regenerate') return await regenerateKey(base44, req, body);
    if (action === 'usage') return await usage(base44, req, body);
    if (action === 'scan') return await scan(base44, req, body);

    return Response.json(
      {
        error:
          'Unknown action. Use "status", "create" or "regenerate" with your account session, "usage" with your yeskey, or "scan" to check content.',
        docs: DOCS_URL
      },
      { status: 400 }
    );
  } catch (error) {
    console.log('developer api failed:', String(error && error.message));
    return Response.json({ error: 'The request could not be completed' }, { status: 500 });
  }
}