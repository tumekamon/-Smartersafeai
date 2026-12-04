"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { User } from "@/lib/types";
import type { ModuleId } from "@/lib/home-layout";
import type { Capabilities } from "@/lib/authz";
import { roleLabel } from "@/lib/roles";
import { getTheme } from "@/lib/theme-client";
import { ManagerSidebar } from "@/components/manager/manager-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationBell } from "@/components/notifications/bell";
import { MobileNav } from "@/components/mobile-nav";
import { BrandLockup } from "@/components/ui/brand-mark";
import { IconPlus } from "@/components/ui/icons";
import type { NavUser } from "@/components/nav-items";

/**
 * The app frame for L1 Admin, L2 Safety Manager and read-only accounts, in the same
 * style as the worker's and supervisor's, so every page of every role has the sidebar:
 * - Large screens: the navy sidebar and a white header (theme, notifications, Report).
 * - Phones and tablets: a slim header with the logo, and the bottom tab bar.
 */
export function ManagerShell({
  user,
  caps,
  navUser,
  hidden,
  badges,
  workBadge,
  unread,
  canReport,
  children,
  extras,
}: {
  user: User;
  caps: Capabilities;
  navUser: NavUser;
  hidden: ModuleId[];
  badges: { toReview: number; toAssign: number };
  workBadge: number;
  unread: number;
  canReport: boolean;
  children: ReactNode;
  extras?: ReactNode;
}) {
  const theme = getTheme();
  return (
    <div className="flex min-h-screen w-full flex-col bg-background lg:pl-64 print:pl-0">
      <ManagerSidebar
        caps={caps}
        isAdmin={user.role === "ADMIN" && !caps.isReadOnly}
        badges={badges}
        modules={{ incidents: !hidden.includes("incidents"), compliance: !hidden.includes("compliance") }}
        person={{
          name: `${user.firstName} ${user.lastName}`,
          initials: `${user.firstName[0] ?? ""}${user.lastName[0] ?? ""}`,
          role: roleLabel(user),
        }}
      />

      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface/90 px-4 backdrop-blur print:hidden sm:px-6 lg:h-16 lg:px-8">
        <Link href="/dashboard" aria-label="SmartSafe home" className="lg:hidden">
          <BrandLockup size={26} />
        </Link>
        <div className="ml-auto flex items-center gap-3">
          <span className="hidden sm:block">
            <ThemeToggle theme={theme} />
          </span>
          <NotificationBell unread={unread} />
          {canReport && (
            <span className="hidden lg:block">
              <Link href="/hazards/new" className="report-pill">
                <IconPlus width={18} height={18} strokeWidth={2.4} />
                Report a hazard
              </Link>
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pb-8 pt-5 sm:px-6 md:pt-8 lg:px-8 lg:pb-12">{children}</main>
      {extras}
      <MobileNav user={navUser} workBadge={workBadge} hidden={hidden} canReport={canReport} />
    </div>
  );
}
