import { listInspections, listPreTaskPlans } from "@/lib/db";
import { checkInDay } from "@/lib/check-in";
import { passRate } from "@/lib/metrics";
import { getCapabilities } from "@/lib/authz";
import { siteIdsFor } from "@/lib/scope";
import type { PreTaskPlan, SignOff, User } from "@/lib/types";

const DAY = 86_400_000;
export const AUDIT_TEMPLATE_ID = "t_safety_audit";

export const signedCount = (signoffs: SignOff[]) => signoffs.filter((s) => s.signedAt).length;
export const allSigned = (signoffs: SignOff[]) => signoffs.length > 0 && signoffs.every((s) => s.signedAt);

/** Plans this person sees: their sites'; a worker only the ones they are named on. */
export function plansFor(user: User): PreTaskPlan[] {
  const sites = siteIdsFor(user);
  const onlyOwn = user.role === "WORKER" && !user.readOnly && !getCapabilities(user).canVerifyActions;
  return listPreTaskPlans(user.companyId).filter((p) => sites.has(p.projectId) && (!onlyOwn || p.signoffs.some((s) => s.userId === user.id)));
}

/** Today's plans this person is named on and hasn't signed. */
export function plansToSign(user: User, now: number): PreTaskPlan[] {
  const today = checkInDay(now);
  return plansFor(user).filter((p) => p.day === today && p.status !== "reviewed" && p.signoffs.some((s) => s.userId === user.id && !s.signedAt));
}

export const planStatus = (p: PreTaskPlan) =>
  p.status === "reviewed"
    ? { label: "Reviewed", tone: "badge-good" }
    : p.status === "submitted"
      ? { label: "Submitted, to review", tone: "badge-info" }
      : { label: `${signedCount(p.signoffs)} of ${p.signoffs.length} signed`, tone: "badge-warning" };

/** Safety audits done, and pre-task plans submitted and reviewed, over the last `days`. */
export function safetyWork(companyId: string, siteIds: Set<string>, now: number, days = 30) {
  const since = now - days * DAY;
  const audits = listInspections(companyId).filter((i) => i.templateId === AUDIT_TEMPLATE_ID && siteIds.has(i.projectId) && Date.parse(i.submittedAt) >= since);
  const plans = listPreTaskPlans(companyId).filter((p) => siteIds.has(p.projectId));
  const submitted = plans.filter((p) => p.submittedAt && Date.parse(p.submittedAt) >= since);
  const today = checkInDay(now);
  return {
    days,
    audits,
    auditScore: audits.length ? Math.round(audits.reduce((s, i) => s + passRate(i), 0) / audits.length) : undefined,
    submitted,
    reviewed: submitted.filter((p) => p.status === "reviewed"),
    toReview: submitted.filter((p) => p.status === "submitted"),
    sitesToday: new Set(plans.filter((p) => p.day === today && p.status !== "signing").map((p) => p.projectId)).size,
  };
}
