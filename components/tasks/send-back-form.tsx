"use client";

import { useActionState, useState } from "react";
import { sendBackTaskAction } from "@/lib/actions/corrective-actions";

/** For the checker: return the fix to the assignee with what's still missing. */
export function SendBackForm({ taskId, worker }: { taskId: string; /** First name, for the wording. */ worker?: string }) {
  const [state, action, pending] = useActionState(sendBackTaskAction, undefined);
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="ds-btn min-h-12 w-full border-[1.5px] border-status-critical/35 text-[15px] tone-critical hover:bg-status-critical/[0.06]"
      >
        Send back{worker ? ` to ${worker}` : ""}
      </button>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-2.5">
      <label htmlFor={`sendback-${taskId}`} className="text-[13px] font-medium">
        What still needs doing? {worker ?? "They"} will see this and fix it again.
      </label>
      <input type="hidden" name="correctiveActionId" value={taskId} />
      <textarea
        id={`sendback-${taskId}`}
        name="note"
        rows={3}
        required
        maxLength={300}
        autoFocus
        placeholder="e.g. The photo doesn't show the whole area. Retake it in daylight."
        className="ds-field min-h-24 resize-y py-2.5"
      />
      {state?.error && <p className="text-sm font-medium text-status-critical">{state.error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => setOpen(false)} className="ds-btn ds-btn-outline min-h-11 flex-1 text-[15px]">
          Cancel
        </button>
        <button type="submit" disabled={pending} className="ds-btn min-h-11 flex-1 bg-status-critical text-[15px] text-white disabled:opacity-60">
          {pending ? "Sending…" : "Send back"}
        </button>
      </div>
    </form>
  );
}
