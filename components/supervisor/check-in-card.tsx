import type { CheckIn, Project, User } from "@/lib/types";
import { reviewCheckInAction } from "@/lib/actions/check-in";
import { CHECK_IN_PPE, formatDistance } from "@/lib/check-in";
import { timeAgo } from "@/lib/format";
import { Avatar } from "@/components/ui/avatar";
import { EvidenceScene } from "@/components/viz/evidence-scene";
import { IconCheck, IconClock, IconMapPin, IconX } from "@/components/ui/icons";

const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** The check-in photo: the real one when uploaded, the seeded illustration otherwise. */
export function CheckInPhoto({ checkIn, className = "" }: { checkIn: CheckIn; className?: string }) {
  if (checkIn.photo.dataUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={checkIn.photo.dataUrl} alt="Check-in photo" className={`block w-full rounded-xl bg-black object-cover ${className}`} />;
  }
  return (
    <div className={`overflow-hidden rounded-xl ${className}`}>
      <EvidenceScene
        scene={checkIn.photo.scene ?? "vest"}
        title="PPE check-in"
        confidence={1}
        risk="low"
        fileName={checkIn.photo.fileName}
        capturedAt={checkIn.capturedAt}
        location=""
        showBoxes={false}
      />
    </div>
  );
}

/**
 * One check-in for the supervisor to decide on: who, when, where, what they ticked,
 * the photo, then Approve, or Reject with a reason the worker will read.
 * `compact` drops the photo to a thumbnail (dashboard).
 */
export function CheckInCard({ checkIn, worker, site, now, compact = false }: { checkIn: CheckIn; worker: User; site: Project; now: number; compact?: boolean }) {
  const missing = CHECK_IN_PPE.filter((p) => !checkIn.ppeConfirmed.includes(p));
  const where =
    checkIn.locationCheck === "inside" && checkIn.distanceM !== undefined
      ? `On site · ${formatDistance(checkIn.distanceM)} from centre`
      : "Site has no boundary set";
  const pending = checkIn.status === "pending";

  return (
    <article id={checkIn.id} className={`wk-card flex min-w-0 flex-col gap-4 p-4 sm:p-5 ${compact ? "" : "scroll-mt-24"}`}>
      <div className={compact ? "flex items-start gap-4" : "grid gap-4 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]"}>
        <CheckInPhoto checkIn={checkIn} className={compact ? "w-24 shrink-0 sm:w-28" : ""} />

        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <div className="flex items-center gap-3">
            <Avatar person={worker} size={36} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[15px] font-semibold">
                {worker.firstName} {worker.lastName}
              </span>
              <span className="truncate text-[13px] text-body">{worker.title}</span>
            </span>
            {checkIn.status === "approved" && <span className="ds-tag ds-tag-good">Approved</span>}
            {checkIn.status === "rejected" && <span className="ds-tag ds-tag-crit">Rejected</span>}
          </div>
          <ul className="flex flex-col gap-1 text-[13px] text-body">
            <li className="flex items-center gap-1.5">
              <IconClock width={13} height={13} className="shrink-0" />
              {clock(checkIn.capturedAt)} · {timeAgo(Date.parse(checkIn.submittedAt), now)}
            </li>
            <li className="flex items-center gap-1.5">
              <IconMapPin width={13} height={13} className="shrink-0" />
              <span className="truncate">
                {site.shortName} · {where}
              </span>
            </li>
            <li className={`flex items-center gap-1.5 ${missing.length ? "font-medium tone-critical" : ""}`}>
              <IconCheck width={13} height={13} strokeWidth={2.4} className="shrink-0" />
              {missing.length ? `Not ticked: ${missing.join(", ")}` : `All ${CHECK_IN_PPE.length} PPE items ticked`}
            </li>
          </ul>
          {checkIn.reviewNote && <p className="ds-note text-[13px]">&ldquo;{checkIn.reviewNote}&rdquo;</p>}
        </div>
      </div>

      {pending && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <form action={reviewCheckInAction} className="sm:order-2 sm:ml-auto">
            <input type="hidden" name="checkInId" value={checkIn.id} />
            <input type="hidden" name="decision" value="approved" />
            <button type="submit" className="ds-btn ds-btn-primary min-h-11 w-full px-5 text-[15px] sm:w-auto">
              <IconCheck width={16} height={16} strokeWidth={2.4} /> Approve
            </button>
          </form>
          <details className="group sm:order-1 sm:flex-1">
            <summary className="ds-btn ds-btn-outline min-h-11 w-full cursor-pointer list-none px-5 text-[15px] sm:w-auto [&::-webkit-details-marker]:hidden">
              <IconX width={16} height={16} strokeWidth={2.2} /> Reject
            </summary>
            <form action={reviewCheckInAction} className="mt-3 flex flex-col gap-2">
              <input type="hidden" name="checkInId" value={checkIn.id} />
              <input type="hidden" name="decision" value="rejected" />
              <label className="text-[13px] font-medium" htmlFor={`note-${checkIn.id}`}>
                What&apos;s wrong? {worker.firstName} will see this and check in again.
              </label>
              <textarea
                id={`note-${checkIn.id}`}
                name="note"
                required
                rows={2}
                maxLength={300}
                placeholder="e.g. No safety glasses in the photo."
                className="ds-field min-h-20 resize-y py-2.5"
              />
              <button type="submit" className="ds-btn min-h-11 bg-status-critical px-5 text-[15px] text-white">
                Send back to {worker.firstName}
              </button>
            </form>
          </details>
        </div>
      )}
    </article>
  );
}
