/**
 * Slows down password guessing: after 5 failed sign-ins for one email, further tries are
 * refused until the 15-minute window passes. Failures are kept in localStorage, so a page
 * reload doesn't reset the count. (MVP: anyone with the device can clear it; real limits
 * come with the server.)
 */

const WINDOW_MS = 15 * 60 * 1000;
const KEY = "smartsafe.login-failures";
const maxFailures = (key: string) => (key.startsWith("ip:") ? 30 : 5);

function load(): Record<string, number[]> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, number[]>;
  } catch {
    return {};
  }
}

function save(all: Record<string, number[]>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {}
}

function recent(all: Record<string, number[]>, key: string, now: number) {
  return (all[key] ?? []).filter((t) => now - t < WINDOW_MS);
}

export function isLockedOut(keys: string[], now = Date.now()) {
  const all = load();
  return keys.some((k) => recent(all, k, now).length >= maxFailures(k));
}

export function recordFailure(keys: string[], now = Date.now()) {
  const all = load();
  for (const k of keys) all[k] = [...recent(all, k, now), now];
  save(all);
}

export function clearFailures(keys: string[]) {
  const all = load();
  for (const k of keys) delete all[k];
  save(all);
}
