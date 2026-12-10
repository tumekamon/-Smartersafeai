import Link from "next/link";
import { safetyWork } from "@/lib/ptp";
import { IconArrowRight, IconFileCheck } from "@/components/ui/icons";
import { SectionHeader } from "@/components/ui/section-header";

/** Safety audits done, and pre-task plans submitted and reviewed, over the last 30 days. */
export function SafetyWorkPanel({ companyId, siteIds, projectId, now }: { companyId: string; siteIds: Set<string>; projectId?: string; now: number }) {
  const w = safetyWork(companyId, siteIds, now);
  const plans = (status?: string) => `/pre-task-plans?${new URLSearchParams({ ...(status && { status }), ...(projectId && { project: projectId }) })}`;
  const last = w.audits[0];
  const stats = [
    { label: "Safety audits done", value: w.audits.length, foot: w.auditScore === undefined ? "None yet" : `${w.auditScore}% average score`, href: last ? `/inspections/${last.id}` : "/inspections" },
    { label: "PTPs submitted", value: w.submitted.length, foot: `${w.sitesToday} of ${siteIds.size} ${siteIds.size === 1 ? "site" : "sites"} in today`, href: plans() },
    { label: "PTPs reviewed", value: w.reviewed.length, foot: w.submitted.length ? `${Math.round((w.reviewed.length / w.submitted.length) * 100)}% of those submitted` : "None yet", href: plans("reviewed") },
    { label: "PTPs to review", value: w.toReview.length, foot: w.toReview.length ? "Waiting for you" : "All reviewed", href: plans("submitted"), hot: w.toReview.length > 0 },
  ];
  return (
    <section className="card p-5 md:p-6" aria-label="Audits and pre-task plans">
      <SectionHeader
        Icon={IconFileCheck}
        title={`Audits and pre-task plans, last ${w.days} days`}
        action={
          <Link href="/pre-task-plans" className="flex min-h-10 items-center gap-1 text-sm font-semibold text-brand hover:underline">
            All plans <IconArrowRight width={14} height={14} />
          </Link>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="flex flex-col rounded-2xl bg-surface-muted/70 p-4 transition-colors hover:bg-surface-muted">
            <span className="text-sm font-semibold text-body">{s.label}</span>
            <span className={`mt-2 text-3xl font-extrabold leading-none ${s.hot ? "tone-warning" : ""}`}>{s.value}</span>
            <span className="mt-2 text-[13px] text-body">{s.foot}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
