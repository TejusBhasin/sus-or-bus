import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { refreshBlocklist } from '../../shared/ipIntel.ts';

// Refreshes the cloud/datacenter range list the human gate uses to decide who
// gets asked for verification. The scan itself never depends on this: an empty
// or stale list simply asks fewer people.
//
// Called by the "Refresh network list" workflow every three weeks, and by the
// owner by hand. A workflow calls a function as its creator (an app admin), so
// this follows the documented workflow contract: a signed-in admin, or nobody.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((error) => (error && error.status === 401 ? null : Promise.reject(error)));
    if (!user) return Response.json({ error: 'Sign in first' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Owner access only' }, { status: 403 });

    const result = await refreshBlocklist(base44);
    return Response.json(result, { status: result.ok ? 200 : 502 });
  } catch (error) {
    console.log('ip list refresh failed:', String(error && error.message));
    return Response.json({ error: 'The network list could not be refreshed' }, { status: 500 });
  }
}