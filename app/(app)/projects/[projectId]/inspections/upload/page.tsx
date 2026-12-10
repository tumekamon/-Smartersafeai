"use client";

import { use } from "react";
import { notFound, redirect } from "next/navigation";
import { useCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import { listTemplates, listUsers } from "@/lib/db";
import { accessibleProject, worksOnSite } from "@/lib/scope";
import { PaperChecklistForm } from "@/components/paper-checklist-form";

export default function UploadChecklistPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = use(params);
  const user = useCurrentUser();
  const project = accessibleProject(user, projectId);
  if (!project) notFound();
  const caps = getCapabilities(user);
  if (!caps.canSubmitInspections) redirect(`/projects/${projectId}`);
  const templates = listTemplates(user.companyId).filter((t) => t.checklist.length > 0 && (caps.canVerifyActions || !t.leadOnly));
  const crew = listUsers(user.companyId).filter((u) => project.crewIds.includes(u.id) && worksOnSite(u, project));
  return <PaperChecklistForm project={project} templates={templates} crew={crew} />;
}
