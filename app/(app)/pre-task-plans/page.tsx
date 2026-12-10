"use client";

import { use } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import { getProject, getUser } from "@/lib/db";
import { planStatus, plansFor, plansToSign } from "@/lib/ptp";
import { checkInDay } from "@/lib/check-in";
import { shortDate } from "@/lib/format";
import { nowMs } from "@/lib/time";
import { IconChevronRight, IconPlus } from "@/components/ui/icons";
import type { PreTaskPlan } from "@/lib/types";

const FILTERS = [
  { id: "", label: "All" },
  { id: "signing", label: "Being signed" },
  { id: "submitted", label: "To review" },
  { id: "reviewed", label: "Reviewed" },
];

/** Daily pre-task plans: today's first, then the history. */
export default function PreTaskPlansPage({ searchParams }: { searchParams: Promise<{ status?: string; project?: string }> }) {
  const user = useCurrentUser();
  const sp = use(searchParams);
  const caps = getCapabilities(user);
  const now = nowMs();
  const all = plansFor(user);
  const site = sp.project ? getProject(sp.project) : undefined;
  const rows = all.filter((p) => (!sp.status || p.status === sp.status) && (!sp.project || p.projectId === sp.project));
  const today = checkInDay(now);
  const mine = new Set(plansToSign(user, now).map((p) => p.id));
  const toReview = all.filter((p) => p.status === "submitted").length;
  const groups = [
    { title: "Today", items: rows.filter((p) => p.day === today) },
    { title: "Earlier", items: rows.filter((p) => p.day !== today).slice(0, 60) },
  ];

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="disp text-[32px] leading-tight sm:text-[36px]">Pre-task plans</h1>
          <p className="text-[15px] text-body">
            The crew&apos;s plan for the day. Everyone signs before work starts.
            {caps.canReviewFindings && toReview > 0 && <strong> {toReview} waiting for your review.</strong>}
          </p>
        </div>
        {caps.canVerifyActions && (
          <Link href="/pre-task-plans/new" className="ds-btn ds-btn-primary min-h-12 px-5 text-[15px]">
            <IconPlus width={17} height={17} strokeWidth={2.4} /> Start today&apos;s plan
          </Link>
        )}
      </header>

      <nav aria-label="Filter" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const q = new URLSearchParams({ ...(f.id && { status: f.id }), ...(sp.project && { project: sp.project }) }).toString();
          return (
            <Link key={f.id} href={`/pre-task-plans${q ? `?${q}` : ""}`} aria-current={(sp.status ?? "") === f.id ? "page" : undefined} className="ds-chip">
              {f.label}
            </Link>
          );
        })}
        {site && (
          <Link href={`/pre-task-plans${sp.status ? `?status=${sp.status}` : ""}`} aria-current="page" className="ds-chip" aria-label={`Showing ${site.shortName}. Show all sites`}>
            {site.shortName} ×
          </Link>
        )}
      </nav>

      {rows.length === 0 && <p className="card p-8 text-center text-sm text-body">No pre-task plans here yet.</p>}
      {groups
        .filter((g) => g.items.length > 0)
        .map((g) => (
          <section key={g.title} className="card overflow-hidden" aria-label={g.title}>
            <h2 className="border-b border-border bg-surface-muted/40 px-5 py-2.5 text-sm font-semibold">{g.title}</h2>
            <ul className="divide-y divide-border">
              {g.items.map((p) => (
                <li key={p.id}>
                  <Row plan={p} toSign={mine.has(p.id)} />
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}

function Row({ plan: p, toSign }: { plan: PreTaskPlan; toSign: boolean }) {
  const lead = getUser(p.createdById);
  const st = planStatus(p);
  return (
    <Link href={`/pre-task-plans/${p.id}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-surface-muted">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{p.task}</span>
        <span className="block text-[13px] text-body">
          {getProject(p.projectId)?.shortName} · {p.location.level} {p.location.zone} · {lead?.firstName} {lead?.lastName} · {shortDate(p.day)}
        </span>
        <span className="mt-1.5 flex flex-wrap gap-2">
          <span className={`badge ${st.tone}`}>{st.label}</span>
          {toSign && <span className="badge badge-critical">You need to sign</span>}
        </span>
      </span>
      <IconChevronRight width={18} height={18} className="shrink-0 text-muted" />
    </Link>
  );
}
