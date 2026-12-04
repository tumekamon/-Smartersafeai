import "server-only";
import { riskForGrade } from "@/lib/checklist-answers";
import type { Finding, Inspection, InspectionTemplate } from "@/lib/types";

/**
 * Stand-in for the vision/risk pipeline (image quality -> detection -> hazard ->
 * risk engine). It turns failed checklist items into findings using each item's
 * hazard profile, so the human review workflow runs end to end before the real
 * computer-vision model exists.
 */
export function analyzeInspection(
  template: InspectionTemplate,
  inspection: Inspection
): Array<Omit<Finding, "id">> {
  // Flow rule 1 (agreed 23 Nov): a failed checklist item is a hazard whether or not the
  // template's AI photo check is on, and it skips review. The person who ran the
  // checklist saw it on site, so it goes straight to the supervisor's "To assign" list.
  const evidence = inspection.evidence[0];
  const now = new Date().toISOString();

  return inspection.responses
    .filter((r) => r.value === "fail")
    .map((response) => {
      const item = template.checklist.find((c) => c.id === response.itemId);
      const hazard = item?.hazard;
      const confidence = 0.7 + ((item?.label.length ?? 0) % 5) * 0.05;

      return {
        inspectionId: inspection.id,
        projectId: inspection.projectId,
        location: inspection.location,
        hazardCategory: hazard?.category ?? "Housekeeping",
        title: hazard?.title ?? item?.label ?? "Unspecified hazard",
        aiConfidence: Math.min(confidence, 0.97),
        riskLevel: riskForGrade(hazard?.risk ?? "medium", response.grade),
        aiExplanation: `${hazard?.narrative ?? "Failed checklist item flagged for review."}${
          response.note ? ` Inspector note: ${response.note}.` : ""
        }`,
        regulatoryReference: hazard?.regulatoryReference ?? "OSHA 1926 Subpart C",
        evidenceId: evidence?.id,
        source: "checklist" as const,
        reviewerDecision: "approved" as const,
        reviewerId: inspection.inspectorId,
        reviewedAt: now,
        createdAt: now,
      };
    });
}

/**
 * Stand-in for the photo model on quick hazard reports (e.g. "person above 6 ft with no
 * protection" from the Oct 9 demo). It picks a plausible detection for the chosen
 * category, seeded by the photo bytes so the same photo always gives the same answer.
 * Results are always marked simulated until the real vision model replaces this.
 */
const PHOTO_DETECTIONS: Record<string, string[]> = {
  "Fall Protection": ["Person above 6 ft with no harness", "Open edge without guardrail", "Floor opening not covered"],
  Electrical: ["Exposed live conductors", "Missing GFCI protection", "Damaged extension cord"],
  PPE: ["Hard hat not worn", "No high-visibility vest", "Missing eye protection"],
  Housekeeping: ["Trip hazard on walkway", "Debris blocking access", "Cords across walkway"],
  Egress: ["Exit route blocked", "Exit sign not lit"],
  "Fire Protection": ["Extinguisher blocked", "Hot work without fire watch"],
  Equipment: ["Guard missing on equipment", "Damaged ladder in use"],
};

export function checkHazardPhoto(category: string, photo: { dataUrl?: string; fileName: string } | undefined) {
  if (!photo) return undefined;
  const options = PHOTO_DETECTIONS[category] ?? [`${category} hazard visible`];
  const seed = [...(photo.dataUrl?.slice(-64) ?? photo.fileName)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  return {
    label: options[seed % options.length],
    confidence: Math.round((0.72 + (seed % 23) / 100) * 100) / 100,
    simulated: true as const,
  };
}
