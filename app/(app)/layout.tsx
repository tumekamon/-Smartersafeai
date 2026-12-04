"use client";

import { useCurrentUser } from "@/lib/dal";
import { countSiteIds, switchableSites, usesWorkingSite, workingSite, workingSites } from "@/lib/site-focus";
import { hiddenModules } from "@/lib/home-layout";
import { getCompany, listCorrectiveActions } from "@/lib/db";
import { findingsToAssign, findingsToReview } from "@/lib/to-assign";
import { getCapabilities } from "@/lib/authz";
import { brandVars } from "@/lib/color";
import { ManagerShell } from "@/components/manager/manager-shell";
import { OutboxSync } from "@/components/offline/outbox-sync";
import { unreadCount } from "@/lib/notifications";
import { isPlainWorker } from "@/components/nav-items";
import { WorkerShell } from "@/components/worker/worker-shell";
import { SupervisorShell } from "@/components/supervisor/supervisor-shell";
import { supervisorToday } from "@/lib/supervisor-summary";
import { sitesFor } from "@/lib/scope";
import { certSummary } from "@/lib/worker-summary";
import { nowMs } from "@/lib/time";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const user = useCurrentUser();
  const company = getCompany(user.companyId);
  const caps = getCapabilities(user);
  // Workers see one working site at a time; quick actions and badges follow it.
  const projects = workingSites(user).filter((p) => p.status === "active");
  const siteIds = new Set(projects.map((p) => p.id));
  const myOpen = listCorrectiveActions(user.companyId).filter((a) => a.assignedToId === user.id && a.status === "open");
  const current = usesWorkingSite(user) ? workingSite(user) : undefined;
  const siteSwitch = current
    ? {
        currentId: current.id,
        sites: switchableSites(user).map((p) => ({
          id: p.id,
          shortName: p.shortName,
          location: p.location,
          openTasks: myOpen.filter((a) => a.projectId === p.id).length,
        })),
      }
    : undefined;
  // The Work badge counts what this person must act on: findings to review for
  // safety professionals, their own open tasks for everyone else.
  // The Work badge is the sum of this person's own queues, the same numbers as the sidebar:
  // to review + to assign for safety professionals (the supervisor frame passes its own),
  // their open tasks for everyone else.
  const toReview = caps.canReviewFindings ? findingsToReview(user).length : 0;
  const toAssign = caps.canCreateCorrectiveActions && !caps.isReadOnly ? findingsToAssign(user).filter((f) => countSiteIds(user).has(f.projectId)).length : 0;
  const workBadge = caps.canReviewFindings
    ? toReview + toAssign
    : caps.isReadOnly
      ? 0
      : myOpen.filter((a) => !usesWorkingSite(user) || siteIds.has(a.projectId)).length;
  const navUser = { role: user.role, readOnly: user.readOnly, extraPermissions: user.extraPermissions };
  const hidden = hiddenModules(company, user);
  // Anyone who can submit field reports gets the yellow Report button (phone tab bar + desktop top bar).
  const canReport = caps.canSubmitInspections;
  // Worker phone screens follow the design canvas: no top bar, each screen carries its own header.
  const worker = isPlainWorker(navUser);
  const tenant = company ? (brandVars(company.primaryColor) as React.CSSProperties) : undefined;

  // A field worker gets their own frame: a sidebar on large screens, the tab bar below.
  if (worker) {
    return (
      <div className="tenant-theme" style={tenant}>
        <WorkerShell
          user={user}
          navUser={navUser}
          hidden={hidden}
          siteSwitch={siteSwitch}
          siteId={current?.id}
          taskBadge={workBadge}
          unread={unreadCount(user)}
          certsDue={certSummary(user, nowMs()).due.length}
          extras={<OutboxSync userId={user.id} />}
          menu={{
            site: current,
            sites: switchableSites(user),
            incidents: !hidden.includes("incidents"),
          }}
        >
          {children}
        </WorkerShell>
      </div>
    );
  }

  // A supervisor (L3) gets the same frame as the worker, with today's crew work in the sidebar.
  if (user.role === "SUPERVISOR" && !user.readOnly) {
    const today = supervisorToday(user, sitesFor(user).filter((p) => p.status === "active"), nowMs());
    return (
      <div className="tenant-theme" style={tenant}>
        <SupervisorShell
          user={user}
          navUser={navUser}
          hidden={hidden}
          workBadge={today.toApprove.length + today.toAssign.length}
          unread={unreadCount(user)}
          badges={{ checkIns: today.waiting.length, toApprove: today.toApprove.length, toAssign: today.toAssign.length }}
          extras={<OutboxSync userId={user.id} />}
        >
          {children}
        </SupervisorShell>
      </div>
    );
  }

  // Admin, safety manager and read-only accounts: the same sidebar frame as everyone
  // else. The badges are the same counts as the Work tabs (lib/to-assign.ts).
  return (
    <div className="tenant-theme" style={tenant}>
      <ManagerShell
        user={user}
        caps={caps}
        navUser={navUser}
        hidden={hidden}
        badges={{ toReview, toAssign }}
        workBadge={workBadge}
        unread={unreadCount(user)}
        canReport={canReport}
        extras={!caps.isReadOnly ? <OutboxSync userId={user.id} /> : undefined}
      >
        {children}
      </ManagerShell>
    </div>
  );
}
