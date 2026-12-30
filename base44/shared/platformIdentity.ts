// Who is calling, according to the platform itself.
//
// A function can read the platform session a request carries and ask the
// platform for the user behind it. Nothing here is taken from what the browser
// says about itself: a signed-out request, a rejected session and a service
// account all resolve to ''. Only a platform-verified address comes back.
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { isProvenPlatformUser } from './accountAuth.ts';

const readUser = (client: any) =>
  client.auth.me().catch((e: any) => (e.status === 401 || e.status === 403 ? null : Promise.reject(e)));

// The verified email of the signed-in platform user, lowercased, or '' when
// there is no proven platform identity on this request. `fallbackToken` lets a
// page hand over the session token it holds; the platform still validates it.
export async function provenPlatformEmail(req: Request, fallbackToken?: string): Promise<string> {
  let user: any = null;
  try {
    user = await readUser(createClientFromRequest(req));
  } catch {
    user = null;
  }

  if ((!user || !user.email) && typeof fallbackToken === 'string' && fallbackToken.length >= 10) {
    try {
      const headers = new Headers(req.headers);
      headers.set('authorization', `Bearer ${fallbackToken}`);
      user = await readUser(createClientFromRequest(new Request(req.url, { method: 'GET', headers })));
    } catch {
      user = null;
    }
  }

  if (!user || !user.email) return '';
  if (!isProvenPlatformUser(user)) return '';
  return String(user.email).trim().toLowerCase();
}