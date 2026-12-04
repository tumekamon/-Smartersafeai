import Link from "next/link";
import type { ComponentType, SVGProps } from "react";
import type { CorrectiveAction, Project, User } from "@/lib/types";
import { getUser } from "@/lib/db";
import { isActionOverdue } from "@/lib/metrics";
import { countdown, daysLeft, isOwnFix, PRIORITY, PRIORITY_DOT, taskTitle } from "@/lib/tasks";
import { timeAgo } from "@/lib/format";
import { Avatar } from "@/components/ui/avatar";
import { IconAlertTriangle, IconCheck, IconChevronRight, IconClipboardCheck, IconClock, IconX } from "@/components/ui/icons";

const DAY = 86_400_000;
export type FixesTab = "open" | "check" | "done";
export type FixesFilter = "overdue";
const TONE = { critical: "tone-critical", warning: "tone-warning", neutral: "text-body" } as const;
const dayLabel = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/**
 * A supervisor's fixes on their sites, as one calm list instead of a four-column board:
 * summary cards that filter, three tabs (open, waiting for their sign-off, done), the
 * open ones grouped by urgency, and who on the crew is carrying what.
 */
export function SupervisorFixes({
  tasks,
  sites,
  site,
  tab,
  filter,
  person,
  now,
  viewerId,
}: {
  /** The supervisor looking: their own fixes are signed off by someone else. */
  viewerId: string;
  /** Every fix on the supervisor's sites (already limited to `site` when one is picked). */
  tasks: CorrectiveAction[];
  sites: Project[];
  site?: Project;
  tab: FixesTab;
  filter?: FixesFilter;
  person?: User;
  now: number;
}) {
  const scoped = person ? tasks.filter((a) => a.assignedToId === person.id) : tasks;
  const byDue = (a: CorrectiveAction, b: CorrectiveAction) => (a.dueAt ?? a.dueDate).localeCompare(b.dueAt ?? b.dueDate);
  const open = scoped.filter((a) => a.status === "open");
  const overdue = open.filter((a) => isActionOverdue(a, now));
  // Waiting for this supervisor: never their own fix (someone else signs that off), as in the sidebar.
  const check = scoped.filter((a) => a.status === "completed" && !isOwnFix(a, viewerId)).sort((a, b) => (a.completedAt ?? "").localeCompare(b.completedAt ?? ""));
  const done = scoped
    .filter((a) => (a.status === "verified" || a.status === "closed") && now - Date.parse(a.verifiedAt ?? a.closedAt ?? a.createdAt) < 14 * DAY)
    .sort((a, b) => (b.verifiedAt ?? b.closedAt ?? "").localeCompare(a.verifiedAt ?? a.closedAt ?? ""));
  const approvedWeek = done.filter((a) => now - Date.parse(a.verifiedAt ?? a.closedAt ?? a.createdAt) < 7 * DAY).length;

  const shownOpen = filter === "overdue" ? overdue : open;
  const d = (a: CorrectiveAction) => daysLeft(a, now);
  const groups = [
    { title: "Overdue", tone: "var(--status-critical)", items: shownOpen.filter((a) => isActionOverdue(a, now)) },
    { title: "Sent back, being redone", tone: "var(--status-serious)", items: shownOpen.filter((a) => !isActionOverdue(a, now) && a.sentBack) },
    { title: "Due today", tone: "var(--status-warning)", items: shownOpen.filter((a) => !isActionOverdue(a, now) && !a.sentBack && d(a) === 0) },
    { title: "This week", tone: "var(--brand)", items: shownOpen.filter((a) => !isActionOverdue(a, now) && !a.sentBack && d(a) > 0 && d(a) <= 7) },
    { title: "Later", tone: "var(--border)", items: shownOpen.filter((a) => !isActionOverdue(a, now) && !a.sentBack && d(a) > 7) },
  ]
    .map((g) => ({ ...g, items: g.items.sort(byDue) }))
    .filter((g) => g.items.length > 0);

  const q = (next: { tab?: FixesTab; filter?: FixesFilter | null; person?: string | null; site?: string | null }) => {
    const p = new URLSearchParams();
    const t = next.tab ?? tab;
    const f = next.filter === null ? undefined : (next.filter ?? (next.tab ? undefined : filter));
    const who = next.person === null ? undefined : (next.person ?? person?.id);
    const s = next.site === null ? undefined : (next.site ?? site?.id);
    if (t !== "open") p.set("tab", t);
    if (f) p.set("filter", f);
    if (who) p.set("person", who);
    if (s) p.set("project", s);
    const str = p.toString();
    return `/corrective-actions${str ? `?${str}` : ""}`;
  };

  const tabs: { id: FixesTab; label: string; n: number }[] = [
    { id: "open", label: "Open", n: open.length },
    { id: "check", label: "To sign off", n: check.length },
    { id: "done", label: "Done · 14d", n: done.length },
  ];
  const list = tab === "check" ? check : done;
  const isEmpty = tab === "open" ? shownOpen.length === 0 : list.length === 0;
  const empty = {
    open: filter === "overdue" ? "Nothing overdue. Every fix is within its due date." : "No open fixes. Everything is fixed or with you to sign off.",
    check: "Nothing to sign off. When the crew marks a fix done, it waits here for you.",
    done: "No fixes approved in the last 14 days.",
  }[tab];

  // Who's carrying what (open fixes per person), busiest first.
  const load = new Map<string, { open: number; late: number }>();
  for (const a of tasks.filter((x) => x.status === "open")) {
    const l = load.get(a.assignedToId) ?? { open: 0, late: 0 };
    l.open++;
    if (isActionOverdue(a, now)) l.late++;
    load.set(a.assignedToId, l);
  }
  const crew = [...load.entries()]
    .map(([id, l]) => ({ user: getUser(id), ...l }))
    .filter((c): c is { user: User; open: number; late: number } => !!c.user)
    .sort((a, b) => b.late - a.late || b.open - a.open);
  const maxLoad = Math.max(1, ...crew.map((c) => c.open));

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-5 sm:gap-6">
      <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="eyebrow">Fixes · {site ? site.shortName : sites.length === 1 ? sites[0].shortName : `${sites.length} sites`}</span>
          <h1 className="disp text-[32px] leading-tight sm:text-[36px]">Fixes</h1>
          <p className="text-[15px] text-body">
            {open.length} open{overdue.length ? `, ${overdue.length} overdue` : ""}
            {check.length ? `. ${check.length} waiting for your sign-off.` : "."}
          </p>
        </div>
        <Link href="/corrective-actions/new" className="ds-btn ds-btn-primary min-h-11 shrink-0 px-5 text-[15px]">
          Assign a job
        </Link>
      </header>

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        <Summary label="Open" value={open.length} Icon={IconClipboardCheck} href={q({ tab: "open", filter: null })} on={tab === "open" && !filter} />
        <Summary
          label="Overdue"
          value={overdue.length}
          Icon={IconAlertTriangle}
          href={q({ tab: "open", filter: "overdue" })}
          on={tab === "open" && filter === "overdue"}
          tone={overdue.length ? "var(--status-critical)" : undefined}
        />
        <Summary
          label="To sign off"
          value={check.length}
          Icon={IconClock}
          href={q({ tab: "check" })}
          on={tab === "check"}
          tone={check.length ? "var(--status-warning)" : undefined}
        />
        <Summary label="Approved · 7d" value={approvedWeek} Icon={IconCheck} href={q({ tab: "done" })} on={tab === "done"} tone="var(--status-good)" />
      </section>

      {sites.length > 1 && (
        <nav aria-label="Site" className="flex flex-wrap gap-2">
          <Link href={q({ site: null })} aria-current={!site ? "page" : undefined} className="ds-chip">
            All sites
          </Link>
          {sites.map((s) => (
            <Link key={s.id} href={q({ site: s.id })} aria-current={site?.id === s.id ? "page" : undefined} className="ds-chip">
              {s.shortName}
            </Link>
          ))}
        </nav>
      )}

      <div className="grid grid-cols-1 gap-5 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_19rem] xl:items-start">
        <section className="wk-card min-w-0 overflow-hidden">
          <nav aria-label="Fix status" className="flex gap-1 overflow-x-auto border-b border-border px-2 sm:px-3">
            {tabs.map((t) => {
              const on = t.id === tab;
              return (
                <Link
                  key={t.id}
                  href={q({ tab: t.id })}
                  aria-current={on ? "page" : undefined}
                  className={`relative flex min-h-12 shrink-0 items-center gap-2 px-3 text-sm font-semibold ${on ? "text-foreground" : "text-body hover:text-foreground"}`}
                >
                  {t.label}
                  <span className={`rounded-full px-2 text-xs leading-5 tabular-nums ${on ? "bg-brand text-surface" : "bg-surface-muted text-body"}`}>{t.n}</span>
                  {on && <span aria-hidden="true" className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand" />}
                </Link>
              );
            })}
          </nav>

          {(filter || person) && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-brand/[0.06] px-5 py-2.5 text-sm">
              <span>
                Showing {filter === "overdue" ? <span className="font-semibold">overdue</span> : null}
                {filter && person ? " fixes for " : person ? "fixes for " : " only"}
                {person && (
                  <span className="font-semibold">
                    {person.firstName} {person.lastName}
                  </span>
                )}
              </span>
              <Link href={q({ filter: null, person: null })} className="inline-flex min-h-8 items-center gap-1 font-semibold text-brand hover:underline">
                <IconX width={14} height={14} strokeWidth={2.2} /> Show all
              </Link>
            </div>
          )}

          {isEmpty ? (
            <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
              <span className="wk-icon" style={{ color: "var(--status-good)", background: "color-mix(in srgb, var(--status-good) 13%, var(--surface))" }}>
                <IconCheck width={20} height={20} strokeWidth={2.4} />
              </span>
              <p className="max-w-xs text-sm text-body">{empty}</p>
            </div>
          ) : tab === "open" ? (
            groups.map((g) => (
              <section key={g.title} aria-label={g.title}>
                <h2 className="flex items-center gap-2 border-b border-border bg-surface-muted/40 px-5 py-2 font-mono text-[11px] uppercase tracking-[0.08em] text-body">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: g.tone }} />
                  {g.title}
                  <span className="text-muted">{g.items.length}</span>
                </h2>
                <ul className="divide-y divide-border">
                  {g.items.map((a) => (
                    <li key={a.id}>
                      <FixRow task={a} now={now} />
                    </li>
                  ))}
                </ul>
              </section>
            ))
          ) : (
            <ul className="divide-y divide-border">
              {list.map((a) => (
                <li key={a.id}>
                  <FixRow task={a} now={now} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="wk-card p-4 sm:p-5">
          <h2 className="text-base font-semibold">Crew workload</h2>
          <p className="text-[13px] text-body">Open fixes per person. Tap someone to see theirs.</p>
          {crew.length === 0 ? (
            <p className="mt-4 text-sm text-body">Nobody has an open fix.</p>
          ) : (
            <ul className="mt-3 flex flex-col">
              {crew.map((c) => {
                const on = person?.id === c.user.id;
                return (
                  <li key={c.user.id}>
                    <Link
                      href={on ? q({ person: null }) : q({ person: c.user.id, tab: "open" })}
                      aria-current={on ? "true" : undefined}
                      className={`-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 transition-colors ${on ? "bg-brand/[0.08]" : "hover:bg-surface-muted"}`}
                    >
                      <Avatar person={c.user} size={32} />
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-medium">
                            {c.user.firstName} {c.user.lastName}
                          </span>
                          <span className="shrink-0 text-[13px] tabular-nums">
                            <span className="font-semibold">{c.open}</span>
                            {c.late > 0 && <span className="font-semibold tone-critical"> · {c.late} late</span>}
                          </span>
                        </span>
                        <span className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
                          <span
                            className="block h-full rounded-full"
                            style={{ width: `${(c.open / maxLoad) * 100}%`, background: c.late ? "var(--status-critical)" : "var(--brand)" }}
                          />
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}

/** One fix: who has it, what and where, and where it stands. */
function FixRow({ task: a, now }: { task: CorrectiveAction; now: number }) {
  const who = getUser(a.assignedToId);
  const where = a.location ? `${a.location.level} · ${a.location.zone}` : undefined;
  const sentBack = a.status === "open" && !!a.sentBack;

  const right =
    a.status === "open" ? (
      (() => {
        const left = countdown(a, now);
        return <span className={`font-semibold ${TONE[left.tone]}`}>{left.text}</span>;
      })()
    ) : a.status === "completed" ? (
      <span className="flex flex-col items-end">
        <span className="font-semibold text-brand">Review</span>
        <span className="text-[12px] text-body">{a.completedAt ? timeAgo(Date.parse(a.completedAt), now) : ""}</span>
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 font-medium tone-good">
        <IconCheck width={13} height={13} strokeWidth={2.6} /> {dayLabel(a.verifiedAt ?? a.closedAt ?? a.createdAt)}
      </span>
    );

  return (
    <Link href={`/corrective-actions/${a.id}`} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-muted/70 sm:px-5">
      {who ? <Avatar person={who} size={34} /> : <span className="h-[34px] w-[34px] shrink-0 rounded-full bg-surface-muted" />}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="line-clamp-2 text-[15px] font-medium group-hover:text-brand">{taskTitle(a)}</span>
        <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-body">
          <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: PRIORITY_DOT[a.priority] }} />
          <span className="truncate">
            {sentBack && <span className="font-semibold tone-critical">Sent back · </span>}
            {who ? `${who.firstName} ${who.lastName.charAt(0)}.` : "Unassigned"}
            {where ? ` · ${where}` : ""}
            <span className="sr-only"> · {PRIORITY[a.priority].label} priority</span>
          </span>
        </span>
      </span>
      <span className="shrink-0 whitespace-nowrap text-right text-[13px]">{right}</span>
      <IconChevronRight width={16} height={16} className="hidden shrink-0 text-muted transition-transform group-hover:translate-x-0.5 sm:block" />
    </Link>
  );
}

function Summary({
  label,
  value,
  Icon,
  href,
  tone,
  on,
}: {
  label: string;
  value: number;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  href: string;
  tone?: string;
  on?: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={`wk-card flex min-w-0 items-center gap-3 p-3.5 transition-colors sm:p-4 ${on ? "border-brand ring-1 ring-brand" : "hover:border-brand/40"}`}
    >
      <span className="wk-icon" style={tone ? { color: tone, background: `color-mix(in srgb, ${tone} 13%, var(--surface))` } : undefined}>
        <Icon width={18} height={18} strokeWidth={2} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="disp text-[26px] leading-none tabular-nums" style={tone && value ? { color: tone } : undefined}>
          {value}
        </span>
        <span className="truncate text-[13px] text-body">{label}</span>
      </span>
    </Link>
  );
}
