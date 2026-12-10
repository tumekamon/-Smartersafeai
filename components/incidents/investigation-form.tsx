"use client";

import { useActionState, useState } from "react";
import { FIX_WINDOWS } from "@/lib/fix-window";
import { recordInvestigationAction, type InvestigationState } from "@/lib/actions/incidents";
import { INVESTIGATION_FACTORS } from "@/lib/incident-types";
import { localDateTimeParts } from "@/lib/format";
import type { IncidentInvestigation, User } from "@/lib/types";

const field = "w-full min-h-12 rounded-xl border border-border bg-surface px-3 py-2.5 text-[15px] outline-none focus:border-sidebar-accent";

/**
 * The investigation of an incident (Nov 30 review: "incident investigation, what time,
 * what day?"): when it was investigated, by whom, the root cause, and what will stop
 * it happening again. Editable until the incident is closed.
 */
export function InvestigationForm({
  incidentId,
  people,
  current,
  defaultInvestigatorId,
  fix,
}: {
  incidentId: string;
  people: Pick<User, "id" | "firstName" | "lastName" | "title">[];
  current?: IncidentInvestigation;
  defaultInvestigatorId: string;
  /** Offered when the prevention isn't a fix yet: who can do it (the site's crew) and its categories. */
  fix?: { crew: Pick<User, "id" | "firstName" | "lastName" | "title">[]; categories: string[] };
}) {
  const [state, action, pending] = useActionState<InvestigationState, FormData>(recordInvestigationAction, undefined);
  const [assign, setAssign] = useState(false);
  const when = localDateTimeParts(current ? new Date(current.investigatedAt) : new Date());
  const today = localDateTimeParts().date;

  return (
    <form action={action} className="space-y-4 print:hidden">
      <input type="hidden" name="incidentId" value={incidentId} />
      <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <legend className="mb-1.5 text-sm font-bold text-foreground/80">When was it investigated?</legend>
        <label className="block text-sm">
          <span className="mb-1.5 block text-foreground/60">Date</span>
          <input type="date" name="investigatedDate" required defaultValue={when.date} max={today} className={field} />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block text-foreground/60">Time</span>
          <input type="time" name="investigatedTime" required defaultValue={when.time} className={field} />
        </label>
      </fieldset>
      <label className="block text-sm">
        <span className="mb-1.5 block font-bold text-foreground/80">Investigated by</span>
        <select name="investigatorId" required defaultValue={current?.investigatorId ?? defaultInvestigatorId} className={field}>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.firstName} {p.lastName} · {p.title}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1.5 block font-bold text-foreground/80">People interviewed (optional)</span>
        <input name="interviewed" maxLength={300} defaultValue={current?.interviewed} className={field} />
      </label>
      <label className="block text-sm">
        <span className="mb-1.5 block font-bold text-foreground/80">What happened, step by step (optional)</span>
        <textarea name="sequence" rows={3} maxLength={1200} defaultValue={current?.sequence} placeholder="Before, during and after, in order." className={`${field} py-3`} />
      </label>
      <fieldset>
        <legend className="mb-2 text-sm font-bold text-foreground/80">What contributed?</legend>
        <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-3">
          {INVESTIGATION_FACTORS.map((f) => (
            <label key={f} className="flex min-h-10 items-center gap-2.5 text-sm">
              <input type="checkbox" name="factor" value={f} defaultChecked={current?.contributingFactors?.includes(f)} className="h-5 w-5 shrink-0" />
              {f}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-sm">
        <span className="mb-1.5 block font-bold text-foreground/80">Root cause</span>
        <textarea name="rootCause" required rows={3} maxLength={600} defaultValue={current?.rootCause} placeholder="Why it happened, not just what happened." className={`${field} py-3`} />
      </label>
      <label className="block text-sm">
        <span className="mb-1.5 block font-bold text-foreground/80">What will stop it happening again</span>
        <textarea name="preventiveActions" required rows={3} maxLength={600} defaultValue={current?.preventiveActions} placeholder="Changes to equipment, procedures, training or supervision." className={`${field} py-3`} />
      </label>
      {fix && (
        <fieldset className="space-y-3 rounded-xl border border-border p-4">
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="assignFix" checked={assign} onChange={(e) => setAssign(e.target.checked)} className="mt-0.5 h-5 w-5" />
            <span>
              <span className="block font-bold text-foreground/80">Assign the prevention as a fix</span>
              <span className="block text-body">It becomes a task with an owner and a due time, approved like any other fix.</span>
            </span>
          </label>
          {assign && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block text-sm sm:col-span-3">
                <span className="mb-1.5 block font-bold text-foreground/80">Who does it</span>
                <select name="fixAssigneeId" required className={field} defaultValue="">
                  <option value="" disabled>Pick someone on this site…</option>
                  {fix.crew.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.firstName} {p.lastName} · {p.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-bold text-foreground/80">Fix within</span>
                <select name="fixWindow" required defaultValue="7d" className={field}>
                  {FIX_WINDOWS.map((w) => (
                    <option key={w.id} value={w.id}>{w.label}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm sm:col-span-2">
                <span className="mb-1.5 block font-bold text-foreground/80">Category</span>
                <select name="fixCategory" required defaultValue={fix.categories[0]} className={field}>
                  {fix.categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </fieldset>
      )}
      {state?.error && <p role="alert" className="text-sm font-semibold tone-critical">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm font-semibold tone-good">Investigation saved.</p>}
      <button type="submit" disabled={pending} className="ds-btn ds-btn-primary min-h-12 w-full text-[15px] sm:w-auto sm:px-6">
        {pending ? "Saving…" : current ? "Update investigation" : "Save investigation"}
      </button>
    </form>
  );
}
