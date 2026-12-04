import "server-only";
import { getCorrectiveAction, listAssets, listFindingsForInspection, listInspections } from "@/lib/db";
import type { Asset, Finding, Inspection, InspectionTemplate } from "@/lib/types";

export type OutOfService = { tag: string; inspection: Inspection; findings: Finding[] };

/** A hazard stops counting once its fix is checked by a supervisor, or safety turned it down. */
function unresolved(f: Finding) {
  if (f.reviewerDecision === "rejected") return false;
  const fix = f.correctiveActionId ? getCorrectiveAction(f.correctiveActionId) : undefined;
  return fix?.status !== "verified" && fix?.status !== "closed";
}

/**
 * Machines on a site nobody may use: a high or critical check failed and its fix is not yet
 * checked. A later clean check does not clear it; only the verified fix does.
 */
export function outOfService(companyId: string, projectId: string): Map<string, OutOfService> {
  const out = new Map<string, OutOfService>();
  for (const i of listInspections(companyId)) {
    if (i.projectId !== projectId || !i.assetTag) continue;
    const bad = listFindingsForInspection(i.id).filter((f) => (f.riskLevel === "high" || f.riskLevel === "critical") && unresolved(f));
    if (!bad.length) continue;
    const seen = out.get(i.assetTag);
    if (seen) seen.findings.push(...bad);
    else out.set(i.assetTag, { tag: i.assetTag, inspection: i, findings: bad });
  }
  return out;
}

/** The machines a checklist can be run on, at one site. */
export function assetsForTemplate(template: InspectionTemplate, companyId: string, projectId: string): Asset[] {
  if (!template.equipment) return [];
  return listAssets(companyId).filter(
    (a) => a.projectId === projectId && (template.equipment === "scissor_lift" ? a.category === "Scissor lift" : a.category !== "Scissor lift")
  );
}
