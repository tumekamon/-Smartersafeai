import { getOutboxReceipt, getUser, saveOutboxReceipt } from "@/lib/db";
import { getSession } from "@/lib/session";
import { fileHazardReport } from "@/lib/hazard-report";
import { completeTask } from "@/lib/task-complete";
import { usesWorkingSite } from "@/lib/site-focus";
import { saveDb } from "@/lib/local-db";
import type { SendResult } from "@/lib/outbox";

/** Items being filed right now, so a second send of the same one waits instead of filing twice. */
const filing = new Set<string>();

/**
 * Files one outbox item (a hazard report or a "mark fixed") straight into the local
 * database. Same rules as the forms (lib/hazard-report.ts, lib/task-complete.ts).
 * Each item carries a `clientId`, so sending it again never files it twice.
 * There's no network involved, so this works with no signal at all.
 */
export async function fileOutboxItem(kind: "hazard" | "task", form: FormData): Promise<SendResult> {
  const session = getSession();
  const user = session ? getUser(session.userId) : undefined;
  if (!user || !user.active) return { status: "signed-out" };

  const clientId = String(form.get("clientId") ?? "");
  if (!/^[\w-]{8,64}$/.test(clientId)) return { status: "rejected", error: "Missing id." };

  const done = getOutboxReceipt(user.id, clientId);
  if (done) return { status: "sent", ref: done.ref, next: done.next };
  const key = `${user.id}:${clientId}`;
  if (filing.has(key)) return { status: "offline" };
  filing.add(key);
  try {
    if (kind === "hazard") {
      const result = await fileHazardReport(user, form);
      if ("error" in result) return { status: "rejected", error: result.error };
      const next = usesWorkingSite(user) ? `/my-reports?sent=${result.findingId}` : `/inspections/${result.inspectionId}?reported=1`;
      saveOutboxReceipt(user.id, clientId, { kind, ref: result.findingId, next });
      return { status: "sent", ref: result.findingId, next };
    }
    const result = await completeTask(user, form);
    if ("error" in result) return { status: "rejected", error: result.error };
    const next = `/corrective-actions/${result.task.id}?done=1`;
    saveOutboxReceipt(user.id, clientId, { kind, ref: result.task.id, next });
    return { status: "sent", ref: result.task.id, next };
  } finally {
    filing.delete(key);
    await saveDb();
  }
}
