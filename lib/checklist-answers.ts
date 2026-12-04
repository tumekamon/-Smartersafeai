import type { AnswerScale, ChecklistResponse, RiskLevel } from "@/lib/types";

/**
 * The answer buttons a checklist can use. Every button is stored as pass / fail / N/A so pass
 * rates and findings work the same for all of them; `grade` keeps the exact wording picked.
 */
export type AnswerOption = {
  grade: string;
  label: string;
  value: ChecklistResponse["value"];
  tone: "good" | "warning" | "critical" | "neutral";
};

const NA: AnswerOption = { grade: "na", label: "N/A", value: "na", tone: "neutral" };

export const ANSWER_SCALES: Record<AnswerScale, AnswerOption[]> = {
  passfail: [
    { grade: "pass", label: "Pass", value: "pass", tone: "good" },
    { grade: "fail", label: "Fail", value: "fail", tone: "critical" },
    NA,
  ],
  condition: [
    { grade: "good", label: "Good", value: "pass", tone: "good" },
    { grade: "repair", label: "Repair", value: "fail", tone: "critical" },
    { grade: "missing", label: "Missing", value: "fail", tone: "critical" },
    NA,
  ],
  rating: [
    { grade: "adequate", label: "Adequate", value: "pass", tone: "good" },
    { grade: "consider", label: "Attention", value: "fail", tone: "warning" },
    { grade: "immediate", label: "Fix now", value: "fail", tone: "critical" },
    NA,
  ],
};

export function answerOption(scale: AnswerScale | undefined, grade: string | undefined) {
  return ANSWER_SCALES[scale ?? "passfail"].find((o) => o.grade === grade);
}

const ORDER: RiskLevel[] = ["low", "medium", "high", "critical"];

/** "Attention" is at most medium risk, "Fix now" at least high; otherwise the item's own risk. */
export function riskForGrade(risk: RiskLevel, grade?: string): RiskLevel {
  if (grade === "consider") return ORDER[Math.min(ORDER.indexOf(risk), 1)];
  if (grade === "immediate") return ORDER[Math.max(ORDER.indexOf(risk), 2)];
  return risk;
}

/** Items grouped by section, in checklist order. */
export function bySection<T extends { section?: string }>(items: T[]) {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = item.section ?? "Checks";
    map.set(key, [...(map.get(key) ?? []), item]);
  }
  return [...map].map(([name, list]) => ({ name, items: list }));
}
