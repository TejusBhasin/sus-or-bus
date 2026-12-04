// The live extension configuration is a single record and the newest one wins.
// Read without query options: older SDK versions send an options object as
// filters and the request is rejected, so the plain list works on every one.

export async function readConfigRecord(base44) {
  const result = await base44.asServiceRole.entities.ExtensionConfig.list();
  const rows = Array.isArray(result) ? result : result?.items || [];
  const sorted = [...rows].sort((a, b) =>
    String(b.created_date || '').localeCompare(String(a.created_date || ''))
  );
  return sorted[0] || null;
}