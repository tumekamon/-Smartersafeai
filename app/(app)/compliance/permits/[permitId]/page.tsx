"use client";

import { use } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { useCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import { getCompany, getPermit, getUser } from "@/lib/db";
import { accessibleProject } from "@/lib/scope";
import { permitState } from "@/lib/metrics";
import { PERMIT_STATE } from "@/lib/permits";
import { closePermitAction } from "@/lib/actions/forms";
import { shortDateTime } from "@/lib/format";
import { nowMs } from "@/lib/time";
import { Answers } from "@/components/forms/answers";
import { FIELD } from "@/components/forms/use-form-action";
import { PrintButton } from "@/components/print-button";

const name = (id?: string) => {
  const p = id ? getUser(id) : undefined;
  return p ? `${p.firstName} ${p.lastName}` : undefined;
};

/** One permit, to show on site, print, or close out when the work is done. */
export default function PermitPage({ params }: { params: Promise<{ permitId: string }> }) {
  const user = useCurrentUser();
  const { permitId } = use(params);
  const permit = getPermit(permitId);
  const site = accessibleProject(user, permit?.projectId);
  if (!permit || !site) notFound();

  const now = nowMs();
  const state = permitState(permit, now);
  const rows: [string, string | undefined][] = [
    ["Where", `${site.shortName} · ${permit.location.level} ${permit.location.zone}`],
    ["Valid", `${shortDateTime(permit.startsAt)} to ${shortDateTime(permit.expiresAt)}`],
    ["Issued by", name(permit.issuedById)],
    ["Approved by", name(permit.approvedById)],
    ["Watch or attendant", name(permit.attendantId)],
    ...(permit.details ?? []).map((d): [string, string] => [d.label, d.value]),
    ["Closed", permit.closedAt && `${shortDateTime(permit.closedAt)}${permit.closedById ? ` by ${name(permit.closedById)}` : ""}`],
    ["Close-out note", permit.closeNote],
  ];

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/compliance?tab=permits" className="ds-back">Permits</Link>
        <PrintButton />
      </div>
      <p className="hidden text-sm print:block">
        {getCompany(user.companyId)?.name} · {permit.type} permit · printed {shortDateTime(now)} by {user.firstName} {user.lastName}
      </p>
      <header className="flex flex-col gap-2">
        <span className={`badge self-start ${PERMIT_STATE[state].badge}`}>{PERMIT_STATE[state].label}</span>
        <span className="eyebrow">{permit.type} permit</span>
        <h1 className="disp text-[28px] leading-tight sm:text-[32px]">{permit.description}</h1>
      </header>
      <dl className="card px-5 py-2">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="flex flex-col gap-0.5 border-b border-border py-3 last:border-0 sm:flex-row sm:gap-4">
            <dt className="w-44 shrink-0 text-sm text-body">{k}</dt>
            <dd className="text-[15px] font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      {permit.answers && (
        <section className="card p-5" aria-label="Precautions"><Answers answers={permit.answers} /></section>
      )}
      {!permit.closedAt && state !== "upcoming" && getCapabilities(user).canManageCompliance && (
        <form action={closePermitAction} className="card space-y-3 p-5 print:hidden">
          <h2 className="text-lg font-bold">Close out</h2>
          <input type="hidden" name="permitId" value={permit.id} />
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" required className="mt-0.5 h-5 w-5" />
            The work is finished, the area is safe, and everyone is clear.
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">Note (optional)</span>
            <input name="closeNote" maxLength={300} className={FIELD} />
          </label>
          <button type="submit" className="ds-btn ds-btn-primary min-h-12 px-6 text-[15px]">Close permit</button>
        </form>
      )}
    </div>
  );
}
