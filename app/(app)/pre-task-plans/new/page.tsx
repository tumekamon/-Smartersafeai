"use client";

import { use, useState } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { useCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import { formTemplate, listUsers } from "@/lib/db";
import { sitesFor, worksOnSite } from "@/lib/scope";
import { plansFor } from "@/lib/ptp";
import { createPlanAction } from "@/lib/actions/forms";
import { FIELD, useFormAction } from "@/components/forms/use-form-action";
import { FormChecks } from "@/components/forms/form-checks";
import { CrewPicker } from "@/components/forms/crew-picker";
import { NoSiteNotice } from "@/components/site/no-site-notice";
import { IconPlus } from "@/components/ui/icons";
import type { PreTaskPlan, User } from "@/lib/types";

export default function NewPlanPage({ searchParams }: { searchParams: Promise<{ project?: string; from?: string }> }) {
  const user = useCurrentUser();
  const sp = use(searchParams);
  if (!getCapabilities(user).canVerifyActions) redirect("/pre-task-plans");
  const source = plansFor(user).find((p) => p.id === sp.from);
  // Keyed, so copying an earlier plan starts the form again with its answers.
  return <PlanForm key={source?.id ?? "new"} user={user} source={source} project={sp.project} />;
}

/** The daily pre-task plan, filled in with the crew (the template is edited in Settings). */
function PlanForm({ user, source, project }: { user: User; source?: PreTaskPlan; project?: string }) {
  const sites = sitesFor(user).filter((s) => s.status === "active");
  const wanted = source?.projectId ?? project;
  const [siteId, setSiteId] = useState(sites.find((s) => s.id === wanted)?.id ?? sites[0]?.id ?? "");
  const [rows, setRows] = useState(source?.steps.length ?? 1);
  const { onSubmit, pending, error } = useFormAction(createPlanAction);
  const site = sites.find((s) => s.id === siteId);
  if (!site) return <NoSiteNotice action="start a pre-task plan" />;

  const crew = listUsers(user.companyId).filter((u) => u.id !== user.id && site.crewIds.includes(u.id) && worksOnSite(u, site));
  const last = plansFor(user).find((p) => p.projectId === site.id);
  const here = source?.projectId === site.id ? source : undefined;

  return (
    <form onSubmit={onSubmit} className="mx-auto flex max-w-3xl flex-col gap-5">
      <Link href="/pre-task-plans" className="ds-back self-start">Pre-task plans</Link>
      <header className="flex flex-col gap-1.5">
        <h1 className="disp text-[32px] leading-tight">Today&apos;s pre-task plan</h1>
        <p className="text-[15px] text-body">Go through it with the crew. Everyone you pick has to sign before it goes to safety.</p>
        {!source && last && (
          <Link href={`/pre-task-plans/new?from=${last.id}`} className="self-start text-sm font-semibold text-brand hover:underline">
            Same work as last time? Copy &ldquo;{last.task}&rdquo;
          </Link>
        )}
      </header>

      <section className="card space-y-4 p-5" aria-label="The work">
        <h2 className="text-lg font-bold">The work</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">Site</span>
            <select name="projectId" value={siteId} onChange={(e) => setSiteId(e.target.value)} className={FIELD}>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>{s.shortName}</option>
              ))}
            </select>
          </label>
          {([["level", "Level", site.levels], ["zone", "Zone", site.zones]] as const).map(([name, label, list]) => (
            <label key={`${site.id}-${name}`} className="block text-sm">
              <span className="mb-1.5 block font-medium">{label}</span>
              <select name={name} defaultValue={here?.location[name] ?? list[0]} className={FIELD}>
                {list.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">What are we doing today?</span>
          <input name="task" required maxLength={160} defaultValue={source?.task} placeholder="e.g. Pull feeders and terminate panel LP-3E" className={FIELD} />
        </label>
      </section>

      <section className="card space-y-4 p-5" aria-label="Steps, hazards and controls">
        <h2 className="text-lg font-bold">Steps, hazards and controls</h2>
        {Array.from({ length: rows }, (_, n) => {
          const s = source?.steps[n];
          return (
            <fieldset key={n} className="grid gap-3 border-b border-border pb-4 last:border-0 last:pb-0 sm:grid-cols-3">
              <legend className="eyebrow mb-2">Step {n + 1}</legend>
              {([["step", "What we do", s?.step], ["hazard", "What could hurt us", s?.hazard], ["control", "How we prevent it", s?.control]] as const).map(([name, label, value]) => (
                <label key={name} className="block text-sm">
                  <span className="mb-1.5 block font-medium">{label}</span>
                  <textarea name={name} rows={2} required={n === 0} maxLength={160} defaultValue={value} className={FIELD} />
                </label>
              ))}
            </fieldset>
          );
        })}
        {rows < 10 && (
          <button type="button" onClick={() => setRows(rows + 1)} className="ds-btn ds-btn-outline min-h-11 px-4 text-sm">
            <IconPlus width={15} height={15} /> Add a step
          </button>
        )}
      </section>

      <FormChecks template={formTemplate(user.companyId, "ptp")} />

      <section className="card space-y-3 p-5" aria-label="Crew">
        <h2 className="text-lg font-bold">Who is doing this work?</h2>
        <p className="text-sm text-body">You sign too, as the person leading it.</p>
        <CrewPicker key={site.id} people={crew} name="crewId" picked={here?.signoffs.map((s) => s.userId)} />
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Anything else the crew should know (optional)</span>
          <textarea name="note" rows={2} maxLength={400} className={FIELD} />
        </label>
      </section>

      {error && <p role="alert" className="form-error">{error}</p>}
      <button type="submit" disabled={pending} className="ds-btn ds-btn-primary min-h-14 w-full text-base">
        {pending ? "Saving…" : "Save and collect signatures"}
      </button>
    </form>
  );
}
