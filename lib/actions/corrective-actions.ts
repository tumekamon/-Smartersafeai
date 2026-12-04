import { clientAction, redirect, revalidatePath } from "@/lib/client-actions";
import { getCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import {
  createCorrectiveAction as dbCreateCorrectiveAction,
  getCorrectiveAction,
  getFinding,
  getProject,
  getUser,
  sendBackCorrectiveAction,
  updateCorrectiveActionStatus,
} from "@/lib/db";
import { accessibleProject, worksOnSite } from "@/lib/scope";
import { visibleTask } from "@/lib/task-access";
import type { CorrectiveAction, CorrectiveActionStatus, HazardCategory, RiskLevel } from "@/lib/types";
import { isOwnFix } from "@/lib/tasks";
import { windowById } from "@/lib/fix-window";

export type TaskFormState = { error?: string } | undefined;

async function createCorrectiveActionActionImpl(formData: FormData) {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canCreateCorrectiveActions) {
    throw new Error("Your role cannot create corrective actions.");
  }

  const projectId = String(formData.get("projectId") ?? "");
  const findingId = String(formData.get("findingId") ?? "") || undefined;
  const description = String(formData.get("description") ?? "").trim();
  const assignedToId = String(formData.get("assignedToId") ?? "");
  // A fix window (2h/5h/24h/7d, design S04) sets an exact due time; a plain date still works.
  const window = windowById(String(formData.get("window") ?? ""));
  const dueAt = window ? new Date(Date.now() + window.ms).toISOString() : undefined;
  const dueDate = dueAt ? dueAt.slice(0, 10) : String(formData.get("dueDate") ?? "");

  if (!projectId || !description || !assignedToId || !dueDate) {
    throw new Error("Missing required corrective action fields.");
  }

  const project = accessibleProject(user, projectId);
  if (!project) throw new Error("Project not found.");
  // A fix can only go to someone who works on that site.
  const assignee = getUser(assignedToId);
  if (!assignee || !worksOnSite(assignee, project)) throw new Error("Assign the fix to someone on this site's crew.");

  const finding = findingId ? getFinding(findingId) : undefined;
  if (finding && finding.projectId !== projectId) throw new Error("Finding does not match project.");
  if (finding?.correctiveActionId) throw new Error("This hazard already has a fix assigned.");

  dbCreateCorrectiveAction({
    projectId,
    source: finding ? "finding" : "manual",
    findingId: finding?.id,
    category: (finding?.hazardCategory ?? "Housekeeping") as HazardCategory,
    priority: (finding?.riskLevel ?? "medium") as RiskLevel,
    location: finding?.location,
    description,
    assignedToId,
    assignedById: user.id,
    dueDate,
    dueAt,
  });

  if (finding) revalidatePath(`/inspections/${finding.inspectionId}`);
  revalidatePath("/assign");
  revalidatePath("/corrective-actions");
  revalidatePath("/review");
  revalidatePath("/dashboard");
  revalidatePath(`/projects/${projectId}`);
  // Back to where the assigning started (an inspection, To assign), only ever inside the app.
  const next = String(formData.get("next") ?? "");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/corrective-actions");
}

function revalidateTask(a: CorrectiveAction) {
  revalidatePath("/corrective-actions");
  revalidatePath(`/corrective-actions/${a.id}`);
  revalidatePath("/dashboard");
  revalidatePath(`/projects/${a.projectId}`);
}

/** For the checker (L3+): the fix isn't good enough. Back to the assignee with a reason. */
async function sendBackTaskActionImpl(_state: TaskFormState, formData: FormData): Promise<TaskFormState> {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canVerifyActions) return { error: "You can't check fixes." };
  const action = visibleTask(user, String(formData.get("correctiveActionId") ?? ""));
  if (!action) return { error: "Task not found." };
  if (action.status !== "completed") return { error: "Only a fix waiting for a check can be sent back." };
  const note = String(formData.get("note") ?? "").trim().slice(0, 300);
  if (!note) return { error: "Say what still needs doing." };

  sendBackCorrectiveAction(action.id, { byId: user.id, note });
  revalidateTask(action);
  return {};
}

/** Verify and close. Marking done goes through completeTask (lib/task-complete.ts), which needs proof. */
async function updateCorrectiveActionStatusActionImpl(formData: FormData) {
  const user = await getCurrentUser();
  const capabilities = getCapabilities(user);

  const id = String(formData.get("correctiveActionId") ?? "");
  const status = String(formData.get("status") ?? "") as CorrectiveActionStatus;

  const action = getCorrectiveAction(id);
  if (!action) return;
  const actionProject = getProject(action.projectId);
  if (!actionProject || actionProject.companyId !== user.companyId) return;
  if (!accessibleProject(user, action.projectId)) return;

  if (status === "verified" && isOwnFix(action, user.id)) throw new Error("Someone else has to approve a fix you did.");

  const allowed =
    (status === "verified" && capabilities.canVerifyActions && action.status === "completed") ||
    (status === "closed" && capabilities.canCloseActions && action.status === "verified");

  if (!allowed) {
    throw new Error("Your role cannot move this corrective action to that status.");
  }

  updateCorrectiveActionStatus(id, status);
  revalidateTask(action);
}

export const createCorrectiveActionAction = clientAction(createCorrectiveActionActionImpl);
export const sendBackTaskAction = clientAction(sendBackTaskActionImpl);
export const updateCorrectiveActionStatusAction = clientAction(updateCorrectiveActionStatusActionImpl);
