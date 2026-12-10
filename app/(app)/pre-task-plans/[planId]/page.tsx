"use client";

import { use } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { useCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import { getCompany, getProject, getUser, listUsers } from "@/lib/db";
import { worksOnSite } from "@/lib/scope";
import { allSigned, planStatus, plansFor, signedCount } from "@/lib/ptp";
import { reviewPlanAction, submitPlanAction } from "@/lib/actions/forms";
import { shortDate, shortDateTime } from "@/lib/format";
import { nowMs } from "@/lib/time";
import { Answers } from "@/components/forms/answers";
import { SignSheet } from "@/components/forms/sign-sheet";
import { FIELD } from "@/components/forms/use-form-action";
import { PrintButton } from "@/components/print-button";
import { IconCheck } from "@/components/ui/icons";

/** One pre-task plan: what's planned, the signatures, and safety's review. Prints as a form. */
export default function PlanPage({ params }: { params: Promise<{ planId: string }> }) {
  const user = useCurrentUser();
  const { planId } = use(params);
  const plan = plansFor(user).find((p) => p.id === planId);
  const site = plan && getProject(plan.projectId);
  if (!plan || !site) notFound();

  const caps = getCapabilities(user);
  const lead = getUser(plan.createdById);
  const reviewer = plan.reviewedById ? getUser(plan.reviewedById) : undefined;
  const everyone = allSigned(plan.signoffs);
  const left = plan.signoffs.length - signedCount(plan.signoffs);
  const st = planStatus(plan);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/pre-task-plans" className="ds-back">Pre-task plans</Link>
        <PrintButton />
      </div>
      <p className="hidden text-sm print:block">
        {getCompany(user.companyId)?.name} · Pre-task plan · printed {shortDateTime(nowMs())} by {user.firstName} {user.lastName}
      </p>
      <header className="flex flex-col gap-2">
        <span className={`badge self-start ${st.tone}`}>{st.label}</span>
        <h1 className="disp text-[28px] leading-tight sm:text-[32px]">{plan.task}</h1>
        <p className="text-sm text-body">
          {shortDate(plan.day)} · {site.shortName} · {plan.location.level} {plan.location.zone} · led by {lead?.firstName} {lead?.lastName}
        </p>
      </header>

      <section className="card p-5" aria-label="Steps, hazards and controls">
        <h2 className="text-lg font-bold">Steps, hazards and controls</h2>
        <ol className="divide-y divide-border">
          {plan.steps.map((s, n) => (
            <li key={n} className="grid gap-x-5 gap-y-1 py-3 text-sm sm:grid-cols-3">
              <span><span className="eyebrow block">Step {n + 1}</span><span className="font-semibold">{s.step}</span></span>
              <span><span className="eyebrow block">Hazard</span>{s.hazard}</span>
              <span><span className="eyebrow block">Control</span>{s.control}</span>
            </li>
          ))}
        </ol>
        {plan.note && <p className="border-t border-border pt-3 text-sm"><strong>Note:</strong> {plan.note}</p>}
      </section>

      <section className="card p-5" aria-label="Checklist">
        <h2 className="text-lg font-bold">Checklist</h2>
        <Answers answers={plan.answers} />
      </section>

      <SignSheet
        kind="ptp"
        id={plan.id}
        title="Crew sign-on"
        statement="I have been through this plan. I understand the hazards and controls, and I will stop work if it becomes unsafe."
        signoffs={plan.signoffs}
        user={user}
        canCollect={plan.createdById === user.id || caps.canVerifyActions}
        locked={plan.status === "reviewed"}
        crew={listUsers(user.companyId).filter((u) => site.crewIds.includes(u.id) && worksOnSite(u, site))}
      />

      {plan.status === "signing" && caps.canVerifyActions && (
        <form action={submitPlanAction} className="print:hidden">
          <input type="hidden" name="planId" value={plan.id} />
          <button type="submit" disabled={!everyone} className="ds-btn ds-btn-primary min-h-14 w-full text-base">
            {everyone ? "Submit to safety" : `${left} still to sign before you can submit`}
          </button>
        </form>
      )}

      {plan.status !== "signing" && plan.submittedAt && (
        <section className="card space-y-3 p-5" aria-label="Safety review">
          <h2 className="text-lg font-bold">Safety review</h2>
          <p className="text-sm text-body">Submitted {shortDateTime(plan.submittedAt)}.</p>
          {plan.status === "reviewed" ? (
            <p className="flex items-center gap-2 text-sm">
              <IconCheck width={16} height={16} className="tone-good shrink-0" />
              <span>
                Reviewed by {reviewer?.firstName} {reviewer?.lastName} · {shortDateTime(plan.reviewedAt!)}
                {plan.reviewNote && <span className="block">&ldquo;{plan.reviewNote}&rdquo;</span>}
              </span>
            </p>
          ) : caps.canReviewFindings && plan.createdById !== user.id ? (
            <form action={reviewPlanAction} className="space-y-3 print:hidden">
              <input type="hidden" name="planId" value={plan.id} />
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Comment for the crew (optional)</span>
                <textarea name="note" rows={2} maxLength={400} className={FIELD} />
              </label>
              <button type="submit" disabled={!everyone} className="ds-btn ds-btn-primary min-h-12 px-6 text-[15px]">Mark reviewed</button>
            </form>
          ) : (
            <p className="text-sm text-body">Waiting for a safety manager to review it.</p>
          )}
        </section>
      )}
    </div>
  );
}
