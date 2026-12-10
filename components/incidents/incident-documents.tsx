"use client";

import { useRef, useState } from "react";
import { addIncidentDocumentsAction, removeIncidentDocumentAction } from "@/lib/actions/incidents";
import { INCIDENT_DOCS } from "@/lib/attachments";
import { AttachmentList, FileField } from "@/components/forms/attachments";
import { FIELD } from "@/components/forms/use-form-action";
import type { Incident } from "@/lib/types";

/** Supporting documents on an incident (OB extract, witness statements…), added at any time until it's closed. */
export function IncidentDocuments({ incident, canAdd }: { incident: Incident; canAdd: boolean }) {
  const form = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const files = incident.documents ?? [];
  if (files.length === 0 && !canAdd) return null;

  return (
    <section className="card space-y-3 p-5" aria-label="Supporting documents">
      <h2 className="text-lg font-bold">Supporting documents</h2>
      {files.length === 0 ? (
        <p className="text-sm text-body print:hidden">None yet. Add the OB extract, witness statements, photos or reports.</p>
      ) : (
        <AttachmentList files={files} onRemove={canAdd ? (id) => removeIncidentDocumentAction(incident.id, id) : undefined} />
      )}
      {canAdd && (
        <form
          ref={form}
          className="grid gap-3 border-t border-border pt-4 sm:grid-cols-[14rem_minmax(0,1fr)_auto] sm:items-end print:hidden"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            await addIncidentDocumentsAction(new FormData(e.currentTarget));
            setBusy(false);
            form.current?.reset();
          }}
        >
          <input type="hidden" name="incidentId" value={incident.id} />
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">What is it?</span>
            <select name="kind" className={FIELD}>
              {INCIDENT_DOCS.map((d) => (
                <option key={d.kind}>{d.kind}</option>
              ))}
            </select>
          </label>
          <FileField name="document" label="Photo, PDF or Word file" required />
          <button type="submit" disabled={busy} className="ds-btn ds-btn-outline min-h-12 px-5 text-[15px]">
            {busy ? "Adding…" : "Add"}
          </button>
        </form>
      )}
    </section>
  );
}
