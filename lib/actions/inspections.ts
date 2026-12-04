import { clientAction, redirect, revalidatePath } from "@/lib/client-actions";
import { getCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import {
  acknowledgeInspection,
  addFindingToInspection,
  createInspection as dbCreateInspection,
  getInspection,
  getTemplate,
} from "@/lib/db";
import { accessibleProject } from "@/lib/scope";
import { analyzeInspection } from "@/lib/mock-ai";
import { readEvidence } from "@/lib/evidence";
import { answerOption } from "@/lib/checklist-answers";
import type { ChecklistResponse } from "@/lib/types";

export type SubmitInspectionState = { error?: string } | undefined;

async function submitInspectionImpl(
  _state: SubmitInspectionState,
  formData: FormData
): Promise<SubmitInspectionState> {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canSubmitInspections) {
    return { error: "Your role does not have permission to submit inspections." };
  }

  const projectId = String(formData.get("projectId") ?? "");
  const templateId = String(formData.get("templateId") ?? "");
  const level = String(formData.get("level") ?? "");
  const zone = String(formData.get("zone") ?? "");
  // Only a site this person works on; anything else reads as "not found".
  const project = accessibleProject(user, projectId);
  const template = getTemplate(templateId);

  if (!project || !template) {
    return { error: "Missing project or inspection template." };
  }
  if (template.companyId !== user.companyId) {
    return { error: "Missing project or inspection template." };
  }
  if (template.system) return { error: "Missing project or inspection template." };
  if (template.leadOnly && !getCapabilities(user).canVerifyActions) {
    return { error: "This checklist is for supervisors and safety managers." };
  }
  if (!project.levels.includes(level) || !project.zones.includes(zone)) {
    return { error: "Choose the level and zone that was inspected." };
  }

  // Every item needs a real answer: a missing one is never taken as a pass or N/A.
  const responses: ChecklistResponse[] = [];
  for (const item of template.checklist) {
    const option = answerOption(template.answerScale, String(formData.get(`response_${item.id}`) ?? ""));
    if (!option) return { error: `Answer "${item.label}" before finishing.` };
    const note = String(formData.get(`note_${item.id}`) ?? "").trim();
    if (option.value === "fail" && !note) return { error: `Say what is wrong with "${item.label}".` };
    responses.push({ itemId: item.id, value: option.value, grade: option.grade, note: note || undefined });
  }

  const details: Record<string, string> = {};
  for (const field of template.fields ?? []) {
    const value = String(formData.get(`field_${field.id}`) ?? "").trim().slice(0, 300);
    if (field.required && !value) return { error: `Fill in "${field.label}".` };
    if (value && field.kind === "choice" && !field.options?.includes(value)) return { error: `Choose an option for "${field.label}".` };
    if (value) details[field.id] = value;
  }

  let assetTag: string | undefined;
  if (template.equipment) {
    assetTag = String(formData.get("assetTag") ?? "").trim().replace(/\s+/g, " ").toUpperCase().slice(0, 40);
    if (!assetTag) return { error: "Choose the machine you are checking." };
  }

  const { evidence, error } = await readEvidence(formData);
  if (error) return { error };
  if (template.evidenceRequirement === "required" && evidence.length === 0) return { error: "Add at least one photo." };

  const inspection = dbCreateInspection({
    projectId,
    templateId,
    inspectorId: user.id,
    location: { level, zone },
    responses,
    evidence,
    details,
    assetTag,
  });

  const created = getInspection(inspection.id);
  if (created) {
    const findings = analyzeInspection(template, created);
    findings.forEach((finding, index) => {
      addFindingToInspection(inspection.id, { ...finding, id: `f_${Date.now()}_${index}` });
    });
    // Failed items skip review (flow rule 1), so the inspection is done once submitted.
    created.status = "reviewed";
  }

  redirect(`/inspections/${inspection.id}?submitted=1`);
}

/** Supervisor or safety: "I have looked at this checklist's failures". Not for your own checklist. */
async function acknowledgeInspectionActionImpl(formData: FormData) {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canVerifyActions) throw new Error("Your role cannot review checklists.");
  const inspection = getInspection(String(formData.get("inspectionId") ?? ""));
  if (!inspection || !accessibleProject(user, inspection.projectId)) throw new Error("Checklist not found.");
  if (inspection.inspectorId === user.id) throw new Error("Someone else has to review your checklist.");
  if (!inspection.responses.some((r) => r.value === "fail")) return;

  acknowledgeInspection(inspection.id, user.id);
  revalidatePath(`/inspections/${inspection.id}`);
}

export const submitInspection = clientAction(submitInspectionImpl);
export const acknowledgeInspectionAction = clientAction(acknowledgeInspectionActionImpl);
