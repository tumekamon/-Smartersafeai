import { bySection } from "@/lib/checklist-answers";
import type { FormAnswer } from "@/lib/types";

/** Precautions as they were confirmed, for a finished plan or permit. */
export function Answers({ answers }: { answers: FormAnswer[] }) {
  return bySection(answers).map((s) => (
    <div key={s.name} className="py-2">
      <h3 className="eyebrow mb-1">{s.name}</h3>
      <ul className="divide-y divide-border">
        {s.items.map((a) => (
          <li key={a.itemId} className="flex justify-between gap-4 py-2 text-sm">
            <span>{a.label}</span>
            <span className={`shrink-0 font-semibold ${a.value === "yes" ? "tone-good" : "text-muted"}`}>{a.value === "yes" ? "Yes" : "N/A"}</span>
          </li>
        ))}
      </ul>
    </div>
  ));
}
