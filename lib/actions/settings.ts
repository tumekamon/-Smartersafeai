import { clientAction, redirect, revalidatePath } from "@/lib/client-actions";
import { getCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import {
  addChecklistItem,
  addHazardCategory,
  createTemplate,
  deleteTemplate,
  getTemplate,
  removeChecklistItem,
  removeHazardCategory,
  updateChecklistItem,
  updateCompanyBranding,
  updateTemplate,
} from "@/lib/db";
import type { EvidenceRequirement, HazardProfile, RiskLevel, SceneKind } from "@/lib/types";

async function requireSettingsAccess() {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canManageSettings) {
    throw new Error("Only an administrator can change workspace settings.");
  }
  return user;
}

/** Templates are open to L1–L3: foremen build their own daily checklists. */
async function requireTemplateAccess() {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canManageTemplates) {
    throw new Error("Only admins, safety managers and supervisors can edit templates.");
  }
  return user;
}

/** Re-checked in every mutating action, not just the page load, since a forged action call skips the page. */
function requireOwnTemplate(companyId: string, templateId: string) {
  const template = getTemplate(templateId);
  if (!template || template.companyId !== companyId || template.system) {
    throw new Error("Template not found.");
  }
  return template;
}

async function updateBrandingActionImpl(formData: FormData) {
  const user = await requireSettingsAccess();
  const name = String(formData.get("name") ?? "");
  const primaryColor = String(formData.get("primaryColor") ?? "");
  const heroImage = String(formData.get("heroImage") ?? "");

  updateCompanyBranding(user.companyId, { name, primaryColor, heroImage });

  revalidatePath("/", "layout");
}

async function addCategoryActionImpl(formData: FormData) {
  const user = await requireSettingsAccess();
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;

  addHazardCategory(user.companyId, name);
  revalidatePath("/settings");
}

async function removeCategoryActionImpl(formData: FormData) {
  const user = await requireSettingsAccess();
  const name = String(formData.get("name") ?? "");

  const ok = removeHazardCategory(user.companyId, name);
  if (!ok) throw new Error(`"${name}" is used by a checklist item and can't be removed.`);
  revalidatePath("/settings");
}

async function createTemplateActionImpl(formData: FormData) {
  const user = await requireTemplateAccess();
  const name = String(formData.get("name") ?? "").trim();
  const evidenceRequirement = String(formData.get("evidenceRequirement") ?? "optional") as EvidenceRequirement;
  const aiAnalysisEnabled = formData.get("aiAnalysisEnabled") === "on";
  if (!name) throw new Error("Template name is required.");

  const template = createTemplate({ companyId: user.companyId, name, evidenceRequirement, aiAnalysisEnabled });
  revalidatePath("/settings");
  redirect(`/settings/templates/${template.id}`);
}

async function updateTemplateActionImpl(formData: FormData) {
  const user = await requireTemplateAccess();
  const id = String(formData.get("templateId") ?? "");
  requireOwnTemplate(user.companyId, id);
  const name = String(formData.get("name") ?? "");
  const evidenceRequirement = String(formData.get("evidenceRequirement") ?? "optional") as EvidenceRequirement;
  const aiAnalysisEnabled = formData.get("aiAnalysisEnabled") === "on";

  updateTemplate(id, { name, evidenceRequirement, aiAnalysisEnabled });
  revalidatePath(`/settings/templates/${id}`);
  revalidatePath("/settings");
}

async function deleteTemplateActionImpl(formData: FormData) {
  const user = await requireTemplateAccess();
  const id = String(formData.get("templateId") ?? "");
  requireOwnTemplate(user.companyId, id);
  const ok = deleteTemplate(id);
  if (!ok) throw new Error("This template already has inspections logged against it and can't be deleted.");
  revalidatePath("/settings");
}

function readHazardProfile(formData: FormData): HazardProfile {
  return {
    category: String(formData.get("category") ?? "").trim(),
    title: String(formData.get("title") ?? "").trim(),
    regulatoryReference: String(formData.get("regulatoryReference") ?? "").trim(),
    risk: String(formData.get("risk") ?? "medium") as RiskLevel,
    scene: String(formData.get("scene") ?? "generic") as SceneKind,
    narrative: String(formData.get("narrative") ?? "").trim(),
    remedy: String(formData.get("remedy") ?? "").trim(),
  };
}

async function addChecklistItemActionImpl(formData: FormData) {
  const user = await requireTemplateAccess();
  const templateId = String(formData.get("templateId") ?? "");
  requireOwnTemplate(user.companyId, templateId);
  const label = String(formData.get("label") ?? "").trim();
  if (!label) throw new Error("Checklist item label is required.");

  addChecklistItem(templateId, { label, hazard: readHazardProfile(formData) });
  revalidatePath(`/settings/templates/${templateId}`);
}

async function updateChecklistItemActionImpl(formData: FormData) {
  const user = await requireTemplateAccess();
  const templateId = String(formData.get("templateId") ?? "");
  requireOwnTemplate(user.companyId, templateId);
  const itemId = String(formData.get("itemId") ?? "");
  const label = String(formData.get("label") ?? "").trim();

  updateChecklistItem(templateId, itemId, { label, hazard: readHazardProfile(formData) });
  revalidatePath(`/settings/templates/${templateId}`);
}

async function removeChecklistItemActionImpl(formData: FormData) {
  const user = await requireTemplateAccess();
  const templateId = String(formData.get("templateId") ?? "");
  requireOwnTemplate(user.companyId, templateId);
  const itemId = String(formData.get("itemId") ?? "");

  const ok = removeChecklistItem(templateId, itemId);
  if (!ok) throw new Error("This item already has inspection responses recorded and can't be removed.");
  revalidatePath(`/settings/templates/${templateId}`);
}

export const updateBrandingAction = clientAction(updateBrandingActionImpl);
export const addCategoryAction = clientAction(addCategoryActionImpl);
export const removeCategoryAction = clientAction(removeCategoryActionImpl);
export const createTemplateAction = clientAction(createTemplateActionImpl);
export const updateTemplateAction = clientAction(updateTemplateActionImpl);
export const deleteTemplateAction = clientAction(deleteTemplateActionImpl);
export const addChecklistItemAction = clientAction(addChecklistItemActionImpl);
export const updateChecklistItemAction = clientAction(updateChecklistItemActionImpl);
export const removeChecklistItemAction = clientAction(removeChecklistItemActionImpl);
