import Link from "next/link";
import type { CorrectiveAction, RiskLevel } from "@/lib/types";
import { PRIORITY, PRIORITY_DOT, TASK_SOURCE, countdown, taskTitle } from "@/lib/tasks";
import { IconCheck, IconChevronRight, IconClock } from "@/components/ui/icons";

const PRIORITY_TAG: Record<RiskLevel, string> = {
  critical: "ds-tag-crit",
  high: "ds-tag-crit",
  medium: "ds-tag-warn",
  low: "ds-tag-info",
};

const dayLabel = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** "Due 11:30 today", "Due Thu 26 Nov". */
function dueText(a: CorrectiveAction, now: number) {
  if (a.dueAt) {
    const sameDay = new Date(a.dueAt).toDateString() === new Date(now).toDateString();
    return `Due ${clock(a.dueAt)}${sameDay ? " today" : `, ${dayLabel(a.dueAt)}`}`;
  }
  return `Due ${dayLabel(`${a.dueDate}T12:00:00`)}`;
}

export function PriorityTag({ level }: { level: RiskLevel }) {
  return (
    <span className={`ds-tag ${PRIORITY_TAG[level]} gap-1.5`}>
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
      {PRIORITY[level].label}
    </span>
  );
}

const GRID = "lg:grid lg:grid-cols-[0.5rem_minmax(0,1fr)_5.5rem_7rem_4.5rem_1rem] lg:gap-4";
const TONE = { critical: "tone-critical", warning: "tone-warning", neutral: "text-body" } as const;

/** Column heads for the full (table) layout on large screens. */
export function TaskTableHead() {
  return (
    <div
      aria-hidden="true"
      className={`hidden items-center border-b border-border bg-surface-muted/60 px-5 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted ${GRID}`}
    >
      <span />
      <span>Task</span>
      <span>Priority</span>
      <span>Where</span>
      <span className="text-right">Due</span>
      <span />
    </div>
  );
}

/**
 * One task, used everywhere a worker sees tasks. Kept quiet on purpose: a priority
 * dot, the task in one line, where it is, and how long is left. Who sent it, the
 * source and the full due date are on the task's own page.
 * - Full: a table row on large screens (dot · task · priority · where · due).
 * - Compact: always the two-line row (dashboard and site cards).
 */
export function TaskListRow({ task: a, now, compact = false }: { task: CorrectiveAction; now: number; compact?: boolean }) {
  const where = a.location ? `${a.location.level} · ${a.location.zone}` : undefined;
  const sentBack = a.status === "open" && !!a.sentBack;
  const wide = !compact;

  const right =
    a.status === "open" ? (
      (() => {
        const left = countdown(a, now);
        return <span className={`font-semibold ${TONE[left.tone]}`}>{left.text}</span>;
      })()
    ) : a.status === "completed" ? (
      <span className="inline-flex items-center gap-1 font-medium text-brand">
        <IconClock width={13} height={13} /> Checking
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 font-medium tone-good">
        <IconCheck width={13} height={13} strokeWidth={2.6} /> {a.status === "closed" ? "Closed" : "Approved"}
      </span>
    );

  return (
    <Link
      href={`/corrective-actions/${a.id}`}
      title={a.status === "open" ? dueText(a, now) : undefined}
      className={`group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-muted/70 sm:px-5 ${wide ? GRID : ""}`}
    >
      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: PRIORITY_DOT[a.priority] }} />
      <span className="sr-only">{PRIORITY[a.priority].label} priority.</span>

      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="line-clamp-2 text-[15px] font-medium group-hover:text-brand">{taskTitle(a)}</span>
        <span className={`truncate text-[13px] text-body ${wide ? "lg:hidden" : ""}`}>
          {sentBack && <span className="font-semibold tone-critical">Sent back · </span>}
          {where ?? TASK_SOURCE[a.source].label}
        </span>
        {wide && sentBack && <span className="hidden text-[13px] font-semibold tone-critical lg:block">Sent back</span>}
      </span>

      {wide && (
        <>
          <span className="hidden text-sm text-body lg:block">{PRIORITY[a.priority].label}</span>
          <span className="hidden truncate text-sm text-body lg:block">{where ?? "—"}</span>
        </>
      )}

      <span className="shrink-0 whitespace-nowrap text-right text-[13px]">{right}</span>
      <IconChevronRight width={16} height={16} className="hidden shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-foreground sm:block" />
    </Link>
  );
}
