import { CHECKLIST_LIBRARY, FORM_TEMPLATES } from "@/lib/checklist-library";
import { checkInDay } from "@/lib/check-in";
import type { CorrectiveAction, DisciplinaryAction, Finding, Inspection, PreTaskPlan } from "@/lib/types";

const DAY = 86_400_000;
const HOUR = 3_600_000;

const TASKS: Record<string, { task: string; level: string; zone: string; steps: PreTaskPlan["steps"] }> = {
  p_markey: {
    task: "Pull feeders and terminate panel LP-3E",
    level: "L3",
    zone: "East",
    steps: [
      { step: "Isolate and lock out LP-3E", hazard: "Electric shock, arc flash", control: "LOTO, test for dead, arc-rated PPE" },
      { step: "Pull feeders from a scissor lift", hazard: "Fall, dropped tools", control: "Harness on, tools tethered, area below barricaded" },
      { step: "Terminate and torque lugs", hazard: "Hand injury", control: "Cut-resistant gloves, calibrated torque wrench" },
    ],
  },
  p_lex_medical: {
    task: "Install overhead cable tray in the L2 corridor",
    level: "L2",
    zone: "North",
    steps: [
      { step: "Set up platform ladders", hazard: "Fall, unstable footing", control: "Clear the floor, inspect ladders, two-person set-up" },
      { step: "Lift and fix tray sections", hazard: "Strain, dropped load", control: "Two-person lift, hard hats, barricade below" },
    ],
  },
  p_louisville: {
    task: "Trench and lay conduit to the generator pad",
    level: "L1",
    zone: "South",
    steps: [
      { step: "Excavate to 4 ft", hazard: "Buried services, cave-in", control: "Locates marked, spoil 2 ft back, competent person on site" },
      { step: "Lay conduit", hazard: "Trench entry", control: "Ladder within 25 ft, no work near the digger" },
    ],
  },
};

const LEAD: Record<string, string> = { p_markey: "u_justus", p_lex_medical: "u_luis", p_louisville: "u_tanya" };

