import Link from "next/link";
import type { ReactNode } from "react";
import type { CorrectiveAction, Evidence, Finding, Project, User } from "@/lib/types";
import { formatSpan, windowMs } from "@/lib/fix-window";
import { PRIORITY, PRIORITY_DOT, TASK_SOURCE, countdown, isOwnFix, photoProof, taskDetail, taskTitle } from "@/lib/tasks";
import { shortDate, shortDateTime, timeAgo } from "@/lib/format";
import { updateCorrectiveActionStatusAction } from "@/lib/actions/corrective-actions";
import { CompleteTaskForm } from "@/components/tasks/complete-task-form";
import { SendBackForm } from "@/components/tasks/send-back-form";
import { EvidenceViewer } from "@/components/review/evidence-viewer";
import { Avatar } from "@/components/ui/avatar";
import { IconAlertTriangle, IconCheck, IconChevronLeft, IconClock, IconImage, IconMapPin, IconPhone } from "@/components/ui/icons";

const TONE = { critical: "tone-critical", warning: "tone-warning", neutral: "text-body" } as const;

/**
 * A fix as the supervisor sees it (CRM style): what and where, the hazard photo beside
 * the proof photo, and one decision panel. When the fix is waiting for them it's
 * Approve or Send back; while it's with the worker it's who has it and how long is left,
 * with "fixed it yourself?" folded away so it doesn't compete.
 */
