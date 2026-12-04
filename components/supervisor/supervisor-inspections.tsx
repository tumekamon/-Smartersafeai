import Link from "next/link";
import type { ComponentType, SVGProps } from "react";
import type { Inspection, InspectionTemplate, Project, User } from "@/lib/types";
import { getCorrectiveAction, getFinding, getTemplate, getUser, listInspections, listTemplates } from "@/lib/db";
import { checkInDay } from "@/lib/check-in";
import { passRate, weekStart } from "@/lib/metrics";
import { Avatar } from "@/components/ui/avatar";
import { IconAlertTriangle, IconCalendar, IconCheck, IconChevronRight, IconClipboardCheck, IconPlus, IconTrendUp } from "@/components/ui/icons";

const DAY = 86_400_000;
const PAGE = 30;
export type InspectionResult = "findings" | "clean" | "reports";
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Where a failed item's fix has got to, for the list and the inspection page. */
export function findingsState(i: Inspection): { label: string; tone: "crit" | "warn" | "info" | "good" } | undefined {
  if (i.findingIds.length === 0) return undefined;
  const findings = i.findingIds.map(getFinding).filter((f) => !!f);
  const actions = findings.map((f) => (f!.correctiveActionId ? getCorrectiveAction(f!.correctiveActionId) : undefined));
  const review = findings.filter((f) => f!.reviewerDecision === "pending").length;
  const toAssign = findings.filter((f, n) => (f!.reviewerDecision === "approved" || f!.reviewerDecision === "overridden") && !actions[n]).length;
  const open = actions.filter((a) => a?.status === "open").length;
  const check = actions.filter((a) => a?.status === "completed").length;
  if (toAssign) return { label: `${toAssign} to assign`, tone: "crit" };
  if (review) return { label: "With safety", tone: "warn" };
  if (check) return { label: "To sign off", tone: "info" };
  if (open) return { label: "Being fixed", tone: "warn" };
  return { label: "All fixed", tone: "good" };
}

/**
 * A supervisor's inspections, in the CRM style: four numbers, one row of filters, the
 * list grouped by day with where each failed item's fix has got to, and beside it
 * today's checklists per site (done, or still to do).
 */
