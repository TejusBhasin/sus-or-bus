import { secrets } from "base44:runtime";
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { consume, ipOf } from '../../shared/rateLimit.ts';

// The /admin page opens with the EXA secret as its password. The secret never
// leaves the server — the page only asks this function whether the entry matched.
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export default async function (req: Request): Promise<Response> {
  try {
    const { password } = await req.json().catch(() => ({}));
    // Ten attempts a quarter hour from one network: guessing is the only way
    // in, so guessing is what gets metered.
    const slot = await consume(createClientFromRequest(req), 'admin-gate', ipOf(req), 10, 15 * 60 * 1000);
    if (!slot.ok) {
      return Response.json(
        { error: "Too many attempts. Try again later." },
        { status: 429, headers: { 'Retry-After': String(slot.retryAfter) } }
      );
    }
    if (typeof password !== "string" || password.length === 0) {
      return Response.json({ error: "Password required" }, { status: 400 });
    }
    const expected = secrets.get("EXA");
    if (!expected) {
      return Response.json({ error: "Admin access is not set up yet" }, { status: 500 });
    }
    if (!safeEqual(password, expected)) {
      return Response.json({ error: "Wrong password" }, { status: 401 });
    }
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}