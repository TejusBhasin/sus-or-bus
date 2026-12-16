import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { PASS_MINUTES, PASS_MAX_USES, PASSES_PER_HOUR, ipOf } from '../../shared/apiGate.ts';

// Issues the short-lived pass the app's own pages and the browser extension
// send with a scan. This is the only way an anonymous visitor's browser gets
// through the scanner's gate: a header such as Origin or Referer can be copied
// by any script, so it proves nothing, while a pass is minted here, expires in
// minutes, allows a fixed number of scans and is capped per network.
//
// Nothing secret is needed to ask for one; the cap below is what stops a script
// from turning the free scanner into an unmetered API.

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

function makeCode(length = 48) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const ip = ipOf(req);

    // One network gets a limited number of passes an hour, so the ceiling on
    // free scans is a few hundred an hour instead of none at all.
    if (ip) {
      const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const recent = await base44.asServiceRole.entities.ScanPass.filter(
        { ip, created_date: { $gte: since } },
        '-created_date',
        200
      );
      const rows = Array.isArray(recent) ? recent : [];
      if (rows.length >= PASSES_PER_HOUR) {
        return Response.json(
          { error: 'Too many checks from this network in the last hour. Try again shortly.' },
          { status: 429 }
        );
      }
    }

    const code = makeCode();
    const expires = new Date(Date.now() + PASS_MINUTES * 60 * 1000).toISOString();
    await base44.asServiceRole.entities.ScanPass.create({
      code,
      ip,
      expires,
      uses: 0,
      max_uses: PASS_MAX_USES
    });

    return Response.json({ pass: code, expires, scans: PASS_MAX_USES });
  } catch (error) {
    console.log('scan pass failed:', String(error && error.message));
    return Response.json({ error: 'A scan pass could not be issued. Try again.' }, { status: 500 });
  }
}