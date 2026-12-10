"use client";

import { use, useState } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { useCurrentUser } from "@/lib/dal";
import { sitesFor, worksOnSite } from "@/lib/scope";
import { getCapabilities } from "@/lib/authz";
import { formTemplate, listUsers } from "@/lib/db";
import { createPermitAction } from "@/lib/actions/compliance";
import { PERMIT_TYPES } from "@/lib/checklist-library";
import { localDateTimeParts } from "@/lib/format";
import { FIELD, useFormAction } from "@/components/forms/use-form-action";
import { FormChecks } from "@/components/forms/form-checks";
import { NoSiteNotice } from "@/components/site/no-site-notice";
import { IconFileCheck } from "@/components/ui/icons";
import type { PermitType, User } from "@/lib/types";

/** Issue a permit: pick the type, then fill in that type's template (edited in Settings). */
export default function IssuePermitPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const user = useCurrentUser();
  const { type } = use(searchParams);
  if (!getCapabilities(user).canManageCompliance) redirect("/compliance");
  const picked = PERMIT_TYPES.find((t) => t === type);
  if (picked) return <PermitForm key={picked} user={user} type={picked} />;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <Link href="/compliance?tab=permits" className="ds-back self-start">Permits</Link>
      <h1 className="disp text-[32px] leading-tight">Issue a permit</h1>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PERMIT_TYPES.map((t) => {
          const template = formTemplate(user.companyId, "permit", t);
          return (
            <li key={t}>
              <Link href={`/compliance/permits/new?type=${encodeURIComponent(t)}`} className="wk-card flex h-full min-h-[132px] flex-col gap-3 p-4 transition-colors hover:border-brand">
                <span className="wk-icon"><IconFileCheck width={20} height={20} /></span>
                <span className="flex flex-1 flex-col gap-1">
                  <span className="text-base font-semibold">{t}</span>
                  {template?.description && <span className="text-sm text-body">{template.description}</span>}
                </span>
                <span className="text-[13px] text-body">{template?.checklist.length ?? 0} precautions</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const inputTime = (d: Date) => {
  const { date, time } = localDateTimeParts(d);
  return `${date}T${time}`;
};

function PermitForm({ user, type }: { user: User; type: PermitType }) {
  const sites = sitesFor(user).filter((s) => s.status === "active");
  const [siteId, setSiteId] = useState(sites[0]?.id ?? "");
  const [now] = useState(() => new Date());
  const { onSubmit, pending, error } = useFormAction(createPermitAction);
  const site = sites.find((s) => s.id === siteId);
  const template = formTemplate(user.companyId, "permit", type);
  if (!site) return <NoSiteNotice action="issue a permit" />;
  const crew = listUsers(user.companyId).filter((u) => site.crewIds.includes(u.id) && worksOnSite(u, site));
  const watched = type === "Hot Work" || type === "Confined Space";

  return (
    <form onSubmit={onSubmit} className="mx-auto flex max-w-3xl flex-col gap-5">
      <Link href="/compliance/permits/new" className="ds-back self-start">Permit types</Link>
      <header className="flex flex-col gap-1.5">
        <h1 className="disp text-[32px] leading-tight">{type} permit</h1>
        <p className="text-[15px] text-body">Every precaution must be in place. Any &ldquo;No&rdquo; and the permit can&apos;t be issued.</p>
      </header>
      <input type="hidden" name="type" value={type} />

      <section className="card space-y-4 p-5" aria-label="The work">
        <h2 className="text-lg font-bold">The work</h2>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">What is being done</span>
          <input name="description" required maxLength={160} placeholder={template?.description} className={FIELD} />
        </label>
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
              <select name={name} className={FIELD}>
                {list.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">Starts</span>
            <input type="datetime-local" name="startsAt" required defaultValue={inputTime(now)} className={FIELD} />
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">Expires</span>
            <input type="datetime-local" name="expiresAt" required defaultValue={inputTime(new Date(now.getTime() + 8 * 3_600_000))} className={FIELD} />
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">{type === "Confined Space" ? "Attendant" : type === "Hot Work" ? "Fire watch" : "Safety watch (optional)"}</span>
            <select key={site.id} name="attendantId" required={watched} defaultValue="" className={FIELD}>
              <option value="">{watched ? "Pick someone…" : "None"}</option>
              {crew.map((p) => (
                <option key={p.id} value={p.id}>{p.firstName} {p.lastName}</option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {(template?.fields ?? []).length > 0 && (
        <section className="card grid gap-4 p-5 sm:grid-cols-2" aria-label="Details">
          {template!.fields!.map((f) => (
            <label key={f.id} className="block text-sm">
              <span className="mb-1.5 block font-medium">{f.label}</span>
              {f.kind === "text" ? (
                <input name={`field_${f.id}`} required={f.required} maxLength={160} className={FIELD} />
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
        </section>
      )}

      <FormChecks template={template} />
      {error && <p role="alert" className="form-error">{error}</p>}
      <button type="submit" disabled={pending} className="ds-btn ds-btn-primary min-h-14 w-full text-base">
        {pending ? "Issuing…" : "Issue permit"}
      </button>
    </form>
  );
}
