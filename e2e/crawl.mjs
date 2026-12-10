// Smoke crawl: sign in as each demo role and open every page; report errors.
import { chromium } from "playwright-core";
import { browserOptions, OUT } from "./config.mjs";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const ONLY = process.argv[2];
const ROLES0 = {
  admin: "lawrence@besco.example",
  manager: "patrick@besco.example",
  supervisor: "justus@besco.example",
  worker: "kevin@besco.example",
  readonly: "dana@walsh.example",
};
const ROLES = ONLY ? { [ONLY]: ROLES0[ONLY] } : ROLES0;
const PAGES = [
  "/dashboard", "/dashboard?view=safety", "/work", "/review", "/assign", "/inspections", "/corrective-actions", "/corrective-actions/new",
  "/check-in", "/check-ins", "/compliance", "/compliance/equipment/new", "/compliance/notices/new", "/compliance/permits/new",
  "/compliance/ppe/new", "/compliance/training/new", "/daily-report", "/daily-reports", "/dashboard/tiles", "/emergency",
  "/hazards/new", "/incidents", "/incidents/new", "/more", "/my-reports", "/notifications", "/projects", "/projects/new",
  "/reports", "/settings", "/settings/home", "/settings/incident-form", "/settings/profile",
  "/settings/profile/certifications/new", "/settings/team", "/pre-task-plans", "/pre-task-plans/new", "/discipline", "/discipline/new",
  "/compliance/permits/new?type=Confined%20Space", "/reports/permits", "/incidents/new?kind=full", "/projects/p_markey/inspections/upload",
];

const browser = await chromium.launch({ ...browserOptions });
const ctx = await browser.newContext();
const page = await ctx.newPage();
const errors = [];
let where = "";
page.on("pageerror", (e) => errors.push(`${where} PAGEERROR ${e.message.split("\n")[0]}`));
page.on("console", (m) => m.type() === "error" && errors.push(`${where} CONSOLE ${m.text().slice(0, 200)}`));

async function login(email) {
  where = `login ${email}`;
  await page.goto(`${BASE}/login`);
  await page.evaluate(() => { sessionStorage.clear(); localStorage.removeItem("smartsafe.session"); });
  await page.goto(`${BASE}/login`);
  await page.fill("#email", email);
  await page.fill("#password", "demo1234");
  await page.click('button[type="submit"]');
  await page.waitForURL(/dashboard/, { timeout: 10000 });
}

async function visit(path) {
  where = path;
  await page.goto(BASE + path);
  await page.waitForLoadState("load"); await page.waitForTimeout(700);
  await page.waitForTimeout(300);
  const url = new URL(page.url()).pathname;
  const text = await page.evaluate(() => document.body.innerText);
  const bad = /Application error|Unhandled Runtime Error|This page couldn.t load|could not be found|^404/m.test(text);
  if (bad) console.log('BADTEXT', path, text.slice(0, 300).split("\n").join(" | "));
  return { path, url, bad, len: text.length };
}

for (const [role, email] of Object.entries(ROLES)) {
  await login(email);
  const rows = [];
  for (const p of PAGES) rows.push(await visit(p));
  // Detail pages: follow the first link of each kind found on list pages.
  for (const [list, re] of [["/pre-task-plans", /\/pre-task-plans\/(?!new)[^/?]+$/], ["/discipline", /\/discipline\/(?!new)[^/?]+$/], ["/reports/permits", /\/compliance\/permits\/(?!new)[^/?]+$/], ["/incidents", /\/incidents\/(?!new)[^/?]+$/], ["/corrective-actions", /\/corrective-actions\/ca_/], ["/inspections", /\/inspections\/[^/?]+$/], ["/projects", /\/projects\/[^/?]+$/], ["/settings", /\/settings\/templates\//]]) {
    await page.goto(BASE + list);
    await page.waitForLoadState("load"); await page.waitForTimeout(700);
    const hrefs = await page.$$eval("a", (as) => as.map((a) => a.getAttribute("href") || ""));
    const h = hrefs.find((x) => re.test(x) && !x.endsWith("/new"));
    if (h) rows.push(await visit(h));
    if (h?.startsWith("/projects/")) { rows.push(await visit(h + "/edit")); rows.push(await visit(h + "/inspections/new")); }
  }
  console.log(`\n== ${role}`);
  for (const r of rows) console.log(`${r.bad ? "BAD " : "ok  "} ${r.path} -> ${r.url} (${r.len})`);
}
console.log("\n== errors");
console.log([...new Set(errors)].join("\n") || "none");
await browser.close();