export function SupervisorInspections({
  user,
  sites,
  site,
  template,
  result,
  limit,
  now,
}: {
  user: User;
  sites: Project[];
  site?: Project;
  template?: InspectionTemplate;
  result?: InspectionResult;
  limit: number;
  now: number;
}) {
  const scope = site ? [site] : sites;
  const ids = new Set(scope.map((s) => s.id));
  // Checklists only; quick hazard reports (a built-in template) have their own tab.
  const everything = listInspections(user.companyId).filter((i) => ids.has(i.projectId));
  const isReport = (i: Inspection) => !!getTemplate(i.templateId)?.system;
  const all = everything.filter((i) => !isReport(i));
  const reports = everything.filter(isReport);
  const filtered = (result === "reports" ? reports : all).filter(
    (i) =>
      (result === "reports" || !template || i.templateId === template.id) &&
      (result !== "findings" || i.findingIds.length > 0) &&
      (result !== "clean" || !i.responses.some((r) => r.value === "fail"))
  );
  const rows = filtered.slice(0, limit);

  const week = all.filter((i) => Date.parse(i.submittedAt) >= weekStart(now));
  const weekPass = week.length ? Math.round(week.reduce((s, i) => s + passRate(i), 0) / week.length) : 100;
  const withFindings = all.filter((i) => i.findingIds.length > 0 && Date.parse(i.submittedAt) >= now - 30 * DAY).length;

  // Today's checklists: every (site, checklist) pair, done or not.
  const today = checkInDay(now);
  // Daily ones are owed every day and weekly ones once since Monday; the rest show once run today.
  const allTemplates = listTemplates(user.companyId);
  const templates = allTemplates.filter((t) => (t.cadence ?? "daily") === "daily");
  const weekly = allTemplates.filter((t) => t.cadence === "weekly");
  const onDemand = allTemplates.filter((t) => t.cadence === "before_use" || t.cadence === "as_needed");
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const weekDone = all.filter((i) => Date.parse(i.submittedAt) >= monday.getTime());
  const todayDone = all.filter((i) => checkInDay(Date.parse(i.submittedAt)) === today);
  const perSite = scope.map((s) => ({
    site: s,
    items: [
      ...templates.map((t) => ({ template: t, done: todayDone.find((i) => i.projectId === s.id && i.templateId === t.id) })),
      ...weekly.map((t) => ({ template: t, done: weekDone.find((i) => i.projectId === s.id && i.templateId === t.id) })),
      ...onDemand.flatMap((t) => todayDone.filter((i) => i.projectId === s.id && i.templateId === t.id).map((done) => ({ template: t, done }))),
    ],
  }));
  const notDone = perSite.reduce((n, s) => n + s.items.filter((x) => !x.done && x.template.cadence !== "weekly").length, 0);

  const q = (next: { site?: string | null; template?: string | null; result?: InspectionResult | null }) => {
    const p = new URLSearchParams();
    const s = next.site === null ? undefined : (next.site ?? site?.id);
    const t = next.template === null ? undefined : (next.template ?? template?.id);
    const r = next.result === null ? undefined : (next.result ?? result);
    if (s) p.set("project", s);
    if (t) p.set("template", t);
    if (r) p.set("result", r);
    const str = p.toString();
    return `/inspections${str ? `?${str}` : ""}`;
  };

  // Group the list by day.
  const groups: { label: string; items: Inspection[] }[] = [];
  for (const i of rows) {
    const label = dayGroup(i.submittedAt, now);
    const g = groups[groups.length - 1];
    if (g?.label === label) g.items.push(i);
    else groups.push({ label, items: [i] });
  }
  const startSite = site ?? sites[0];
  const typeLabel = (t: InspectionTemplate) => t.name.replace(" Inspection", "").replace(" Pre-Use", "");

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-5 sm:gap-6">
      <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="eyebrow">Inspections · {scope.length === 1 ? scope[0].shortName : `${scope.length} sites`}</span>
          <h1 className="disp text-[32px] leading-tight sm:text-[36px]">Inspections</h1>
          <p className="text-[15px] text-body">
            {week.length} this week, {weekPass}% average pass.{notDone ? ` ${notDone} of today's checklists still to do.` : " Today's checklists are all done."}
          </p>
        </div>
        {startSite && (
          <Link href={`/projects/${startSite.id}/inspections/new`} className="ds-btn ds-btn-primary min-h-11 shrink-0 px-5 text-[15px]">
            <IconPlus width={17} height={17} strokeWidth={2.4} /> Start inspection
          </Link>
        )}
      </header>

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        <Summary label="This week" value={week.length} Icon={IconClipboardCheck} href={q({ result: null, template: null })} on={!result && !template} />
        <Summary
          label="Avg. pass · 7d"
          value={`${weekPass}%`}
          Icon={IconTrendUp}
          tone={weekPass >= 95 ? "var(--status-good)" : weekPass >= 85 ? "var(--status-warning)" : "var(--status-critical)"}
        />
        <Summary
          label="Findings · 30d"
          value={withFindings}
          Icon={IconAlertTriangle}
          href={q({ result: "findings" })}
          on={result === "findings"}
          tone={withFindings ? "var(--status-warning)" : undefined}
        />
        <Summary
          label="Not done today"
          value={notDone}
          Icon={IconCalendar}
          href="#today"
          tone={notDone ? "var(--status-critical)" : "var(--status-good)"}
        />
      </section>

      <div className="grid grid-cols-1 gap-5 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
        <section className="wk-card min-w-0 overflow-hidden">
          {/* One row of filters: result tabs, then site and checklist type as menus. */}
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2.5 sm:px-4">
            <nav aria-label="Result" className="-mx-1 flex gap-1 overflow-x-auto px-1">
              {([
                { id: undefined, label: "All" },
                { id: "findings", label: "With findings" },
                { id: "clean", label: "Clean" },
                { id: "reports", label: `Hazard reports · ${reports.filter((r) => Date.parse(r.submittedAt) >= now - 7 * DAY).length}` },
              ] as const).map((r) => {
                const on = result === r.id;
                return (
                  <Link
                    key={r.label}
                    href={q({ result: r.id ?? null })}
                    aria-current={on ? "page" : undefined}
                    className={`flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-lg px-3 text-sm font-semibold ${on ? "bg-brand text-surface" : "text-body hover:bg-surface-muted hover:text-foreground"}`}
                  >
                    {r.label}
                  </Link>
                );
              })}
            </nav>
            <div className="ml-auto flex flex-wrap gap-2">
              {sites.length > 1 && (
                <Menu label={site ? site.shortName : "All sites"} active={!!site}>
                  <MenuLink href={q({ site: null })} on={!site}>
                    All sites
                  </MenuLink>
                  {sites.map((s) => (
                    <MenuLink key={s.id} href={q({ site: s.id })} on={site?.id === s.id}>
                      {s.shortName}
                    </MenuLink>
                  ))}
                </Menu>
              )}
              {result !== "reports" && (
              <Menu label={template ? typeLabel(template) : "All checklists"} active={!!template}>
                <MenuLink href={q({ template: null })} on={!template}>
                  All checklists
                </MenuLink>
                {listTemplates(user.companyId).map((t) => (
                  <MenuLink key={t.id} href={q({ template: t.id })} on={template?.id === t.id}>
                    {typeLabel(t)}
                  </MenuLink>
                ))}
              </Menu>
              )}
            </div>
          </div>

          {rows.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
              <span className="wk-icon">
                <IconClipboardCheck width={20} height={20} />
              </span>
              <p className="max-w-xs text-sm text-body">No inspections match these filters.</p>
            </div>
          ) : (
            groups.map((g) => (
              <section key={g.label} aria-label={g.label}>
                <h2 className="border-b border-border bg-surface-muted/40 px-5 py-2 font-mono text-[11px] uppercase tracking-[0.08em] text-body">
                  {g.label} <span className="text-muted">{g.items.length}</span>
                </h2>
                <ul className="divide-y divide-border">
                  {g.items.map((i) => (
                    <li key={i.id}>
                      <Row inspection={i} />
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
          {filtered.length > rows.length && (
            <div className="border-t border-border p-3 text-center">
              <Link href={`${q({})}${q({}).includes("?") ? "&" : "?"}limit=${limit + PAGE}`} className="text-sm font-semibold text-brand hover:underline">
                Show {Math.min(PAGE, filtered.length - rows.length)} more
              </Link>
            </div>
          )}
        </section>

        <aside id="today" className="wk-card order-first scroll-mt-24 p-4 sm:p-5 xl:order-none">
          <h2 className="text-base font-semibold">Today&apos;s checklists</h2>
          <p className="text-[13px] text-body">What&apos;s been run on site today, and what hasn&apos;t.</p>
          <div className="mt-3 flex flex-col gap-4">
            {perSite.map(({ site: s, items }) => (
              <div key={s.id}>
                {perSite.length > 1 && <p className="eyebrow mb-1.5">{s.shortName}</p>}
                <ul className="flex flex-col">
                  {items.map(({ template: t, done }) => {
                    const by = done ? getUser(done.inspectorId) : undefined;
                    return (
                      <li key={done?.id ?? t.id} className="flex items-center gap-3 border-b border-border py-2.5 last:border-b-0">
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                          style={
                            done
                              ? { color: "var(--status-good)", background: "color-mix(in srgb, var(--status-good) 14%, var(--surface))" }
                              : { color: "var(--muted-text)", background: "var(--surface-muted)" }
                          }
                        >
                          {done ? <IconCheck width={14} height={14} strokeWidth={2.6} /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-sm font-medium">{t.name}</span>
                          <span className="truncate text-[12px] text-body">
                            {done ? `${done.assetTag ? `${done.assetTag} · ` : ""}${by ? `${by.firstName} ${by.lastName.charAt(0)}.` : "Done"} · ${t.cadence === "weekly" ? dayGroup(done.submittedAt, now) : clock(done.submittedAt)}` : t.cadence === "weekly" ? "Not done this week" : "Not done yet"}
                          </span>
                        </span>
                        {done ? (
                          <Link href={`/inspections/${done.id}`} className="shrink-0 text-sm font-semibold text-brand hover:underline">
                            View
                          </Link>
                        ) : (
                          <Link href={`/projects/${s.id}/inspections/new?templateId=${t.id}`} className="shrink-0 text-sm font-semibold text-brand hover:underline">
                            Start
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}

function Row({ inspection: i }: { inspection: Inspection }) {
  const t = getTemplate(i.templateId);
  const by = getUser(i.inspectorId);
  const fails = i.responses.filter((r) => r.value === "fail").length;
  const state = findingsState(i);
  const hazard = t?.system;
  return (
    <Link href={`/inspections/${i.id}`} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-muted/70 sm:px-5">
      {by ? <Avatar person={by} size={34} /> : <span className="h-[34px] w-[34px] shrink-0 rounded-full bg-surface-muted" />}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[15px] font-medium group-hover:text-brand">{t?.name ?? "Inspection"}</span>
          {i.assetTag && <span className="shrink-0 rounded bg-surface-muted px-1.5 font-mono text-[11px] text-body">{i.assetTag}</span>}
        </span>
        <span className="truncate text-[13px] text-body">
          {by ? `${by.firstName} ${by.lastName.charAt(0)}.` : "—"} · {i.location.level} · {i.location.zone} · {clock(i.submittedAt)}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {hazard ? (
          <span className="ds-tag ds-tag-warn">Hazard report</span>
        ) : fails ? (
          <span className="ds-tag ds-tag-crit">
            {fails} failed
          </span>
        ) : (
          <span className="ds-tag ds-tag-good">{passRate(i)}% pass</span>
        )}
        {state && <span className={`text-[12px] font-medium ${state.tone === "crit" ? "tone-critical" : state.tone === "good" ? "tone-good" : state.tone === "info" ? "text-brand" : "tone-warning"}`}>{state.label}</span>}
      </span>
      <IconChevronRight width={16} height={16} className="hidden shrink-0 text-muted sm:block" />
    </Link>
  );
}

function dayGroup(iso: string, now: number) {
  const d = checkInDay(Date.parse(iso));
  if (d === checkInDay(now)) return "Today";
  if (d === checkInDay(now - DAY)) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

function Menu({ label, active, children }: { label: string; active: boolean; children: React.ReactNode }) {
  return (
    <details className="relative">
      <summary
        className={`flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold [&::-webkit-details-marker]:hidden ${
          active ? "border-brand text-brand" : "border-border text-foreground hover:bg-surface-muted"
        }`}
      >
        {label}
        <span aria-hidden="true" className="text-[10px] text-body">
          ▾
        </span>
      </summary>
      <div className="absolute right-0 z-20 mt-1.5 flex min-w-[12rem] flex-col rounded-xl border border-border bg-surface p-1.5 shadow-lg">{children}</div>
    </details>
  );
}

function MenuLink({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={`flex min-h-9 items-center justify-between gap-3 rounded-lg px-2.5 text-sm ${on ? "font-semibold text-brand" : "hover:bg-surface-muted"}`}
    >
      {children}
      {on && <IconCheck width={14} height={14} strokeWidth={2.6} />}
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
  value: number | string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  href?: string;
  tone?: string;
  on?: boolean;
}) {
  const body = (
    <>
      <span className="wk-icon" style={tone ? { color: tone, background: `color-mix(in srgb, ${tone} 13%, var(--surface))` } : undefined}>
        <Icon width={18} height={18} strokeWidth={2} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="disp text-[26px] leading-none tabular-nums" style={tone ? { color: tone } : undefined}>
          {value}
        </span>
        <span className="truncate text-[13px] text-body">{label}</span>
      </span>
    </>
  );
  const cls = `wk-card flex min-w-0 items-center gap-3 p-3.5 transition-colors sm:p-4 ${on ? "border-brand ring-1 ring-brand" : href ? "hover:border-brand/40" : ""}`;
  return href ? (
    <Link href={href} aria-current={on ? "page" : undefined} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
