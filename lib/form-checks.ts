import type { FormAnswer, InspectionTemplate } from "@/lib/types";

/**
 * Reads the precautions on a pre-task plan or permit. Every one needs an answer, and a
 * "No" stops the form: the work can't start until it is made safe.
 */
export function readFormChecks(formData: FormData, template?: InspectionTemplate): { answers: FormAnswer[]; error?: string } {
  const answers: FormAnswer[] = [];
  for (const item of template?.checklist ?? []) {
    const value = String(formData.get(`check_${item.id}`) ?? "");
    if (value === "no") return { answers, error: `"${item.label}" is answered No. Make it safe first; work can't start until then.` };
    if (value !== "yes" && value !== "na") return { answers, error: `Answer "${item.label}".` };
    answers.push({ itemId: item.id, label: item.label, section: item.section, value });
  }
  return { answers };
}
