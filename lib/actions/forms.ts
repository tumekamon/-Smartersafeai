import { clientAction, redirect } from "@/lib/client-actions";
import { getCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import {
  acknowledgeDisciplinaryAction,
  closePermit,
  createDisciplinaryAction,
  createPreTaskPlan,
  formTemplate,
  getDisciplinaryAction,
  getInspection,
  getPermit,
  getPreTaskPlan,
  getUser,
  reviewPreTaskPlan,
  submitPreTaskPlan,
} from "@/lib/db";
import { accessibleProject, worksOnSite } from "@/lib/scope";
import { checkInDay } from "@/lib/check-in";
import { readFormChecks } from "@/lib/form-checks";
import { DISCIPLINE_CATEGORIES, disciplineFor, disciplinePeople, levelsFor } from "@/lib/discipline";
import { allSigned } from "@/lib/ptp";
import type { SignOff } from "@/lib/types";

export type FormState = { error?: string } | undefined;
const str = (fd: FormData, k: string, max = 600) => String(fd.get(k) ?? "").trim().slice(0, max);

// ── Pre-task plans ───────────────────────────────────────────────────────────

async function createPlanImpl(_s: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canVerifyActions) return { error: "Supervisors and safety managers start the pre-task plan." };
  const project = accessibleProject(user, str(fd, "projectId"));
  if (!project || project.status !== "active") return { error: "Pick the site." };
  const level = str(fd, "level");
  const zone = str(fd, "zone");
  if (!project.levels.includes(level) || !project.zones.includes(zone)) return { error: "Pick the level and zone." };
  const task = str(fd, "task", 160);
  if (!task) return { error: "Say what work you are doing today." };

  const hazards = fd.getAll("hazard").map(String);
  const controls = fd.getAll("control").map(String);
  const steps = fd
    .getAll("step")
    .map((s, n) => ({ step: String(s).trim().slice(0, 160), hazard: (hazards[n] ?? "").trim().slice(0, 160), control: (controls[n] ?? "").trim().slice(0, 200) }))
    .filter((s) => s.step || s.hazard || s.control);
  if (steps.length === 0) return { error: "Add at least one step of the work." };
  if (steps.some((s) => !s.step || !s.hazard || !s.control)) return { error: "Every step needs its hazard and how you control it." };

  const { answers, error } = readFormChecks(fd, formTemplate(user.companyId, "ptp"));
  if (error) return { error };

  const crew = [...new Set(fd.getAll("crewId").map(String))].filter((id) => {
    const p = getUser(id);
    return !!p && worksOnSite(p, project);
  });
  if (crew.filter((id) => id !== user.id).length === 0) return { error: "Pick the crew doing this work. Everyone has to sign." };
  // The person leading the plan signs too.
  const signers = [user.id, ...crew.filter((id) => id !== user.id)];

  const plan = createPreTaskPlan({
    companyId: user.companyId,
    projectId: project.id,
    day: checkInDay(Date.now()),
    location: { level, zone },
    task,
    steps,
    answers,
    note: str(fd, "note", 400) || undefined,
    signoffs: signers.map((userId) => ({ userId })),
    createdById: user.id,
  });
  redirect(`/pre-task-plans/${plan.id}`);
}

async function submitPlanImpl(fd: FormData) {
  const user = await getCurrentUser();
  const plan = getPreTaskPlan(str(fd, "planId"));
  if (!plan || !accessibleProject(user, plan.projectId)) throw new Error("Plan not found.");
  if (!getCapabilities(user).canVerifyActions) throw new Error("Your supervisor sends the plan to safety.");
  if (!allSigned(plan.signoffs)) throw new Error("Everyone on the plan has to sign before it can be submitted.");
  submitPreTaskPlan(plan.id);
}

async function reviewPlanImpl(fd: FormData) {
  const user = await getCurrentUser();
  const plan = getPreTaskPlan(str(fd, "planId"));
  if (!plan || !accessibleProject(user, plan.projectId)) throw new Error("Plan not found.");
  if (!getCapabilities(user).canReviewFindings) throw new Error("Only a safety professional can review a pre-task plan.");
  if (plan.createdById === user.id) throw new Error("Someone else has to review your plan.");
  if (!allSigned(plan.signoffs)) throw new Error("Someone added to this plan hasn't signed yet.");
  reviewPreTaskPlan(plan.id, { reviewedById: user.id, reviewNote: str(fd, "note", 400) || undefined });
}

// ── Group sign-off (pre-task plans and group checklists) ────────────────────

export type SignKind = "ptp" | "inspection";

function signable(kind: SignKind, id: string) {
  const plan = kind === "ptp" ? getPreTaskPlan(id) : undefined;
  const inspection = kind === "inspection" ? getInspection(id) : undefined;
  const record = plan ?? inspection;
  if (!record) return undefined;
  return {
    projectId: record.projectId,
    signoffs: (record.signoffs ??= []) as SignOff[],
    ownerId: plan ? plan.createdById : inspection!.inspectorId,
    locked: plan?.status === "reviewed",
  };
}

