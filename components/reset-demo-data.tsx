"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { resetDb } from "@/lib/local-db";

/**
 * Starts the demo again: throws away everything saved on this device and loads fresh
 * demo data dated from today. Two taps, so it can't happen by accident.
 */
export function ResetDemoData({ className = "", afterReset }: { className?: string; afterReset?: string }) {
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);

  const onClick = async () => {
    if (!armed) {
      setArmed(true);
      setTimeout(() => setArmed(false), 5000);
      return;
    }
    setBusy(true);
    await resetDb();
    setBusy(false);
    setArmed(false);
    if (afterReset) router.push(afterReset);
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className={`min-h-10 rounded-full px-4 text-sm font-semibold ring-1 disabled:opacity-60 ${
        armed ? "bg-status-critical text-white ring-status-critical" : "text-body ring-border hover:bg-surface-muted"
      } ${className}`}
    >
      {busy ? "Resetting…" : armed ? "Tap again to erase all changes" : "Reset demo data"}
    </button>
  );
}
