import { secrets } from "base44:runtime";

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