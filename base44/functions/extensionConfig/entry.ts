import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { readConfigRecord } from '../../shared/extensionConfigStore.ts';

// An announcement carries its own end date, and the expiry is enforced here so
// the note stops reaching every installed extension on time without a new build.
function liveAnnouncement(record) {
  const text = String(record.announcement || '');
  if (!text) return '';
  const until = Date.parse(String(record.announcement_expires || ''));
  if (Number.isFinite(until) && until < Date.now()) return '';
  return text;
}

// Public, read-only live configuration for the published browser extension.
// The extension fetches this and merges it over its baked-in defaults. It is
// DATA only — never code — which keeps the extension compliant with the
// Chrome Web Store's remote-code policy: the owner can change these values
// (trusted domains, scan cache settings, popup announcement) without
// republishing, because no executable logic is downloaded.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    // Deliberately public read of non-sensitive settings; the entity itself
    // stays admin-only so it can only be changed through saveExtensionConfig.
    const record = await readConfigRecord(base44);
    return Response.json({
      config: record
        ? {
            trusted_domains: record.trusted_domains || [],
            cache_days: record.cache_days,
            max_cache_entries: record.max_cache_entries,
            announcement: liveAnnouncement(record)
          }
        : {},
      version: record ? String(record.updated_date || record.created_date || '') : ''
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}