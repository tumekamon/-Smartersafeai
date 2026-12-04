import { clientAction, redirect, revalidatePath } from "@/lib/client-actions";
import { getCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import { createCorrectiveAction, getFinding, getProject, reviewFinding as dbReviewFinding } from "@/lib/db";
import type { ReviewerDecision, RiskLevel } from "@/lib/types";

const RISK_LEVELS: RiskLevel[] = ["low", "medium", "high", "critical"];

async function reviewFindingActionImpl(formData: FormData) {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canReviewFindings) {
    throw new Error("Only safety professionals can review AI findings.");
  }

  const findingId = String(formData.get("findingId") ?? "");
  const decision = String(formData.get("decision") ?? "") as ReviewerDecision;
  const overrideReason = String(formData.get("overrideReason") ?? "").trim();
  const riskRaw = String(formData.get("riskLevel") ?? "") as RiskLevel;

  const finding = getFinding(findingId);
  if (!finding) return;
  const findingProject = getProject(finding.projectId);
  if (!findingProject || findingProject.companyId !== user.companyId) return;

  // Changing severity or rejecting needs a reason; the reporter sees it in My reports.
  if ((decision === "overridden" || decision === "rejected") && !overrideReason) {
    throw new Error("A reason is required.");
  }

  const reviewed = dbReviewFinding(findingId, {
    decision,
    reviewerId: user.id,
    overrideReason: overrideReason || undefined,
    riskLevel: decision === "overridden" && RISK_LEVELS.includes(riskRaw) ? riskRaw : undefined,
  });

  const assignedToId = String(formData.get("assignedToId") ?? "");
  const dueDate = String(formData.get("dueDate") ?? "");
  const description = String(formData.get("description") ?? "").trim();
  if (
    reviewed &&
    (decision === "approved" || decision === "overridden") &&
    assignedToId &&
    dueDate &&
    description &&
    !reviewed.correctiveActionId &&
    getCapabilities(user).canCreateCorrectiveActions
  ) {
    createCorrectiveAction({
      projectId: reviewed.projectId,
      source: "finding",
      findingId: reviewed.id,
      category: reviewed.hazardCategory,
      priority: reviewed.riskLevel,
      location: reviewed.location,
      description,
      assignedToId,
      assignedById: user.id,
      dueDate,
    });
  }

  revalidatePath(`/inspections/${finding.inspectionId}`);
  revalidatePath("/review");
  revalidatePath("/dashboard");
  revalidatePath("/corrective-actions");

  const next = String(formData.get("next") ?? "");
  if (next.startsWith("/") && !next.startsWith("//")) redirect(next);
}

export const reviewFindingAction = clientAction(reviewFindingActionImpl);
