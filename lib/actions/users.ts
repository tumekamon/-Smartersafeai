import { clientAction, revalidatePath } from "@/lib/client-actions";
import { getCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import { addCrewMember, createUser, findUserByEmail, getProject, getUser, updateUser } from "@/lib/db";
import { EXTRA_PERMISSIONS, ROLES, ROLE_INFO } from "@/lib/roles";
import { checkPassword, setPassword } from "@/lib/password";
import type { UserRole } from "@/lib/types";

async function requireSettingsAccess() {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canManageSettings) {
    throw new Error("Only an administrator can manage the team.");
  }
  return user;
}

async function inviteUserActionImpl(formData: FormData) {
  const user = await requireSettingsAccess();
  // The design asks for one "Full name" field; older forms still send first/last.
  const full = String(formData.get("name") ?? "").trim().split(/\s+/).filter(Boolean);
  const firstName = String(formData.get("firstName") ?? "").trim() || full[0] || "";
  const lastName = String(formData.get("lastName") ?? "").trim() || full.slice(1).join(" ");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const role = String(formData.get("role") ?? "WORKER") as UserRole;
  const title = String(formData.get("title") ?? "").trim();
  const readOnly = formData.get("readOnly") === "on";
  const projectId = String(formData.get("projectId") ?? "");

  if (!firstName || !email) throw new Error("A name and an email or phone are required.");
  if (!ROLES.includes(role)) throw new Error("Not a valid role.");
  if (findUserByEmail(email)) throw new Error("Someone with that email already has an account.");

  const created = createUser({ companyId: user.companyId, firstName, lastName, email, role, readOnly, title: title || ROLE_INFO[role].label });
  // Workers and supervisors join the chosen site's crew straight away (design AP3).
  const site = projectId ? getProject(projectId) : undefined;
  if (site && site.companyId === user.companyId && (role === "WORKER" || role === "SUPERVISOR")) addCrewMember(site.id, created.id);
  revalidatePath("/settings/team");
  revalidatePath("/dashboard");
}

async function updateUserRoleActionImpl(formData: FormData) {
  const user = await requireSettingsAccess();
  const userId = String(formData.get("userId") ?? "");
  const role = String(formData.get("role") ?? "") as UserRole;
  if (!ROLES.includes(role)) throw new Error("Not a valid role.");
  if (userId === user.id) throw new Error("You can't change your own role.");
  const target = getUser(userId);
  if (!target || target.companyId !== user.companyId) throw new Error("Person not found.");

  updateUser(userId, { role });
  revalidatePath("/settings/team");
}

async function setUserActiveActionImpl(formData: FormData) {
  const user = await requireSettingsAccess();
  const userId = String(formData.get("userId") ?? "");
  const active = formData.get("active") === "true";
  if (userId === user.id) throw new Error("You can't deactivate your own account.");
  const target = getUser(userId);
  if (!target || target.companyId !== user.companyId) throw new Error("Person not found.");

  updateUser(userId, { active });
  revalidatePath("/settings/team");
}

async function setUserReadOnlyActionImpl(formData: FormData) {
  const user = await requireSettingsAccess();
  const userId = String(formData.get("userId") ?? "");
  const readOnly = formData.get("readOnly") === "true";
  if (userId === user.id) throw new Error("You can't change your own access.");
  const target = getUser(userId);
  if (!target || target.companyId !== user.companyId) throw new Error("Person not found.");

  updateUser(userId, { readOnly });
  revalidatePath("/settings/team");
}

async function updateProfileActionImpl(formData: FormData) {
  const user = await getCurrentUser();
  const firstName = String(formData.get("firstName") ?? "").trim();
  const lastName = String(formData.get("lastName") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  if (phone && !/^\+?[\d\s().-]{7,20}$/.test(phone)) throw new Error("Enter a valid phone number.");

  if (!firstName || !lastName) throw new Error("First and last name are required.");

  updateUser(user.id, { firstName, lastName, title, phone });
  revalidatePath("/settings/profile");
  revalidatePath("/dashboard");
}

async function toggleExtraPermissionActionImpl(formData: FormData) {
  const user = await requireSettingsAccess();
  const userId = String(formData.get("userId") ?? "");
  const permission = String(formData.get("permission") ?? "");
  const perm = EXTRA_PERMISSIONS.find((p) => p.id === permission)?.id;
  if (!perm) throw new Error("Not a valid permission.");
  const target = getUser(userId);
  if (!target || target.companyId !== user.companyId) throw new Error("Person not found.");

  const current = new Set(target.extraPermissions ?? []);
  if (current.has(perm)) current.delete(perm);
  else current.add(perm);
  updateUser(userId, { extraPermissions: [...current] });
  revalidatePath("/settings/team");
}

export type ChangePasswordState = { error?: string; ok?: boolean } | undefined;

async function changePasswordActionImpl(_state: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const user = await getCurrentUser();
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  if (!checkPassword(user.id, current)) return { error: "Your current password is not right." };
  if (next.length < 10) return { error: "Use at least 10 characters." };
  if (next === current) return { error: "Pick a password you haven't used here." };
  setPassword(user.id, next);
  return { ok: true };
}

export const inviteUserAction = clientAction(inviteUserActionImpl);
export const updateUserRoleAction = clientAction(updateUserRoleActionImpl);
export const setUserActiveAction = clientAction(setUserActiveActionImpl);
export const setUserReadOnlyAction = clientAction(setUserReadOnlyActionImpl);
export const updateProfileAction = clientAction(updateProfileActionImpl);
export const toggleExtraPermissionAction = clientAction(toggleExtraPermissionActionImpl);
export const changePasswordAction = clientAction(changePasswordActionImpl);
