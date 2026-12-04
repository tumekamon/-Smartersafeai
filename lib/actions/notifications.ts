import { clientAction } from "@/lib/client-actions";
import { getCurrentUser } from "@/lib/dal";
import { setInboxSeen } from "@/lib/db";

/** The person opened their notifications: everything up to now counts as read. */
async function markNotificationsSeenActionImpl() {
  const user = await getCurrentUser();
  setInboxSeen(user.id, new Date().toISOString());
}

export const markNotificationsSeenAction = clientAction(markNotificationsSeenActionImpl);
