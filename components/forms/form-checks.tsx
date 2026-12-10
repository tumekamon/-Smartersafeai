import { bySection } from "@/lib/checklist-answers";
import type { InspectionTemplate } from "@/lib/types";

/** The precautions of a pre-task plan or permit: Yes / No / N/A for each, nothing assumed. */
export function FormChecks({ template }: { template?: InspectionTemplate }) {
  return bySection(template?.checklist ?? []).map((s) => (
    <section key={s.name} className="card p-5" aria-label={s.name}>
      <h2 className="border-b border-border pb-3 text-lg font-bold">{s.name}</h2>
      <ul className="divide-y divide-border">
        {s.items.map((i) => (
          <li key={i.id} role="group" aria-label={i.label} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <span className="text-[15px] font-medium">{i.label}</span>
            <span className="grid shrink-0 grid-cols-3 gap-2 sm:w-64">
              {[["yes", "Yes"], ["no", "No"], ["na", "N/A"]].map(([value, label]) => (
                <label key={value} className="tap-option">
                  <input type="radio" name={`check_${i.id}`} value={value} required className="sr-only" />
                  {label}
                </label>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  ));
}
