/**
 * Browser only. The database lives on the device: the whole store (lib/db.ts) is
 * saved to localStorage after every change and loaded from it on start, so every
 * account on this device sees the same data, and it survives reloads, restarts and
 * redeploys. Nothing is kept on the server.
 *
 * Photos and certificate files are big (localStorage holds about 5 MB in all), so on
 * save each long `data:` URL is moved to IndexedDB and the saved JSON keeps only a
 * short reference to it; loading puts them back. The rest of the app never sees this.
 */

import { emptyStore, installStore, seedStore, store } from "@/lib/db";
import type { Store } from "@/lib/seed";

// Bumped when the demo data changes shape or size: every device then starts afresh.
const DB_KEY = "smartsafe.db.v5";
const OLD_KEYS = ["smartsafe.db.v1", "smartsafe.db.v2", "smartsafe.db.v3", "smartsafe.db.v4"];
/** Marks a value moved to IndexedDB. A control character, so no typed text can clash. */
const REF = "\u0000att:";
const INLINE_MAX = 2048;

// --- change notification (pages re-render when the data changes) ---

let version = 0;
const listeners = new Set<() => void>();

export function subscribeDb(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const dbVersion = () => version;

function notify() {
  version++;
  for (const l of listeners) l();
}

// --- attachments in IndexedDB ---

const IDB_NAME = "smartsafe-files";
const IDB_STORE = "files";

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

async function readAllFiles(): Promise<Map<string, string>> {
  const db = await openIdb();
  const files = new Map<string, string>();
  if (!db) return files;
  await new Promise<void>((resolve) => {
    const t = db.transaction(IDB_STORE, "readonly");
    const req = t.objectStore(IDB_STORE).openCursor();
    req.onsuccess = () => {
      const cur = req.result;
      if (!cur) return;
      files.set(String(cur.key), String(cur.value));
      cur.continue();
    };
    t.oncomplete = () => resolve();
    t.onerror = () => resolve();
  });
  db.close();
  return files;
}

async function writeFiles(put: Map<string, string>, keep: Set<string>): Promise<boolean> {
  const db = await openIdb();
  if (!db) return false;
  const ok = await new Promise<boolean>((resolve) => {
    const t = db.transaction(IDB_STORE, "readwrite");
    const s = t.objectStore(IDB_STORE);
    for (const [k, v] of put) s.put(v, k);
    // Drop files nothing points to any more.
    const keys = s.getAllKeys();
    keys.onsuccess = () => {
      for (const k of keys.result) if (!keep.has(String(k))) s.delete(k);
    };
    t.oncomplete = () => resolve(true);
    t.onerror = () => resolve(false);
    t.onabort = () => resolve(false);
  });
  db.close();
  return ok;
}

/** Short, stable key for a file's contents (53-bit hash plus length). */
function fileKey(s: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(36)}${(h1 >>> 0).toString(36)}-${s.length.toString(36)}`;
}

/** dataUrl → key, for files already saved, so a save doesn't re-hash them. */
const savedFiles = new Map<string, string>();
let idbWorks = true;

// --- load / save ---

let loaded = false;

/** Loads the database from this device, or seeds the demo data the first time. */
export async function loadDb(): Promise<void> {
  if (loaded) return;
  for (const k of OLD_KEYS) {
    try {
      if (localStorage.getItem(k) === null) continue;
      localStorage.removeItem(k);
      // Starting afresh means from the sign-in page, too.
      localStorage.removeItem("smartsafe.login-failures");
      localStorage.removeItem("smartsafe.session");
      sessionStorage.removeItem("smartsafe.session");
    } catch {}
  }
  const raw = safeGet(DB_KEY);
  if (!raw) {
    installStore(seedStore());
    loaded = true;
    await saveDb();
    return;
  }
  try {
    // JSON writes the marker's control character as the text "\u0000", so look for the
    // marker's readable part; reading the files costs little either way.
    const files = raw.includes("att:") ? await readAllFiles() : new Map<string, string>();
    const parsed = JSON.parse(raw, (_k, v) => {
      if (typeof v === "string" && v.startsWith(REF)) {
        const key = v.slice(REF.length);
        const data = files.get(key);
        if (data) savedFiles.set(data, key);
        return data;
      }
      return v;
    }) as Store;
    installStore({ ...emptyStore(), ...parsed });
  } catch {
    // Unreadable (an older or damaged copy): start again from the demo data, and save it
    // at once so the damaged copy is gone and every reload sees the same data.
    installStore(seedStore());
    loaded = true;
    await saveDb();
    return;
  }
  loaded = true;
  notify();
}

let saving: Promise<void> = Promise.resolve();

/** Saves the whole database to this device and re-renders what's on screen. */
export function saveDb(): Promise<void> {
  notify();
  // Saves run one after another, so an older copy can never overwrite a newer one.
  saving = saving.then(writeNow, writeNow);
  return saving;
}

async function writeNow() {
  const put = new Map<string, string>();
  const keep = new Set<string>();
  const json = JSON.stringify(store, (_k, v) => {
    if (idbWorks && typeof v === "string" && v.length > INLINE_MAX && v.startsWith("data:")) {
      let key = savedFiles.get(v);
      if (!key) {
        key = fileKey(v);
        put.set(key, v);
      }
      keep.add(key);
      return REF + key;
    }
    return v;
  });
  if (put.size > 0 || keep.size > 0 || savedFiles.size > 0) {
    if (!(await writeFiles(put, keep))) {
      // No IndexedDB on this browser: keep files inline instead.
      idbWorks = false;
      return writeNow();
    }
    for (const [k, v] of put) savedFiles.set(v, k);
    for (const [v, k] of savedFiles) if (!keep.has(k)) savedFiles.delete(v);
  }
  try {
    localStorage.setItem(DB_KEY, json);
    storageFull = false;
  } catch {
    storageFull = true;
    window.dispatchEvent(new Event(STORAGE_FULL_EVENT));
  }
}

export const STORAGE_FULL_EVENT = "smartsafe:storage-full";
let storageFull = false;
export const isStorageFull = () => storageFull;

/** Throws away everything on this device and starts again from the demo data. */
export async function resetDb(): Promise<void> {
  try {
    localStorage.removeItem("smartsafe.login-failures");
  } catch {}
  installStore(seedStore());
  await saveDb();
}

/** Another tab on this device saved: pick up its copy so both show the same data. */
export async function reloadFromStorage(): Promise<void> {
  loaded = false;
  await loadDb();
}

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export const DB_STORAGE_KEY = DB_KEY;
