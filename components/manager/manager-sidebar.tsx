"use client";

import { SideNav, type SideGroup, type SideItem } from "@/components/worker/side-nav";
import type { Capabilities } from "@/lib/authz";
import {
  IconAlertTriangle,
  IconBuilding,
  IconCheckShield,
  IconClipboardCheck,
  IconFileCheck,
  IconFileText,
  IconGauge,
  IconHome,
  IconSettings,
  IconSiren,
  IconSparkle,
  IconTrendUp,
  IconUser,
  IconUsers,
  IconWrench,
} from "@/components/ui/icons";

/**
 * The sidebar on large screens for the office roles: L1 Admin, L2 Safety Manager and
 * read-only (client) accounts. Same navy SideNav as the worker and supervisor, so every
 * role gets one consistent frame. Each item only shows when the person's capabilities
 * let them open that page, and the badges are the same counts as the Work tabs.
 */
export function ManagerSidebar({
  caps,
  isAdmin,
  badges,
  modules,
  person,
}: {
  caps: Capabilities;
  isAdmin: boolean;
  badges: { toReview: number; toAssign: number };
  modules: { incidents: boolean; compliance: boolean };
  person: { name: string; initials: string; role: string };
}) {
  const work: SideItem[] = [
    ...(caps.canReviewFindings
      ? [{ href: "/review", label: "To review", Icon: IconSparkle, match: ["/review"], badge: badges.toReview, badgeTone: "hivis" as const }]
      : []),
    ...(caps.canCreateCorrectiveActions && !caps.isReadOnly
      ? [{ href: "/assign", label: "To assign", Icon: IconWrench, match: ["/assign"], badge: badges.toAssign }]
      : []),
    ...(!caps.isReadOnly
      ? [
          { href: "/corrective-actions", label: "Fixes", Icon: IconClipboardCheck, match: ["/corrective-actions", "/work"] },
          { href: "/inspections", label: "Inspections", Icon: IconFileText, match: ["/inspections"] },
        ]
      : []),
  ];

  const sites: SideItem[] = [
    { href: "/projects", label: "Sites", Icon: IconBuilding, match: ["/projects"] },
    { href: "/pre-task-plans", label: "Pre-task plans", Icon: IconFileCheck, match: ["/pre-task-plans"] },
    ...(caps.canViewOrgDashboard ? [{ href: "/daily-reports", label: "Daily reports", Icon: IconFileCheck, match: ["/daily-reports", "/daily-report"] }] : []),
    ...(modules.compliance ? [{ href: "/compliance", label: "Compliance", Icon: IconCheckShield, match: ["/compliance"] }] : []),
    ...(modules.incidents ? [{ href: "/incidents", label: "Incidents", Icon: IconAlertTriangle, match: ["/incidents"] }] : []),
    ...(!caps.isReadOnly ? [{ href: "/discipline", label: "Disciplinary", Icon: IconUsers, match: ["/discipline"] }] : []),
    ...(caps.canViewReports ? [{ href: "/reports", label: "Reports", Icon: IconTrendUp, match: ["/reports"] }] : []),
    { href: "/emergency", label: "Emergency", Icon: IconSiren, match: ["/emergency"], tone: "critical" as const },
  ];

  const groups: SideGroup[] = isAdmin
    ? [
        {
          title: "Setup",
          items: [
            { href: "/dashboard", label: "Setup", Icon: IconHome, match: ["/dashboard"] },
            { href: "/settings/team", label: "Team", Icon: IconUsers, match: ["/settings/team"] },
            { href: "/settings", label: "Company & checklists", Icon: IconSettings, match: ["/settings", "/settings/home", "/settings/templates", "/settings/incident-form"] },
          ],
        },
        // The owner's safety picture is one tap away from Setup (design AP1).
        { title: "Safety", items: [{ href: "/dashboard?view=safety", label: "Safety overview", Icon: IconGauge, match: ["/dashboard?view=safety"] }, ...work] },
        { title: "Sites", items: sites },
        youGroup(["/more"]),
      ]
    : [
        { title: "Today", items: [{ href: "/dashboard", label: "Dashboard", Icon: IconHome, match: ["/dashboard"] }, ...work] },
        { title: "Sites", items: sites },
        youGroup(["/more", "/settings"]),
      ];
  return <SideNav groups={groups.filter((g) => g.items.length > 0)} person={person} />;
}

function youGroup(menuMatch: string[]): SideGroup {
  return {
    title: "You",
    items: [
      { href: "/settings/profile", label: "Profile", Icon: IconUser, match: ["/settings/profile"] },
      { href: "/more", label: "More", Icon: IconSettings, match: menuMatch },
    ],
  };
}
