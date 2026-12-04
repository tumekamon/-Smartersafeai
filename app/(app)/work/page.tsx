"use client";

import { redirect } from "next/navigation";
import { useCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import { workTabsFor } from "@/components/work-tabs";

/** "Work" opens on the first tab this person can use: review queue for safety professionals, fixes otherwise. */
export default function WorkPage() {
  const user = useCurrentUser();
  redirect(workTabsFor(user, getCapabilities(user))[0].href);
}
