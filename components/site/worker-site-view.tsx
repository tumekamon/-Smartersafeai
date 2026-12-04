"use client";

import Link from "next/link";
import type { ComponentType, ReactNode, SVGProps } from "react";
import type { Project, User } from "@/lib/types";
import { getTemplate, getUser, listCorrectiveActionsForProject, listInspectionsForProject } from "@/lib/db";
import { workingSite } from "@/lib/site-focus";
import { switchSiteAction } from "@/lib/actions/site";
import { activePermits, levelRange, siteContacts } from "@/lib/site";
import { isActionOverdue, passRate } from "@/lib/metrics";
import { shortDate } from "@/lib/format";
import { nowMs } from "@/lib/time";
import { TaskListRow } from "@/components/tasks/task-list";
import { Avatar } from "@/components/ui/avatar";
import {
  IconCamera,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconClipboardCheck,
  IconFileCheck,
  IconLayers,
  IconMail,
  IconMapPin,
  IconPhone,
  IconSiren,
  IconUsers,
} from "@/components/ui/icons";

const ROLE_ORDER: Record<User["role"], number> = { SUPERVISOR: 0, SAFETY_MANAGER: 1, ADMIN: 2, WORKER: 3 };
const TASKS_SHOWN = 5;
const CHECKS_SHOWN = 5;
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/**
 * A worker's view of one of their sites, in the dashboard style: a header with the
 * site and its actions, four facts, then their own work here (tasks, the checklists
 * they've done) beside who to call, emergency info, permits and the crew.
 * Managers get the full project page instead.
 */
