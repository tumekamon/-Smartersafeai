"use client";

import Link from "next/link";
import type { User } from "@/lib/types";
import type { Capabilities } from "@/lib/authz";
import { listCorrectiveActions, listFindings, listInspections } from "@/lib/db";
import { nowMs } from "@/lib/time";
import { weekStart, isChecklist } from "@/lib/metrics";
import { siteIdsFor } from "@/lib/scope";
import { countSiteIds } from "@/lib/site-focus";
import { IconClipboardCheck, IconSparkle, IconWrench } from "@/components/ui/icons";
import { findingsToAssign, findingsToReview } from "@/lib/to-assign";
import { isOwnFix } from "@/lib/tasks";

type WorkTab = "review" | "assign" | "inspections" | "fixes";

/** The review queue, inspections and fixes as one "Work" area, shown as large tabs. */
/** `sites` narrows the counts (a worker's working site); defaults to all of the person's sites. */
export function workTabsFor(user: User, caps: Capabilities, sites: Set<string> = siteIdsFor(user)) {
  // Workers see only their own tasks unless given extra rights over fixes or reviews.
  const tasksOnly = user.role === "WORKER" && !caps.canVerifyActions && !caps.canReviewFindings;
  const tabs: { id: WorkTab; href: string; label: string; count?: number; Icon: typeof IconSparkle }[] = [];
  if (caps.canReviewFindings) {
    const pending = findingsToReview(user).length;
    tabs.push({ id: "review", href: "/review", label: "To review", count: pending, Icon: IconSparkle });
  }
  // Flow rule 2: confirmed hazards wait here until someone is picked to fix them.
  if (caps.canCreateCorrectiveActions && !caps.isReadOnly) {
    const toAssign = findingsToAssign(user).filter((f) => sites.has(f.projectId)).length;
    tabs.push({ id: "assign", href: "/assign", label: "To assign", count: toAssign, Icon: IconWrench });
  }
  if (!caps.isReadOnly && !tasksOnly) {
    const week = weekStart(nowMs());
    const recent = listInspections(user.companyId).filter((i) => sites.has(i.projectId) && isChecklist(i) && new Date(i.submittedAt).getTime() >= week).length;
    tabs.push({ id: "inspections", href: "/inspections", label: "Inspections this week", count: recent, Icon: IconClipboardCheck });
  }
  // The count matches what the Fixes page leads with for this person: a worker's open tasks,
  // a supervisor's fixes waiting for their sign-off (as in their sidebar), everyone else's in progress.
  const supervisor = user.role === "SUPERVISOR" && !caps.isReadOnly;
  const open = listCorrectiveActions(user.companyId).filter((a) =>
    !sites.has(a.projectId)
      ? false
      : tasksOnly
        ? a.assignedToId === user.id && a.status === "open"
        : supervisor
          ? a.status === "completed" && !isOwnFix(a, user.id)
          : a.status !== "closed"
  ).length;
  tabs.push({ id: "fixes", href: "/corrective-actions", label: tasksOnly ? "My tasks" : "Fixes", count: open, Icon: IconWrench });
  return tabs;
}

export function WorkTabs({ user, caps, active }: { user: User; caps: Capabilities; active: WorkTab }) {
  const tabs = workTabsFor(user, caps, countSiteIds(user));
  if (tabs.length < 2) return null;

  return (
    // Phones and tablets only: on large screens the sidebar has the same items and counts.
    <nav aria-label="Work" className="grid gap-2 lg:hidden" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
      {tabs.map(({ id, href, label, count, Icon }) => {
        const on = id === active;
        return (
          <Link
            key={id}
            href={href}
            aria-current={on ? "page" : undefined}
            className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2.5 text-center transition-colors sm:flex-row sm:gap-2.5 ${
              on ? "bg-foreground text-background" : "bg-surface text-foreground ring-1 ring-border hover:bg-surface-muted"
            }`}
          >
            <Icon width={20} height={20} strokeWidth={2} className="hidden sm:block" />
            {count !== undefined && <span className="text-2xl font-extrabold leading-none sm:text-xl">{count}</span>}
            <span className="text-xs font-bold sm:text-sm">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