/** Demo records for pre-task plans, safety audits and disciplinary actions, dated from now. */
export function seedForms(now: Date, crews: Record<string, string[]>) {
  const iso = (ms: number) => new Date(ms).toISOString();
  const morning = (daysAgo: number, hour = 7, minute = 0) => {
    const d = new Date(now.getTime() - daysAgo * DAY);
    d.setHours(hour, minute, 0, 0);
    return Math.min(d.getTime(), now.getTime() - 60_000);
  };

  // Pre-task plans: the last 8 days on the two Lexington sites, every other day in Louisville.
  const answers = FORM_TEMPLATES.find((t) => t.kind === "ptp")!.checklist.map((i) => ({ itemId: i.id, label: i.label, section: i.section, value: "yes" as const }));
  const plans: PreTaskPlan[] = [];
  for (let d = 8; d >= 0; d--) {
    for (const projectId of Object.keys(TASKS)) {
      if (projectId === "p_louisville" && d % 2 === 0) continue;
      const weekday = new Date(now.getTime() - d * DAY).getDay();
      if (d > 0 && (weekday === 0 || weekday === 6)) continue;
      const t = TASKS[projectId];
      const start = morning(d, 6, 40);
      const today = d === 0;
      // Markey's plan for today is still being signed (Kevin hasn't); Lexington's is in, waiting for safety.
      const signing = today && projectId === "p_markey";
      const status: PreTaskPlan["status"] = signing ? "signing" : today || (d === 1 && projectId === "p_louisville") ? "submitted" : "reviewed";
      plans.push({
        id: `ptp_${projectId}_${d}`,
        companyId: "co_besco",
        projectId,
        day: checkInDay(start),
        location: { level: t.level, zone: t.zone },
        task: t.task,
        steps: t.steps,
        answers,
        signoffs: crews[projectId].map((userId, n) => ({
          userId,
          signedAt: signing && ["u_kevin", "u_devon", "u_priya"].includes(userId) ? undefined : iso(Math.min(start + (n + 2) * 60_000, now.getTime() - 30_000)),
        })),
        createdById: LEAD[projectId],
        createdAt: iso(start),
        status,
        submittedAt: status === "signing" ? undefined : iso(Math.min(start + 20 * 60_000, now.getTime() - 20_000)),
        ...(status === "reviewed" ? { reviewedById: "u_patrick", reviewedAt: iso(start + 3 * HOUR) } : {}),
      });
    }
  }

  // Safety manager audits: four in the last month, two with one item found and since fixed.
  const template = CHECKLIST_LIBRARY.find((t) => t.id === "t_safety_audit")!;
  const audits: Inspection[] = [];
  const findings: Finding[] = [];
  const fixes: CorrectiveAction[] = [];
  const AUDITS = [
    { projectId: "p_markey", inspectorId: "u_patrick", d: 24, level: "L2", zone: "North", fail: "Slip and trip hazards are marked or blocked off", note: "Cords across the L2 corridor" },
    { projectId: "p_louisville", inspectorId: "u_amon", d: 16, level: "L1", zone: "East" },
    { projectId: "p_lex_medical", inspectorId: "u_amon", d: 9, level: "L2", zone: "South", fail: "Required-PPE signs are posted", note: "No sign at the L2 stair door" },
    { projectId: "p_markey", inspectorId: "u_patrick", d: 3, level: "L4", zone: "West" },
  ];
  for (const [n, a] of AUDITS.entries()) {
    const at = morning(a.d, 10, 15);
    const id = `i_audit_${n}`;
    const item = template.checklist.find((i) => i.label === a.fail);
    const audit: Inspection = {
      id,
      projectId: a.projectId,
      templateId: template.id,
      inspectorId: a.inspectorId,
      location: { level: a.level, zone: a.zone },
      date: checkInDay(at),
      submittedAt: iso(at),
      status: "reviewed",
      responses: template.checklist.map((i) => ({ itemId: i.id, ...(i === item ? { value: "fail" as const, note: a.note } : { value: i.sectionOptional ? ("na" as const) : ("pass" as const) }) })),
      evidence: [],
      findingIds: [],
      details: { headcount: "16" },
      comment: item ? undefined : "Good walk. Crew were able to explain today's hazards.",
    };
    audits.push(audit);
    if (!item) continue;
    const findingId = `f_audit_${n}`;
    const fixId = `ca_audit_${n}`;
    audit.findingIds.push(findingId);
    audit.acknowledgedById = LEAD[a.projectId];
    audit.acknowledgedAt = iso(at + HOUR);
    findings.push({
      id: findingId,
      inspectionId: id,
      projectId: a.projectId,
      location: audit.location,
      hazardCategory: item.hazard.category,
      title: item.hazard.title,
      aiConfidence: 0.9,
      riskLevel: item.hazard.risk,
      aiExplanation: `${item.hazard.narrative} Inspector note: ${a.note}.`,
      regulatoryReference: item.hazard.regulatoryReference,
      reviewerDecision: "approved",
      reviewerId: a.inspectorId,
      reviewedAt: iso(at),
      source: "checklist",
      correctiveActionId: fixId,
      createdAt: iso(at),
    });
    const worker = crews[a.projectId].find((u) => u !== LEAD[a.projectId] && u !== "u_kevin" && u !== "u_marcus")!;
    fixes.push({
      id: fixId,
      projectId: a.projectId,
      source: "finding",
      findingId,
      category: item.hazard.category,
      priority: item.hazard.risk,
      location: audit.location,
      description: `${item.hazard.title} — ${a.note}`,
      assignedToId: worker,
      assignedById: LEAD[a.projectId],
      dueDate: iso(at + 2 * DAY).slice(0, 10),
      status: "closed",
      createdAt: iso(at + HOUR),
      completedAt: iso(at + 5 * HOUR),
      completedById: worker,
      completionNote: "Put right and checked.",
      verifiedAt: iso(at + 6 * HOUR),
      closedAt: iso(at + 7 * HOUR),
    });
  }

  const discipline: DisciplinaryAction[] = [
    {
      id: "da_01", companyId: "co_besco", projectId: "p_lex_medical", userId: "u_jake", level: "verbal", category: "PPE not worn", occurredOn: checkInDay(morning(20)),
      description: "Found on L2 without safety glasses while drilling overhead.", expectation: "Wear safety glasses at all times on site. Spare pairs are in the gang box.",
      issuedById: "u_luis", issuedAt: iso(morning(20, 11)), acknowledgedAt: iso(morning(20, 11, 20)),
    },
    {
      id: "da_02", companyId: "co_besco", projectId: "p_lex_medical", userId: "u_jake", level: "written", category: "PPE not worn", occurredOn: checkInDay(morning(6)),
      description: "Second time without safety glasses, again while drilling overhead on L2.", expectation: "Retake the PPE toolbox talk this week. A further breach leads to a final warning.",
      issuedById: "u_patrick", issuedAt: iso(morning(6, 14)), acknowledgedAt: iso(morning(5, 8)), employeeComment: "Understood. I have my own pair now.",
    },
    {
      id: "da_03", companyId: "co_besco", projectId: "p_markey", userId: "u_devon", level: "verbal", category: "Unsafe act", occurredOn: checkInDay(morning(1)),
      description: "Stood on the mid-rail of a scissor lift to reach a hanger on L5 West.", expectation: "Keep both feet on the platform. Ask for a taller lift when you can't reach.",
      issuedById: "u_justus", issuedAt: iso(morning(1, 15)),
    },
  ];

  return { plans, audits, findings, fixes, discipline };
}
