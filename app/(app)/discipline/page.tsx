"use client";

import Link from "next/link";
import { useCurrentUser } from "@/lib/dal";
import { getProject, getUser } from "@/lib/db";
import { canDiscipline, disciplineFor, levelLabel } from "@/lib/discipline";
import { shortDate } from "@/lib/format";
import { Avatar } from "@/components/ui/avatar";
import { IconChevronRight, IconPlus } from "@/components/ui/icons";

/** Disciplinary actions. Private: lib/discipline.ts decides who sees which. */
export default function DisciplinePage() {
  const user = useCurrentUser();
  const rows = disciplineFor(user);
  const issuer = canDiscipline(user);
  const waiting = rows.filter((d) => !d.acknowledgedAt).length;
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="disp text-[32px] leading-tight sm:text-[36px]">Disciplinary actions</h1>
          <p className="text-[15px] text-body">
            {issuer ? "Private: only safety, the person's supervisor and the person themselves can see these." : "Your own record. Only you, your supervisor and safety can see it."}
            {waiting > 0 && <strong> {waiting} not signed yet.</strong>}
          </p>
        </div>
        {issuer && (
          <Link href="/discipline/new" className="ds-btn ds-btn-primary min-h-12 px-5 text-[15px]">
            <IconPlus width={17} height={17} strokeWidth={2.4} /> Record an action
          </Link>
        )}
      </header>
      {rows.length === 0 ? (
        <p className="card p-8 text-center text-sm text-body">Nothing on record.</p>
      ) : (
        <ul className="card divide-y divide-border overflow-hidden">
          {rows.map((d) => {
            const person = getUser(d.userId);
            return (
              <li key={d.id}>
                <Link href={`/discipline/${d.id}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-surface-muted">
                  {person && <Avatar person={person} size={36} />}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold">{person?.firstName} {person?.lastName} · {levelLabel(d.level)}</span>
                    <span className="block text-[13px] text-body">{d.category} · {getProject(d.projectId)?.shortName} · {shortDate(d.occurredOn)}</span>
                  </span>
                  <span className={`badge ${!d.acknowledgedAt ? "badge-warning" : d.refusedToSign ? "badge-serious" : "badge-good"}`}>
                    {!d.acknowledgedAt ? "To sign" : d.refusedToSign ? "Refused to sign" : "Signed"}
                  </span>
                  <IconChevronRight width={18} height={18} className="shrink-0 text-muted" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
