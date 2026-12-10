"use client";

import { SideNav, type SideGroup } from "@/components/worker/side-nav";
import {
  IconBell,
  IconCamera,
  IconFileText,
  IconClipboardCheck,
  IconFileCheck,
  IconHome,
  IconMapPin,
  IconSettings,
  IconAlertTriangle,
  IconSiren,
} from "@/components/ui/icons";

/**
 * The worker's sidebar on large screens (CRM style): the SmartSafe lockup, the menu in
 * three groups, and the person at the bottom. Phones and tablets use the bottom tab bar.
 */
export function WorkerSidebar({
  siteId,
  taskBadge,
  unread,
  certsDue,
  incidents,
  person,
}: {
  siteId?: string;
  taskBadge: number;
  unread: number;
  certsDue: number;
  incidents: boolean;
  person: { name: string; initials: string; role: string };
}) {
  const groups: SideGroup[] = [
    {
      title: "Overview",
      items: [
        { href: "/dashboard", label: "My Day", Icon: IconHome, match: ["/dashboard", "/check-in"] },
        { href: "/corrective-actions", label: "My tasks", Icon: IconClipboardCheck, match: ["/corrective-actions", "/work"], badge: taskBadge },
        { href: "/my-reports", label: "My reports", Icon: IconCamera, match: ["/my-reports", "/hazards"] },
        { href: "/notifications", label: "Notifications", Icon: IconBell, match: ["/notifications"], badge: unread },
      ],
    },
    {
      title: "On site",
      items: [
        { href: "/pre-task-plans", label: "Pre-task plans", Icon: IconFileCheck, match: ["/pre-task-plans"] },
        ...(siteId
          ? [
              { href: `/projects/${siteId}/inspections/new`, label: "Checklists", Icon: IconFileText, match: ["/inspections", `/projects/${siteId}/inspections`] },
              { href: `/projects/${siteId}`, label: "Site details", Icon: IconMapPin, match: [`/projects/${siteId}`] },
            ]
          : []),
        ...(incidents ? [{ href: "/incidents", label: "Incidents", Icon: IconAlertTriangle, match: ["/incidents"] }] : []),
        { href: "/emergency", label: "Emergency", Icon: IconSiren, match: ["/emergency"], tone: "critical" as const },
      ],
    },
    {
      title: "You",
      items: [
        { href: "/settings/profile", label: "Profile & certificates", Icon: IconFileCheck, match: ["/settings/profile"], badge: certsDue, badgeTone: "hivis" },
        { href: "/more", label: "More", Icon: IconSettings, match: ["/more", "/settings"] },
      ],
    },
  ];
  return <SideNav groups={groups} person={person} />;
}
