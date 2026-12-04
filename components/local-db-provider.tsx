"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DB_STORAGE_KEY, STORAGE_FULL_EVENT, loadDb, reloadFromStorage, resetDb } from "@/lib/local-db";
import { ACTION_ERROR_EVENT, setNavigator } from "@/lib/client-actions";
import { BrandMark } from "@/components/ui/brand-mark";

/**
 * Wraps every page. The database lives on this device (lib/local-db.ts), so nothing
 * renders until it has been loaded; the server only ever sends this loading frame.
 * Also keeps open tabs in step: a change saved in one tab shows in the others.
 */
export function LocalDbProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [full, setFull] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  useEffect(() => {
    setNavigator((to) => router.push(to));
  }, [router]);

  useEffect(() => {
    let live = true;
    loadDb().then(() => live && setReady(true));
    const onStorage = (e: StorageEvent) => {
      if (e.key === DB_STORAGE_KEY) reloadFromStorage();
    };
    const onFull = () => setFull(true);
    let hide: ReturnType<typeof setTimeout> | undefined;
    const onRefusal = (e: Event) => {
      setRefusal((e as CustomEvent<string>).detail);
      clearTimeout(hide);
      hide = setTimeout(() => setRefusal(null), 7000);
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(STORAGE_FULL_EVENT, onFull);
    window.addEventListener(ACTION_ERROR_EVENT, onRefusal);
    return () => {
      live = false;
      clearTimeout(hide);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(STORAGE_FULL_EVENT, onFull);
      window.removeEventListener(ACTION_ERROR_EVENT, onRefusal);
    };
  }, []);

  if (!ready) {
    return (
      <div className="flex min-h-screen flex-1 items-center justify-center bg-background" aria-busy="true">
        <BrandMark size={44} />
        <span className="sr-only">Loading</span>
      </div>
    );
  }

  return (
    <>
      {children}
      {refusal && (
        <div role="alert" className="fixed inset-x-4 top-4 z-50 flex items-start gap-3 rounded-2xl border border-status-critical/30 bg-surface p-3 pl-4 text-sm shadow-xl lg:inset-x-auto lg:right-6 lg:w-96">
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-status-critical">That wasn&apos;t saved</span>
            <span className="block text-body">{refusal}</span>
          </span>
          <button type="button" onClick={() => setRefusal(null)} aria-label="Close" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-body hover:bg-surface-muted">
            ×
          </button>
        </div>
      )}
      {full && (
        <div role="alert" className="fixed inset-x-4 top-4 z-50 flex items-center gap-3 rounded-2xl bg-foreground p-3 pl-4 text-sm text-background shadow-xl lg:inset-x-auto lg:right-6 lg:w-96">
          <span className="min-w-0 flex-1">
            <span className="block font-bold">This device&apos;s storage is full</span>
            <span className="block opacity-75">The last change wasn&apos;t saved. Reset the demo data to free space.</span>
          </span>
          <button
            type="button"
            onClick={() => resetDb().then(() => setFull(false))}
            className="min-h-10 shrink-0 rounded-xl bg-background px-3 font-bold text-foreground"
          >
            Reset
          </button>
        </div>
      )}
    </>
  );
}
