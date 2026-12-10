// Cross-page consistency: every page that shows the same data point must show the same
// number, and it must match the data in localStorage. Reads out/*.txt (page dumps) + out/db.json.
import fs from "node:fs";
import { OUT } from "./config.mjs";

const db = JSON.parse(fs.readFileSync(`${OUT}/db.json`, "utf8"));
const DAY = 86_400_000;
const now = Date.now();
const pages = (role) => {
  const out = {};
  for (const block of fs.readFileSync(`${OUT}/${role}.txt`, "utf8").split("######## ").slice(1)) {
    const [head, ...rest] = block.split("\n");
    out[head.split(" ")[1]] = rest.map((l) => l.trim()).filter(Boolean);
  }
  return out;
};
// The number on the line just before / after an exact label line (nth match).
const before = (lines, label, nth = 0) => {
  const idx = lines.map((l, i) => (l === label ? i : -1)).filter((i) => i >= 0)[nth];
  return idx === undefined ? undefined : Number(lines[idx - 1]);
};
const after = (lines, label, nth = 0) => {
  const idx = lines.map((l, i) => (l === label ? i : -1)).filter((i) => i >= 0)[nth];
  return idx === undefined ? undefined : Number(lines[idx + 1]);
};
const match = (lines, re) => {
  for (const l of lines) {
    const m = l.match(re);
    if (m) return Number(m[1]);
  }
  return undefined;
};

