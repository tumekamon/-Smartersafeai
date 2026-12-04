import { clientAction, redirect, revalidatePath } from "@/lib/client-actions";
import { getCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import { addIncidentField, createCorrectiveAction, createIncident, getCompany, getIncident, getProject, getUser, moveIncidentField, recordIncidentInvestigation, removeIncidentField, updateIncidentStatus } from "@/lib/db";
import { accessibleProject, peopleFor, worksOnSite } from "@/lib/scope";
import { parseLocalDateTime } from "@/lib/format";
import { INCIDENT_TYPES, INCIDENT_TYPE_LABEL } from "@/lib/incident-types";
import { windowById } from "@/lib/fix-window";
import type { HazardCategory, IncidentStatus, IncidentType } from "@/lib/types";

const TYPES = INCIDENT_TYPES;

async function reportIncidentActionImpl(formData: FormData) {
  const user = await getCurrentUser();
  if (getCapabilities(user).isReadOnly) {
    throw new Error("Your role cannot report incidents.");
  }

  const projectId = String(formData.get("projectId") ?? "");
  // Only a site this person works on; anything else reads as "not found".
  const project = accessibleProject(user, projectId);
  if (!project) throw new Error("Project not found.");

  const type = String(formData.get("type") ?? "") as IncidentType;
  if (!TYPES.includes(type)) throw new Error("Not a valid incident type.");

  const description = String(formData.get("description") ?? "").trim();
  const immediateAction = String(formData.get("immediateAction") ?? "").trim();
  const level = String(formData.get("level") ?? "").trim();
  const zone = String(formData.get("zone") ?? "").trim();
  const oshaRecordable = formData.get("oshaRecordable") === "on";
  const lostTimeDays = Math.max(0, Number(formData.get("lostTimeDays") ?? 0) || 0);
  // Only people on this site can be named; drop anything else.
  const involvedUserIds = formData
    .getAll("involvedUserIds")
    .map(String)
    .filter((id) => {
      const person = getUser(id);
      return !!person && worksOnSite(person, project);
    });

  if (!description) throw new Error("Describe what happened.");

  // When it happened: required, not in the future, not more than a year back.
  const occurredAt = parseLocalDateTime(formData.get("occurredDate"), formData.get("occurredTime"));
  if (!occurredAt) throw new Error("Give the date and time it happened.");
  if (occurredAt.getTime() > Date.now() + 5 * 60_000) throw new Error("The date and time it happened can't be in the future.");
  if (occurredAt.getTime() < Date.now() - 366 * 86_400_000) throw new Error("That date is more than a year ago. Check the date it happened.");

  const customAnswers: Record<string, string> = {};
  for (const field of getCompany(user.companyId)?.incidentFields ?? []) {
    const value = String(formData.get(`field_${field.id}`) ?? "").trim();
    if (field.required && !value) throw new Error(`Answer: ${field.label}`);
    if (value && field.kind === "choice" && !field.options?.includes(value)) throw new Error(`Pick an option for: ${field.label}`);
    if (value && field.kind === "yesno" && value !== "Yes" && value !== "No") throw new Error(`Answer yes or no: ${field.label}`);
    if (value) customAnswers[field.id] = value.slice(0, 300);
  }

  createIncident({
    projectId,
    type,
    description,
    location: { level: level || "Site", zone: zone || "General" },
    involvedUserIds,
    immediateAction,
    oshaRecordable,
    lostTimeDays,
    reportedById: user.id,
    occurredAt: occurredAt.toISOString(),
    customAnswers,
  });

  revalidatePath("/incidents");
  redirect("/incidents");
}

async function updateIncidentStatusActionImpl(formData: FormData) {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canReviewFindings) {
    throw new Error("Only a safety professional can change an incident's status.");
  }

  const incidentId = String(formData.get("incidentId") ?? "");
  const incident = getIncident(incidentId);
  if (!incident) throw new Error("Incident not found.");
  const project = getProject(incident.projectId);
  if (!project || project.companyId !== user.companyId) throw new Error("Incident not found.");

  const status = String(formData.get("status") ?? "") as IncidentStatus;
  if (status === "closed" && !incident.investigation) throw new Error("Record the investigation before closing this incident.");
  updateIncidentStatus(incidentId, status);
  revalidatePath("/incidents");
}

async function requireIncidentFormAccess() {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canManageSettings) throw new Error("Only an administrator can change the incident form.");
  return user;
}

async function addIncidentFieldActionImpl(formData: FormData) {
  const user = await requireIncidentFormAccess();
  const label = String(formData.get("label") ?? "").trim().slice(0, 120);
  const kind = String(formData.get("kind") ?? "");
  if (!label) throw new Error("Give the question a name.");
  if (kind !== "text" && kind !== "choice" && kind !== "yesno") throw new Error("Not a valid answer type.");
  const options = String(formData.get("options") ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean)
    .slice(0, 12);
  if (kind === "choice" && options.length < 2) throw new Error("A pick-one question needs at least two options, separated by commas.");

  addIncidentField(user.companyId, { label, kind, options: kind === "choice" ? options : undefined, required: formData.get("required") === "on" });
  revalidatePath("/settings/incident-form");
}

