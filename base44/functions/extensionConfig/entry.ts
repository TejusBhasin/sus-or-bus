import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { readConfigRecord } from '../../shared/extensionConfigStore.ts';

const TARGETS = ['app', 'website', 'extension', 'all'];

// An announcement carries its own end date, and the expiry is enforced here so
// the note stops reaching every installed extension on time without a new build.
function liveAnnouncement(record) {
  const text = String(record.announcement || '');
  if (!text) return '';
  const until = Date.parse(String(record.announcement_expires || ''));
  if (Number.isFinite(until) && until < Date.now()) return '';
  return text;
}

// A note written before the target field existed was an extension-only note,
// so a missing target keeps it that way instead of suddenly popping up on the
// site for every visitor.
function targetOf(record) {
  const value = String((record && record.announcement_target) || '');
  return TARGETS.includes(value) ? value : 'extension';
}

// Public, read-only live configuration for the published browser extension and
// for the site's own announcement popup. The extension fetches this and merges
// it over its baked-in defaults. It is DATA only — never code — which keeps the
// extension compliant with the Chrome Web Store's remote-code policy: the owner
// changes these values in the dataset (trusted domains, cache settings, the
// announcement and where it pops up) without republishing.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    // Deliberately public read of non-sensitive settings; the entity itself
    // stays admin-only, so the record is only ever changed in the datasets.
    const record = await readConfigRecord(base44);
    const target = targetOf(record);
    const announcement = record ? liveAnnouncement(record) : '';

    return Response.json({
      config: record
        ? {
            trusted_domains: record.trusted_domains || [],
            cache_days: record.cache_days,
            max_cache_entries: record.max_cache_entries,
            // The extension's own popup only sees notes aimed at it, so its
            // existing behaviour needs no change.
            announcement: target === 'extension' || target === 'all' ? announcement : '',
            // The site (and the installed app) shows notes aimed at app, website
            // or every surface.
            site_announcement: target === 'app' || target === 'website' || target === 'all' ? announcement : '',
            announcement_target: target
          }
        : {},
      version: record ? String(record.updated_date || record.created_date || '') : ''
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}