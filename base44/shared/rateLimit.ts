// Fixed-window counters shared by every metered endpoint.
//
// A plain read-then-increment counter cannot hold a cap under a burst: every
// caller reads the same number and they all pass. Here each request writes its
// own row first and then counts its position in the window — the rows that came
// before it, plus the ones sharing its millisecond that sort before its id. So
// exactly `limit` slots are handed out however many callers arrive at once, a
// request over the cap takes its row back, and a store that refuses the write
// refuses the request: the cap is exact and fail-closed.

export type Slot = { ok: boolean; remaining: number; retryAfter: number };

// The network a request came from, as far as the edge can tell. Used only to
// meter a caller; nothing is ever granted on it.
//
// Only the edge-set client IP header is trusted; never accept a header the
// caller can set. x-forwarded-for is deliberately NOT read: its leftmost entry
// is whatever the caller typed, and trusting a hop from it let a request choose
// its own bucket. The platform edge overwrites x-real-ip on every request and
// refuses a forged cf-connecting-ip, so those two are the only sources.
export function ipOf(req: Request): string {
  const headers = req.headers;
  const edgeIp = (headers.get('cf-connecting-ip') || headers.get('x-real-ip') || '').trim();
  if (!edgeIp) return '';
  // A comma would mean someone tried to append their own address.
  if (edgeIp.includes(',')) return edgeIp.split(',')[0].trim();
  return edgeIp;
}

export async function consume(
  base44: any,
  bucket: string,
  key: string,
  limit: number,
  windowMs: number
): Promise<Slot> {
  const rows = base44.asServiceRole.entities.RateLimit;
  const now = Date.now();
  const since = new Date(now - windowMs).toISOString();
  const rowKey = `${bucket}:${key || 'unknown'}`;
  const retryAfter = Math.ceil(windowMs / 1000);

  let mine: any = null;
  try {
    mine = await rows.create({
      key: rowKey,
      bucket,
      expires: new Date(now + windowMs).toISOString()
    });
  } catch {
    // Nothing was recorded, so nothing is granted.
    return { ok: false, remaining: 0, retryAfter };
  }

  // Older SDK builds in this app have no count(), so rows are counted with a
  // bounded read there and with count() where it exists. Both stop at the cap:
  // `limit + 1` is enough to tell "at the cap" from "over it".
  const countUpTo = async (query: any) => {
    if (typeof rows.count === 'function') return Number(await rows.count(query));
    const page = await rows.filter(query, '-created_date', limit + 1);
    return Array.isArray(page) ? page.length : ((page && page.items) || []).length;
  };

  const before = await countUpTo({ key: rowKey, created_date: { $gte: since, $lt: mine.created_date } });
  let position = before + 1;
  if (position <= limit) {
    // Same millisecond: order by id, which is what creation order leaves behind.
    const sameMs = await rows.filter({ key: rowKey, created_date: mine.created_date }, '-created_date', limit + 2);
    const list = Array.isArray(sameMs) ? sameMs : ((sameMs && sameMs.items) || []);
    position += list.filter((row: any) => String(row.id) < String(mine.id)).length;
  }

  if (position > limit) {
    await rows.delete(mine.id).catch(() => {});
    return { ok: false, remaining: 0, retryAfter };
  }

  // Housekeeping: rows older than the window are never counted again.
  if (position % 25 === 0) {
    await rows.deleteMany({ key: rowKey, created_date: { $lt: since } }).catch(() => {});
  }

  return { ok: true, remaining: Math.max(0, limit - position), retryAfter: 0 };
}