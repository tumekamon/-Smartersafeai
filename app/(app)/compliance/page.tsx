"use client";

import { use } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import { getProject, getUser, listCertifications, listGcNotices, listInspections, listPermits, listPpeItems, listUsers } from "@/lib/db";
import {
  certStatus,
  equipmentSummary,
  permitState,
  permitSummary,
  ppeStatus,
  ppeSummary,
  trainingSummary,
  type CertStatus,
} from "@/lib/metrics";
import { currency, shortDate, shortDateTime } from "@/lib/format";
import { PERMIT_STATE } from "@/lib/permits";
import type { CertificationType, Permit } from "@/lib/types";
import { Donut } from "@/components/viz/donut";
import { Avatar } from "@/components/ui/avatar";
import { IconArrowRight } from "@/components/ui/icons";
import { nowMs } from "@/lib/time";
import { seesAllSites } from "@/lib/scope";
import { workingPeople, workingSiteIds } from "@/lib/site-focus";

/**
 * What this person may see: the whole company for L1/L2 and clients; for supervisors
 * and workers only their own sites and the people on those sites' crews.
 */
type Scope = { companyId: string; siteIds?: Set<string>; userIds?: Set<string> };

const DAY = 86_400_000;

const CERT_COLUMNS: { type: CertificationType; short: string }[] = [
  { type: "Electrical Safety (NFPA 70E)", short: "NFPA 70E" },
  { type: "LOTO Authorized", short: "LOTO" },
  { type: "HAZCOM", short: "HAZCOM" },
  { type: "First Aid / CPR", short: "First aid" },
  { type: "Fall Protection", short: "Fall prot." },
  { type: "Aerial Lift Operator", short: "Aerial lift" },
];

const statusRank: Record<CertStatus, number> = { expired: 0, expiring: 1, current: 2 };
const noticeTone = { open: "badge-warning", acknowledged: "badge-info", resolved: "badge-good" } as const;

export default function CompliancePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = useCurrentUser();
  const { tab = "training" } = use(searchParams);
  const caps = getCapabilities(user);
  const scope: Scope = seesAllSites(user)
    ? { companyId: user.companyId }
    : // Supervisors: their sites. Workers: just their working site.
      { companyId: user.companyId, siteIds: workingSiteIds(user), userIds: new Set(workingPeople(user).map((u) => u.id)) };

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight">Compliance</h1>

      <StatusTiles scope={scope} active={tab} />

      <div className="flex flex-wrap items-center justify-end gap-4 empty:hidden">
        
        {tab === "training" && caps.canManageCompliance && <Link href="/compliance/training/new" className="rounded-lg bg-sidebar-accent px-4 py-1.5 text-sm font-semibold text-white">+ Log training</Link>}
        {tab === "permits" && caps.canViewReports && <Link href="/reports/permits" className="rounded-lg px-4 py-1.5 text-sm font-semibold ring-1 ring-border hover:bg-surface-muted">Permit report</Link>}
        {tab === "permits" && caps.canManageCompliance && <Link href="/compliance/permits/new" className="rounded-lg bg-sidebar-accent px-4 py-1.5 text-sm font-semibold text-white">+ Issue permit</Link>}
        {tab === "ppe" && caps.canManageSettings && <Link href="/compliance/ppe/new" className="rounded-lg bg-sidebar-accent px-4 py-1.5 text-sm font-semibold text-white">+ Receive PPE</Link>}
        {tab === "equipment" && caps.canManageSettings && <Link href="/compliance/equipment/new" className="rounded-lg bg-sidebar-accent px-4 py-1.5 text-sm font-semibold text-white">+ Add asset</Link>}
        {tab === "notices" && caps.canManageCompliance && <Link href="/compliance/notices/new" className="rounded-lg bg-sidebar-accent px-4 py-1.5 text-sm font-semibold text-white">+ Raise notice</Link>}
      </div>

      {tab === "training" && <Training scope={scope} />}
      {tab === "permits" && <Permits scope={scope} />}
      {tab === "ppe" && <Ppe companyId={user.companyId} />}
      {tab === "equipment" && <Equipment scope={scope} />}
      {tab === "notices" && <Notices scope={scope} />}
    </div>
  );
}

type Tone = "good" | "warning" | "critical";
const toneBg: Record<Tone, string> = {
  good: "var(--status-good)",
  warning: "var(--status-warning)",
  critical: "var(--status-critical)",
};

