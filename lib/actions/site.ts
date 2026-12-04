import { clientAction, redirect, revalidatePath } from "@/lib/client-actions";
import { getCurrentUser } from "@/lib/dal";
import { accessibleProject } from "@/lib/scope";
import { setWorkingSite } from "@/lib/site-focus";

/**
 * Switch the worker's working site. Only a site they're crewed on and that is active;
 * anything else is ignored. Then go back to where they were (same-app paths only).
 */
async function switchSiteActionImpl(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  const project = accessibleProject(user, String(formData.get("projectId") ?? ""));
  if (project && project.status === "active") {
    setWorkingSite(user.id, project.id);
  }

  const back = String(formData.get("redirectTo") ?? "");
  const safe = back.startsWith("/") && !back.startsWith("//") ? back : "/dashboard";
  revalidatePath("/", "layout");
  redirect(safe);
}

export const switchSiteAction = clientAction(switchSiteActionImpl);
