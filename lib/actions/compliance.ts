import { clientAction, redirect, revalidatePath } from "@/lib/client-actions";
import { getCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import {
  createCertification,
  createPermit,
  formTemplate,
  createPpeItem,
  createAsset,
  createGcNotice,
  getUser,
} from "@/lib/db";
import { isCertificationType } from "@/lib/certifications";
import { accessibleProject, sitesFor, worksOnSite } from "@/lib/scope";
import type { CertificationType, SiteLocation, GcNoticeStatus, GcNoticePriority, PermitType } from "@/lib/types";

import { PERMIT_TYPES } from "@/lib/checklist-library";
import { readFormChecks } from "@/lib/form-checks";
import type { FormState } from "@/lib/actions/forms";

async function createCertificationActionImpl(formData: FormData) {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canManageCompliance) {
    throw new Error("You do not have permission to add certifications.");
  }
  
  const userId = String(formData.get("userId") ?? "");
  const type = String(formData.get("type") ?? "") as CertificationType;
  const issuedOn = String(formData.get("issuedOn") ?? "");
  const expiresOn = String(formData.get("expiresOn") ?? "");

  if (!userId || !type || !issuedOn || !expiresOn) throw new Error("Missing required fields.");
  if (!isCertificationType(type)) throw new Error("Unknown certification type.");
  // The person must be in this company and, for a supervisor, on one of their sites.
  const person = getUser(userId);
  if (!person || !sitesFor(user).some((p) => worksOnSite(person, p))) throw new Error("Person not found.");

  createCertification({
    userId,
    type,
    issuedOn,
    expiresOn,
  });

  revalidatePath("/compliance");
  redirect("/compliance?tab=training");
}

async function createPermitActionImpl(_state: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canManageCompliance) return { error: "You do not have permission to issue permits." };

  const projectId = String(formData.get("projectId") ?? "");
  const type = String(formData.get("type") ?? "") as PermitType;
  const description = String(formData.get("description") ?? "");
  const level = String(formData.get("level") ?? "");
  const zone = String(formData.get("zone") ?? "");
  const startsAt = String(formData.get("startsAt") ?? "");
  const expiresAt = String(formData.get("expiresAt") ?? "");
  const attendantId = String(formData.get("attendantId") ?? "") || undefined;

  // Only a site this person works on; anything else reads as "not found".
  const project = accessibleProject(user, projectId);
  if (!project) return { error: "Pick the site." };
  if (!type || !description || !startsAt || !expiresAt) return { error: "Fill in what is being done, and when it starts and expires." };
  if (!project.levels.includes(level) || !project.zones.includes(zone)) return { error: "Pick the level and zone." };
  if (!(Date.parse(expiresAt) > Date.parse(startsAt))) return { error: "The permit has to expire after it starts." };
  if (Date.parse(expiresAt) <= Date.now()) return { error: "That expiry time has already passed." };
  if (attendantId) {
    const attendant = getUser(attendantId);
    if (!attendant || !worksOnSite(attendant, project)) return { error: "The fire/safety watch must be on this site's crew." };
  }
  if (!PERMIT_TYPES.includes(type)) return { error: "Unknown permit type." };
  if ((type === "Hot Work" || type === "Confined Space") && !attendantId) return { error: type === "Hot Work" ? "Pick the fire watch." : "Pick the attendant." };

  // The type's template: its details, then every precaution.
  const template = formTemplate(user.companyId, "permit", type);
  const details: { label: string; value: string }[] = [];
  for (const field of template?.fields ?? []) {
    const value = String(formData.get(`field_${field.id}`) ?? "").trim().slice(0, 160);
    if (field.required && !value) return { error: `Fill in "${field.label}".` };
    if (value) details.push({ label: field.label, value });
  }
  const { answers, error } = readFormChecks(formData, template);
  if (error) return { error };

  const permit = createPermit({
    projectId,
    type,
    description,
    location: { level, zone },
    startsAt: new Date(startsAt).toISOString(),
    expiresAt: new Date(expiresAt).toISOString(),
    issuedById: user.id,
    attendantId,
    details,
    answers,
  });

  revalidatePath("/compliance");
  redirect(`/compliance/permits/${permit.id}`);
}

async function createPpeItemActionImpl(formData: FormData) {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canManageSettings) {
    throw new Error("Only an administrator can manage PPE.");
  }

  const name = String(formData.get("name") ?? "");
  const received = Number(formData.get("received") ?? 0);
  const issued = Number(formData.get("issued") ?? 0);
  const reorderPoint = Number(formData.get("reorderPoint") ?? 0);
  const unitCost = Number(formData.get("unitCost") ?? 0);

  if (!name) throw new Error("Name is required.");

  createPpeItem({
    companyId: user.companyId,
    name,
    received,
    issued,
    reorderPoint,
    unitCost,
  });

  revalidatePath("/compliance");
  redirect("/compliance?tab=ppe");
}

async function createAssetActionImpl(formData: FormData) {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canManageSettings) {
    throw new Error("Only an administrator can manage assets.");
  }

  const projectId = String(formData.get("projectId") ?? "");
  const tag = String(formData.get("tag") ?? "");
  const name = String(formData.get("name") ?? "");
  const category = String(formData.get("category") ?? "Lifting Equipment");

  // Only a site this person works on; anything else reads as "not found".
  const project = accessibleProject(user, projectId);
  if (!project) throw new Error("Project not found.");
  if (!tag || !name) throw new Error("Tag and name are required.");

  createAsset({
    projectId,
    tag,
    name,
    category,
  });

  revalidatePath("/compliance");
  redirect("/compliance?tab=equipment");
}

async function createGcNoticeActionImpl(formData: FormData) {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canManageCompliance) {
    throw new Error("You do not have permission to raise GC notices.");
  }

  const projectId = String(formData.get("projectId") ?? "");
  const trade = String(formData.get("trade") ?? "");
  const issue = String(formData.get("issue") ?? "");
  const impact = String(formData.get("impact") ?? "");
  const priority = String(formData.get("priority") ?? "medium") as GcNoticePriority;
  const status = String(formData.get("status") ?? "open") as GcNoticeStatus;

  // Only a site this person works on; anything else reads as "not found".
  const project = accessibleProject(user, projectId);
  if (!project) throw new Error("Project not found.");
  if (!trade || !issue) throw new Error("Trade and issue description are required.");

  createGcNotice({
    projectId,
    trade,
    issue,
    impact,
    priority,
    status,
    raisedById: user.id,
  });

  revalidatePath("/compliance");
  redirect("/compliance?tab=notices");
}

export const createCertificationAction = clientAction(createCertificationActionImpl);
export const createPermitAction = clientAction(createPermitActionImpl);
export const createPpeItemAction = clientAction(createPpeItemActionImpl);
export const createAssetAction = clientAction(createAssetActionImpl);
export const createGcNoticeAction = clientAction(createGcNoticeActionImpl);
