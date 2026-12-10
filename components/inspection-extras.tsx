import { getCapabilities } from "@/lib/authz";
import { getProject, listUsers } from "@/lib/db";
import { worksOnSite } from "@/lib/scope";
import { shortDate } from "@/lib/format";
import { AttachmentList } from "@/components/forms/attachments";
import { SignSheet } from "@/components/forms/sign-sheet";
import type { Inspection, User } from "@/lib/types";

/** What a finished checklist may also carry: a comment, the scanned paper copy, the group's signatures. */
export function InspectionExtras({ inspection: i, user }: { inspection: Inspection; user: User }) {
  const site = getProject(i.projectId);
  if (!site || (!i.comment && !i.paper && !i.signoffs?.length)) return null;
  const caps = getCapabilities(user);
  return (
    <div className="flex flex-col gap-4">
      {i.comment && (
        <section className="card p-5" aria-label="Comments">
          <h2 className="text-lg font-bold">Comments</h2>
          <p className="mt-1 whitespace-pre-line text-[15px]">{i.comment}</p>
        </section>
      )}
      {i.paper && (
        <section className="card p-5" aria-label="Paper report">
          <h2 className="text-lg font-bold">Done on paper, {shortDate(i.paper.doneOn)}</h2>
          <AttachmentList files={i.paper.files} />
        </section>
      )}
      {!!i.signoffs?.length && (
        <SignSheet
          kind="inspection"
          id={i.id}
          title="Group sign-off"
          statement="I took part in this checklist and the answers are correct."
          signoffs={i.signoffs}
          user={user}
          canCollect={!caps.isReadOnly && (i.inspectorId === user.id || caps.canVerifyActions)}
          crew={listUsers(user.companyId).filter((u) => site.crewIds.includes(u.id) && worksOnSite(u, site))}
        />
      )}
    </div>
  );
}
