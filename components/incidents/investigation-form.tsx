"use client";

import { useActionState } from "react";
import { recordInvestigationAction, type InvestigationState } from "@/lib/actions/incidents";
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
}: {
  incidentId: string;
  people: Pick<User, "id" | "firstName" | "lastName" | "title">[];
  current?: IncidentInvestigation;
  defaultInvestigatorId: string;
}) {
  const [state, action, pending] = useActionState<InvestigationState, FormData>(recordInvestigationAction, undefined);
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
        <span className="mb-1.5 block font-bold text-foreground/80">Root cause</span>
        <textarea name="rootCause" required rows={3} maxLength={600} defaultValue={current?.rootCause} placeholder="Why it happened, not just what happened." className={`${field} py-3`} />
      </label>
      <label className="block text-sm">
        <span className="mb-1.5 block font-bold text-foreground/80">What will stop it happening again</span>
        <textarea name="preventiveActions" required rows={3} maxLength={600} defaultValue={current?.preventiveActions} placeholder="Changes to equipment, procedures, training or supervision." className={`${field} py-3`} />
      </label>
      {state?.error && <p role="alert" className="text-sm font-semibold tone-critical">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm font-semibold tone-good">Investigation saved.</p>}
      <button type="submit" disabled={pending} className="ds-btn ds-btn-primary min-h-12 w-full text-[15px] sm:w-auto sm:px-6">
        {pending ? "Saving…" : current ? "Update investigation" : "Save investigation"}
      </button>
    </form>
  );
}
