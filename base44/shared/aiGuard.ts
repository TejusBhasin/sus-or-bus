// "No AI, no automation" as an actual server check.
//
// Honest limit: a User-Agent string is sent by the caller and can be typed to
// say anything. This is defence in depth, never the only gate — the human gate,
// the yeskey gate, the account proof and the rate limits are what actually hold
// the line. It stops the tools that do not bother to lie: AI crawlers, agent
// frameworks, headless browsers and plain scripts.

// Named AI crawlers, agent browsers and agent frameworks. Always refused.
export const AI_AGENT_RE =
  /(GPTBot|ChatGPT-User|OAI-SearchBot|OpenAI|ClaudeBot|Claude-User|Claude-SearchBot|Anthropic|Perplexity|CCBot|Bytespider|meta-externalagent|Google-Extended|Applebot-Extended|cohere-ai|AI2Bot|Diffbot|ImagesiftBot|YouBot|Phind|Manus|AgentMail|agentmail|AutoGPT|LangChain|gorkie)/i;

// Scripted HTTP clients and headless browsers. Refused everywhere except on the
// public yeskey API, where a developer is documented to call us from a script.
export const SCRIPT_RE =
  /(Playwright|Puppeteer|Selenium|HeadlessChrome|python-requests|python-urllib|aiohttp|httpx|node-fetch|undici|axios|curl|wget|Go-http-client|okhttp)/i;

export function looksAutomated(userAgent) {
  const ua = String(userAgent || '');
  return AI_AGENT_RE.test(ua) || SCRIPT_RE.test(ua);
}

const REFUSAL = { error: 'Automated and AI access is not permitted on Sus or Bus.' };

// Returns a Response to send back, or null to let the request continue.
//   allowScripts    — the public yeskey API: documented curl/node callers pass.
//   requireUserAgent — write endpoints: a missing User-Agent is refused too.
export function blockAutomation(req, options = {}) {
  const { allowScripts = false, requireUserAgent = false } = options;
  const ua = (req.headers.get('user-agent') || '').trim();
  if (!ua) {
    if (requireUserAgent) {
      return Response.json(
        { error: 'Requests without a User-Agent are not accepted.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    return null;
  }
  if (AI_AGENT_RE.test(ua)) {
    return Response.json(REFUSAL, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!allowScripts && SCRIPT_RE.test(ua)) {
    return Response.json(REFUSAL, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  return null;
}

// One place for the body rules every function shares: a hard size cap before
// the body is parsed, and a JSON parse that answers 400 instead of throwing.
export const MAX_BODY_CHARS = 256 * 1024;

export async function readBody(req) {
  let raw = '';
  try {
    raw = await req.text();
  } catch {
    return { response: Response.json({ error: 'Bad request' }, { status: 400 }) };
  }
  if (raw.length > MAX_BODY_CHARS) {
    return { response: Response.json({ error: 'Request too large' }, { status: 413 }) };
  }
  if (!raw.trim()) return { body: {} };
  try {
    const parsed = JSON.parse(raw);
    return { body: parsed && typeof parsed === 'object' ? parsed : {} };
  } catch {
    return { response: Response.json({ error: 'Bad request' }, { status: 400 }) };
  }
}

// A hidden form field only a script fills in. A person never sees it, so a
// filled one is a bot — answered with the same generic error as bad input.
export function honeypotTripped(body) {
  return !!(body && typeof body.website === 'string' && body.website.trim());
}