import type { Inspection, InspectionTemplate } from "@/lib/types";
import { answerOption, bySection } from "@/lib/checklist-answers";
import { IconCheck, IconX } from "@/components/ui/icons";

/** A finished checklist: the details filled in, then each section, opened when something failed. */
export function ChecklistResults({ inspection, template }: { inspection: Inspection; template?: InspectionTemplate }) {
  const rows = inspection.responses.map((r) => {
    const item = template?.checklist.find((c) => c.id === r.itemId);
    return { ...r, label: item?.label ?? "Item", section: item?.section, answer: answerOption(template?.answerScale, r.grade) };
  });
  const sections = bySection(rows);
  const details = (template?.fields ?? []).filter((f) => inspection.details?.[f.id]);

  return (
    <div className="flex flex-col gap-3">
      {details.length > 0 && (
        <dl className="flex flex-col gap-1.5 border-b border-border pb-3 text-sm">
          {details.map((f) => (
            <div key={f.id} className="flex justify-between gap-4">
              <dt className="text-body">{f.label}</dt>
              <dd className="text-right font-medium">{inspection.details?.[f.id]}</dd>
            </div>
          ))}
        </dl>
      )}
      {sections.map((s) => {
        const failed = s.items.filter((r) => r.value === "fail").length;
        const scored = s.items.filter((r) => r.value !== "na").length;
        const list = (
          <ul className="flex flex-col divide-y divide-border">
            {s.items.map((r) => {
              const fail = r.value === "fail";
              const tone = fail ? "var(--status-critical)" : r.value === "pass" ? "var(--status-good)" : "var(--muted-text)";
              return (
                <li key={r.itemId} className="flex items-start gap-3 py-2.5">
                  <span
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                    style={{ background: `color-mix(in srgb, ${tone} 15%, var(--surface))`, color: tone }}
                  >
                    {fail ? <IconX width={11} height={11} strokeWidth={2.6} /> : r.value === "pass" ? <IconCheck width={11} height={11} strokeWidth={2.6} /> : <span className="text-[10px] font-bold">–</span>}
                  </span>
                  <span className="min-w-0 text-sm">
                    <span className={fail ? "font-medium" : "text-body"}>{r.label}</span>
                    {r.value === "na" && <span className="text-muted"> · N/A</span>}
                    {fail && r.answer && r.grade !== "fail" && <span className="tone-critical"> · {r.answer.label}</span>}
                    {r.note && <span className="mt-0.5 block text-[13px] text-body">&ldquo;{r.note}&rdquo;</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        );
        if (sections.length === 1) return <div key={s.name}>{list}</div>;
        return (
          <details key={s.name} open={failed > 0} className="border-b border-border last:border-b-0">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-semibold">
              {s.name}
              <span className={`text-[13px] font-medium ${failed ? "tone-critical" : "text-body"}`}>
                {failed ? `${failed} failed` : scored ? `${scored} passed` : "Not applicable"}
              </span>
            </summary>
            {list}
          </details>
        );
      })}
    </div>
  );
}
