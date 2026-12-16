import { base44 } from '@/api/base44Client';

// One way to reach a backend function. Some screens imported
// '@/functions/<name>', a path that does not exist in this app, so those
// modules failed to load and took their pages down with them.
export function invoke(name, payload = {}) {
  return base44.functions.invoke(name, payload);
}