import "server-only";
import type { CheckIn, CorrectiveAction, Finding, Project, User } from "@/lib/types";
import { getUser, listCertificationRecords, listCheckIns, listCorrectiveActions, listFindings } from "@/lib/db";
import { checkInDay } from "@/lib/check-in";
import { isActionOverdue } from "@/lib/metrics";
import { findingsToAssign } from "@/lib/to-assign";
import { isOwnFix } from "@/lib/tasks";
import { certReview } from "@/lib/certifications";

/** One crew member's check-in state for today. */
export type CrewToday = { user: User; site: Project; checkIn?: CheckIn };

/**
 * What a supervisor has to act on today across the given sites: who has and hasn't
 * checked in, check-ins to approve, fixes waiting for their approval, confirmed hazards
 * to assign, overdue fixes, critical reports still with safety, and certificates to check.
 */
export function supervisorToday(user: User, sites: Project[], now: number) {
  const ids = new Set(sites.map((s) => s.id));
  const day = checkInDay(now);
  const checkIns = listCheckIns(user.companyId, { day }).filter((c) => ids.has(c.projectId));

  // Workers on these sites, each with their latest check-in today (on any of these sites).
  const seen = new Set<string>();
  const crew: CrewToday[] = [];
  for (const site of sites) {
    for (const id of site.crewIds) {
      const u = getUser(id);
      if (!u || !u.active || u.readOnly || u.role !== "WORKER" || seen.has(u.id)) continue;
      seen.add(u.id);
      crew.push({ user: u, site, checkIn: checkIns.find((c) => c.userId === u.id) });
    }
  }
  const byName = (a: CrewToday, b: CrewToday) => a.user.firstName.localeCompare(b.user.firstName);
  const waiting = crew.filter((c) => c.checkIn?.status === "pending").sort(byName);
  const notIn = crew.filter((c) => !c.checkIn || c.checkIn.status === "rejected").sort(byName);
  const approved = crew.filter((c) => c.checkIn?.status === "approved").sort(byName);

  const actions = listCorrectiveActions(user.companyId).filter((a) => ids.has(a.projectId));
  const toApprove = actions.filter((a) => a.status === "completed" && !isOwnFix(a, user.id)).sort((a, b) => (a.completedAt ?? "").localeCompare(b.completedAt ?? ""));
  const overdue = actions.filter((a) => isActionOverdue(a, now)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const open = actions.filter((a) => a.status === "open");

  const toAssign = findingsToAssign(user).filter((f) => ids.has(f.projectId));
  const critical = listFindings(user.companyId).filter((f) => ids.has(f.projectId) && f.reviewerDecision === "pending" && f.riskLevel === "critical");

  const crewIds = new Set(crew.map((c) => c.user.id));
  const certsToCheck = listCertificationRecords(user.companyId).filter((c) => crewIds.has(c.userId) && certReview(c) === "pending");

  return { day, crew, waiting, notIn, approved, toApprove, overdue, open, toAssign, critical, certsToCheck };
}

export type SupervisorToday = ReturnType<typeof supervisorToday>;
export type { CorrectiveAction, Finding };
