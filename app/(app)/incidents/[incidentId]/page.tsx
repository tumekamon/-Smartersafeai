"use client";

import { use } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { useCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import { getCompany, getCorrectiveAction, getUser, getIncident, listUsers } from "@/lib/db";
import { accessibleProject, peopleFor, worksOnSite } from "@/lib/scope";
import { dueLabel } from "@/lib/tasks";
import { updateIncidentStatusAction } from "@/lib/actions/incidents";
import { shortDateTime } from "@/lib/format";
import { nowMs } from "@/lib/time";
import { IncidentStatusBadge, IncidentTypeBadge } from "@/components/ui/badges";
import { InvestigationForm } from "@/components/incidents/investigation-form";
import { IncidentDocuments } from "@/components/incidents/incident-documents";
import { PrintButton } from "@/components/print-button";
import { Avatar } from "@/components/ui/avatar";
import { IconArrowRight, IconMapPin } from "@/components/ui/icons";

/**
 * One incident in full: what happened and when, who was involved, the immediate action,
 * the company's own questions, and the investigation. Prints as a clean report
 * (Print / Save PDF), as asked in the Nov 30 review.
 */
export default function IncidentPage({ params }: { params: Promise<{ incidentId: string }> }) {
  const user = useCurrentUser();
  const caps = getCapabilities(user);
  const { incidentId } = use(params);
  const incident = getIncident(incidentId);
  const project = incident ? accessibleProject(user, incident.projectId) : undefined;
  if (!incident || !project) notFound();

  const company = getCompany(user.companyId);
  const reporter = getUser(incident.reportedById);
  const involved = incident.involvedUserIds.map(getUser).filter((u) => !!u);
  const fields = (company?.incidentFields ?? []).filter((f) => incident.customAnswers?.[f.id]);
  const inv = incident.investigation;
  const investigator = inv ? getUser(inv.investigatorId) : undefined;
  const recorder = inv ? getUser(inv.recordedById) : undefined;
  const canInvestigate = caps.canReviewFindings && !caps.isReadOnly;
  const fixTask = incident.correctiveActionId ? getCorrectiveAction(incident.correctiveActionId) : undefined;
  const fixOwner = fixTask ? getUser(fixTask.assignedToId) : undefined;
  const FIX_STATUS = { open: "Not done yet", completed: "Done, waiting for sign-off", verified: "Approved", closed: "Closed" } as const;
  const editable = canInvestigate && incident.status !== "closed";

  const row = "flex flex-col gap-0.5 border-b border-border py-3 sm:flex-row sm:gap-4";
  const key = "w-44 shrink-0 text-sm text-foreground/55";

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/incidents" className="ds-back">Incidents</Link>
        <PrintButton />
      </div>

      {/* Only on paper: whose report this is and when it was printed. */}
      <p className="hidden text-sm print:block">
        {company?.name} · Incident report · printed {shortDateTime(nowMs())} by {user.firstName} {user.lastName}
      </p>

      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <IncidentTypeBadge type={incident.type} />
          {incident.oshaRecordable && <span className="badge badge-critical">OSHA recordable</span>}
          <IncidentStatusBadge status={incident.status} />
          <span className="badge badge-neutral">{incident.reportKind === "full" ? "Full report" : "Quick report"}</span>
        </div>
        <h1 className="disp text-[28px] leading-tight sm:text-[32px]">{incident.description}</h1>
        <p className="flex items-center gap-1.5 text-sm text-body">
          <IconMapPin width={14} height={14} />
          {project.shortName} · {incident.location.level} {incident.location.zone}
        </p>
      </header>

      <section className="card p-5" aria-label="Details">
        <dl>
          <div className={row}>
            <dt className={key}>Happened</dt>
            <dd className="font-semibold">{shortDateTime(incident.occurredAt ?? incident.reportedAt)}</dd>
          </div>
          <div className={row}>
            <dt className={key}>Reported</dt>
            <dd className="flex items-center gap-2">
              {reporter && <Avatar person={reporter} size={22} />}
              {reporter ? `${reporter.firstName} ${reporter.lastName}` : "Unknown"} · {shortDateTime(incident.reportedAt)}
            </dd>
          </div>
          <div className={row}>
            <dt className={key}>People involved</dt>
            <dd>{involved.length ? involved.map((u) => `${u.firstName} ${u.lastName}`).join(", ") : "None named"}</dd>
          </div>
          <div className={row}>
            <dt className={key}>Lost time</dt>
            <dd>{incident.lostTimeDays > 0 ? `${incident.lostTimeDays} day${incident.lostTimeDays === 1 ? "" : "s"}` : "None"}</dd>
          </div>
          {incident.immediateAction && (
            <div className={row}>
              <dt className={key}>Immediate action</dt>
              <dd>{incident.immediateAction}</dd>
            </div>
          )}
          {incident.obNumber && (
            <div className={row}>
              <dt className={key}>OB number</dt>
              <dd>{incident.obNumber}</dd>
            </div>
          )}
          {incident.witnesses?.map((w, n) => (
            <div key={n} className={row}>
              <dt className={key}>Witness</dt>
              <dd>
                <span className="font-semibold">{w.name}</span>
                {w.contact && <span className="text-body"> · {w.contact}</span>}
                {w.statement && <span className="block text-sm">&ldquo;{w.statement}&rdquo;</span>}
              </dd>
            </div>
          ))}
          {fields.map((f) => (
            <div key={f.id} className={row}>
              <dt className={key}>{f.label}</dt>
              <dd>{incident.customAnswers?.[f.id]}</dd>
            </div>
          ))}
          {incident.closedAt && (
            <div className={`${row} border-b-0`}>
              <dt className={key}>Closed</dt>
              <dd>{shortDateTime(incident.closedAt)}</dd>
            </div>
          )}
        </dl>
      </section>

      <IncidentDocuments
        incident={incident}
        canAdd={!caps.isReadOnly && incident.status !== "closed" && (incident.reportedById === user.id || caps.canVerifyActions)}
      />

      <section className="card space-y-4 p-5" aria-label="Investigation">
        <h2 className="text-lg font-bold">Investigation</h2>
        {inv && (
          <dl>
            <div className={row}>
              <dt className={key}>Investigated</dt>
              <dd className="font-semibold">{shortDateTime(inv.investigatedAt)}</dd>
            </div>
            <div className={row}>
              <dt className={key}>By</dt>
              <dd>{investigator ? `${investigator.firstName} ${investigator.lastName} · ${investigator.title}` : "Unknown"}</dd>
            </div>
            {inv.interviewed && (
              <div className={row}>
                <dt className={key}>Interviewed</dt>
                <dd>{inv.interviewed}</dd>
              </div>
            )}
            {inv.sequence && (
              <div className={row}>
                <dt className={key}>What happened</dt>
                <dd className="whitespace-pre-line">{inv.sequence}</dd>
              </div>
            )}
            {!!inv.contributingFactors?.length && (
              <div className={row}>
                <dt className={key}>What contributed</dt>
                <dd>{inv.contributingFactors.join(", ")}</dd>
              </div>
            )}
            <div className={row}>
              <dt className={key}>Root cause</dt>
              <dd>{inv.rootCause}</dd>
            </div>
            <div className={row}>
              <dt className={key}>Prevents it again</dt>
              <dd>{inv.preventiveActions}</dd>
            </div>
            {fixTask && (
              <div className={row}>
                <dt className={key}>Fix</dt>
                <dd>
                  <Link href={`/corrective-actions/${fixTask.id}`} className="font-semibold text-brand hover:underline print:no-underline">
                    {FIX_STATUS[fixTask.status]}
                  </Link>
                  <span className="text-body">
                    {" "}· {fixOwner ? `${fixOwner.firstName} ${fixOwner.lastName}` : "Unassigned"}
                    {fixTask.status === "open" ? ` · ${dueLabel(fixTask, nowMs()).text}` : ""}
                  </span>
                </dd>
              </div>
            )}
            <div className={`${row} border-b-0`}>
              <dt className={key}>Recorded</dt>
              <dd className="text-sm text-body">{recorder ? `${recorder.firstName} ${recorder.lastName}` : "Unknown"} · {shortDateTime(inv.recordedAt)}</dd>
            </div>
          </dl>
        )}
        {!inv && !editable && <p className="text-sm text-body">Not investigated yet.</p>}
        {editable && (
          <InvestigationForm
            key={inv?.recordedAt ?? "new"}
            incidentId={incident.id}
            people={peopleFor(user)}
            current={inv}
            defaultInvestigatorId={user.id}
            fix={
              fixTask
                ? undefined
                : {
                    crew: listUsers(user.companyId).filter((u) => worksOnSite(u, project)),
                    categories: company?.hazardCategories ?? [],
                  }
            }
          />
        )}
      </section>

      {canInvestigate && incident.status !== "closed" && (
        <section className="flex flex-col gap-2 print:hidden">
          {incident.status === "open" ? (
            <form action={updateIncidentStatusAction}>
              <input type="hidden" name="incidentId" value={incident.id} />
              <input type="hidden" name="status" value="investigating" />
              <button type="submit" className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-surface-muted text-sm font-bold hover:bg-sidebar-accent hover:text-white">
                Start investigating <IconArrowRight width={16} height={16} />
              </button>
            </form>
          ) : inv ? (
            <form action={updateIncidentStatusAction}>
              <input type="hidden" name="incidentId" value={incident.id} />
              <input type="hidden" name="status" value="closed" />
              <button type="submit" className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-foreground text-sm font-bold text-background">
                Close out <IconArrowRight width={16} height={16} />
              </button>
            </form>
          ) : (
            <p className="rounded-xl bg-surface-muted p-3 text-center text-sm text-body">Save the investigation above to close this incident.</p>
          )}
        </section>
      )}
    </div>
  );
}