let failures = 0;
function same(name, truth, shown) {
  const bad = Object.entries(shown).filter(([, v]) => v !== truth);
  const ok = bad.length === 0;
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: data=${truth} | ${Object.entries(shown).map(([k, v]) => `${k}=${v}`).join(", ")}`);
}

// --- data helpers (same rules as lib/) ---
const user = (prefix) => db.users.find((u) => u.email.startsWith(prefix));
const dueTime = (a) => (a.dueAt ? Date.parse(a.dueAt) : Date.parse(a.dueDate) + DAY);
const overdue = (a) => a.status === "open" && dueTime(a) <= now;
const systemTpl = new Set(db.templates.filter((t) => t.system).map((t) => t.id));
const isChecklist = (i) => !systemTpl.has(i.templateId);
const monday = (() => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); })();

// ===== Supervisor =====
{
  const j = user("justus");
  const sites = new Set(db.projects.filter((p) => p.status === "active" && p.crewIds.includes(j.id)).map((p) => p.id));
  const acts = db.correctiveActions.filter((a) => sites.has(a.projectId));
  const own = (a) => a.completedById ? a.completedById === j.id : a.assignedToId === j.id;
  const signOff = acts.filter((a) => a.status === "completed" && !own(a)).length;
  const toAssign = db.findings.filter((f) => sites.has(f.projectId) && (f.reviewerDecision === "approved" || f.reviewerDecision === "overridden") && !f.correctiveActionId).length;
  const open = acts.filter((a) => a.status === "open").length;
  const late = acts.filter(overdue).length;
  const P = pages("supervisor");
  const d = P["/dashboard"], f = P["/corrective-actions"], as = P["/assign"];
  const T = pages("supervisor-900")["/assign"];
  console.log("\n== Supervisor (Justus)");
  same("Fixes to sign off", signOff, {
    sidebar: after(d, "Fixes"), workTab: before(T, "Fixes"), dashboardTile: after(d, "Fixes to sign off"),
    dashboardLine: match(d, /(\d+) fix(?:es)? to sign off/), fixesPage: before(f, "To sign off"), fixesHeadline: match(f, /(\d+) waiting for your sign-off/),
  });
  same("To assign", toAssign, {
    sidebar: after(d, "To assign"), workTab: before(T, "To assign"), dashboardTile: after(d, "To assign", 1),
    dashboardLine: match(d, /(\d+) to assign\./), assignPage: match(as, /^(\d+) to assign$/),
  });
  same("Open fixes", open, { dashboard: match(d, /^(\d+) open in total$/), fixesPage: before(f, "Open"), fixesHeadline: match(f, /^(\d+) open/) });
  same("Overdue fixes", late, { dashboard: after(d, "Overdue fixes"), fixesPage: before(f, "Overdue"), fixesHeadline: match(f, /, (\d+) overdue/) });
  const waiting = db.checkIns.filter((c) => sites.has(c.projectId) && c.status === "pending" && c.day === db.checkIns.filter((x) => x.status === "pending").map((x) => x.day).sort().at(-1)).length;
  same("Check-ins waiting", waiting, { sidebar: after(d, "Check-ins"), dashboardLine: match(d, /(\d+) check-ins? to approve/) });
  const insp = db.inspections.filter((i) => sites.has(i.projectId) && isChecklist(i) && Date.parse(i.submittedAt) >= monday).length;
  same("Inspections this week", insp, { workTab: before(T, "Inspections this week"), inspectionsPage: match(P["/inspections"], /^(\d+) this week,/) });
}

// ===== Manager =====
{
  const P = pages("manager");
  const d = P["/dashboard"], r = P["/review"], f = P["/corrective-actions"], pr = P["/projects"], rep = P["/reports"];
  const R = pages("manager-900")["/review"];
  const pending = db.findings.filter((x) => x.reviewerDecision === "pending").length;
  const open = db.correctiveActions.filter((a) => a.status === "open").length;
  const late = db.correctiveActions.filter(overdue).length;
  const inProgress = db.correctiveActions.filter((a) => a.status !== "closed").length;
  const insp = db.inspections.filter((i) => isChecklist(i) && Date.parse(i.submittedAt) >= monday).length;
  const findingsWeek = db.findings.filter((x) => x.reviewerDecision !== "rejected" && Date.parse(x.createdAt) >= monday).length;
  const sumProj = (label) => pr.reduce((s, l, i) => (l === label ? s + Number(pr[i - 1]) : s), 0);
  console.log("\n== Manager (Patrick)");
  same("Findings to review", pending, {
    sidebar: after(d, "To review"), dashboardLine: match(d, /^(\d+) to review$/), tile: before(d, "AI findings to review"),
    workTab: before(R, "To review"), reviewPage: match(r, /^(\d+) findings? to review$/),
  });
  same("Overdue fixes", late, { tile: before(d, "Overdue fixes"), dashboardLine: match(d, /^(\d+) overdue$/), fixesPage: match(f, /· (\d+) overdue/), reports: before(rep, "Overdue fixes"), projectsSum: sumProj("overdue") });
  same("To assign (sidebar)", db.findings.filter((x) => (x.reviewerDecision === "approved" || x.reviewerDecision === "overridden") && !x.correctiveActionId).length, { sidebar: after(d, "To assign"), workTab: before(R, "To assign") });
  same("Open fixes", open, { tile: before(d, "Open actions"), fixesOpenColumn: after(f, "Open"), projectsSum: sumProj("open actions") });
  same("Fixes in progress", inProgress, { workTab: before(R, "Fixes"), fixesHeadline: match(f, /^(\d+) in progress/) });
  same("Inspections this week", insp, { tile: before(d, "Inspections this week"), workTab: before(R, "Inspections this week"), chart: match(d, /^(\d+) inspections$/), inspectionsPage: after(P["/inspections"], "THIS WEEK") });
  same("Findings this week", findingsWeek, { tile: before(d, "Findings this week"), chartRaised: after(d, "Raised") });
}

// ===== Worker =====
{
  const k = user("kevin");
  const P = pages("worker");
  const d = P["/dashboard"], t = P["/corrective-actions"];
  const site = db.projects.find((p) => p.status === "active" && p.crewIds.includes(k.id) && (db.workingSiteByUser?.[k.id] ? p.id === db.workingSiteByUser[k.id] : true));
  const mine = db.correctiveActions.filter((a) => a.assignedToId === k.id && a.projectId === site.id);
  const open = mine.filter((a) => a.status === "open");
  const late = open.filter(overdue).length;
  const checking = mine.filter((a) => a.status === "completed").length;
  console.log(`\n== Worker (Kevin, ${site.shortName})`);
  same("Open tasks", open.length, { sidebar: after(d, "My tasks"), tile: after(d, "Open tasks"), dashboardLine: match(d, /You have (\d+) tasks? open/), tasksPage: before(t, "To do"), tasksTab: after(t, "To do", 1) });
  same("Overdue tasks", late, { tile: after(d, "Overdue"), dashboardLine: match(d, /open, (\d+) overdue/), tasksPage: before(t, "Overdue"), donut: after(d, "Overdue", 1) });
  same("Being checked", checking, { tile: after(d, "Being checked"), donut: after(d, "Being checked", 1), tasksPage: before(t, "Being checked") });
  same("On-time open (donut)", open.length - late, { donut: after(d, "To do, on time") });
}

console.log(failures ? `\n${failures} data point(s) disagree` : "\nAll pages agree on every checked data point.");
