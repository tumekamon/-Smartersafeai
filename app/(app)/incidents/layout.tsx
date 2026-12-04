"use client";

import { redirect } from "next/navigation";
import { useCurrentUser } from "@/lib/dal";
import { getCompany } from "@/lib/db";
import { moduleVisible } from "@/lib/home-layout";

/** The admin can switch this area off for a role (Settings → What each role sees). */
export default function IncidentsLayout({ children }: { children: React.ReactNode }) {
  const user = useCurrentUser();
  if (!moduleVisible(getCompany(user.companyId), user, "incidents")) redirect("/dashboard");
  return children;
}