async function removeIncidentFieldActionImpl(formData: FormData) {
  const user = await requireIncidentFormAccess();
  removeIncidentField(user.companyId, String(formData.get("fieldId") ?? ""));
  revalidatePath("/settings/incident-form");
}

async function moveIncidentFieldActionImpl(formData: FormData) {
  const user = await requireIncidentFormAccess();
  moveIncidentField(user.companyId, String(formData.get("fieldId") ?? ""), formData.get("dir") === "up" ? -1 : 1);
  revalidatePath("/settings/incident-form");
}

/** "at L3 East", or "on site" when the reporter didn't give a level and zone. */
const where = (l: { level: string; zone: string }) => (l.level === "Site" && l.zone === "General" ? "on site" : `at ${l.level} ${l.zone}`);

export type InvestigationState = { error?: string; ok?: boolean } | undefined;

/** A safety professional records the investigation: when, who, root cause, what prevents it again. */
async function recordInvestigationActionImpl(_state: InvestigationState, formData: FormData): Promise<InvestigationState> {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canReviewFindings) return { error: "Only a safety professional can record an investigation." };
  const incident = getIncident(String(formData.get("incidentId") ?? ""));
  if (!incident || !accessibleProject(user, incident.projectId)) return { error: "Incident not found." };

  const investigatedAt = parseLocalDateTime(formData.get("investigatedDate"), formData.get("investigatedTime"));
  if (!investigatedAt) return { error: "Give the date and time of the investigation." };
  if (investigatedAt.getTime() > Date.now() + 5 * 60_000) return { error: "The investigation date can't be in the future." };
  const happened = new Date(incident.occurredAt ?? incident.reportedAt).getTime();
  if (investigatedAt.getTime() < happened) return { error: "The investigation can't be before the incident happened." };

  const investigatorId = String(formData.get("investigatorId") ?? "");
  if (!peopleFor(user).some((p) => p.id === investigatorId)) return { error: "Pick who investigated." };
  const rootCause = String(formData.get("rootCause") ?? "").trim().slice(0, 600);
  const preventiveActions = String(formData.get("preventiveActions") ?? "").trim().slice(0, 600);
  if (!rootCause) return { error: "Say what caused it." };
  if (!preventiveActions) return { error: "Say what will stop it happening again." };

  // Optionally turn the prevention into a fix, tracked like any other task (once per incident).
  const assignFix = formData.get("assignFix") === "on" && !incident.correctiveActionId;
  let fix: { assigneeId: string; dueAt: string; category: string } | undefined;
  if (assignFix) {
    const project = getProject(incident.projectId)!;
    const assignee = getUser(String(formData.get("fixAssigneeId") ?? ""));
    if (!assignee || !worksOnSite(assignee, project)) return { error: "Pick who on this site's crew carries out the fix." };
    const window = windowById(String(formData.get("fixWindow") ?? ""));
    if (!window) return { error: "Pick how fast the fix must be done." };
    const category = String(formData.get("fixCategory") ?? "");
    if (!getCompany(user.companyId)?.hazardCategories.includes(category)) return { error: "Pick the hazard category for the fix." };
    fix = { assigneeId: assignee.id, dueAt: new Date(Date.now() + window.ms).toISOString(), category };
  }

  recordIncidentInvestigation(incident.id, { investigatedAt: investigatedAt.toISOString(), investigatorId, rootCause, preventiveActions, recordedById: user.id });
  if (fix) {
    createCorrectiveAction({
      projectId: incident.projectId,
      source: "manual",
      incidentId: incident.id,
      category: fix.category as HazardCategory,
      priority: incident.oshaRecordable || incident.type === "recordable" ? "high" : "medium",
      location: incident.location,
      description: `Prevent a repeat of the ${INCIDENT_TYPE_LABEL[incident.type].toLowerCase()} ${where(incident.location)} — ${preventiveActions}`,
      assignedToId: fix.assigneeId,
      assignedById: user.id,
      dueDate: fix.dueAt.slice(0, 10),
      dueAt: fix.dueAt,
    });
  }
  return { ok: true };
}

export const reportIncidentAction = clientAction(reportIncidentActionImpl);
export const updateIncidentStatusAction = clientAction(updateIncidentStatusActionImpl);
export const addIncidentFieldAction = clientAction(addIncidentFieldActionImpl);
export const removeIncidentFieldAction = clientAction(removeIncidentFieldActionImpl);
export const moveIncidentFieldAction = clientAction(moveIncidentFieldActionImpl);
export const recordInvestigationAction = clientAction(recordInvestigationActionImpl);
