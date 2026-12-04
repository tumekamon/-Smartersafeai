import type { SessionPayload } from "@/lib/types";

/**
 * Browser only. Who is signed in, kept on this device next to the data (lib/local-db.ts).
 *
 * Each tab remembers its own person (sessionStorage), so two tabs can show two accounts
 * side by side for a walk-through: report as the worker in one, approve as the
 * supervisor in the other. A new tab starts as whoever signed in last (localStorage).
 */

const KEY = "smartsafe.session";
const MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7;

function read(storage: Storage | undefined): SessionPayload | null {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return null;
    const payload = JSON.parse(raw) as SessionPayload;
    return payload.exp > Date.now() ? payload : null;
  } catch {
    return null;
  }
}

const tab = () => (typeof window === "undefined" ? undefined : window.sessionStorage);
const device = () => (typeof window === "undefined" ? undefined : window.localStorage);

export function createSession(userId: string) {
  const now = Date.now();
  const raw = JSON.stringify({ userId, iat: now, exp: now + MAX_AGE_MS } satisfies SessionPayload);
  try {
    tab()?.setItem(KEY, raw);
    device()?.setItem(KEY, raw);
  } catch {}
}

export function getSession(): SessionPayload | null {
  return read(tab()) ?? read(device());
}

export function deleteSession() {
  try {
    tab()?.removeItem(KEY);
    device()?.removeItem(KEY);
  } catch {}
}
