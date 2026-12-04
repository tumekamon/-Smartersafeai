import { getCheckInForDay, listUsers, store } from "@/lib/db";
import { checkInDay } from "@/lib/check-in";
import { sitesFor, worksOnSite } from "@/lib/scope";
import type { Project, User } from "@/lib/types";

/**
 * A worker on more than one site works on one of them at a time. The site they've
 * switched to is their "working site", and every worker screen (My Day, My Tasks,
 * incidents, compliance, report forms) shows only that site.
 *
 * This is a view filter, not access control: access stays with lib/scope.ts, so a
 * worker can still open and switch to any site they're crewed on.
 */

type Who = Pick<User, "id" | "companyId" | "role" | "readOnly">;

/** Workers get one working site at a time; everyone else keeps their full set of sites. */
export function usesWorkingSite(user: Pick<User, "role" | "readOnly">): boolean {
  return !user.readOnly && user.role === "WORKER";
}

/** The worker's active sites they can switch between. */
export function switchableSites(user: Who): Project[] {
  return sitesFor(user).filter((p) => p.status === "active");
}

/**
 * The site a worker is working on: the one they switched to, else where they checked
 * in today, else their first active site. Undefined when they're on no active site.
 */
export function workingSite(user: Who): Project | undefined {
  const sites = switchableSites(user);
  if (sites.length === 0) return undefined;
  const chosen = store.workingSiteByUser?.[user.id];
  const checkedIn = getCheckInForDay(user.companyId, user.id, checkInDay(Date.now()))?.projectId;
  return sites.find((s) => s.id === chosen) ?? sites.find((s) => s.id === checkedIn) ?? sites[0];
}

/** Remembers the site a worker switched to (in the local database). */
export function setWorkingSite(userId: string, projectId: string) {
  store.workingSiteByUser = { ...store.workingSiteByUser, [userId]: projectId };
}

/** Sites a screen should show: just the working site for a worker, all their sites otherwise. */
export function workingSites(user: Who): Project[] {
  if (!usesWorkingSite(user)) return sitesFor(user);
  const site = workingSite(user);
  return site ? [site] : [];
}

export function workingSiteIds(user: Who): Set<string> {
  return new Set(workingSites(user).map((p) => p.id));
}

/** People on the working site(s): who can be named in a report or picked in a form. */
export function workingPeople(user: Who): User[] {
  const sites = workingSites(user);
  return listUsers(user.companyId).filter((u) => u.active && !u.readOnly && sites.some((p) => worksOnSite(u, p)));
}

/**
 * The sites whose work counts toward a person's to-do numbers. A supervisor's are their
 * active sites, the same ones as their sidebar and dashboard (lib/supervisor-summary.ts).
 * Everyone else's are their working sites.
 */
export function countSiteIds(user: Who): Set<string> {
  if (user.role === "SUPERVISOR" && !user.readOnly) return new Set(switchableSites(user).map((p) => p.id));
  return workingSiteIds(user);
}
