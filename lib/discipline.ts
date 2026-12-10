import { getUser, listDisciplinaryActions } from "@/lib/db";
import { peopleFor, siteIdsFor } from "@/lib/scope";
import type { DisciplinaryAction, DisciplineLevel, User } from "@/lib/types";

export const DISCIPLINE_LEVELS: { id: DisciplineLevel; label: string }[] = [
  { id: "verbal", label: "Verbal warning" },
  { id: "written", label: "Written warning" },
  { id: "final", label: "Final written warning" },
  { id: "suspension", label: "Suspension" },
  { id: "termination", label: "Termination" },
];
export const levelLabel = (id: DisciplineLevel) => DISCIPLINE_LEVELS.find((l) => l.id === id)!.label;

export const DISCIPLINE_CATEGORIES = ["PPE not worn", "Unsafe act", "Procedure or permit not followed", "Equipment misuse", "Failure to report", "Conduct", "Other"];

const isSafety = (u: User) => !u.readOnly && (u.role === "ADMIN" || u.role === "SAFETY_MANAGER");
const isSupervisor = (u: User) => !u.readOnly && u.role === "SUPERVISOR";

export const canDiscipline = (u: User) => isSafety(u) || isSupervisor(u);

/** A supervisor gives verbal and written warnings; anything heavier is safety's or the owner's call. */
export const levelsFor = (u: User) => DISCIPLINE_LEVELS.filter((l) => isSafety(u) || l.id === "verbal" || l.id === "written");

const RANK = { WORKER: 0, SUPERVISOR: 1, SAFETY_MANAGER: 2, ADMIN: 3 };

/** Who this person can issue one to: people they can see, below them, never themselves. */
export const disciplinePeople = (u: User) => (canDiscipline(u) ? peopleFor(u).filter((p) => p.id !== u.id && RANK[p.role] < RANK[u.role]) : []);

/**
 * Private: safety sees them all, a supervisor those about workers on their own sites, and
 * everyone else only their own.
 */
export function disciplineFor(user: User): DisciplinaryAction[] {
  const sites = siteIdsFor(user);
  return listDisciplinaryActions(user.companyId).filter(
    (d) =>
      d.userId === user.id ||
      (isSafety(user) && RANK[getUser(d.userId)?.role ?? "WORKER"] < RANK[user.role]) ||
      (isSupervisor(user) && sites.has(d.projectId) && getUser(d.userId)?.role === "WORKER")
  );
}
