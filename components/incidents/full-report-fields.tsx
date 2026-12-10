"use client";

import { useState } from "react";
import { INCIDENT_DOCS } from "@/lib/attachments";
import { FileField } from "@/components/forms/attachments";
import { FIELD } from "@/components/forms/use-form-action";
import { IconPlus } from "@/components/ui/icons";

/** The extra parts of a full incident report: OB number, witnesses, supporting documents. */
export function FullReportFields() {
  const [witnesses, setWitnesses] = useState(1);
  return (
    <>
      <input type="hidden" name="reportKind" value="full" />
      <label className="block text-sm">
        <span className="mb-1.5 block font-bold text-foreground/80">OB number (if it was entered in the occurrence book)</span>
        <input name="obNumber" maxLength={40} placeholder="e.g. OB 14/2026" className={FIELD} />
      </label>
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-bold text-foreground/80">Witnesses</legend>
        {Array.from({ length: witnesses }, (_, n) => (
          <div key={n} className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-2">
            <input name="witnessName" maxLength={80} aria-label={`Witness ${n + 1} name`} placeholder="Name" className={FIELD} />
            <input name="witnessContact" maxLength={80} aria-label={`Witness ${n + 1} phone or company`} placeholder="Phone or company" className={FIELD} />
            <textarea name="witnessStatement" rows={2} maxLength={600} aria-label={`Witness ${n + 1} statement`} placeholder="What they saw, in their words" className={`${FIELD} sm:col-span-2`} />
          </div>
        ))}
        {witnesses < 6 && (
          <button type="button" onClick={() => setWitnesses(witnesses + 1)} className="ds-btn ds-btn-outline min-h-11 px-4 text-sm">
            <IconPlus width={15} height={15} /> Add a witness
          </button>
        )}
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-bold text-foreground/80">Supporting documents</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {INCIDENT_DOCS.map((d) => (
            <FileField key={d.field} name={d.field} label={d.kind} />
          ))}
        </div>
        <p className="mt-2 text-[13px] text-body">Photos, PDF or Word. You can add more later.</p>
      </fieldset>
    </>
  );
}
