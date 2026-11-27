import Link from "next/link";
import type { Evidence, Finding, Project, User } from "@/lib/types";
import { createCorrectiveActionAction } from "@/lib/actions/corrective-actions";
import { DEFAULT_WINDOW, FIX_WINDOWS } from "@/lib/fix-window";
import { PRIORITY, PRIORITY_DOT } from "@/lib/tasks";
import { timeAgo } from "@/lib/format";
import { EvidenceViewer } from "@/components/review/evidence-viewer";
import { Avatar } from "@/components/ui/avatar";
import { IconCheck, IconChevronLeft, IconMapPin } from "@/components/ui/icons";

export type CrewLoad = { user: User; open: number; late: number };

const by = (ms: number) =>
  new Date(ms).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" });

/**
 * Assign a fix, for the supervisor (design S04 in the CRM style): the hazard on the
 * left, and on the right who (the site's crew as cards, with what each already has on)
 * and how fast (each window shows the actual deadline). Nothing to type unless they
 * want to reword the job.
 */
export function SupervisorAssignForm({
  project,
  finding,
  evidence,
  reporter,
  crew,
  back,
  now,
}: {
  project: Project;
  finding?: Finding;
  evidence?: Evidence;
  reporter?: User;
  crew: CrewLoad[];
  back: { href: string; label: string };
  now: number;
}) {
  const defaultWindow = DEFAULT_WINDOW[finding?.riskLevel ?? "medium"];
  const description = finding ? `${finding.title} — ${finding.location.level} ${finding.location.zone}` : "";

  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-5 sm:gap-6">
      <Link href={back.href} className="ds-back self-start">
        <IconChevronLeft width={18} height={18} /> {back.label}
      </Link>

      <header className="flex flex-col gap-1.5">
        <span className="eyebrow">
          {finding ? (finding.source === "checklist" ? "Failed checklist item" : finding.source === "field" ? "Reported on site" : "Confirmed hazard") : "New job"} · {project.shortName}
        </span>
        <h1 className="disp text-[32px] leading-tight sm:text-[36px]">Assign a fix</h1>
        <p className="text-[15px] text-body">Pick who fixes it and how fast. They see it on My Day straight away, with the time counting down.</p>
      </header>

      <div className={`grid grid-cols-1 gap-5 sm:gap-6 ${finding ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start" : ""}`}>
        {finding && (
          <section className="wk-card overflow-hidden lg:sticky lg:top-24">
            {(evidence || finding.scene) && (
              <div className="p-3 pb-0 sm:p-4 sm:pb-0">
                <EvidenceViewer finding={finding} evidence={evidence} />
              </div>
            )}
            <div className="flex flex-col gap-2 p-4 sm:p-5">
              <span className="flex items-center gap-2 text-[13px] text-body">
                <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: PRIORITY_DOT[finding.riskLevel] }} />
                <span className="font-semibold text-foreground">{PRIORITY[finding.riskLevel].label}</span>
                <span aria-hidden="true">·</span>
                {finding.hazardCategory}
              </span>
              <h2 className="text-lg font-semibold leading-snug">{finding.title}</h2>
              <p className="text-sm text-body">{finding.aiExplanation}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-body">
                <span className="flex items-center gap-1">
                  <IconMapPin width={13} height={13} />
                  {finding.location.level} · {finding.location.zone}
                </span>
                {reporter && (
                  <span className="flex items-center gap-1.5">
                    <Avatar person={reporter} size={18} />
                    {reporter.firstName} {reporter.lastName.charAt(0)}. · {timeAgo(Date.parse(finding.createdAt), now)}
                  </span>
                )}
              </p>
            </div>
          </section>
        )}

        <form action={createCorrectiveActionAction} className="wk-card flex flex-col gap-6 p-4 sm:p-6">
          <input type="hidden" name="projectId" value={project.id} />
          {finding && <input type="hidden" name="findingId" value={finding.id} />}
          <input type="hidden" name="next" value={back.href} />

          <fieldset className="flex flex-col gap-2.5">
            <legend className="mb-2.5 flex w-full items-baseline justify-between gap-2">
              <span className="text-[15px] font-semibold">Who fixes it</span>
              <span className="hidden text-[13px] text-body sm:inline">{project.shortName} crew · open fixes</span>
            </legend>
            {crew.length === 0 ? (
              <p className="text-sm text-body">Nobody else is on this site&apos;s crew yet.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {crew.map((c) => (
                  <label
                    key={c.user.id}
                    className="flex min-h-[60px] cursor-pointer items-center gap-3 rounded-xl border-[1.5px] border-border bg-surface px-3 py-2 transition-colors hover:border-brand/40 has-[:checked]:border-brand has-[:checked]:bg-brand/[0.06] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand"
                  >
                    <input type="radio" name="assignedToId" value={c.user.id} required className="peer sr-only" />
                    <Avatar person={c.user} size={36} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[15px] font-medium">
                        {c.user.firstName} {c.user.lastName}
                      </span>
                      <span className="truncate text-[12px] text-body">
                        {c.open === 0 ? "Free" : `${c.open} open`}
                        {c.late > 0 && <span className="font-semibold tone-critical"> · {c.late} late</span>}
                        {" · "}
                        {c.user.title}
                      </span>
                    </span>
                    <span className="hidden h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand text-surface peer-checked:flex">
                      <IconCheck width={12} height={12} strokeWidth={3} />
                    </span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>

          <fieldset className="flex flex-col gap-2.5">
            <legend className="mb-2.5 flex w-full items-baseline justify-between gap-2">
              <span className="text-[15px] font-semibold">Fix within</span>
              {finding && <span className="text-[13px] text-body">Suggested for {PRIORITY[finding.riskLevel].label.toLowerCase()}: {defaultWindow}</span>}
            </legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {FIX_WINDOWS.map((w) => (
                <label
                  key={w.id}
                  className="flex min-h-[60px] cursor-pointer flex-col items-center justify-center rounded-xl border-[1.5px] border-border bg-surface px-2 text-center transition-colors hover:border-brand/40 has-[:checked]:border-brand has-[:checked]:bg-brand has-[:checked]:text-surface has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand"
                >
                  <input type="radio" name="window" value={w.id} defaultChecked={w.id === defaultWindow} className="sr-only" />
                  <span className="text-base font-semibold">{w.label}</span>
                  <span className="text-[11px] opacity-75">by {by(now + w.ms)}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-col gap-2">
            <label htmlFor="description" className="text-[15px] font-semibold">
              What needs fixing
            </label>
            <textarea id="description" name="description" required rows={2} defaultValue={description} placeholder="e.g. Clear the materials off the L2 North walkway." className="ds-field min-h-20 resize-y py-3" />
          </div>

          <button type="submit" className="ds-btn ds-btn-primary min-h-12 w-full text-[15px]">
            Assign fix
          </button>
        </form>
      </div>
    </div>
  );
}
