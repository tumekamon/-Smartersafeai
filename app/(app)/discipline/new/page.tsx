"use client";

import { redirect } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { useCurrentUser } from "@/lib/dal";
import { sitesFor, worksOnSite } from "@/lib/scope";
import { canDiscipline, DISCIPLINE_CATEGORIES, disciplineFor, disciplinePeople, levelLabel, levelsFor } from "@/lib/discipline";
import { createDisciplineAction } from "@/lib/actions/forms";
import { localDateTimeParts, shortDate } from "@/lib/format";
import { FIELD, useFormAction } from "@/components/forms/use-form-action";
import type { User } from "@/lib/types";

export default function NewDisciplinePage() {
  const user = useCurrentUser();
  if (!canDiscipline(user)) redirect("/discipline");
  return <DisciplineForm user={user} />;
}

function DisciplineForm({ user }: { user: User }) {
  const people = disciplinePeople(user).sort((a, b) => a.lastName.localeCompare(b.lastName));
  const levels = levelsFor(user);
  const [userId, setUserId] = useState(people[0]?.id ?? "");
  const [level, setLevel] = useState("");
  const { onSubmit, pending, error } = useFormAction(createDisciplineAction);
  const person = people.find((p) => p.id === userId);
  const sites = person ? sitesFor(user).filter((s) => worksOnSite(person, s)) : [];
  const history = disciplineFor(user).filter((d) => d.userId === userId);
  const today = localDateTimeParts().date;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <Link href="/discipline" className="ds-back self-start">Disciplinary actions</Link>
      <h1 className="disp text-[32px] leading-tight">Record a disciplinary action</h1>
      <form onSubmit={onSubmit} className="card space-y-5 p-5">
        <label className="block text-sm">
          <span className="mb-1.5 block font-bold">Who is it about?</span>
          <select name="userId" required value={userId} onChange={(e) => setUserId(e.target.value)} className={FIELD}>
            {people.map((p) => (
              <option key={p.id} value={p.id}>{p.firstName} {p.lastName} · {p.title}</option>
            ))}
          </select>
        </label>
        {person && (
          <p className="rounded-xl bg-surface-muted p-3 text-sm">
            {history.length === 0
              ? `${person.firstName} has nothing on record.`
              : `Already on record: ${history.map((d) => `${levelLabel(d.level)} (${d.category}, ${shortDate(d.occurredOn)})`).join("; ")}`}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1.5 block font-bold">Site</span>
            <select key={userId} name="projectId" required className={FIELD}>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>{s.shortName}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block font-bold">Date it happened</span>
            <input type="date" name="occurredOn" required max={today} defaultValue={today} className={FIELD} />
          </label>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-bold">Type of action</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {levels.map((l) => (
              <label key={l.id} className="tap-option">
                <input type="radio" name="level" value={l.id} required checked={level === l.id} onChange={() => setLevel(l.id)} className="sr-only" />
                {l.label}
              </label>
            ))}
          </div>
          {levels.length < 5 && <p className="mt-2 text-[13px] text-body">Anything beyond a written warning is decided by the safety manager.</p>}
        </fieldset>
        {level === "suspension" && (
          <label className="block text-sm">
            <span className="mb-1.5 block font-bold">Days suspended</span>
            <input type="number" name="suspensionDays" required min={1} max={90} className={FIELD} />
          </label>
        )}
        <label className="block text-sm">
          <span className="mb-1.5 block font-bold">Reason</span>
          <select name="category" required defaultValue="" className={FIELD}>
            <option value="" disabled>Pick a reason…</option>
            {DISCIPLINE_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-bold">What happened</span>
          <textarea name="description" required rows={3} maxLength={600} placeholder="Only what was seen or proven." className={FIELD} />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-bold">What is expected from now on</span>
          <textarea name="expectation" required rows={3} maxLength={600} className={FIELD} />
        </label>
        {error && <p role="alert" className="form-error">{error}</p>}
        <button type="submit" disabled={pending} className="ds-btn ds-btn-primary min-h-14 w-full text-base">{pending ? "Saving…" : "Record it"}</button>
      </form>
    </div>
  );
}
