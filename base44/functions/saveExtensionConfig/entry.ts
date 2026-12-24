import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { readConfigRecord } from '../../shared/extensionConfigStore.ts';
import { requireOwner } from '../../shared/ownerAuth.ts';

// Owner-only editor for the live extension configuration. Publishes the
// values the extension fetches via extensionConfig — no store republish
// needed for these changes.
function clampNum(value, lo, hi, fallback) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    // Role alone is not trusted: a user record carries its own role, so the
    // owner check also requires a provider-verified identity and the allowlist.
    const owner = await requireOwner(base44, req);
    if (owner.response) return owner.response;

    const body = await req.json().catch(() => ({}));

    const trustedDomains = [...new Set(
      (Array.isArray(body.trusted_domains) ? body.trusted_domains : [])
        .map((d) => String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, ''))
        .filter((d) => d.length > 0 && d.length <= 100)
    )].slice(0, 2000);

    const config = {
      trusted_domains: trustedDomains,
      cache_days: clampNum(body.cache_days, 1, 90, 7),
      max_cache_entries: clampNum(body.max_cache_entries, 50, 5000, 500),
      announcement: String(body.announcement || '').trim().slice(0, 500),
      announcement_target: ['app', 'website', 'extension', 'all'].includes(body.announcement_target)
        ? body.announcement_target
        : 'all',
      announcement_expires: String(body.announcement_expires || '').trim().slice(0, 40)
    };

    const existing = await readConfigRecord(base44);
    if (existing) {
      await base44.asServiceRole.entities.ExtensionConfig.update(existing.id, config);
    } else {
      await base44.asServiceRole.entities.ExtensionConfig.create(config);
    }

    return Response.json({ ok: true, config });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}