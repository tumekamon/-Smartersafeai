"use client";

import { use, useState } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { useCurrentUser } from "@/lib/dal";
import { getCompany, getProject, getUser } from "@/lib/db";
import { disciplineFor, levelLabel } from "@/lib/discipline";
import { acknowledgeDisciplineAction } from "@/lib/actions/forms";
import { shortDate, shortDateTime } from "@/lib/format";
import { nowMs } from "@/lib/time";
import { Signature, SignaturePad } from "@/components/forms/signature-pad";
import { FIELD } from "@/components/forms/use-form-action";
import { PrintButton } from "@/components/print-button";

const name = (id?: string) => {
  const p = id ? getUser(id) : undefined;
  return p ? `${p.firstName} ${p.lastName}` : "Unknown";
};

export default function DisciplineActionPage({ params }: { params: Promise<{ actionId: string }> }) {
  const user = useCurrentUser();
  const { actionId } = use(params);
  const [png, setPng] = useState("");
  const [comment, setComment] = useState("");
  const d = disciplineFor(user).find((x) => x.id === actionId);
  if (!d) notFound();

  const person = getUser(d.userId);
  const self = d.userId === user.id;
  const rows: [string, string][] = [
    ["Type", levelLabel(d.level) + (d.suspensionDays ? ` · ${d.suspensionDays} ${d.suspensionDays === 1 ? "day" : "days"}` : "")],
    ["Reason", d.category],
    ["Site", getProject(d.projectId)?.shortName ?? ""],
    ["Date it happened", shortDate(d.occurredOn)],
    ["What happened", d.description],
    ["What is expected", d.expectation],
    ["Issued by", `${name(d.issuedById)} · ${shortDateTime(d.issuedAt)}`],
  ];

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/discipline" className="ds-back">Disciplinary actions</Link>
        <PrintButton />
      </div>
      <p className="hidden text-sm print:block">
        {getCompany(user.companyId)?.name} · Disciplinary action · confidential · printed {shortDateTime(nowMs())}
      </p>
      <header className="flex flex-col gap-1">
        <span className="eyebrow">Disciplinary action</span>
        <h1 className="disp text-[30px] leading-tight">{name(d.userId)}</h1>
        <p className="text-sm text-body">{person?.title}</p>
      </header>
      <dl className="card px-5 py-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex flex-col gap-0.5 border-b border-border py-3 last:border-0 sm:flex-row sm:gap-4">
            <dt className="w-44 shrink-0 text-sm text-body">{k}</dt>
            <dd className="text-[15px]">{v}</dd>
          </div>
        ))}
      </dl>
      <section className="card space-y-3 p-5" aria-label="Acknowledgement">
        <h2 className="text-lg font-bold">Acknowledgement</h2>
        {d.acknowledgedAt ? (
          <>
            {d.refusedToSign ? (
              <p className="text-sm font-semibold tone-serious">{person?.firstName} refused to sign. Recorded by {name(d.witnessedById)}.</p>
            ) : (
              <Signature png={d.signature} name={name(d.userId)} />
            )}
            <p className="text-sm text-body">
              {shortDateTime(d.acknowledgedAt)}
              {!d.refusedToSign && d.witnessedById && ` on ${name(d.witnessedById)}'s device`}
            </p>
            {d.employeeComment && <p className="text-sm">&ldquo;{d.employeeComment}&rdquo;</p>}
          </>
        ) : (
          <>
            <div className="space-y-3 print:hidden">
              <p className="text-sm">
                {!self && <strong>Hand the device to {person?.firstName}. </strong>}
                Signing means I have received and read this. It does not mean I agree with it.
              </p>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Comment (optional)</span>
                <textarea rows={2} maxLength={400} value={comment} onChange={(e) => setComment(e.target.value)} className={FIELD} />
              </label>
              <SignaturePad label={`Signature box for ${name(d.userId)}`} onChange={setPng} />
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!png} onClick={() => acknowledgeDisciplineAction(d.id, { signature: png, comment })} className="ds-btn ds-btn-primary min-h-12 px-6 text-[15px]">
                  Sign
                </button>
                {!self && (
                  <button type="button" onClick={() => acknowledgeDisciplineAction(d.id, { refused: true, comment })} className="ds-btn ds-btn-outline min-h-12 px-5 text-[15px]">
                    {person?.firstName} refuses to sign
                  </button>
                )}
              </div>
            </div>
            <p className="hidden pt-6 text-sm print:block">Signature ______________________ Date ____________</p>
          </>
        )}
      </section>
    </div>
  );
}