export function WorkerSiteView({ user, project, canCheckIn }: { user: User; project: Project; canCheckIn: boolean }) {
  const now = nowMs();
  const working = workingSite(user);
  const isWorking = working?.id === project.id;

  const myTasks = listCorrectiveActionsForProject(project.id)
    .filter((a) => a.assignedToId === user.id && a.status === "open")
    .sort((a, b) => Number(isActionOverdue(b)) - Number(isActionOverdue(a)) || a.dueDate.localeCompare(b.dueDate));
  const overdue = myTasks.filter((a) => isActionOverdue(a)).length;

  // Checklists this worker ran here (hazard reports live on My reports, not here).
  const myChecks = listInspectionsForProject(project.id)
    .filter((i) => i.inspectorId === user.id && i.status !== "draft")
    .map((i) => ({ inspection: i, template: getTemplate(i.templateId) }))
    .filter(({ template }) => !template?.system)
    .sort((a, b) => b.inspection.submittedAt.localeCompare(a.inspection.submittedAt));

  const contacts = siteContacts(project);
  const permits = activePermits(project, now);
  const crew = project.crewIds
    .map((id) => getUser(id))
    .filter((u): u is User => !!u && u.active && !u.readOnly)
    .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.firstName.localeCompare(b.firstName));
  const muster = project.emergency?.musterPoint;

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-5 sm:gap-6">
      <Link href="/dashboard" className="ds-back self-start">
        <IconChevronLeft width={18} height={18} /> My Day
      </Link>

      {/* Header: the site, then its actions (a row under the title on phones, on the right on desktop). */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-6">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="eyebrow truncate">
            {isWorking ? "Your site today" : "Your site"} · {project.projectNumber}
          </span>
          <h1 className="disp text-[32px] leading-tight sm:text-[36px]">{project.shortName}</h1>
          <p className="flex items-center gap-1.5 text-[15px] text-body">
            <IconMapPin width={15} height={15} className="shrink-0" />
            <span className="truncate">
              {project.location} · {project.client}
            </span>
          </p>
        </div>
        <div className={`grid shrink-0 grid-cols-2 gap-2.5 ${canCheckIn ? "sm:grid-cols-3" : ""} lg:flex`}>
          <Link href={`/projects/${project.id}/inspections/new`} className="ds-btn ds-btn-outline min-h-11 px-4 text-[15px]">
            <IconClipboardCheck width={17} height={17} /> Checklist
          </Link>
          {canCheckIn && (
            <Link href="/check-in" className="ds-btn ds-btn-outline min-h-11 px-4 text-[15px]">
              <IconCamera width={17} height={17} /> Check in
            </Link>
          )}
          <Link href={`/hazards/new?project=${project.id}`} className={`ds-btn ds-btn-yellow order-first min-h-12 px-4 text-[15px] sm:order-none sm:min-h-11 ${canCheckIn ? "col-span-2 sm:col-span-1" : ""}`}>
            Report a hazard
          </Link>
        </div>
      </header>

      {!isWorking && working && project.status === "active" && (
        <form action={switchSiteAction} className="wk-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
          <input type="hidden" name="projectId" value={project.id} />
          <input type="hidden" name="redirectTo" value={`/projects/${project.id}`} />
          <p className="min-w-0 flex-1 text-[15px] text-body">
            You&apos;re working on <span className="font-semibold text-foreground">{working.shortName}</span> today. Switch to see your tasks and
            reports for <span className="font-semibold text-foreground">{project.shortName}</span> across the app.
          </p>
          <button type="submit" className="ds-btn ds-btn-primary min-h-11 shrink-0 px-5 text-[15px]">
            Switch to {project.shortName}
          </button>
        </form>
      )}

      {isWorking && (
        <div className="lg:hidden">
          <EmergencyCard muster={muster} id="site-emergency-phone" />
        </div>
      )}

      <section aria-label="Site at a glance" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        <Fact label="Levels" value={levelRange(project) || "—"} foot={`${project.levels.length} in total`} Icon={IconLayers} />
        <Fact label="Zones" value={project.zones.length} foot={project.zones.slice(0, 3).join(", ") || "None set"} Icon={IconMapPin} />
        <Fact label="Crew" value={crew.length} foot={`${crew.filter((c) => c.role === "SUPERVISOR").length} supervisors`} Icon={IconUsers} />
        <Fact
          label="Permits in force"
          value={permits.length}
          foot={permits[0] ? `${permits[0].type} until ${clock(permits[0].expiresAt)}` : "None right now"}
          Icon={IconFileCheck}
          warn={permits.length > 0}
        />
      </section>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">
        {/* Your work here */}
        <div className="flex min-w-0 flex-col gap-4 sm:gap-6 lg:col-span-2">
          <Card
            title="My tasks here"
            sub={myTasks.length ? `${myTasks.length} open${overdue ? `, ${overdue} overdue` : ""}` : "All caught up"}
            action={myTasks.length ? { href: "/corrective-actions", label: "View all" } : undefined}
          >
            {myTasks.length === 0 ? (
              <Empty Icon={IconCheck} text="Nothing assigned to you on this site." />
            ) : (
              <ul className="-mx-4 -mb-4 divide-y divide-border border-t border-border sm:-mx-5 sm:-mb-5">
                {myTasks.slice(0, TASKS_SHOWN).map((a) => (
                  <li key={a.id}>
                    <TaskListRow task={a} now={now} compact />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card
            title="My checklists here"
            sub={myChecks.length ? `${myChecks.length} done on this site` : "None yet"}
            action={{ href: `/projects/${project.id}/inspections/new`, label: "Start one" }}
          >
            {myChecks.length === 0 ? (
              <Empty Icon={IconClipboardCheck} text="Checklists you run on this site show up here." />
            ) : (
              <ul className="-mx-2 flex flex-col">
                {myChecks.slice(0, CHECKS_SHOWN).map(({ inspection: i, template }) => {
                  const rate = passRate(i);
                  const fails = i.responses.filter((r) => r.value === "fail").length;
                  return (
                    <li key={i.id}>
                      <Link href={`/inspections/${i.id}`} className="group flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-surface-muted">
                        <span className="wk-icon h-9 w-9 rounded-lg">
                          <IconFileCheck width={17} height={17} />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-[15px] font-medium">{template?.name ?? "Checklist"}</span>
                          <span className="truncate text-[13px] text-body">
                            {shortDate(i.submittedAt)} · {i.location.level} {i.location.zone}
                          </span>
                        </span>
                        <span className={`ds-tag ${fails ? "ds-tag-warn" : "ds-tag-good"}`}>{fails ? `${fails} failed` : `${rate}% pass`}</span>
                        <IconChevronRight width={16} height={16} className="hidden shrink-0 text-muted sm:block" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card title="Site layout" sub={project.name}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Chips label="Levels" items={project.levels} />
              <Chips label="Zones" items={project.zones} />
            </div>
          </Card>
        </div>

        {/* Who to call and what's in force */}
        <div className="flex min-w-0 flex-col gap-4 sm:gap-6">
          <div className="hidden lg:contents">
            <EmergencyCard muster={muster} id="site-emergency" />
          </div>

          <Card title={contacts.length > 1 ? "Your supervisors" : "Who to call"} sub="For anything on this site">
            {contacts.length === 0 ? (
              <p className="text-sm text-body">No one assigned yet.</p>
            ) : (
              <ul className="flex flex-col">
                {contacts.map(({ user: c, role }) => (
                  <li key={c.id} className="flex items-center gap-3 border-b border-border py-2.5 first:pt-0 last:border-b-0 last:pb-0">
                    <Avatar person={c} size={38} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[15px] font-medium">
                        {c.firstName} {c.lastName}
                      </span>
                      <span className="truncate text-[13px] text-body">{role === "Safety manager" ? role : c.title}</span>
                    </span>
                    {c.phone && (
                      <a
                        href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}
                        aria-label={`Call ${c.firstName}`}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-status-good text-white"
                      >
                        <IconPhone width={16} height={16} strokeWidth={2} />
                      </a>
                    )}
                    <a
                      href={`mailto:${c.email}`}
                      aria-label={`Email ${c.firstName}`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border text-body hover:bg-surface-muted"
                    >
                      <IconMail width={16} height={16} />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {permits.length > 0 && (
          <Card title="Permits in force" sub="Work that needs a permit today">
            {(
              <ul className="flex flex-col gap-2">
                {permits.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 rounded-xl bg-surface-muted px-3 py-2.5">
                    <span aria-hidden="true" className="h-8 w-1 shrink-0 rounded-full bg-status-warning" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-semibold">{p.type}</span>
                      <span className="truncate text-[13px] text-body">
                        {p.location.level} {p.location.zone}
                      </span>
                    </span>
                    <span className="shrink-0 text-[13px] text-body">until {clock(p.expiresAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          )}

          <Card title="Crew on site" sub={`${crew.length} people`}>
            <ul className="flex flex-col gap-2.5">
              {crew.map((m) => (
                <li key={m.id} className="flex items-center gap-3">
                  <Avatar person={m} size={32} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">
                      {m.firstName} {m.lastName}
                      {m.id === user.id && <span className="font-normal text-body"> (you)</span>}
                    </span>
                    <span className="truncate text-[13px] text-body">{m.title}</span>
                  </span>
                  {m.role === "SUPERVISOR" && <span className="ds-tag ds-tag-info">Supervisor</span>}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

/* ---------- pieces ---------- */

function EmergencyCard({ muster, id }: { muster?: string; id: string }) {
  return (
    <section className="wk-card flex flex-col gap-3 p-4 sm:p-5" aria-labelledby={id}>
      <h2 id={id} className="text-base font-semibold">
        Emergency
      </h2>
      <div className="grid grid-cols-2 gap-2">
        <a href="tel:911" className="ds-btn min-h-11 gap-1.5 bg-status-critical px-3 text-[15px] text-white">
          <IconPhone width={16} height={16} strokeWidth={2.2} /> 911
        </a>
        <Link href="/emergency" className="ds-btn min-h-11 gap-1.5 border-[1.5px] border-status-critical/35 px-3 text-[15px] tone-critical">
          <IconSiren width={16} height={16} /> What to do
        </Link>
      </div>
      {muster && (
        <p className="rounded-xl bg-surface-muted px-3 py-2.5 text-[13px]">
          <span className="font-medium">Muster point:</span> <span className="text-body">{muster}</span>
        </p>
      )}
    </section>
  );
}

function Card({ title, sub, action, children }: { title: string; sub?: string; action?: { href: string; label: string }; children: ReactNode }) {
  return (
    <section className="wk-card flex min-w-0 flex-col p-4 sm:p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{title}</h2>
          {sub && <p className="truncate text-[13px] text-body">{sub}</p>}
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

function Fact({
  label,
  value,
  foot,
  Icon,
  warn,
}: {
  label: string;
  value: number | string;
  foot: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  warn?: boolean;
}) {
  return (
    <div className="wk-card flex min-w-0 flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] font-medium text-body sm:text-sm">{label}</span>
        <span
          className="wk-icon h-9 w-9 rounded-lg"
          style={warn ? { color: "var(--status-warning)", background: "color-mix(in srgb, var(--status-warning) 13%, var(--surface))" } : undefined}
        >
          <Icon width={17} height={17} strokeWidth={2} />
        </span>
      </div>
      <span className="disp truncate text-[28px] leading-none tabular-nums sm:text-[34px]">{value}</span>
      <span className="truncate text-[13px] text-body">{foot}</span>
    </div>
  );
}

function Chips({ label, items }: { label: string; items: string[] }) {
  return (
    <div>
      <p className="eyebrow mb-2">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {items.map((x) => (
          <span key={x} className="rounded-lg bg-surface-muted px-2.5 py-1 text-sm font-medium">
            {x}
          </span>
        ))}
      </div>
    </div>
  );
}
