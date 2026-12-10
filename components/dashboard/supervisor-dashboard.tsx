import Link from "next/link";
import type { ComponentType, ReactNode, SVGProps } from "react";
import type { CorrectiveAction, Project, User } from "@/lib/types";
import { getUser } from "@/lib/db";
import { supervisorToday } from "@/lib/supervisor-summary";
import { activityFeed } from "@/lib/metrics";
import { countdown, PRIORITY_DOT, taskTitle } from "@/lib/tasks";
import { greeting, timeAgo } from "@/lib/format";
import { nowMs } from "@/lib/time";
import { DailyReportPrompt } from "@/components/dashboard/daily-report-prompt";
import { ActivityFeed } from "@/components/dashboard/activity-feed";
import { CheckInCard } from "@/components/supervisor/check-in-card";
import { Avatar } from "@/components/ui/avatar";
import { Donut } from "@/components/viz/donut";
import { SignPrompt } from "@/components/forms/sign-prompt";
import {
  IconAlertTriangle,
  IconCamera,
  IconCheck,
  IconChevronRight,
  IconClipboardCheck,
  IconClock,
  IconPhone,
  IconWrench,
} from "@/components/ui/icons";

const TONE = { critical: "tone-critical", warning: "tone-warning", neutral: "text-body" } as const;

/**
 * A supervisor's dashboard, in the worker module's CRM style: what the crew needs from
 * them today. Check-ins to approve, fixes to sign off, hazards to hand out and overdue
 * work, then the crew at a glance and what's happening on site.
 */
