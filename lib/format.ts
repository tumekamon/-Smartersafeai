export function timeAgo(ms: number, now = Date.now()) {
  const diff = Math.max(0, now - ms);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 14) return `${day}d ago`;
  return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function shortDate(value: string | number) {
  // A bare date ("2026-12-04") is a calendar day, not a moment: show that day in every time zone.
  const dateOnly = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(dateOnly && { timeZone: "UTC" }) });
}

export function shortDateTime(value: string | number) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export function currency(value: number) {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

/** A date ("2026-12-04") and time ("14:30") typed on this device, as a moment; undefined if not valid. */
export function parseLocalDateTime(date: FormDataEntryValue | null, time: FormDataEntryValue | null): Date | undefined {
  const d = String(date ?? "");
  const t = String(time ?? "") || "00:00";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^\d{2}:\d{2}$/.test(t)) return undefined;
  const at = new Date(`${d}T${t}`);
  return Number.isNaN(at.getTime()) ? undefined : at;
}

/** Today's date and the current time on this device, for date/time inputs. */
export function localDateTimeParts(at = new Date()): { date: string; time: string } {
  const pad = (n: number) => String(n).padStart(2, "0");
  return { date: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`, time: `${pad(at.getHours())}:${pad(at.getMinutes())}` };
}
