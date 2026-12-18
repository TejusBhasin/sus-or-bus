import { createClientFromRequest } from 'npm:@base44/sdk@0.8.67';

// Reads saved reports for the app's own screens.
//
// A report holds the exact text a visitor pasted in, so the entity's rules let
// only admins read it. This endpoint is the one deliberate door, and it opens
// only for a report whose id the caller already holds: an id is a random
// 24-character value, the app puts it in the /report/<id> link it shares, and a
// device keeps the ids of its own checks. Nothing can be listed, searched or
// paged through, and an id that does not exist returns nothing.
//
//   { id }              one report, for the report page and every share link
//   { ids: [...] }      up to 200 reports, for this device's history and export
//   { action: 'stats' } per-day verdict counts and average scores, no content

const ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
const MAX_IDS = 200;

function cleanIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    const id = String(item || '').trim();
    if (ID_PATTERN.test(id) && !out.includes(id)) out.push(id);
    if (out.length >= MAX_IDS) break;
  }
  return out;
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const reports = base44.asServiceRole.entities.Report;

    if (body?.action === 'stats') {
      const res = await reports.aggregate({
        groupBy: 'verdict',
        dateBucket: { field: 'created_date', unit: 'day' },
        avg: 'score'
      });
      return Response.json({ rows: (res && res.rows) || [] });
    }

    const single = typeof body?.id === 'string' ? body.id.trim() : '';
    if (single) {
      if (!ID_PATTERN.test(single)) return Response.json({ report: null });
      const report = await reports.get(single).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      return Response.json({ report: report || null });
    }

    const ids = cleanIds(body?.ids);
    if (!ids.length) return Response.json({ reports: [] });
    const found = await reports.filter({ id: { $in: ids } }, '-created_date', MAX_IDS);
    return Response.json({ reports: Array.isArray(found) ? found : (found && found.items) || [] });
  } catch (error) {
    return Response.json({ error: (error && error.message) || 'Could not read that report' }, { status: 500 });
  }
}