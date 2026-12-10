"use client";

import { use } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { useCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import { getCompany } from "@/lib/db";
import { PERMIT_STATE, permitReport } from "@/lib/permits";
import { csvLines, REPORT_PERIODS } from "@/lib/reports";
import { isSiteScoped, sitesFor } from "@/lib/scope";
import { shortDateTime } from "@/lib/format";
import { nowMs } from "@/lib/time";
import { CsvDownload } from "@/components/file-links";
import { PrintButton } from "@/components/print-button";
import { BreakdownBars } from "@/components/ui/breakdown-bars";

/** Permits issued over a period: how many, which kind, and any left open. Print, PDF or CSV. */
export default function PermitReportPage({ searchParams }: { searchParams: Promise<{ site?: string; days?: string; type?: string }> }) {
  const user = useCurrentUser();
  if (!getCapabilities(user).canViewReports) redirect("/dashboard");
  const sp = use(searchParams);
  const sites = sitesFor(user);
  const site = sites.find((s) => s.id === sp.site);
  const days = (REPORT_PERIODS as readonly number[]).includes(Number(sp.days)) ? Number(sp.days) : 30;
  const now = nowMs();
  const r = permitReport(user.companyId, new Set(site ? [site.id] : sites.map((s) => s.id)), { days, type: sp.type, now });
  const q = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ site: site?.id, days: String(days), type: sp.type, ...over })) if (v) p.set(k, v);
    return `/reports/permits?${p}`;
  };
  const chip = (href: string, on: boolean, label: string) => (
    <Link key={label} href={href} aria-current={on ? "page" : undefined} className="ds-chip">{label}</Link>
  );
  const numbers = [
    { label: "Permits issued", value: r.total },
    { label: "Active now", value: r.active },
    { label: "Expired, not closed", value: r.expired, hot: r.expired > 0 },
    { label: "Closed late", value: r.closedLate },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-3 print:hidden">
        <Link href="/reports" className="ds-back">Reports</Link>
        <h1 className="disp text-[32px] leading-tight">Permit report</h1>
        <div className="flex flex-wrap gap-2">
          {sites.length > 1 && chip(q({ site: undefined }), !site, isSiteScoped(user) ? "All my sites" : "All sites")}
          {sites.map((s) => chip(q({ site: s.id }), site?.id === s.id, s.shortName))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">{REPORT_PERIODS.map((d) => chip(q({ days: String(d) }), d === days, `Last ${d} days`))}</div>
          <div className="flex flex-wrap gap-2">
            <PrintButton />
            <CsvDownload
              filename={`smartsafe-permits-${site?.id ?? "all-sites"}-${days}d.csv`}
              build={() =>
                csvLines([
                  ["Type", "Work", "Site", "Location", "Issued by", "Starts", "Expires", "Closed", "Status"],
                  ...r.rows.map((x) => [x.permit.type, x.permit.description, x.site, `${x.permit.location.level} ${x.permit.location.zone}`, x.issuedBy, x.permit.startsAt, x.permit.expiresAt, x.permit.closedAt ?? "", PERMIT_STATE[x.state].label]),
                ])
              }
              className="flex min-h-12 items-center gap-2 rounded-xl px-5 text-[15px] font-bold ring-1 ring-border hover:bg-surface-muted"
            >
              Download CSV
            </CsvDownload>
          </div>
        </div>
      </div>

      <article className="card space-y-6 p-6 print:border-0 print:p-0">
        <header className="border-b border-border pb-4">
          <p className="text-sm font-bold text-body">{getCompany(user.companyId)?.name} · Permit report</p>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight">{site?.name ?? (isSiteScoped(user) ? sites.map((s) => s.shortName).join(", ") : "All sites")}</h2>
          <p className="mt-1 text-sm text-body">Last {days} days{sp.type ? ` · ${sp.type} only` : ""} · prepared for {user.firstName} {user.lastName}</p>
        </header>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {numbers.map((n) => (
            <div key={n.label} className="flex flex-col-reverse justify-end rounded-2xl bg-surface-muted/70 p-4">
              <dt className="mt-2 text-sm font-semibold text-body">{n.label}</dt>
              <dd className={`text-3xl font-extrabold leading-none ${n.hot ? "tone-serious" : ""}`}>{n.value}</dd>
            </div>
          ))}
        </dl>
        {r.byType.length > 0 && (
          <section>
            <h3 className="mb-3 text-lg font-bold">By type</h3>
            <div className="mb-4 flex flex-wrap gap-2 print:hidden">
              {chip(q({ type: undefined }), !sp.type, "All types")}
              {r.byType.map((t) => chip(q({ type: t.type }), sp.type === t.type, t.type))}
            </div>
            <BreakdownBars items={r.byType.map((t) => ({ label: t.type, value: t.count, tone: "info" as const }))} />
          </section>
        )}
        <section>
          <h3 className="mb-2 text-lg font-bold">Permits</h3>
          {r.rows.length === 0 ? (
            <p className="text-sm text-body">No permits in this period.</p>
          ) : (
            <ul className="divide-y divide-border">
              {r.rows.map(({ permit: p, state, site: s, issuedBy }) => (
                <li key={p.id}>
                  <Link href={`/compliance/permits/${p.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 hover:bg-surface-muted">
                    <span className="min-w-0 flex-1 basis-60">
                      <span className="block text-sm font-semibold">{p.type}: {p.description}</span>
                      <span className="block text-[13px] text-body">{s} · {p.location.level} {p.location.zone} · {issuedBy} · {shortDateTime(p.startsAt)}</span>
                    </span>
                    <span className={`badge ${PERMIT_STATE[state].badge}`}>{PERMIT_STATE[state].label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </article>
    </div>
  );
}
