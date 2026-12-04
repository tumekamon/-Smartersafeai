import { useSyncExternalStore } from "react";
import { redirect as redirectNow } from "next/navigation";
import { getSession } from "@/lib/session";
import { getUser } from "@/lib/db";
import { dbVersion, subscribeDb } from "@/lib/local-db";
import { redirect } from "@/lib/client-actions";
import type { User } from "@/lib/types";

function signedInUser(): User | undefined {
  const session = getSession();
  const user = session?.userId ? getUser(session.userId) : undefined;
  // A deactivated account loses access at once, even with a session still open.
  return user?.active ? user : undefined;
}

/** Re-renders the calling component whenever the local database changes. */
export function useDbVersion(): number {
  return useSyncExternalStore(subscribeDb, dbVersion, dbVersion);
}

/** For pages and layouts: the signed-in person, or off to sign-in. Re-renders on any data change. */
export function useCurrentUser(): User {
  useDbVersion();
  const user = signedInUser();
  if (!user) redirectNow("/login");
  return user;
}

/** For actions: the signed-in person, or end the action and go to sign-in. */
export async function getCurrentUser(): Promise<User> {
  const user = signedInUser();
  if (!user) redirect("/login");
  return user;
}

export const verifySession = getCurrentUser;
