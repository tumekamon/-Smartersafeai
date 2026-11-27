import Link from "next/link";
import type { Finding, Inspection, InspectionTemplate, Project, User } from "@/lib/types";
import { getCorrectiveAction, getUser } from "@/lib/db";
import { passRate } from "@/lib/metrics";
import { countdown, PRIORITY, PRIORITY_DOT, taskTitle } from "@/lib/tasks";
import { shortDateTime } from "@/lib/format";
import { EvidenceViewer } from "@/components/review/evidence-viewer";
import { ReviewPanel } from "@/components/review/review-panel";
import { Avatar } from "@/components/ui/avatar";
import { IconCheck, IconChevronLeft, IconChevronRight, IconClock, IconMapPin, IconSparkle, IconX } from "@/components/ui/icons";

const TONE = { critical: "tone-critical", warning: "tone-warning", neutral: "text-body" } as const;

/**
 * One inspection as the supervisor sees it: who ran it, where and when, each failed
 * item as a hazard with where its fix has got to (assign it, with whom, signed off),
 * and the full checklist beside it.
 */
export function SupervisorInspectionView({
  inspection: i,
  template,
  project,
  inspector,
  findings,
  justSent,
  reported,
  canReview,
  now,
}: {
  inspection: Inspection;
  template?: InspectionTemplate;
  project: Project;
  inspector?: User;
  findings: Finding[];
  justSent: boolean;
  reported: boolean;
  /** Given the extra "review" right by the admin: confirm, adjust or reject hazards here. */
  canReview: boolean;
  now: number;
}) {
  const rate = passRate(i);
  const scored = i.responses.filter((r) => r.value !== "na");
  const passed = scored.filter((r) => r.value === "pass").length;
  const failed = i.responses.filter((r) => r.value === "fail").length;
  const rateColor = rate >= 95 ? "var(--status-good)" : rate >= 80 ? "var(--status-warning)" : "var(--status-critical)";
  const hazardReport = !!template?.system;

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-5 sm:gap-6">
      <Link href="/inspections" className="ds-back self-start">
        <IconChevronLeft width={18} height={18} /> Inspections
      </Link>

      {justSent && (
        <div role="status" className="flex items-center gap-3 rounded-2xl border border-status-good/30 bg-status-good/[0.08] p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-status-good text-white">
            <IconCheck width={20} height={20} strokeWidth={2.6} />
          </span>
          <p className="min-w-0 flex-1 text-[15px]">
            <span className="font-semibold">{reported ? "Hazard reported." : "Inspection sent."}</span>{" "}
            {findings.length ? `${findings.length} hazard${findings.length === 1 ? "" : "s"} raised, listed below.` : "Nothing failed."}
          </p>
        </div>
      )}

      <header className="flex flex-col gap-2">
        <span className="eyebrow">
          {hazardReport ? "Hazard report" : "Inspection"} · {project.shortName}
          {i.assetTag ? ` · ${i.assetTag}` : ""}
        </span>
        <h1 className="disp text-[28px] leading-tight sm:text-[34px]">{template?.name ?? "Inspection"}</h1>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[14px] text-body">
          {inspector && (
            <span className="flex items-center gap-1.5">
              <Avatar person={inspector} size={22} />
              {inspector.firstName} {inspector.lastName}
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <IconMapPin width={14} height={14} />
            {i.location.level} · {i.location.zone}
          </span>
          <span className="flex items-center gap-1.5">
            <IconClock width={14} height={14} />
            {shortDateTime(i.submittedAt)}
          </span>
        </p>
      </header>

      <div className={`grid grid-cols-1 gap-5 sm:gap-6 ${hazardReport ? "max-w-3xl" : "lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start"}`}>
        <div className="flex min-w-0 flex-col gap-5 sm:gap-6">
          {findings.length === 0 ? (
            <section className="wk-card flex flex-col items-center gap-2 px-6 py-12 text-center">
              <span className="wk-icon" style={{ color: "var(--status-good)", background: "color-mix(in srgb, var(--status-good) 13%, var(--surface))" }}>
                <IconCheck width={20} height={20} strokeWidth={2.4} />
              </span>
              <p className="font-semibold">{failed ? `${failed} item${failed === 1 ? "" : "s"} failed` : "Clean inspection"}</p>
              <p className="max-w-sm text-sm text-body">{failed ? "Handled directly as fixes, no hazard review needed." : "Every item passed. Nothing to follow up."}</p>
            </section>
          ) : (
            <>
              <h2 className="text-base font-semibold">
                {findings.length} hazard{findings.length === 1 ? "" : "s"} raised
              </h2>
              {findings.map((f) => (
                <FindingCard key={f.id} finding={f} inspection={i} canReview={canReview} now={now} />
              ))}
            </>
          )}
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
          {!hazardReport && (
            <section className="wk-card flex items-center gap-4 p-4 sm:p-5">
              <span className="disp text-[40px] leading-none tabular-nums" style={{ color: rateColor }}>
                {rate}%
              </span>
              <span className="flex flex-col text-sm">
                <span className="font-semibold">Pass rate</span>
                <span className="text-body">
                  {passed} of {scored.length} passed{failed ? ` · ${failed} failed` : ""}
                </span>
              </span>
            </section>
          )}

          {!hazardReport && i.responses.length > 0 && (
          <section className="wk-card p-4 sm:p-5">
            <h2 className="mb-1 text-base font-semibold">Checklist</h2>
            <ul className="flex flex-col divide-y divide-border">
              {i.responses.map((r) => {
                const item = template?.checklist.find((c) => c.id === r.itemId);
                const fail = r.value === "fail";
                return (
                  <li key={r.itemId} className="flex items-start gap-3 py-2.5">
                    <span
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                      style={{
                        background: fail
                          ? "color-mix(in srgb, var(--status-critical) 15%, var(--surface))"
                          : r.value === "pass"
                            ? "color-mix(in srgb, var(--status-good) 15%, var(--surface))"
                            : "var(--surface-muted)",
                        color: fail ? "var(--status-critical)" : r.value === "pass" ? "var(--status-good)" : "var(--muted-text)",
                      }}
                    >
                      {fail ? <IconX width={11} height={11} strokeWidth={2.6} /> : r.value === "pass" ? <IconCheck width={11} height={11} strokeWidth={2.6} /> : <span className="text-[10px] font-bold">–</span>}
                    </span>
                    <span className="min-w-0 text-sm">
                      <span className={fail ? "font-medium" : "text-body"}>{item?.label ?? "Item"}</span>
                      {r.value === "na" && <span className="text-muted"> · N/A</span>}
                      {r.note && <span className="mt-0.5 block text-[13px] text-body">&ldquo;{r.note}&rdquo;</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
          )}
        </aside>
      </div>
    </div>
  );
}

function FindingCard({ finding: f, inspection: i, canReview, now }: { finding: Finding; inspection: Inspection; canReview: boolean; now: number }) {
  const evidence = i.evidence.find((e) => e.id === f.evidenceId) ?? i.evidence[0];
  const action = f.correctiveActionId ? getCorrectiveAction(f.correctiveActionId) : undefined;
  const owner = action ? getUser(action.assignedToId) : undefined;
  const confirmed = f.reviewerDecision === "approved" || f.reviewerDecision === "overridden";

  return (
    <section className="wk-card overflow-hidden">
      {(evidence || f.scene) && (
        <div className="p-3 pb-0 sm:p-4 sm:pb-0">
          <EvidenceViewer finding={f} evidence={evidence} />
        </div>
      )}
      <div className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-2 text-[13px] text-body">
            <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: PRIORITY_DOT[f.riskLevel] }} />
            <span className="font-semibold text-foreground">{PRIORITY[f.riskLevel].label}</span>
            <span aria-hidden="true">·</span>
            {f.hazardCategory}
            {f.regulatoryReference && <span className="ml-auto font-mono text-[11px]">{f.regulatoryReference}</span>}
          </span>
          <h3 className="text-lg font-semibold leading-snug">{f.title}</h3>
          <p className="text-sm text-body">{f.aiExplanation}</p>
          {f.photoCheck && (
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[13px]">
              <span className="ai-chip">
                <IconSparkle width={12} height={12} /> Photo check · simulated
              </span>
              <span className="font-medium">{f.photoCheck.label}</span>
              <span className="text-body">{Math.round(f.photoCheck.confidence * 100)}%</span>
            </p>
          )}
        </div>

        {/* Where it has got to */}
        <div className="border-t border-border pt-3">
          {f.reviewerDecision === "pending" && canReview ? (
            <ReviewPanel finding={f} next={`/inspections/${i.id}`} />
          ) : f.reviewerDecision === "pending" ? (
            <p className="flex items-center gap-2 text-sm text-body">
              <IconClock width={15} height={15} className="tone-warning" />
              With safety for review{f.riskLevel === "critical" ? ". Critical: act now if needed." : "."}
            </p>
          ) : f.reviewerDecision === "rejected" ? (
            <p className="text-sm text-body">
              <span className="font-semibold text-foreground">Not taken forward.</span> {f.overrideReason}
            </p>
          ) : action ? (
            <Link href={`/corrective-actions/${action.id}`} className="group -mx-2 flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-surface-muted">
              {owner ? <Avatar person={owner} size={32} /> : <span className="h-8 w-8 shrink-0 rounded-full bg-surface-muted" />}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium group-hover:text-brand">{taskTitle(action)}</span>
                <span className="truncate text-[13px] text-body">{owner ? `${owner.firstName} ${owner.lastName}` : "Unassigned"}</span>
              </span>
              <FixState status={action.status} countdown={action.status === "open" ? countdown(action, now) : undefined} />
              <IconChevronRight width={16} height={16} className="shrink-0 text-muted" />
            </Link>
          ) : confirmed ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="min-w-0 flex-1 text-sm">
                <span className="font-semibold tone-critical">No one on it yet.</span> <span className="text-body">Pick who fixes it and how fast.</span>
              </p>
              <Link href={`/corrective-actions/new?findingId=${f.id}&from=inspection`} className="ds-btn ds-btn-primary min-h-10 px-4 text-sm">
                Assign fix
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function FixState({ status, countdown: left }: { status: string; countdown?: ReturnType<typeof countdown> }) {
  if (status === "open" && left) return <span className={`shrink-0 text-[13px] font-semibold ${TONE[left.tone]}`}>{left.text}</span>;
  if (status === "completed") return <span className="ds-tag ds-tag-info shrink-0">To sign off</span>;
  if (status === "verified") return <span className="ds-tag ds-tag-good shrink-0">Approved</span>;
  return <span className="ds-tag ds-tag-neutral shrink-0">Closed</span>;
}
