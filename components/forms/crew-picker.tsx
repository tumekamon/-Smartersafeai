import type { User } from "@/lib/types";

/** Tick the people taking part. Uncontrolled checkboxes, all named `name`. */
export function CrewPicker({ people, name, picked = [] }: { people: User[]; name: string; picked?: string[] }) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {people.map((p) => (
        <label key={p.id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-1.5 text-[15px]">
          <input type="checkbox" name={name} value={p.id} defaultChecked={picked.includes(p.id)} className="h-5 w-5 shrink-0" />
          <span className="min-w-0">
            <span className="block truncate font-medium">{p.firstName} {p.lastName}</span>
            <span className="block truncate text-[13px] text-body">{p.title}</span>
          </span>
        </label>
      ))}
    </div>
  );
}