export function SupervisorDashboard({ user, sites, site }: { user: User; sites: Project[]; site?: Project }) {
  const now = nowMs();
  const scope = site ? [site] : sites;
  const t = supervisorToday(user, scope, now);
  // Only this supervisor's own sites, newest first.
  const feed = scope
    .flatMap((p) => activityFeed(user.companyId, 6, p.id))
    .sort((a, b) => b.at - a.at)
    .slice(0, 6);
  const checkedIn = t.waiting.length + t.approved.length;
  const longDate = new Date(now).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const todo = [
    t.waiting.length && `${t.waiting.length} check-in${t.waiting.length === 1 ? "" : "s"} to approve`,
    t.toApprove.length && `${t.toApprove.length} fix${t.toApprove.length === 1 ? "" : "es"} to sign off`,
    t.toAssign.length && `${t.toAssign.length} to assign`,
  ].filter(Boolean);

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-5 sm:gap-6">
      <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between lg:gap-6">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="eyebrow truncate">
            {longDate} · {scope.length === 1 ? scope[0].shortName : `${scope.length} sites`}
          </span>
          <h1 className="disp text-[32px] leading-tight sm:text-[36px]">
            {greeting()}, {user.firstName}
          </h1>
          <p className="text-[15px] text-body">{todo.length ? `${todo.join(", ")}.` : "Nothing waiting on you. Have a safe shift."}</p>
        </div>
        <div className="grid shrink-0 grid-cols-2 gap-2.5 lg:flex">
          <Link href="/inspections" className="ds-btn ds-btn-outline min-h-11 px-4 text-[15px]">
            Inspections
          </Link>
          <Link href="/corrective-actions/new" className="ds-btn ds-btn-primary min-h-11 px-4 text-[15px]">
            Assign a job
          </Link>
        </div>
      </header>

      {sites.length > 1 && (
        <nav aria-label="Site" className="flex flex-wrap gap-2">
          <Link href="/dashboard" aria-current={!site ? "page" : undefined} className="ds-chip">
            All my sites
          </Link>
          {sites.map((s) => (
            <Link key={s.id} href={`/dashboard?project=${s.id}`} aria-current={site?.id === s.id ? "page" : undefined} className="ds-chip">
              {s.shortName}
            </Link>
          ))}
        </nav>
      )}

      <DailyReportPrompt user={user} project={site ?? sites[0]} />
      <SignPrompt user={user} now={now} />

      {t.critical.length > 0 && (
        <Link
          href={`/inspections/${t.critical[0].inspectionId}`}
          className="flex items-center gap-3 rounded-2xl border border-status-critical/30 bg-status-critical/[0.07] p-4 transition-colors hover:bg-status-critical/[0.11]"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-status-critical text-white">
            <IconAlertTriangle width={18} height={18} strokeWidth={2.2} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[15px] font-semibold tone-critical">
              Critical reported{t.critical.length > 1 ? ` (${t.critical.length})` : ""}: {t.critical[0].title}
            </span>
            <span className="truncate text-[13px] text-body">
              {t.critical[0].location.level} {t.critical[0].location.zone} · act now if needed, safety will review it
            </span>
          </span>
          <IconChevronRight width={18} height={18} className="shrink-0 text-muted" />
        </Link>
      )}

      <section aria-label="Today at a glance" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        <Stat
          href="/check-ins"
          label="Checked in"
          value={`${checkedIn}/${t.crew.length}`}
          Icon={IconCamera}
          tone={t.waiting.length ? "warning" : undefined}
          foot={t.waiting.length ? `${t.waiting.length} waiting for you` : t.notIn.length ? `${t.notIn.length} not in yet` : "Whole crew in"}
        />
        <Stat
          href="/corrective-actions?tab=check"
          label="Fixes to sign off"
          value={t.toApprove.length}
          Icon={IconClipboardCheck}
          tone={t.toApprove.length ? "warning" : undefined}
          foot={t.toApprove.length ? "Approve or send back" : "Nothing waiting"}
        />
        <Stat
          href="/assign"
          label="To assign"
          value={t.toAssign.length}
          Icon={IconWrench}
          tone={t.toAssign.some((f) => f.riskLevel === "critical" || f.riskLevel === "high") ? "critical" : undefined}
          foot={t.toAssign.length ? "Confirmed hazards, no one on them" : "All handed out"}
        />
        <Stat
          href="/corrective-actions?filter=overdue"
          label="Overdue fixes"
          value={t.overdue.length}
          Icon={IconClock}
          tone={t.overdue.length ? "critical" : undefined}
          foot={`${t.open.length} open in total`}
        />
      </section>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 sm:gap-6 lg:col-span-2">
          <Card
            title="Check-ins waiting"
            sub={t.waiting.length ? "Look at the photo, then approve or send back" : `${checkedIn} of ${t.crew.length} in today`}
            action={{ href: "/check-ins", label: "All check-ins" }}
          >
            {t.waiting.length === 0 ? (
              <Empty Icon={IconCamera} text={t.notIn.length ? `Nothing to approve. ${t.notIn.length} still to check in.` : "Nothing to approve. The whole crew is in."} />
            ) : (
              <div className="flex flex-col gap-3">
                {t.waiting.slice(0, 3).map((c) => (
                  <CheckInCard key={c.checkIn!.id} checkIn={c.checkIn!} worker={c.user} site={c.site} now={now} compact />
                ))}
                {t.waiting.length > 3 && (
                  <Link href="/check-ins" className="text-sm font-semibold text-brand hover:underline">
                    {t.waiting.length - 3} more waiting
                  </Link>
                )}
              </div>
            )}
          </Card>

          <Card title="Fixes to sign off" sub="Marked fixed by the crew, waiting for you" action={{ href: "/corrective-actions?tab=check", label: "View all" }}>
            {t.toApprove.length === 0 ? (
              <Empty Icon={IconCheck} text="No fixes waiting. When the crew marks a task fixed, it lands here." />
            ) : (
              <ul className="-mx-4 -mb-4 divide-y divide-border border-t border-border sm:-mx-5 sm:-mb-5">
                {t.toApprove.slice(0, 5).map((a) => (
                  <li key={a.id}>
                    <FixRow task={a} now={now} kind="approve" />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Overdue fixes" sub={t.overdue.length ? "Chase these first" : "Everything is on time"} action={{ href: "/corrective-actions?filter=overdue", label: "View all" }}>
            {t.overdue.length === 0 ? (
              <Empty Icon={IconCheck} text="No overdue fixes on your sites." />
            ) : (
              <ul className="-mx-4 -mb-4 divide-y divide-border border-t border-border sm:-mx-5 sm:-mb-5">
                {t.overdue.slice(0, 5).map((a) => (
                  <li key={a.id}>
                    <FixRow task={a} now={now} kind="overdue" />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4 sm:gap-6">
          <Card title="Crew today" sub={`${t.crew.length} workers on ${site ? site.shortName : "your sites"}`} action={{ href: "/check-ins?tab=missing", label: "Not in" }}>
            <CrewDonut approved={t.approved.length} waiting={t.waiting.length} missing={t.notIn.length} />
            {t.notIn.length > 0 && (
              <ul className="mt-4 flex flex-col border-t border-border pt-2">
                {t.notIn.slice(0, 4).map((c) => (
                  <li key={c.user.id} className="flex items-center gap-3 py-2">
                    <Avatar person={c.user} size={30} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-medium">
                        {c.user.firstName} {c.user.lastName}
                      </span>
                      <span className={`truncate text-[12px] ${c.checkIn?.status === "rejected" ? "font-medium tone-critical" : "text-body"}`}>
                        {c.checkIn?.status === "rejected" ? "Sent back, not redone" : "Not checked in"}
                      </span>
                    </span>
                    {c.user.phone && (
                      <a
                        href={`tel:${c.user.phone.replace(/[^\d+]/g, "")}`}
                        aria-label={`Call ${c.user.firstName}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border tone-good hover:bg-surface-muted"
                      >
                        <IconPhone width={15} height={15} strokeWidth={2} />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="To assign" sub="Confirmed hazards with no one on them" action={{ href: "/assign", label: "All" }}>
            {t.toAssign.length === 0 ? (
              <Empty Icon={IconCheck} text="Every confirmed hazard has someone on it." />
            ) : (
              <ul className="-mx-2 flex flex-col">
                {t.toAssign.slice(0, 4).map((f) => (
                  <li key={f.id}>
                    <Link href={`/corrective-actions/new?findingId=${f.id}&from=dashboard`} className="group flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-surface-muted">
                      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: PRIORITY_DOT[f.riskLevel] }} />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="line-clamp-2 text-[14px] font-medium leading-snug">{f.title}</span>
                        <span className="truncate text-[12px] text-body">
                          {f.location.level} · {f.location.zone} · {timeAgo(Date.parse(f.reviewedAt ?? f.createdAt), now)}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold text-brand group-hover:underline">Assign</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="On site now" sub="Latest from your crew">
            <ActivityFeed events={feed} />
          </Card>
        </div>
      </div>
    </div>
  );
}

/* ---------- pieces ---------- */

function FixRow({ task: a, now, kind }: { task: CorrectiveAction; now: number; kind: "approve" | "overdue" }) {
  const who = getUser(a.assignedToId);
  const where = a.location ? `${a.location.level} · ${a.location.zone}` : undefined;
  const left = countdown(a, now);
  return (
    <Link href={`/corrective-actions/${a.id}`} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-muted/70 sm:px-5">
      {who ? <Avatar person={who} size={32} /> : <span className="h-8 w-8 shrink-0 rounded-full bg-surface-muted" />}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="line-clamp-2 text-[15px] font-medium group-hover:text-brand">{taskTitle(a)}</span>
        <span className="truncate text-[13px] text-body">
          {who ? `${who.firstName} ${who.lastName.charAt(0)}.` : "Unassigned"}
          {where ? ` · ${where}` : ""}
        </span>
      </span>
      {kind === "approve" ? (
        <span className="shrink-0 text-right text-[13px]">
          <span className="block font-semibold text-brand">Review</span>
          <span className="block text-body">{a.completedAt ? timeAgo(Date.parse(a.completedAt), now) : ""}</span>
        </span>
      ) : (
        <span className={`shrink-0 whitespace-nowrap text-[13px] font-semibold ${TONE[left.tone]}`}>{left.text}</span>
      )}
      <IconChevronRight width={16} height={16} className="hidden shrink-0 text-muted sm:block" />
    </Link>
  );
}

function CrewDonut({ approved, waiting, missing }: { approved: number; waiting: number; missing: number }) {
  const segs = [
    { label: "Approved", value: approved, color: "var(--status-good)" },
    { label: "Waiting for you", value: waiting, color: "var(--status-warning)" },
    { label: "Not in", value: missing, color: "var(--status-critical)" },
  ];
  const total = approved + waiting + missing;
  return (
    <div className="flex flex-wrap items-center justify-center gap-5">
      <div className="shrink-0">
        <Donut segments={total ? segs : [{ label: "None", value: 1, color: "var(--border)" }]} size={116} stroke={13} center={`${approved + waiting}/${total}`} caption="in" />
      </div>
      <ul className="flex min-w-[9rem] flex-1 flex-col gap-2">
        {segs.map((s) => (
          <li key={s.label} className="flex items-center gap-2.5 text-sm">
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />
            <span className="flex-1 text-body">{s.label}</span>
            <span className="font-semibold tabular-nums">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Card({ title, sub, action, children }: { title: string; sub?: string; action?: { href: string; label: string }; children: ReactNode }) {
  return (
    <section className="wk-card flex min-w-0 flex-col p-4 sm:p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{title}</h2>
          {sub && <p className="text-[13px] text-body">{sub}</p>}
        </div>
        {action && (
          <Link href={action.href} className="flex shrink-0 items-center gap-1 text-sm font-semibold text-brand hover:underline">
            {action.label}
            <IconChevronRight width={15} height={15} />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function Empty({ Icon, text }: { Icon: ComponentType<SVGProps<SVGSVGElement>>; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-6 text-center">
      <span className="wk-icon">
        <Icon width={19} height={19} />
      </span>
      <p className="max-w-xs text-sm text-body">{text}</p>
    </div>
  );
}

const STAT_TONE = { critical: "var(--status-critical)", warning: "var(--status-warning)" } as const;

function Stat({
  href,
  label,
  value,
  Icon,
  foot,
  tone,
}: {
  href: string;
  label: string;
  value: number | string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  foot: string;
  tone?: keyof typeof STAT_TONE;
}) {
  const c = tone ? STAT_TONE[tone] : undefined;
  return (
    <Link href={href} className="wk-card group flex min-w-0 flex-col gap-3 p-4 transition-colors hover:border-brand/40 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] font-medium text-body sm:text-sm">{label}</span>
        <span className="wk-icon h-9 w-9 rounded-lg" style={c ? { color: c, background: `color-mix(in srgb, ${c} 13%, var(--surface))` } : undefined}>
          <Icon width={17} height={17} strokeWidth={2} />
        </span>
      </div>
      <span className={`disp text-[34px] leading-none tabular-nums ${tone === "critical" ? "tone-critical" : tone === "warning" ? "tone-warning" : ""}`}>{value}</span>
      <span className="truncate text-[13px] text-body">{foot}</span>
    </Link>
  );
}
