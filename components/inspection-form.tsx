"use client";

import Link from "next/link";
import { startTransition, useActionState, useRef, useState, type FormEvent } from "react";
import { submitInspection } from "@/lib/actions/inspections";
import { ANSWER_SCALES, answerOption, bySection } from "@/lib/checklist-answers";
import type { InspectionTemplate, Project, User } from "@/lib/types";
import { IconCamera, IconCheck, IconChevronLeft, IconSparkle } from "@/components/ui/icons";

const TONE = {
  good: "var(--status-good)",
  warning: "var(--status-warning)",
  critical: "var(--status-critical)",
  neutral: "var(--status-neutral)",
} as const;

/**
 * Run a checklist, laid out like a point-of-sale screen: sections on the left, the current
 * section's checks with large buttons in the middle, and a running summary on the right.
 * On phones the sections become a scrolling strip and the summary follows the checks.
 * Every item must be answered: nothing is assumed to pass. A fail asks what's wrong and
 * becomes a finding. Only trades that may not be on site can be skipped as a section.
 */
export function InspectionForm({
  project,
  template,
  canAssign,
  machines,
  back,
  crew,
}: {
  project: Project;
  template: InspectionTemplate;
  /** This person hands out fixes themselves (supervisor, safety), so the wording says so. */
  canAssign: boolean;
  /** Machines on this site, for equipment checklists; `down` says why one must not be used. */
  machines: { tag: string; name: string; down?: string }[];
  back: { href: string; label: string };
  /** Crew who can do it together with this person (group checklist). */
  crew: User[];
}) {
  const sections = bySection(template.checklist);
  const scale = ANSWER_SCALES[template.answerScale ?? "passfail"];
  const [level, setLevel] = useState(project.levels[Math.min(2, project.levels.length - 1)]);
  const [zone, setZone] = useState(project.zones[0]);
  const [editWhere, setEditWhere] = useState(false);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [fields, setFields] = useState<Record<string, string>>({});
  const [machine, setMachine] = useState("");
  const [otherMachine, setOtherMachine] = useState(false);
  const [group, setGroup] = useState<string[]>([]);
  const [skipped, setSkipped] = useState<Record<string, boolean>>({});
  const [previews, setPreviews] = useState<{ name: string; url: string }[]>([]);
  const [state, action, pending] = useActionState(submitInspection, undefined);
  const top = useRef<HTMLDivElement>(null);

  const isSkipped = (item: { section?: string }) => !!skipped[item.section ?? "Checks"];
  const gradeOf = (item: { id: string; section?: string }) => (isSkipped(item) ? "na" : answers[item.id]);
  const valueOf = (item: { id: string; section?: string }) => answerOption(template.answerScale, gradeOf(item))?.value;

  const all = template.checklist;
  const answered = all.filter((i) => gradeOf(i)).length;
  const passes = all.filter((i) => valueOf(i) === "pass").length;
  const fails = all.filter((i) => valueOf(i) === "fail");
  const nas = all.filter((i) => valueOf(i) === "na").length;
  const left = all.length - answered;
  const missingNotes = fails.filter((i) => !notes[i.id]?.trim()).length;
  const missingFields = (template.fields ?? []).filter((f) => f.required && !fields[f.id]?.trim()).length;
  const needsMachine = !!template.equipment && !machine.trim();
  const down = machines.find((m) => m.tag === machine.trim().toUpperCase())?.down;
  const needsPhoto = template.evidenceRequirement === "required" && previews.length === 0;
  const ready = !left && !missingNotes && !missingFields && !needsMachine && !needsPhoto;
  const hint = left
    ? `${left} ${left === 1 ? "check" : "checks"} still to answer`
    : missingNotes
      ? `Say what's wrong on ${missingNotes} failed ${missingNotes === 1 ? "check" : "checks"}`
      : needsMachine
        ? "Choose the machine at the top"
      : missingFields
        ? "Fill in the details at the top"
        : needsPhoto
          ? "Add a photo"
          : "";

  const section = sections[current];
  const last = current === sections.length - 1;
  const canSkip = section.items.every((i) => i.sectionOptional);

  function go(index: number) {
    setCurrent(index);
    top.current?.scrollIntoView({ block: "start" });
  }

  // Sent by hand so a server error doesn't reset the form and lose the chosen photos.
  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ready || pending) return;
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  }

  return (
    <form onSubmit={send} className="flex flex-col gap-5">
      <input type="hidden" name="projectId" value={project.id} />
      <input type="hidden" name="templateId" value={template.id} />
      <input type="hidden" name="level" value={level} />
      <input type="hidden" name="zone" value={zone} />
      {all.map((i) => (
        <span key={i.id} hidden>
          <input type="hidden" name={`response_${i.id}`} value={gradeOf(i) ?? ""} />
          {!isSkipped(i) && <input type="hidden" name={`note_${i.id}`} value={notes[i.id] ?? ""} />}
        </span>
      ))}

      <header className="flex flex-col gap-3">
        <Link href={back.href} className="ds-back self-start">
          <IconChevronLeft width={18} height={18} /> {back.label}
        </Link>
        <span className="eyebrow">
          {project.shortName} · {answered} of {all.length} done
        </span>
        <h1 className="disp text-[34px] leading-none">{template.name}</h1>
        {template.aiAnalysisEnabled && (
          <span className="ai-chip self-start">
            <IconSparkle width={11} height={11} /> Photos get an AI check
          </span>
        )}
        <div className="h-1.5 rounded-full bg-tint" role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={all.length} aria-valuenow={answered}>
          <div className="h-1.5 rounded-full bg-brand transition-all" style={{ width: `${(answered / all.length) * 100}%` }} />
        </div>
      </header>

      <section aria-label="Details" className="wk-card flex flex-col gap-4 p-4">
        {editWhere ? (
          <div className="flex flex-col gap-3">
            {[
              { label: "Level", list: project.levels, value: level, set: setLevel },
              { label: "Zone", list: project.zones, value: zone, set: setZone },
            ].map((g) => (
              <div key={g.label} role="group" aria-label={g.label} className="flex flex-wrap items-center gap-2">
                <span className="w-full text-sm text-body">{g.label}</span>
                {g.list.map((v) => (
                  <button key={v} type="button" onClick={() => g.set(v)} aria-pressed={g.value === v} className="ds-chip">
                    {v}
                  </button>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <button type="button" onClick={() => setEditWhere(true)} className="flex min-h-11 items-center gap-3 text-left text-base font-medium">
            <span className="flex-1">
              {level} · {zone}
            </span>
            <span className="text-sm text-brand">Change</span>
          </button>
        )}
        {template.equipment && (
          <div role="group" aria-label="Machine" className="flex flex-col gap-2 border-t border-border pt-4">
            <span className="text-sm font-medium">Which machine?</span>
            <input type="hidden" name="assetTag" value={machine} />
            <span className="flex flex-wrap gap-2">
              {machines.filter((m) => m.name).map((m) => (
                <button
                  key={m.tag}
                  type="button"
                  aria-pressed={!otherMachine && machine === m.tag}
                  onClick={() => {
                    setOtherMachine(false);
                    setMachine(m.tag);
                  }}
                  className="ds-chip h-auto py-2"
                >
                  {m.tag} · {m.name}
                  {m.down && <span className="font-semibold"> (do not use)</span>}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={otherMachine}
                onClick={() => {
                  setOtherMachine(true);
                  setMachine("");
                }}
                className="ds-chip"
              >
                Other
              </button>
            </span>
            {otherMachine && <input aria-label="Equipment number" placeholder="Equipment number" maxLength={40} value={machine} onChange={(e) => setMachine(e.target.value)} className="ds-field" />}
            {down && (
              <p role="alert" className="text-sm font-medium tone-critical">
                Do not use this machine: {down}. A new check does not clear it; the fix has to be approved.
              </p>
            )}
          </div>
        )}
        {(template.fields ?? []).length > 0 && (
          <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-2">
            {template.fields!.map((f) =>
              f.kind === "text" ? (
                <label key={f.id} className="flex flex-col gap-1.5 text-sm font-medium">
                  {f.label}
                  {!f.required && <span className="sr-only"> (optional)</span>}
                  <input name={`field_${f.id}`} maxLength={300} value={fields[f.id] ?? ""} onChange={(e) => setFields((x) => ({ ...x, [f.id]: e.target.value }))} placeholder={f.required ? "" : "Optional"} className="ds-field font-normal" />
                </label>
              ) : (
                <div key={f.id} role="group" aria-label={f.label} className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium">{f.label}</span>
                  <input type="hidden" name={`field_${f.id}`} value={fields[f.id] ?? ""} />
                  <span className="flex flex-wrap gap-2">
                    {(f.options ?? ["Yes", "No"]).map((o) => (
                      <button key={o} type="button" aria-pressed={fields[f.id] === o} onClick={() => setFields((x) => ({ ...x, [f.id]: o }))} className="ds-chip">
                        {o}
                      </button>
                    ))}
                  </span>
                </div>
              )
            )}
          </div>
        )}
        {crew.length > 0 && (
          <details className="border-t border-border pt-3">
            <summary className="min-h-9 cursor-pointer text-sm font-medium">
              {group.length ? `Doing it as a group: you and ${group.length} more. Everyone signs at the end.` : "Doing this as a group?"}
            </summary>
            <div role="group" aria-label="Who is doing it with you" className="mt-2 flex flex-wrap gap-2">
              {crew.map((p) => (
                <button key={p.id} type="button" aria-pressed={group.includes(p.id)} onClick={() => setGroup((g) => (g.includes(p.id) ? g.filter((x) => x !== p.id) : [...g, p.id]))} className="ds-chip">
                  {p.firstName} {p.lastName}
                </button>
              ))}
            </div>
            {group.map((id) => (
              <input key={id} type="hidden" name="signerId" value={id} />
            ))}
          </details>
        )}
      </section>

      <div ref={top} className={`grid scroll-mt-20 items-start gap-5 ${sections.length > 1 ? "lg:grid-cols-[13rem_minmax(0,1fr)_16rem]" : "lg:grid-cols-[minmax(0,1fr)_16rem]"}`}>
        {sections.length > 1 && (
          <nav aria-label="Sections" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin] sm:-mx-6 sm:px-6 lg:sticky lg:top-24 lg:mx-0 lg:max-h-[calc(100vh-8rem)] lg:flex-col lg:gap-1 lg:overflow-y-auto lg:pl-0 lg:pr-1">
            {sections.map((s, n) => {
              const done = s.items.filter((i) => gradeOf(i)).length;
              const bad = s.items.filter((i) => valueOf(i) === "fail").length;
              const on = n === current;
              return (
                <button
                  key={s.name}
                  type="button"
                  onClick={() => go(n)}
                  aria-current={on ? "step" : undefined}
                  className={`flex min-h-12 shrink-0 items-center justify-between gap-3 rounded-xl border px-3.5 text-left text-sm font-medium ${on ? "border-brand bg-brand text-surface" : "border-border bg-surface"}`}
                >
                  <span className="whitespace-nowrap lg:whitespace-normal">{s.name}</span>
                  <span className={`shrink-0 text-[13px] tabular-nums ${on ? "" : bad ? "tone-critical" : "text-body"}`}>
                    {skipped[s.name] ? "Skipped" : bad ? `${bad} failed` : done === s.items.length ? <IconCheck width={16} height={16} strokeWidth={2.4} aria-label="Complete" /> : `${done}/${s.items.length}`}
                  </span>
                </button>
              );
            })}
          </nav>
        )}

        <section aria-label={section.name} className="wk-card flex min-w-0 flex-col p-4 sm:p-5">
          {sections.length > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <h2 className="text-xl font-semibold">{section.name}</h2>
              {canSkip && (
                <button type="button" aria-pressed={!!skipped[section.name]} onClick={() => setSkipped((s) => ({ ...s, [section.name]: !s[section.name] }))} className="ds-chip">
                  Not on site
                </button>
              )}
            </div>
          )}
          {skipped[section.name] ? (
            <p className="py-8 text-center text-sm text-body">All {section.items.length} checks are marked N/A.</p>
          ) : (
            <ol className="flex flex-col">
              {section.items.map((item) => {
                const grade = answers[item.id];
                return (
                  <li key={item.id} className="flex flex-col gap-3 border-b border-border py-4 last:border-b-0">
                    <span id={`q_${item.id}`} className="text-base font-medium">
                      {item.label}
                    </span>
                    <div role="radiogroup" aria-labelledby={`q_${item.id}`} className={`grid gap-2 ${scale.length === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
                      {scale.map((o) => {
                        const on = grade === o.grade;
                        return (
                          <label
                            key={o.grade}
                            className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border-[1.5px] px-2 text-center text-[15px] font-semibold has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-brand"
                            style={
                              on
                                ? { background: TONE[o.tone], borderColor: TONE[o.tone], color: "var(--surface)" }
                                : { background: "var(--surface)", borderColor: "color-mix(in srgb, var(--foreground) 20%, transparent)" }
                            }
                          >
                            <input type="radio" name={`ui_${item.id}`} checked={on} onChange={() => setAnswers((a) => ({ ...a, [item.id]: o.grade }))} className="sr-only" />
                            {o.label}
                          </label>
                        );
                      })}
                    </div>
                    {valueOf(item) === "fail" && (
                      <label className="flex flex-col gap-2">
                        <span className="text-sm font-medium tone-critical">What&apos;s wrong? {canAssign ? "You can assign the fix once you finish." : "Your supervisor will assign the fix."}</span>
                        <input
                          type="text"
                          value={notes[item.id] ?? ""}
                          onChange={(e) => setNotes((x) => ({ ...x, [item.id]: e.target.value }))}
                          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                          className="ds-field"
                          style={{ borderColor: "var(--status-critical)" }}
                        />
                      </label>
                    )}
                    {grade && valueOf(item) !== "fail" && (
                      <label className="flex flex-col gap-2">
                        <span className="text-sm font-medium text-body">Comment (optional)</span>
                        <input
                          type="text"
                          maxLength={300}
                          value={notes[item.id] ?? ""}
                          onChange={(e) => setNotes((x) => ({ ...x, [item.id]: e.target.value }))}
                          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                          className="ds-field"
                        />
                      </label>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          {sections.length > 1 && (
            <div className="flex justify-between gap-3 border-t border-border pt-4">
              <button type="button" disabled={current === 0} onClick={() => go(current - 1)} className="ds-btn ds-btn-outline min-h-12 px-5">
                Back
              </button>
              {!last && (
                <button type="button" onClick={() => go(current + 1)} className="ds-btn ds-btn-outline min-h-12 min-w-0 px-5">
                  <span className="truncate">Next: {sections[current + 1].name}</span>
                </button>
              )}
            </div>
          )}
        </section>

        <aside aria-label="Summary" className="wk-card flex flex-col gap-4 p-4 lg:sticky lg:top-24">
          <h2 className="text-base font-semibold">Summary</h2>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              { label: "Passed", n: passes, color: "var(--status-good)" },
              { label: "Failed", n: fails.length, color: "var(--status-critical)" },
              { label: "N/A", n: nas, color: "var(--muted-text)" },
            ].map((x) => (
              <div key={x.label} className="flex flex-col-reverse rounded-xl bg-surface-muted py-2.5">
                <dt className="text-xs text-body">{x.label}</dt>
                <dd className="text-2xl font-semibold tabular-nums" style={{ color: x.color }}>
                  {x.n}
                </dd>
              </div>
            ))}
          </dl>
          {fails.length > 0 && (
            <ul className="flex max-h-52 flex-col divide-y divide-border overflow-y-auto">
              {fails.map((i) => (
                <li key={i.id}>
                  <button type="button" onClick={() => go(sections.findIndex((s) => s.items.some((x) => x.id === i.id)))} className="flex min-h-11 w-full flex-col justify-center py-1.5 text-left text-sm">
                    <span className="font-medium">{i.hazard.title}</span>
                    <span className={notes[i.id]?.trim() ? "text-[13px] text-body" : "text-[13px] tone-critical"}>{notes[i.id]?.trim() || "Say what's wrong"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {template.evidenceRequirement !== "disabled" && (
            <div className="flex flex-col gap-2 border-t border-border pt-4">
              <span className="text-sm font-medium">Photos ({template.evidenceRequirement})</span>
              <div className="flex flex-wrap gap-2">
                {previews.map((p) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={p.url} src={p.url} alt={p.name} className="h-[68px] w-[68px] rounded-lg object-cover" />
                ))}
                <label className="flex h-[68px] w-[68px] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-[1.5px] border-dashed border-foreground/30 text-xs font-medium text-body has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-brand">
                  <IconCamera width={20} height={20} strokeWidth={1.8} />
                  {previews.length ? "Retake" : "Camera"}
                  <input
                    type="file"
                    name="evidence"
                    accept="image/*"
                    capture="environment"
                    multiple
                    className="sr-only"
                    onChange={(e) => setPreviews(Array.from(e.target.files ?? []).map((f) => ({ name: f.name, url: URL.createObjectURL(f) })))}
                  />
                </label>
              </div>
            </div>
          )}
          <label className="flex flex-col gap-1.5 border-t border-border pt-4 text-sm font-medium">
            Comments (optional)
            <textarea name="comment" rows={2} maxLength={600} className="ds-field py-2 font-normal" />
          </label>
          {state?.error && (
            <p role="alert" className="form-error">
              {state.error}
            </p>
          )}
          <button type="submit" disabled={pending || !ready} className="ds-btn ds-btn-primary w-full">
            {pending ? "Sending…" : fails.length ? `Finish · ${fails.length} ${fails.length === 1 ? "finding" : "findings"}` : "Finish and sign"}
          </button>
          {hint && <span className="text-center text-[13px] text-body">{hint}</span>}
        </aside>
      </div>
    </form>
  );
}
