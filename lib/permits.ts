import { getProject, getUser, listPermits } from "@/lib/db";
import { permitState } from "@/lib/metrics";
import type { Permit } from "@/lib/types";

export const PERMIT_STATE = {
  active: { label: "Active", badge: "badge-good" },
  closed: { label: "Closed", badge: "badge-neutral" },
  expired: { label: "Expired, not closed", badge: "badge-serious" },
  upcoming: { label: "Scheduled", badge: "badge-info" },
} as const;

const DAY = 86_400_000;

/** Permits that started in the last `days` (or are scheduled), on these sites. */
export function permitReport(companyId: string, siteIds: Set<string>, opts: { days: number; type?: string; now: number }) {
  const all = listPermits(companyId).filter((p) => siteIds.has(p.projectId) && Date.parse(p.startsAt) >= opts.now - opts.days * DAY);
  const rows = all.filter((p) => !opts.type || p.type === opts.type);
  const state = (p: Permit) => permitState(p, opts.now);
  const count = (s: ReturnType<typeof state>) => rows.filter((p) => state(p) === s).length;
  const types = new Map<string, number>();
  for (const p of all) types.set(p.type, (types.get(p.type) ?? 0) + 1);
  return {
    rows: rows.map((p) => {
      const by = getUser(p.issuedById);
      return { permit: p, state: state(p), site: getProject(p.projectId)?.shortName ?? "", issuedBy: by ? `${by.firstName} ${by.lastName}` : "" };
    }),
    total: rows.length,
    active: count("active"),
    expired: count("expired"),
    closedLate: rows.filter((p) => p.closedAt && Date.parse(p.closedAt) > Date.parse(p.expiresAt)).length,
    byType: [...types].map(([type, n]) => ({ type, count: n })).sort((a, b) => b.count - a.count),
  };
}