async function openSignSheet(kind: SignKind, id: string) {
  const user = await getCurrentUser();
  const sheet = signable(kind, id);
  const project = sheet && accessibleProject(user, sheet.projectId);
  if (!sheet || !project || user.readOnly) throw new Error("Not found.");
  if (sheet.locked) throw new Error("This has been reviewed, so signatures are closed.");
  return { user, sheet, project, canCollect: sheet.ownerId === user.id || getCapabilities(user).canVerifyActions };
}

async function signImpl(kind: SignKind, id: string, userId: string, signature: string) {
  const { user, sheet, canCollect } = await openSignSheet(kind, id);
  const entry = sheet.signoffs.find((s) => s.userId === userId);
  if (!entry) throw new Error("That person isn't on this sheet.");
  if (entry.signedAt) return;
  if (userId !== user.id && !canCollect) throw new Error("You can only sign against your own name.");
  if (!signature.startsWith("data:image/png")) throw new Error("Draw the signature first.");
  entry.signature = signature;
  entry.signedAt = new Date().toISOString();
  if (userId !== user.id) entry.witnessedById = user.id;
}

async function addSignerImpl(kind: SignKind, id: string, userId: string) {
  const { sheet, project, canCollect } = await openSignSheet(kind, id);
  const person = getUser(userId);
  if (!canCollect || !person || !worksOnSite(person, project)) throw new Error("Pick someone on this site's crew.");
  if (!sheet.signoffs.some((s) => s.userId === userId)) sheet.signoffs.push({ userId });
}

async function removeSignerImpl(kind: SignKind, id: string, userId: string) {
  const { sheet, canCollect } = await openSignSheet(kind, id);
  if (!canCollect) throw new Error("Only the person leading this can change who is on it.");
  const n = sheet.signoffs.findIndex((s) => s.userId === userId && !s.signedAt);
  if (n >= 0) sheet.signoffs.splice(n, 1);
}

// ── Permits ─────────────────────────────────────────────────────────────────

async function closePermitImpl(fd: FormData) {
  const user = await getCurrentUser();
  const permit = getPermit(str(fd, "permitId"));
  if (!permit || !accessibleProject(user, permit.projectId)) throw new Error("Permit not found.");
  if (!getCapabilities(user).canManageCompliance) throw new Error("You do not have permission to close permits.");
  if (Date.parse(permit.startsAt) > Date.now()) throw new Error("This permit hasn't started yet.");
  closePermit(permit.id, { closedById: user.id, closeNote: str(fd, "closeNote", 300) || undefined });
}

// ── Disciplinary actions ────────────────────────────────────────────────────

async function createDisciplineImpl(_s: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  const person = disciplinePeople(user).find((p) => p.id === str(fd, "userId"));
  if (!person) return { error: "Pick who this is about." };
  const project = accessibleProject(user, str(fd, "projectId"));
  if (!project || !worksOnSite(person, project)) return { error: `Pick a site ${person.firstName} works on.` };
  const level = levelsFor(user).find((l) => l.id === str(fd, "level"))?.id;
  if (!level) return { error: "Pick the type of action." };
  const category = str(fd, "category");
  if (!DISCIPLINE_CATEGORIES.includes(category)) return { error: "Pick the reason." };
  const occurredOn = str(fd, "occurredOn");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn) || occurredOn > checkInDay(Date.now())) return { error: "Give the date it happened (not in the future)." };
  const description = str(fd, "description");
  const expectation = str(fd, "expectation");
  if (!description) return { error: "Describe what happened." };
  if (!expectation) return { error: "Say what is expected from now on." };
  const days = Math.round(Number(str(fd, "suspensionDays")));
  if (level === "suspension" && !(days >= 1 && days <= 90)) return { error: "Give the number of days suspended (1 to 90)." };

  const action = createDisciplinaryAction({
    companyId: user.companyId, projectId: project.id, userId: person.id, level, category, occurredOn, description, expectation,
    suspensionDays: level === "suspension" ? days : undefined,
    issuedById: user.id,
  });
  redirect(`/discipline/${action.id}`);
}

/** The person signs to say they've received it, or whoever is with them records that they refused. */
async function acknowledgeDisciplineImpl(id: string, input: { signature?: string; refused?: boolean; comment?: string }) {
  const user = await getCurrentUser();
  const action = getDisciplinaryAction(id);
  if (!action || !disciplineFor(user).some((d) => d.id === id)) throw new Error("Not found.");
  const self = action.userId === user.id;
  if (input.refused ? self : !input.signature?.startsWith("data:image/png")) throw new Error("Draw the signature first.");
  acknowledgeDisciplinaryAction(id, {
    signature: input.refused ? undefined : input.signature,
    refusedToSign: input.refused || undefined,
    witnessedById: self ? undefined : user.id,
    employeeComment: input.comment?.trim().slice(0, 400) || undefined,
  });
}

export const createPlanAction = clientAction(createPlanImpl);
export const submitPlanAction = clientAction(submitPlanImpl);
export const reviewPlanAction = clientAction(reviewPlanImpl);
export const signAction = clientAction(signImpl);
export const addSignerAction = clientAction(addSignerImpl);
export const removeSignerAction = clientAction(removeSignerImpl);
export const closePermitAction = clientAction(closePermitImpl);
export const createDisciplineAction = clientAction(createDisciplineImpl);
export const acknowledgeDisciplineAction = clientAction(acknowledgeDisciplineImpl);
