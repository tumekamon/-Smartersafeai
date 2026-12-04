import { clientAction, redirect, revalidatePath } from "@/lib/client-actions";
import { getCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import { addCrewMember, createProject, getProject, removeCrewMember, updateProject } from "@/lib/db";
import type { ProjectStatus } from "@/lib/types";

async function requireSettingsAccess() {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canManageSettings) {
    throw new Error("Only an administrator can manage projects.");
  }
  return user;
}

function splitList(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

async function createProjectActionImpl(formData: FormData) {
  const user = await requireSettingsAccess();
  const name = String(formData.get("name") ?? "").trim();
  const shortName = String(formData.get("shortName") ?? "").trim() || name;
  const projectNumber = String(formData.get("projectNumber") ?? "").trim();
  const location = String(formData.get("location") ?? "").trim();
  const client = String(formData.get("client") ?? "").trim();
  const startDate = String(formData.get("startDate") ?? "").trim();
  const headcount = Number(formData.get("headcount") ?? 0) || 0;
  const levels = splitList(String(formData.get("levels") ?? ""));
  const zones = splitList(String(formData.get("zones") ?? ""));
  if (!name || !shortName) throw new Error("Project name and short name are required.");

  const project = createProject({
    companyId: user.companyId,
    name,
    shortName,
    projectNumber,
    location,
    client,
    startDate: startDate || new Date().toISOString().slice(0, 10),
    levels: levels.length ? levels : ["L1"],
    zones: zones.length ? zones : ["Zone A"],
    headcount,
  });

  revalidatePath("/projects");
  revalidatePath("/dashboard");
  // Design AP2: "Create site · next, add crew".
  redirect(`/settings/team?site=${project.id}`);
}

async function updateProjectActionImpl(formData: FormData) {
  const user = await requireSettingsAccess();
  const projectId = String(formData.get("projectId") ?? "");
  const project = getProject(projectId);
  if (!project || project.companyId !== user.companyId) throw new Error("Project not found.");

  const updates: Parameters<typeof updateProject>[1] = {};
  if (formData.has("status")) updates.status = String(formData.get("status")) as ProjectStatus;
  if (formData.has("name")) updates.name = String(formData.get("name")).trim();
  if (formData.has("shortName")) updates.shortName = String(formData.get("shortName")).trim();
  if (formData.has("location")) updates.location = String(formData.get("location")).trim();
  if (formData.has("client")) updates.client = String(formData.get("client")).trim();
  if (formData.has("headcount")) updates.headcount = Number(formData.get("headcount")) || 0;
  if (formData.has("percentComplete")) updates.percentComplete = Number(formData.get("percentComplete")) || 0;
  if (formData.has("geofenceLat")) {
    // Blank centre clears the boundary; otherwise all three values must make sense.
    const latRaw = String(formData.get("geofenceLat") ?? "").trim();
    const lngRaw = String(formData.get("geofenceLng") ?? "").trim();
    if (!latRaw && !lngRaw) {
      updates.geofence = undefined;
    } else {
      const lat = Number(latRaw);
      const lng = Number(lngRaw);
      const radiusM = Math.round(Number(formData.get("geofenceRadius")));
      if (!latRaw || !lngRaw || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        throw new Error("Enter both latitude and longitude for the check-in boundary, or leave both blank.");
      }
      if (!Number.isFinite(radiusM) || radiusM < 50 || radiusM > 2000) throw new Error("Boundary radius must be 50–2000 m.");
      updates.geofence = { lat, lng, radiusM };
    }
  }

  updateProject(projectId, updates);
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/projects");
  redirect(`/projects/${projectId}`);
}

async function requireCrewAccess() {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canManageCrews) {
    throw new Error("Only admins and safety managers can change a site's crew.");
  }
  return user;
}

async function addCrewMemberActionImpl(formData: FormData) {
  const user = await requireCrewAccess();
  const projectId = String(formData.get("projectId") ?? "");
  const userId = String(formData.get("userId") ?? "");
  const project = getProject(projectId);
  if (!project || project.companyId !== user.companyId) throw new Error("Project not found.");
  if (!userId) return;

  addCrewMember(projectId, userId);
  revalidatePath(`/projects/${projectId}`);
}

async function removeCrewMemberActionImpl(formData: FormData) {
  const user = await requireCrewAccess();
  const projectId = String(formData.get("projectId") ?? "");
  const userId = String(formData.get("userId") ?? "");
  const project = getProject(projectId);
  if (!project || project.companyId !== user.companyId) throw new Error("Project not found.");

  removeCrewMember(projectId, userId);
  revalidatePath(`/projects/${projectId}`);
}

export const createProjectAction = clientAction(createProjectActionImpl);
export const updateProjectAction = clientAction(updateProjectActionImpl);
export const addCrewMemberAction = clientAction(addCrewMemberActionImpl);
export const removeCrewMemberAction = clientAction(removeCrewMemberActionImpl);
