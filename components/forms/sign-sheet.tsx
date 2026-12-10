"use client";

import { useState } from "react";
import { addSignerAction, removeSignerAction, signAction, type SignKind } from "@/lib/actions/forms";
import { signedCount } from "@/lib/ptp";
import { getUser } from "@/lib/db";
import { shortDateTime } from "@/lib/format";
import { Signature, SignaturePad } from "@/components/forms/signature-pad";
import { Avatar } from "@/components/ui/avatar";
import type { SignOff, User } from "@/lib/types";

/**
 * Everyone signs against their name: each person on their own account, or one after
 * another on the lead's device (which is then recorded beside the signature).
 */
export function SignSheet({
  kind,
  id,
  title,
  statement,
  signoffs,
  user,
  canCollect,
  locked = false,
  crew,
}: {
  kind: SignKind;
  id: string;
  title: string;
  /** What signing means, shown above the pad. */
  statement: string;
  signoffs: SignOff[];
  user: User;
  /** The lead: may hand their device round, and add or take off people who haven't signed. */
  canCollect: boolean;
  locked?: boolean;
  /** People who can be added. */
  crew: User[];
}) {
  const [signing, setSigning] = useState<string>();
  const [png, setPng] = useState("");
  const [busy, setBusy] = useState(false);
  const done = signedCount(signoffs);
  const missing = crew.filter((p) => !signoffs.some((s) => s.userId === p.id));
  const name = (uid: string) => {
    const p = getUser(uid);
    return p ? `${p.firstName} ${p.lastName}` : "Unknown";
  };

  async function save(uid: string) {
    setBusy(true);
    await signAction(kind, id, uid, png);
    setBusy(false);
    setSigning(undefined);
    setPng("");
  }

  return (
    <section className="card p-5" aria-label={title}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold">{title}</h2>
        <span className={`text-sm font-semibold ${done === signoffs.length ? "tone-good" : "tone-warning"}`}>
          {done} of {signoffs.length} signed
        </span>
      </div>
      <ul className="mt-2 divide-y divide-border">
        {signoffs.map((s) => {
          const person = getUser(s.userId);
          const mine = s.userId === user.id;
          const open = signing === s.userId;
          const maySign = !locked && !user.readOnly && (mine || canCollect);
          return (
            <li key={s.userId} className="break-inside-avoid py-3">
              <div className="flex min-h-11 flex-wrap items-center gap-3">
                {person && <Avatar person={person} size={34} />}
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{name(s.userId)}</span>
                  <span className="block text-[13px] text-body">
                    {!s.signedAt
                      ? person?.title
                      : s.onPaper
                        ? "Signed on the paper copy"
                        : `Signed ${shortDateTime(s.signedAt)}${s.witnessedById ? ` on ${name(s.witnessedById)}'s device` : ""}`}
                  </span>
                </span>
                {s.signedAt ? (
                  <Signature png={s.signature} name={name(s.userId)} />
                ) : (
                  <>
                    <span className="hidden w-36 border-b border-foreground/50 print:block">&nbsp;</span>
                    {maySign && !open && (
                      <span className="flex items-center gap-3 print:hidden">
                        {canCollect && !mine && (
                          <button type="button" className="min-h-11 text-sm text-body hover:underline" onClick={() => removeSignerAction(kind, id, s.userId)} aria-label={`Not here: take ${name(s.userId)} off`}>
                            Not here
                          </button>
                        )}
                        <button
                          type="button"
                          className={`ds-btn min-h-11 px-5 text-sm ${mine ? "ds-btn-primary" : "ds-btn-outline"}`}
                          aria-label={mine ? "Sign your name" : `Sign: hand this device to ${name(s.userId)}`}
                          onClick={() => {
                            setSigning(s.userId);
                            setPng("");
                          }}
                        >
                          Sign
                        </button>
                      </span>
                    )}
                    {!maySign && <span className="badge badge-warning print:hidden">Not signed</span>}
                  </>
                )}
              </div>
              {open && !s.signedAt && (
                <div className="mt-3 flex flex-col gap-3 rounded-xl bg-surface-muted p-4 print:hidden">
                  <p className="text-sm">
                    {!mine && <strong>Hand the device to {person?.firstName}. </strong>}
                    {statement}
                  </p>
                  <SignaturePad label={`Signature box for ${name(s.userId)}`} onChange={setPng} />
                  <div className="flex gap-2">
                    <button type="button" disabled={!png || busy} onClick={() => save(s.userId)} className="ds-btn ds-btn-primary min-h-11 px-5 text-sm">
                      Save signature
                    </button>
                    <button type="button" onClick={() => setSigning(undefined)} className="ds-btn ds-btn-outline min-h-11 px-5 text-sm">
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!locked && canCollect && missing.length > 0 && (
        <select aria-label="Add someone" value="" onChange={(e) => e.target.value && addSignerAction(kind, id, e.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm sm:w-auto print:hidden">
          <option value="">Add someone…</option>
          {missing.map((p) => (
            <option key={p.id} value={p.id}>
              {p.firstName} {p.lastName} · {p.title}
            </option>
          ))}
        </select>
      )}
    </section>
  );
}
