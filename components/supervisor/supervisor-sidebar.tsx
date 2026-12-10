"use client";

import { SideNav, type SideGroup } from "@/components/worker/side-nav";
import {
  IconAlertTriangle,
  IconBuilding,
  IconCamera,
  IconCheckShield,
  IconClipboardCheck,
  IconFileCheck,
  IconFileText,
  IconHome,
  IconSettings,
  IconSiren,
  IconUser,
  IconUsers,
  IconWrench,
} from "@/components/ui/icons";

/**
 * The supervisor's sidebar on large screens: today's work first (check-ins to approve,
 * fixes to sign off, jobs to hand out), then the site, then their own settings.
 */
export function SupervisorSidebar({
  badges,
  modules,
  person,
}: {
  badges: { checkIns: number; toApprove: number; toAssign: number };
  modules: { incidents: boolean; compliance: boolean };
  person: { name: string; initials: string; role: string };
}) {
  const groups: SideGroup[] = [
    {
      title: "Today",
      items: [
        { href: "/dashboard", label: "Dashboard", Icon: IconHome, match: ["/dashboard"] },
        { href: "/check-ins", label: "Check-ins", Icon: IconCamera, match: ["/check-ins"], badge: badges.checkIns, badgeTone: "hivis" },
        { href: "/corrective-actions", label: "Fixes", Icon: IconClipboardCheck, match: ["/corrective-actions", "/work"], badge: badges.toApprove },
        { href: "/assign", label: "To assign", Icon: IconWrench, match: ["/assign"], badge: badges.toAssign },
      ],
    },
    {
      title: "Site",
      items: [
        { href: "/pre-task-plans", label: "Pre-task plans", Icon: IconFileCheck, match: ["/pre-task-plans"] },
        { href: "/inspections", label: "Inspections", Icon: IconFileText, match: ["/inspections"] },
        { href: "/daily-report", label: "Daily report", Icon: IconFileCheck, match: ["/daily-report", "/daily-reports"] },
        { href: "/projects", label: "Sites", Icon: IconBuilding, match: ["/projects"] },
        ...(modules.compliance ? [{ href: "/compliance", label: "Compliance", Icon: IconCheckShield, match: ["/compliance"] }] : []),
        ...(modules.incidents ? [{ href: "/incidents", label: "Incidents", Icon: IconAlertTriangle, match: ["/incidents"] }] : []),
        { href: "/discipline", label: "Disciplinary", Icon: IconUsers, match: ["/discipline"] },
        { href: "/emergency", label: "Emergency", Icon: IconSiren, match: ["/emergency"], tone: "critical" as const },
      ],
    },
    {
      title: "You",
      items: [
        { href: "/settings/profile", label: "Profile", Icon: IconUser, match: ["/settings/profile"] },
        { href: "/more", label: "More", Icon: IconSettings, match: ["/more", "/settings"] },
      ],
    },
  ];
  return <SideNav groups={groups} person={person} />;
}
