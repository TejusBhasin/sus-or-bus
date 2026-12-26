// The browser half of the human check.
//
// The puzzle itself comes from the server; the browser only has to find a nonce
// whose SHA-256 digest starts with a few zeros. That costs an ordinary machine
// a fraction of a second, and costs a script that has to solve it again on every
// attempt more. It is one layer, never the gate on its own.

export async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function solvePow(seed, difficulty) {
  const target = '0'.repeat(Math.max(1, Number(difficulty) || 3));
  const batch = 400;
  for (let start = 0; start < 2000000; start += batch) {
    const hashes = await Promise.all(
      Array.from({ length: batch }, (_, i) =>
        sha256Hex(`${seed}:${start + i}`).then((hash) => (hash.startsWith(target) ? String(start + i) : null))
      )
    );
    const hit = hashes.find(Boolean);
    if (hit) return hit;
  }
  return null;
}