export function SupervisorTaskView({
  task: a,
  project,
  assignee,
  assigner,
  completer,
  sentBackBy,
  finding,
  evidence,
  viewer,
  canVerify,
  canClose,
  now,
}: {
  task: CorrectiveAction;
  project: Project;
  assignee?: User;
  assigner?: User;
  completer?: User;
  sentBackBy?: User;
  finding?: Finding;
  evidence?: Evidence;
  viewer: User;
  canVerify: boolean;
  canClose: boolean;
  now: number;
}) {
  const p = PRIORITY[a.priority];
  const left = countdown(a, now);
  const detail = taskDetail(a);
  const proof = photoProof(a);
  const mine = a.assignedToId === viewer.id;
  const name = assignee?.firstName ?? "the assignee";
  const where = a.location ? `${a.location.level} · ${a.location.zone}` : project.shortName;

  const steps = [
    { label: "Assigned", at: a.createdAt, on: true },
    { label: "Fixed", at: a.completedAt, on: a.status !== "open" },
    { label: "Approved", at: a.verifiedAt, on: a.status === "verified" || a.status === "closed" },
    { label: "Closed", at: a.closedAt, on: a.status === "closed" },
  ];

  const progress = (
    <section className="wk-card p-4 sm:p-5" aria-label="Progress">
      <ol className="flex flex-col">
        {steps.map((s, i) => (
          <li key={s.label} className="relative flex gap-3 pb-4 last:pb-0">
            {i < steps.length - 1 && (
              <span aria-hidden="true" className={`absolute left-[11px] top-6 h-[calc(100%-1.25rem)] w-0.5 ${steps[i + 1].on ? "bg-status-good" : "bg-border"}`} />
            )}
            <span
              className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                s.on ? "bg-status-good text-white" : "bg-surface-muted text-body ring-1 ring-border"
              }`}
            >
              {s.on ? <IconCheck width={12} height={12} strokeWidth={3} /> : i + 1}
            </span>
            <span className="flex flex-col">
              <span className={`text-sm font-medium ${s.on ? "" : "text-body"}`}>{s.label}</span>
              {s.at && s.on && <span className="text-[12px] text-body">{shortDateTime(s.at)}</span>}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-5 sm:gap-6">
      <Link href="/corrective-actions" className="ds-back self-start">
        <IconChevronLeft width={18} height={18} /> Fixes
      </Link>

      <header className="flex flex-col gap-2">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-body">
          <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: PRIORITY_DOT[a.priority] }} />
          <span className="font-semibold text-foreground">{p.label} priority</span>
          <span aria-hidden="true">·</span>
          <span>{TASK_SOURCE[a.source].label}</span>
          <span aria-hidden="true">·</span>
          <span>{a.category}</span>
        </span>
        <h1 className="disp text-[28px] leading-tight sm:text-[34px]">{taskTitle(a)}</h1>
        {detail && <p className="max-w-3xl text-[15px] text-body">{detail}</p>}
      </header>

      <StatusBanner task={a} name={name} completer={completer} sentBackBy={sentBackBy} left={left} now={now} />

      <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-5 sm:gap-6">
          <section className="wk-card p-4 sm:p-5" aria-labelledby="ba-title">
            <h2 id="ba-title" className="text-base font-semibold">
              Before and after
            </h2>
            <p className="text-[13px] text-body">{a.status === "open" ? `The hazard as it was reported. ${name}'s photo appears beside it once it's fixed.` : "Compare the fixed spot with the hazard."}</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <figure className="flex min-w-0 flex-col gap-2">
                <figcaption className="eyebrow">Before</figcaption>
                {finding && (evidence || finding.scene) ? (
                  <EvidenceViewer finding={finding} evidence={evidence} />
                ) : (
                  <NoPhoto text={a.source === "manual" ? "Assigned directly, no hazard photo." : "No photo with the report."} />
                )}
              </figure>
              <figure className="flex min-w-0 flex-col gap-2">
                <figcaption className="flex items-center justify-between gap-2">
                  <span className="eyebrow">{a.status === "open" && a.sentBack ? "Last photo" : "After"}</span>
                  {a.status === "open" && a.sentBack && a.completionPhoto?.dataUrl && <span className="ds-tag ds-tag-crit">Sent back</span>}
                </figcaption>
                {a.completionPhoto?.dataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.completionPhoto.dataUrl} alt="Photo of the fix" className={`max-h-[420px] w-full rounded-xl bg-black object-contain ${a.status === "open" ? "opacity-60" : ""}`} />
                ) : (
                  <NoPhoto text={a.status === "open" ? "Not fixed yet." : proof === "required" ? "No photo was sent." : "This job doesn't need a photo."} />
                )}
              </figure>
            </div>
            {a.status !== "open" && a.completionNote && (
              <p className="mt-4 rounded-xl bg-surface-muted px-3.5 py-2.5 text-sm">
                <span className="font-semibold">{completer?.firstName ?? name}:</span> {a.completionNote}
              </p>
            )}
          </section>

          <section className="wk-card p-4 sm:p-5">
            <h2 className="mb-1 text-base font-semibold">Details</h2>
            <dl className="divide-y divide-border">
              <Kv label="Assigned to">
                {assignee ? (
                  <span className="flex items-center gap-2">
                    <Avatar person={assignee} size={26} />
                    <span className="truncate">
                      {assignee.firstName} {assignee.lastName}
                    </span>
                  </span>
                ) : (
                  "—"
                )}
              </Kv>
              <Kv label="Where">
                <span className="flex items-center gap-1.5">
                  <IconMapPin width={14} height={14} className="shrink-0 text-body" />
                  <span className="truncate">
                    {where}
                    {a.location ? ` · ${project.shortName}` : ""}
                  </span>
                </span>
              </Kv>
              <Kv label="Due">
                {shortDate(`${a.dueDate}T12:00:00`)}
                {a.status === "open" && <span className={`ml-2 font-semibold ${TONE[left.tone]}`}>{left.text}</span>}
              </Kv>
              <Kv label="Fix within">{a.dueAt ? formatSpan(windowMs(a)) : p.within.replace("Fix within ", "")}</Kv>
              <Kv label="Given by">{assigner ? `${assigner.firstName} ${assigner.lastName}` : "Safety team"}</Kv>
            </dl>
          </section>

          <div className="lg:hidden">{progress}</div>

          {finding && (
            <section className="wk-card p-4 sm:p-5">
              <h2 className="text-base font-semibold">Why this task</h2>
              <p className="text-[13px] text-body">{TASK_SOURCE[a.source].explain}</p>
              <p className="mt-3 font-medium">{finding.title}</p>
              <p className="mt-1 text-sm text-body">{finding.aiExplanation}</p>
              {finding.regulatoryReference && (
                <p className="mt-3 inline-flex rounded-md bg-surface-muted px-2 py-1 font-mono text-[11px] text-body">{finding.regulatoryReference}</p>
              )}
            </section>
          )}
        </div>

        {/* Decision panel: on phones it comes right after the status, before the photos. */}
        <aside className="order-first flex flex-col gap-4 lg:sticky lg:top-24 lg:order-none">
          <section className="wk-card flex flex-col gap-4 p-4 sm:p-5">
            {a.status === "completed" && canVerify && !isOwnFix(a, viewer.id) ? (
              <>
                <div>
                  <h2 className="text-base font-semibold">Sign off this fix</h2>
                  <p className="text-[13px] text-body">Check the after photo shows the same spot, now safe. {name} hears about it either way.</p>
                </div>
                <form action={updateCorrectiveActionStatusAction}>
                  <input type="hidden" name="correctiveActionId" value={a.id} />
                  <input type="hidden" name="status" value="verified" />
                  <button type="submit" className="ds-btn min-h-12 w-full bg-status-good text-[15px] text-white">
                    <IconCheck width={17} height={17} strokeWidth={2.6} /> Approve fix
                  </button>
                </form>
                <SendBackForm taskId={a.id} worker={assignee?.firstName} />
              </>
            ) : a.status === "completed" ? (
              <Note Icon={IconClock} title="Being checked" text="Someone else signs off your own fixes." tone="var(--brand)" />
            ) : a.status === "open" ? (
              <>
                <Note
                  Icon={IconClock}
                  title={mine ? "Yours to fix" : `With ${name}`}
                  text={a.sentBack ? `You sent it back. Waiting for ${name} to fix it again.` : `Due ${shortDate(`${a.dueDate}T12:00:00`)}. You'll be asked to sign off once it's marked fixed.`}
                  tone={left.tone === "critical" ? "var(--status-critical)" : "var(--status-warning)"}
                />
                {assignee?.phone && !mine && (
                  <a href={`tel:${assignee.phone.replace(/[^\d+]/g, "")}`} className="ds-btn ds-btn-outline min-h-11 w-full text-[15px]">
                    <IconPhone width={16} height={16} strokeWidth={2} /> Call {assignee.firstName}
                  </a>
                )}
                {mine ? (
                  <CompleteTaskForm taskId={a.id} taskLabel={taskTitle(a)} userId={viewer.id} proof={proof} />
                ) : (
                  canVerify && (
                    <details className="group border-t border-border pt-3">
                      <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between text-sm font-semibold text-brand [&::-webkit-details-marker]:hidden">
                        Fixed it yourself?
                        <span aria-hidden="true" className="transition-transform group-open:rotate-90">
                          ›
                        </span>
                      </summary>
                      <p className="mb-3 text-[13px] text-body">Record the fix for {name}. Someone else still signs it off.</p>
                      <CompleteTaskForm taskId={a.id} taskLabel={taskTitle(a)} userId={viewer.id} onBehalfOf={assignee?.firstName} proof={proof} />
                    </details>
                  )
                )}
              </>
            ) : a.status === "verified" ? (
              <>
                <Note Icon={IconCheck} title="Fix approved" text={`${a.verifiedAt ? shortDateTime(a.verifiedAt) : ""}. Safety closes it out.`} tone="var(--status-good)" />
                {canClose && (
                  <form action={updateCorrectiveActionStatusAction}>
                    <input type="hidden" name="correctiveActionId" value={a.id} />
                    <input type="hidden" name="status" value="closed" />
                    <button type="submit" className="ds-btn ds-btn-primary min-h-11 w-full text-[15px]">
                      Close out
                    </button>
                  </form>
                )}
              </>
            ) : (
              <Note Icon={IconCheck} title="Closed" text={`Finished ${shortDate(a.closedAt ?? a.createdAt)}.`} tone="var(--status-good)" />
            )}
          </section>

          <div className="hidden lg:block">{progress}</div>
        </aside>
      </div>
    </div>
  );
}

function StatusBanner({
  task: a,
  name,
  completer,
  sentBackBy,
  left,
  now,
}: {
  task: CorrectiveAction;
  name: string;
  completer?: User;
  sentBackBy?: User;
  left: ReturnType<typeof countdown>;
  now: number;
}) {
  if (a.status === "completed") {
    return (
      <Banner tone="var(--brand)" Icon={IconClock}>
        <span className="font-semibold">Waiting for your sign-off.</span> {completer?.firstName ?? name} marked it fixed
        {a.completedAt ? ` ${timeAgo(Date.parse(a.completedAt), now)}` : ""}.
      </Banner>
    );
  }
  if (a.status === "open" && a.sentBack) {
    return (
      <Banner tone="var(--status-critical)" Icon={IconAlertTriangle}>
        <span className="font-semibold">Sent back{sentBackBy ? ` by ${sentBackBy.firstName}` : ""}</span> · {shortDateTime(a.sentBack.at)}
        <span className="mt-0.5 block text-body">&ldquo;{a.sentBack.note}&rdquo;</span>
      </Banner>
    );
  }
  if (a.status === "open" && left.tone === "critical") {
    return (
      <Banner tone="var(--status-critical)" Icon={IconAlertTriangle}>
        <span className="font-semibold">{left.text === "Today" ? "Due today" : left.text.endsWith("over") ? `Overdue · ${left.text}` : `${left.text} left`}.</span> {name} hasn&apos;t marked it fixed yet.
      </Banner>
    );
  }
  return null;
}

function Banner({ tone, Icon, children }: { tone: string; Icon: typeof IconCheck; children: ReactNode }) {
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-2xl border p-4 text-[15px]"
      style={{ borderColor: `color-mix(in srgb, ${tone} 30%, transparent)`, background: `color-mix(in srgb, ${tone} 7%, var(--surface))` }}
    >
      <span className="mt-0.5 shrink-0" style={{ color: tone }}>
        <Icon width={18} height={18} strokeWidth={2.2} />
      </span>
      <p className="min-w-0">{children}</p>
    </div>
  );
}

function Note({ Icon, title, text, tone }: { Icon: typeof IconCheck; title: string; text: string; tone: string }) {
  return (
    <div className="flex gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: `color-mix(in srgb, ${tone} 14%, transparent)`, color: tone }}>
        <Icon width={19} height={19} strokeWidth={2.2} />
      </span>
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 text-[13px] text-body">{text}</p>
      </div>
    </div>
  );
}

function Kv({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 py-2 text-sm">
      <dt className="shrink-0 text-body">{label}</dt>
      <dd className="min-w-0 text-right font-medium">{children}</dd>
    </div>
  );
}

function NoPhoto({ text }: { text: string }) {
  return (
    <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-border bg-surface-muted/50 p-4 text-center">
      <IconImage width={22} height={22} className="text-muted" />
      <p className="text-[13px] text-body">{text}</p>
    </div>
  );
}
