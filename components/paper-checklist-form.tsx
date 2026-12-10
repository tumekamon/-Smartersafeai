"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import Link from "next/link";
import { submitInspection } from "@/lib/actions/inspections";
import { ANSWER_SCALES } from "@/lib/checklist-answers";
import { localDateTimeParts } from "@/lib/format";
import { CrewPicker } from "@/components/forms/crew-picker";
import { FileField } from "@/components/forms/attachments";
import { FIELD } from "@/components/forms/use-form-action";
import { IconX } from "@/components/ui/icons";
import type { InspectionTemplate, Project, User } from "@/lib/types";

/**
 * A checklist the crew did on paper: upload the scan, say who signed it and list what
 * failed. The failures become hazards to assign, exactly as if it was done on the phone.
 */
export function PaperChecklistForm({ project, templates, crew }: { project: Project; templates: InspectionTemplate[]; crew: User[] }) {
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "");
  const [failed, setFailed] = useState<Record<string, string>>({});
  const [state, action, pending] = useActionState(submitInspection, undefined);
  const today = localDateTimeParts().date;
  const template = templates.find((t) => t.id === templateId);
  if (!template) return <p className="card p-6 text-sm text-body">There are no checklists yet.</p>;
  const scale = ANSWER_SCALES[template.answerScale ?? "passfail"];
  const grade = (value: "pass" | "fail" | "na") => scale.find((o) => o.value === value)!.grade;

  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  }

  return (
    <form onSubmit={send} className="mx-auto flex max-w-3xl flex-col gap-5">
      <Link href={`/projects/${project.id}/inspections/new`} className="ds-back self-start">Checklists</Link>
      <header className="flex flex-col gap-1.5">
        <span className="eyebrow">{project.shortName}</span>
        <h1 className="disp text-[32px] leading-tight">Upload a paper checklist</h1>
        <p className="text-[15px] text-body">Done on paper with the group? Photograph or scan it and add it here.</p>
      </header>
      <input type="hidden" name="projectId" value={project.id} />
      <input type="hidden" name="paperMode" value="1" />
      {template.checklist.map((i) => (
        <span key={i.id} hidden>
          <input type="hidden" name={`response_${i.id}`} value={i.id in failed ? grade("fail") : grade(i.sectionOptional ? "na" : "pass")} />
          {i.id in failed && <input type="hidden" name={`note_${i.id}`} value={failed[i.id]} />}
        </span>
      ))}

      <section className="card grid gap-4 p-5 sm:grid-cols-2" aria-label="Checklist">
        <label className="block text-sm sm:col-span-2">
          <span className="mb-1.5 block font-bold">Which checklist?</span>
          <select name="templateId" value={templateId} onChange={(e) => { setTemplateId(e.target.value); setFailed({}); }} className={FIELD}>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-bold">Date it was done</span>
          <input type="date" name="doneOn" required max={today} defaultValue={today} className={FIELD} />
        </label>
        {template.equipment && (
          <label className="block text-sm">
            <span className="mb-1.5 block font-bold">Equipment number</span>
            <input name="assetTag" required maxLength={40} className={FIELD} />
          </label>
        )}
        {([["level", "Level", project.levels], ["zone", "Zone", project.zones]] as const).map(([name, label, list]) => (
          <label key={name} className="block text-sm">
            <span className="mb-1.5 block font-bold">{label}</span>
            <select name={name} className={FIELD}>
              {list.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        ))}
        {(template.fields ?? []).map((f) => (
          <label key={`${template.id}-${f.id}`} className="block text-sm">
            <span className="mb-1.5 block font-bold">{f.label}</span>
            {f.kind === "text" ? (
              <input name={`field_${f.id}`} required={f.required} maxLength={300} className={FIELD} />
            ) : (
              <select name={`field_${f.id}`} required={f.required} defaultValue="" className={FIELD}>
                <option value="" disabled>Pick one…</option>
                {(f.options ?? ["Yes", "No"]).map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            )}
          </label>
        ))}
        <div className="sm:col-span-2">
          <FileField name="paper" label="Photos or scan of the paper checklist" required />
        </div>
      </section>

      <section className="card space-y-3 p-5" aria-label="What failed">
        <h2 className="text-lg font-bold">Did anything fail?</h2>
        <p className="text-sm text-body">
          Add each failed check. The rest are recorded as passed{template.checklist.some((i) => i.sectionOptional) ? ", and trades that may not be on site as N/A" : ""}.
        </p>
        <select
          aria-label="Add a failed check"
          value=""
          onChange={(e) => e.target.value && setFailed({ ...failed, [e.target.value]: "" })}
          className={FIELD}
        >
          <option value="">Add a failed check…</option>
          {template.checklist.filter((i) => !(i.id in failed)).map((i) => (
            <option key={i.id} value={i.id}>{i.section ? `${i.section}: ` : ""}{i.label}</option>
          ))}
        </select>
        {Object.keys(failed).map((id) => {
          const item = template.checklist.find((i) => i.id === id)!;
          return (
            <div key={id} className="rounded-xl border border-border p-3">
              <div className="flex items-start justify-between gap-3">
                <span className="text-sm font-semibold">{item.label}</span>
                <button type="button" aria-label={`Remove ${item.label}`} className="flex h-9 w-9 shrink-0 items-center justify-center" onClick={() => setFailed(Object.fromEntries(Object.entries(failed).filter(([k]) => k !== id)))}>
                  <IconX width={15} height={15} />
                </button>
              </div>
              <input required aria-label={`What's wrong: ${item.label}`} placeholder="What's wrong?" maxLength={300} value={failed[id]} onChange={(e) => setFailed({ ...failed, [id]: e.target.value })} className={FIELD} />
            </div>
          );
        })}
      </section>

      <section className="card space-y-3 p-5" aria-label="Who took part">
        <h2 className="text-lg font-bold">Who signed the paper copy?</h2>
        <CrewPicker people={crew} name="signerId" />
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Comments (optional)</span>
          <textarea name="comment" rows={2} maxLength={600} className={FIELD} />
        </label>
      </section>

      {state?.error && <p role="alert" className="form-error">{state.error}</p>}
      <button type="submit" disabled={pending} className="ds-btn ds-btn-primary min-h-14 w-full text-base">{pending ? "Uploading…" : "Upload checklist"}</button>
    </form>
  );
}
