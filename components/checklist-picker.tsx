import Link from "next/link";
import type { ChecklistCadence, InspectionTemplate, Project } from "@/lib/types";
import { bySection } from "@/lib/checklist-answers";
import { IconCalendar, IconCheckShield, IconChevronLeft, IconClipboardCheck, IconWrench } from "@/components/ui/icons";

const GROUPS: { cadence: ChecklistCadence; label: string; Icon: typeof IconCalendar }[] = [
  { cadence: "daily", label: "Every day", Icon: IconClipboardCheck },
  { cadence: "before_use", label: "Before work starts", Icon: IconWrench },
  { cadence: "weekly", label: "Every week", Icon: IconCalendar },
  { cadence: "as_needed", label: "When needed", Icon: IconCheckShield },
];

/** Choose a checklist: large tiles grouped by how often they are run. */
export function ChecklistPicker({
  project,
  templates,
  back,
}: {
  project: Project;
  templates: InspectionTemplate[];
  back: { href: string; label: string };
}) {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <Link href={back.href} className="ds-back self-start">
          <IconChevronLeft width={18} height={18} /> {back.label}
        </Link>
        <span className="eyebrow">{project.shortName}</span>
        <h1 className="disp text-[34px] leading-none">Run a checklist</h1>
        <Link href={`/projects/${project.id}/inspections/upload`} className="flex min-h-11 items-center self-start text-[15px] font-semibold text-brand hover:underline">
          Done on paper? Upload it
        </Link>
      </header>

      {GROUPS.map(({ cadence, label, Icon }) => {
        const list = templates.filter((t) => (t.cadence ?? "daily") === cadence);
        if (!list.length) return null;
        return (
          <section key={cadence} className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">{label}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((t) => {
                const sections = bySection(t.checklist).length;
                return (
                  <li key={t.id}>
                    <Link
                      href={`/projects/${project.id}/inspections/new?templateId=${t.id}`}
                      className="wk-card flex h-full min-h-[132px] flex-col gap-3 p-4 transition-colors hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                    >
                      <span className="wk-icon">
                        <Icon width={20} height={20} />
                      </span>
                      <span className="flex flex-1 flex-col gap-1">
                        <span className="text-base font-semibold leading-snug">{t.name}</span>
                        {t.description && <span className="text-sm text-body">{t.description}</span>}
                      </span>
                      <span className="text-[13px] text-body">
                        {t.checklist.length} checks{sections > 1 ? ` · ${sections} sections` : ""}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