/** One tile per area: the number that matters and a red / amber / green state, tapped to open it. */
function StatusTiles({ scope, active }: { scope: Scope; active: string }) {
  const { companyId, siteIds, userIds } = scope;
  const training = trainingSummary(companyId, undefined, userIds);
  const permits = permitSummary(companyId, siteIds);
  const ppe = ppeSummary(companyId);
  const equipmentDown = equipmentSummary(companyId, siteIds).filter((r) => r.failed).length;
  const openNotices = scopedNotices(scope).filter((n) => n.status === "open").length;

  const tiles: { id: string; label: string; value: number; sub: string; tone: Tone }[] = [
    {
      id: "training",
      label: "Training",
      value: training.expired + training.expiring,
      sub: training.expired ? `${training.expired} expired` : training.expiring ? "expiring soon" : "all valid",
      tone: training.expired ? "critical" : training.expiring ? "warning" : "good",
    },
    {
      id: "permits",
      label: "Permits",
      value: permits.expiredOpen || permits.active,
      sub: permits.expiredOpen ? "expired, not closed" : "active now",
      tone: permits.expiredOpen ? "critical" : "good",
    },
    {
      id: "ppe",
      label: "PPE",
      value: ppe.lowCount,
      sub: ppe.lowCount ? "below reorder point" : "stock OK",
      tone: ppe.lowCount ? "warning" : "good",
    },
    {
      id: "equipment",
      label: "Equipment",
      value: equipmentDown,
      sub: equipmentDown ? "failed last check" : "all passing",
      tone: equipmentDown ? "critical" : "good",
    },
    {
      id: "notices",
      label: "GC notices",
      value: openNotices,
      sub: openNotices ? "open" : "none open",
      tone: openNotices ? "warning" : "good",
    },
  ];

  return (
    <nav aria-label="Compliance areas" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
      {tiles.map((t) => {
        const on = t.id === active;
        return (
          <Link
            key={t.id}
            href={`/compliance?tab=${t.id}`}
            aria-current={on ? "page" : undefined}
            className={`relative flex min-h-24 flex-col justify-between gap-2 overflow-hidden rounded-2xl p-4 transition-shadow ${
              on ? "bg-foreground text-background" : "card hover:shadow-md"
            }`}
          >
            <span className="flex items-center gap-2 text-sm font-bold">
              <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ background: toneBg[t.tone] }} />
              {t.label}
            </span>
            <span className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold leading-none">{t.value}</span>
              <span className={`text-xs font-semibold ${on ? "opacity-80" : "text-foreground/60"}`}>{t.sub}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

function Training({ scope }: { scope: Scope }) {
  const { companyId, userIds } = scope;
  const now = nowMs();
  const summary = trainingSummary(companyId, undefined, userIds);
  const certs = listCertifications(companyId).filter((c) => !userIds || userIds.has(c.userId));
  const people = listUsers(companyId).filter((u) => certs.some((c) => c.userId === u.id));
  const rows = people
    .map((p) => {
      const mine = certs.filter((c) => c.userId === p.id);
      const worst = Math.min(...mine.map((c) => statusRank[certStatus(c.expiresOn, now)]));
      return { person: p, mine, worst };
    })
    .sort((a, b) => a.worst - b.worst || a.person.lastName.localeCompare(b.person.lastName));

  return (
    <div className="space-y-5">
      <section className="card flex flex-wrap items-center gap-8 p-5">
        <Donut
          size={120}
          stroke={14}
          center={`${Math.round(summary.compliantPercent)}%`}
          caption="valid"
          segments={[
            { label: "Current", value: summary.current, color: "var(--status-good)" },
            { label: "Expiring in 30 days", value: summary.expiring, color: "var(--status-warning)" },
            { label: "Expired", value: summary.expired, color: "var(--status-critical)" },
          ]}
        />
        <div className="grid flex-1 grid-cols-3 gap-4 text-center sm:max-w-md">
          {[
            { v: summary.current, l: "Current", c: "var(--status-good)" },
            { v: summary.expiring, l: "Expiring in 30 days", c: "var(--status-warning)" },
            { v: summary.expired, l: "Expired", c: "var(--status-critical)" },
          ].map((s) => (
            <div key={s.l}>
              <p className="text-3xl font-semibold" style={{ color: s.c }}>{s.v}</p>
              <p className="mt-0.5 text-xs text-foreground/50">{s.l}</p>
            </div>
          ))}
        </div>
      </section>

      <ul className="space-y-2.5 md:hidden">
        {rows.map(({ person, mine }) => (
          <li key={person.id} className="card p-4">
            <div className="mb-3 flex items-center gap-3">
              <Avatar person={person} size={36} />
              <div className="min-w-0">
                <p className="truncate text-[15px] font-bold">{person.firstName} {person.lastName}</p>
                <p className="truncate text-xs text-foreground/55">{person.title}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {mine.map((c) => {
                const st = certStatus(c.expiresOn, now);
                const days = Math.round((new Date(c.expiresOn).getTime() - now) / DAY);
                const short = CERT_COLUMNS.find((col) => col.type === c.type)?.short ?? c.type;
                return (
                  <span key={c.id} className={`badge ${st === "current" ? "badge-good" : st === "expiring" ? "badge-warning" : "badge-critical"}`}>
                    {short}
                    {st !== "current" && ` · ${st === "expired" ? `${Math.abs(days)}d over` : `${days}d`}`}
                  </span>
                );
              })}
            </div>
          </li>
        ))}
      </ul>

      <section className="card hidden overflow-hidden md:block">
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full min-w-[820px] text-left">
            <thead>
              <tr className="border-b border-border text-[11px] uppercase tracking-wider text-foreground/45">
                <th className="px-5 py-3 font-semibold">Team member</th>
                {CERT_COLUMNS.map((c) => (
                  <th key={c.type} className="px-2 py-3 text-center font-semibold">{c.short}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ person, mine }) => (
                <tr key={person.id} className="border-b border-border last:border-0">
                  <td className="px-5 py-2.5">
                    <div className="flex items-center gap-3">
                      <Avatar person={person} size={30} />
                      <div>
                        <p className="text-sm font-medium">{person.firstName} {person.lastName}</p>
                        <p className="text-[11px] text-foreground/45">{person.title}</p>
                      </div>
                    </div>
                  </td>
                  {CERT_COLUMNS.map((col) => {
                    const c = mine.find((m) => m.type === col.type);
                    if (!c) return <td key={col.type} className="px-2 py-2.5 text-center text-foreground/20">–</td>;
                    const s = certStatus(c.expiresOn, now);
                    const days = Math.round((new Date(c.expiresOn).getTime() - now) / DAY);
                    return (
                      <td key={col.type} className="px-2 py-2.5 text-center">
                        <span
                          title={`${c.type} · expires ${shortDate(c.expiresOn)}`}
                          className={`badge justify-center ${s === "current" ? "badge-good" : s === "expiring" ? "badge-warning" : "badge-critical"}`}
                          style={{ minWidth: "5.4rem" }}
                        >
                          {s === "expired" ? `${Math.abs(days)}d over` : s === "expiring" ? `${days}d left` : new Date(c.expiresOn).toLocaleDateString("en-US", { month: "short", year: "numeric" })}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Permits({ scope }: { scope: Scope }) {
  const { companyId, siteIds } = scope;
  const now = nowMs();
  const permits = listPermits(companyId).filter((p) => !siteIds || siteIds.has(p.projectId));
  const summary = permitSummary(companyId, siteIds);
  const active = permits.filter((p) => permitState(p, now) === "active");
  // What needs doing first: expired ones still open, then scheduled, then the latest.
  const first = (p: Permit) => ({ expired: 0, upcoming: 1, active: 2, closed: 2 })[permitState(p, now)];
  const log = [...permits].sort((a, b) => first(a) - first(b)).slice(0, 30);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-3">
        {[
          { v: summary.active, l: "Active now" },
          { v: summary.expiredOpen, l: "Expired, not closed", warn: summary.expiredOpen > 0 },
          { v: summary.last30, l: "Issued, last 30 days" },
        ].map((s) => (
          <div key={s.l} className="card p-4">
            <p className={`text-3xl font-semibold ${s.warn ? "tone-serious" : ""}`}>{s.v}</p>
            <p className="mt-1 text-xs text-foreground/50">{s.l}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {active.map((p) => {
          const start = new Date(p.startsAt).getTime();
          const end = new Date(p.expiresAt).getTime();
          const pct = Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100));
          const hoursLeft = Math.max(0, (end - now) / 3_600_000);
          const issuer = getUser(p.issuedById);
          const attendant = getUser(p.attendantId ?? "");
          return (
            <section key={p.id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow">{p.type}</p>
                  <h3 className="mt-1 text-sm font-semibold leading-snug"><Link href={`/compliance/permits/${p.id}`} className="hover:underline">{p.description}</Link></h3>
                  <p className="mt-1 text-xs text-foreground/50">{getProject(p.projectId)?.shortName} · {p.location.level} {p.location.zone}</p>
                </div>
                <span className="live-dot mt-1 shrink-0" />
              </div>
              <div className="mt-4">
                <div className="mb-1 flex justify-between text-[11px] text-foreground/50">
                  <span>{shortDateTime(p.startsAt)}</span>
                  <span className="font-semibold text-foreground">{hoursLeft < 1 ? "under 1h left" : `${hoursLeft.toFixed(1)}h left`}</span>
                </div>
                <div className="h-1.5 rounded-full bg-surface-muted">
                  <div className="h-1.5 rounded-full" style={{ width: `${pct}%`, background: pct > 85 ? "var(--status-warning)" : "var(--chart-series-1)" }} />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-3 text-xs text-foreground/55">
                {issuer && <span className="flex items-center gap-1.5"><Avatar person={issuer} size={20} />Issued by {issuer.firstName}</span>}
                {attendant && <span className="flex items-center gap-1.5"><Avatar person={attendant} size={20} />Watch: {attendant.firstName}</span>}
              </div>
            </section>
          );
        })}
      </div>

      <section className="card overflow-hidden">
        <div className="border-b border-border px-5 py-3.5"><h2 className="text-sm font-semibold">Permit log</h2></div>
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-[11px] uppercase tracking-wider text-foreground/45">
                <th className="px-5 py-2.5 font-semibold">Permit</th>
                <th className="px-3 py-2.5 font-semibold">Location</th>
                <th className="px-3 py-2.5 font-semibold">Issued by</th>
                <th className="px-3 py-2.5 font-semibold">Window</th>
                <th className="px-5 py-2.5 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {log.map((p) => {
                const st = permitState(p, now);
                const issuer = getUser(p.issuedById);
                return (
                  <tr key={p.id} className="border-b border-border last:border-0">
                    <td className="px-5 py-2.5"><Link href={`/compliance/permits/${p.id}`} className="font-medium hover:underline">{p.type}</Link><p className="text-xs text-foreground/50">{p.description}</p></td>
                    <td className="px-3 py-2.5 text-foreground/70">{getProject(p.projectId)?.shortName}<span className="text-foreground/45"> · {p.location.level} {p.location.zone}</span></td>
                    <td className="px-3 py-2.5 text-foreground/70">{issuer?.firstName} {issuer?.lastName}</td>
                    <td className="px-3 py-2.5 text-xs text-foreground/55">{shortDateTime(p.startsAt)}</td>
                    <td className="px-5 py-2.5 text-right"><span className={`badge ${PERMIT_STATE[st].badge}`}>{PERMIT_STATE[st].label}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Ppe({ companyId }: { companyId: string }) {
  const items = listPpeItems(companyId);
  const summary = ppeSummary(companyId);
  const pct = Math.min(100, Math.round((summary.spent / summary.budget) * 100));

  return (
    <div className="space-y-5">
      <section className="card p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">PPE budget</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight">{currency(summary.spent)} <span className="text-base font-medium text-foreground/45">of {currency(summary.budget)}</span></p>
          </div>
          <p className="text-sm text-foreground/60"><span className="font-semibold text-foreground">{summary.lowCount}</span> items at or below reorder point</p>
        </div>
        <div className="mt-4 h-2 rounded-full bg-surface-muted">
          <div className="h-2 rounded-full" style={{ width: `${pct}%`, background: pct > 90 ? "var(--status-critical)" : pct > 75 ? "var(--status-warning)" : "var(--chart-series-1)" }} />
        </div>
      </section>

      <section className="card overflow-hidden">
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-[11px] uppercase tracking-wider text-foreground/45">
                <th className="px-5 py-3 font-semibold">Item</th>
                <th className="px-3 py-3 font-semibold">Stock</th>
                <th className="px-3 py-3 text-right font-semibold">Remaining</th>
                <th className="px-3 py-3 text-right font-semibold">Unit cost</th>
                <th className="px-5 py-3 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => {
                const st = ppeStatus(i);
                const remainingPct = (st.remaining / i.received) * 100;
                const reorderPct = (i.reorderPoint / i.received) * 100;
                return (
                  <tr key={i.id} className="border-b border-border last:border-0">
                    <td className="px-5 py-3 font-medium">{i.name}</td>
                    <td className="px-3 py-3">
                      <div className="relative h-2 w-48 rounded-full bg-surface-muted">
                        <div className="h-2 rounded-full" style={{ width: `${remainingPct}%`, background: st.low ? "var(--status-warning)" : "var(--chart-series-1)" }} />
                        <span className="absolute -top-0.5 h-3 w-0.5 bg-foreground/40" style={{ left: `${reorderPct}%` }} title="Reorder point" />
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold">{st.remaining}<span className="font-normal text-foreground/40"> / {i.received}</span></td>
                    <td className="px-3 py-3 text-right text-foreground/60">{currency(i.unitCost)}</td>
                    <td className="px-5 py-3 text-right">{st.low ? <span className="badge badge-warning">Reorder</span> : <span className="badge badge-good">In stock</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Equipment({ scope }: { scope: Scope }) {
  const { companyId, siteIds } = scope;
  const rows = equipmentSummary(companyId, siteIds);
  const lifts = listInspections(companyId).filter((i) => !!i.assetTag && (!siteIds || siteIds.has(i.projectId)));
  const days = Array.from({ length: 21 }, (_, n) => {
    const d = new Date(nowMs() - (20 - n) * DAY);
    return d.toISOString().slice(0, 10);
  });

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {rows.map(({ asset, last, failed, passRate }) => (
        <section key={asset.id} className="card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-lg font-semibold tracking-tight">{asset.tag}</p>
              <p className="text-xs text-foreground/50">{asset.name} · {getProject(asset.projectId)?.shortName}</p>
            </div>
            <span className={`badge ${failed ? "badge-critical" : "badge-good"}`}>{failed ? "Do not use" : "Cleared"}</span>
          </div>
          <div className="mt-4 flex gap-1">
            {days.map((day) => {
              const log = lifts.filter((l) => l.assetTag === asset.tag && l.projectId === asset.projectId && l.date === day);
              const bad = log.some((l) => l.responses.some((r) => r.value === "fail"));
              const bg = log.length === 0 ? "var(--surface-muted)" : bad ? "var(--status-critical)" : "var(--status-good)";
              return <span key={day} title={`${shortDate(day)}: ${log.length === 0 ? "no check" : bad ? "failed" : "passed"}`} className="h-6 flex-1 rounded" style={{ background: bg, opacity: log.length === 0 ? 1 : 0.85 }} />;
            })}
          </div>
          <div className="mt-4 flex items-center justify-between text-xs text-foreground/55">
            <span>30-day pass rate <span className="font-semibold text-foreground">{passRate}%</span></span>
            {last && (
              <Link href={`/inspections/${last.id}`} className="flex items-center gap-1 font-medium text-sidebar-accent">
                Last check
                <IconArrowRight width={12} height={12} />
              </Link>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}

function scopedNotices({ companyId, siteIds }: Scope) {
  return listGcNotices(companyId).filter((n) => !siteIds || siteIds.has(n.projectId));
}

function Notices({ scope }: { scope: Scope }) {
  const notices = scopedNotices(scope);
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {notices.map((n) => (
        <section key={n.id} className="card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="eyebrow">{n.trade} · {getProject(n.projectId)?.shortName}</p>
              <h3 className="mt-1 text-sm font-semibold leading-snug">{n.issue}</h3>
            </div>
            <span className={`badge capitalize ${noticeTone[n.status]}`}>{n.status}</span>
          </div>
          <p className="mt-2 text-sm text-foreground/60">Impact: {n.impact}</p>
          {n.gcResponse && <p className="mt-3 rounded-lg bg-surface-muted p-3 text-sm"><span className="font-medium">GC response:</span> {n.gcResponse}</p>}
          <p className="mt-3 text-xs text-foreground/45">Raised {shortDate(n.raisedAt)} by {getUser(n.raisedById)?.firstName} · {n.priority} priority</p>
        </section>
      ))}
    </div>
  );
}
