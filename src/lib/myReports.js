// The verdicts a person created on this device. Reports are written by the
// scanner's server-side function, so they are not owned by a user account;
// this list is what makes "your history" actually yours. It never leaves the
// device and it is never used to look anything up but these ids.
const KEY = 'susbus_my_reports';
const MAX = 200;

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((id) => typeof id === 'string' && id) : [];
  } catch {
    return [];
  }
}

export function rememberReport(id) {
  if (!id || typeof id !== 'string') return;
  const next = [id, ...read().filter((x) => x !== id)].slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage full or blocked: history simply stays as it was
  }
}

export function getRememberedReports() {
  return read();
}

export function forgetReport(id) {
  if (!id) return;
  const next = read().filter((x) => x !== id);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage blocked: the entry stays until it is cleared
  }
}

export function forgetReports() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing to clear
  }
}