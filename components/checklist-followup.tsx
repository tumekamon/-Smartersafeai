import type { Inspection, User } from "@/lib/types";
import { acknowledgeInspectionAction } from "@/lib/actions/inspections";
import { outOfService } from "@/lib/equipment-status";
import { getUser } from "@/lib/db";
import { getCapabilities } from "@/lib/authz";
import { shortDateTime } from "@/lib/format";
import { IconAlertTriangle, IconCheck } from "@/components/ui/icons";

/** Under a finished checklist's header: "Do not use" for a failed machine, and the supervisor's review of failures. */
export function ChecklistFollowUp({ inspection: i, user }: { inspection: Inspection; user: User }) {
  const down = i.assetTag ? outOfService(user.companyId, i.projectId).get(i.assetTag) : undefined;
  const failed = i.responses.some((r) => r.value === "fail");
  const by = i.acknowledgedById ? getUser(i.acknowledgedById) : undefined;
  const canAck = failed && !by && i.inspectorId !== user.id && getCapabilities(user).canVerifyActions;
  if (!down && !by && !canAck) return null;

  return (
    <div className="flex flex-col gap-3">
      {down && (
        <div role="alert" className="flex items-center gap-3 rounded-2xl border border-status-critical/30 bg-status-critical/[0.07] p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-status-critical text-white">
            <IconAlertTriangle width={18} height={18} strokeWidth={2.2} />
          </span>
          <p className="min-w-0 text-[15px]">
            <span className="font-semibold tone-critical">Do not use {down.tag}.</span>{" "}
            <span className="text-body">{[...new Set(down.findings.map((f) => f.title))].join(", ")}. It stays out of service until a supervisor approves the fix.</span>
          </p>
        </div>
      )}
      {by ? (
        <p className="flex items-center gap-2 text-sm text-body">
          <IconCheck width={16} height={16} strokeWidth={2.4} className="text-status-good" />
          Reviewed by {by.firstName} {by.lastName}
          {i.acknowledgedAt ? `, ${shortDateTime(i.acknowledgedAt)}` : ""}
        </p>
      ) : (
        canAck && (
          <form action={acknowledgeInspectionAction} className="wk-card flex flex-wrap items-center gap-3 p-4 print:hidden">
            <input type="hidden" name="inspectionId" value={i.id} />
            <p className="min-w-0 flex-1 text-sm text-body">This checklist has failures. Confirm you have looked at them.</p>
            <button type="submit" className="ds-btn ds-btn-outline min-h-11 px-5 text-[15px]">
              Mark as reviewed
            </button>
          </form>
        )
      )}
    </div>
  );
}
