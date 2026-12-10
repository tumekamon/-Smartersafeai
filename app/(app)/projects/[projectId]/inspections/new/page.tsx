"use client";

import { use } from "react";
import { notFound, redirect } from "next/navigation";
import { useCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import { listTemplates, listUsers } from "@/lib/db";
import { accessibleProject, worksOnSite } from "@/lib/scope";
import { ChecklistPicker } from "@/components/checklist-picker";
import { assetsForTemplate, outOfService } from "@/lib/equipment-status";
import { InspectionForm } from "@/components/inspection-form";
import { isPlainWorker } from "@/components/nav-items";

export default function NewInspectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ templateId?: string }>;
}) {
  const { projectId } = use(params);
  const { templateId } = use(searchParams);
  const user = useCurrentUser();
  // Only sites this person works on; others read as "not found".
  const project = accessibleProject(user, projectId);
  if (!project) notFound();

  if (!getCapabilities(user).canSubmitInspections) {
    redirect(`/projects/${projectId}`);
  }

  // A worker starts checklists from My Day, so that's where back goes (design canvas W05).
  const back = isPlainWorker(user) ? { href: "/dashboard", label: "My Day" } : { href: `/projects/${projectId}`, label: project.shortName };
  const canLead = getCapabilities(user).canVerifyActions;
  const templates = listTemplates(user.companyId).filter((t) => t.checklist.length > 0 && (canLead || !t.leadOnly));
  const template = templates.find((t) => t.id === templateId);
  const down = template?.equipment ? outOfService(user.companyId, projectId) : undefined;
  const reason = (tag: string) => down?.get(tag)?.findings.map((f) => f.title).filter((t, n, all) => all.indexOf(t) === n).join(", ");
  const assets = template ? assetsForTemplate(template, user.companyId, projectId) : [];
  // Typed-in machines that are out of service have no name: not offered, but still warned about.
  const machines = [
    ...assets.map((a) => ({ tag: a.tag, name: a.name, down: reason(a.tag) })),
    ...[...(down?.keys() ?? [])].filter((tag) => !assets.some((a) => a.tag === tag)).map((tag) => ({ tag, name: "", down: reason(tag) })),
  ];
  return (
    <div className="mx-auto max-w-6xl">
      {template ? (
        <InspectionForm key={template.id} crew={listUsers(user.companyId).filter((u) => u.id !== user.id && project.crewIds.includes(u.id) && worksOnSite(u, project))} project={project} template={template} canAssign={getCapabilities(user).canCreateCorrectiveActions} machines={machines} back={back} />
      ) : (
        <ChecklistPicker project={project} templates={templates} back={back} />
      )}
    </div>
  );
}
