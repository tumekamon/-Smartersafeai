// Captures every screen of the demo, in story order, on fresh demo data.
// Start the app first (pnpm build && pnpm start), then: node walkthrough/capture.mjs
// Writes screenshots/<name>.jpg and screen-text/<name>.txt (the screen's words, for the narration).
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE_URL || "http://localhost:3000";
const SHOTS = path.join(here, "screenshots");
const TEXT = path.join(here, "screen-text");
fs.rmSync(SHOTS, { recursive: true, force: true });
fs.rmSync(TEXT, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(TEXT, { recursive: true });

const U = {
  admin: "lawrence@besco.example",
  manager: "patrick@besco.example",
  supervisor: "justus@besco.example",
  worker: "kevin@besco.example",
  client: "dana@walsh.example",
};
const channel = process.env.BROWSER || "msedge";
const browser = await chromium.launch(channel === "chromium" ? { headless: true } : { channel, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const failures = [];
const settle = async (ms = 900) => { await page.waitForLoadState("load"); await page.waitForTimeout(ms); };
const go = async (p) => { await page.goto(BASE + p); await settle(); };

async function shot(name, { full = false, scrollTo } = {}) {
  try {
    if (scrollTo) {
      await page.locator(scrollTo).first().scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollBy(0, -90));
      await page.waitForTimeout(350);
    }
    await page.screenshot({ path: path.join(SHOTS, `${name}.jpg`), type: "jpeg", quality: 78, fullPage: full });
    const text = await page.evaluate(() => (document.querySelector("main") ?? document.body).innerText);
    fs.writeFileSync(path.join(TEXT, `${name}.txt`), `${new URL(page.url()).pathname}${new URL(page.url()).search}\n\n${text}`);
    console.log("shot", name);
  } catch (e) {
    failures.push(`${name}: ${e.message.split("\n")[0]}`);
    console.log("FAILED", name, e.message.split("\n")[0]);
  }
}
async function step(name, fn) {
  try {
    await fn();
  } catch (e) {
    failures.push(`${name}: ${e.message.split("\n")[0]}`);
    console.log("FAILED step", name, e.message.split("\n")[0]);
  }
}
async function login(role) {
  await go("/login");
  await page.evaluate(() => { sessionStorage.clear(); localStorage.removeItem("smartsafe.session"); });
  await go("/login");
  await page.fill("#email", U[role]);
  await page.fill("#password", "demo1234");
  await page.click('button[type="submit"]');
  await page.waitForURL(/dashboard/, { timeout: 10000 });
  await settle(1100);
}
const db = () => page.evaluate(() => JSON.parse(localStorage.getItem("smartsafe.db.v4")));
const scrollY = async (y) => { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(400); };

// ---------- Fresh demo data ----------
await go("/login");
await page.evaluate(() => localStorage.clear());
await go("/login");
await shot("01-login");

// ---------- Worker: Kevin ----------
await login("worker");
await shot("10-worker-myday");
await scrollY(620); await shot("11-worker-myday-lower");
await go("/check-in"); await shot("12-worker-checkin");
await go("/corrective-actions"); await shot("13-worker-tasks");
await step("open a task", async () => {
  await page.locator('main a[href^="/corrective-actions/ca_"]').first().click(); await settle();
});
await shot("14-worker-task");
await go("/hazards/new"); await shot("15-worker-report-hazard");
await step("fill hazard", async () => {
  await page.locator('input[name="category"][value="Housekeeping"]').check({ force: true });
  await page.locator('input[name="risk"][value="high"]').check({ force: true });
  await page.fill('input[name="note"]', "Rebar offcuts and pallet wrap blocking the B1 North stair landing");
});
await shot("16-worker-report-hazard-filled");
await step("send hazard", async () => {
  await page.click('button:has-text("Send report")');
  await page.waitForURL(/my-reports/, { timeout: 10000 }); await settle();
});
await shot("17-worker-my-reports");
await go("/projects/p_markey/inspections/new"); await shot("18-worker-checklists");
await go("/projects/p_markey/inspections/new?templateId=t_daily"); await shot("19-worker-checklist-run");
await go("/projects/p_markey"); await shot("20-worker-site");
await go("/emergency"); await shot("21-worker-emergency");
await go("/settings/profile"); await shot("22-worker-profile");
await go("/notifications"); await shot("23-worker-notifications");
await go("/more"); await shot("24-worker-more");
await go("/incidents/new"); await shot("25-worker-incident-form");
await step("file incident", async () => {
  await page.locator('input[name="type"][value="property_damage"]').check({ force: true });
  await page.fill('textarea[name="description"]', "Forklift clipped the temporary panel enclosure in the laydown yard");
  await page.fill('input[name="level"]', "L1");
  await page.fill('input[name="zone"]', "South");
  await page.evaluate(() => { for (const el of document.querySelectorAll('main form [name^="field_"]')) if (el.type === "radio" && el.value === "No") el.click(); });
  await page.click('main form button[type="submit"]');
  await page.waitForURL(/\/incidents$/, { timeout: 10000 }); await settle();
});
await shot("26-worker-incidents");

// ---------- Safety manager: Patrick ----------
await login("manager");
await shot("30-mgr-dashboard");
await shot("31-mgr-dashboard-attention", { scrollTo: "text=Needs your attention" });
await shot("32-mgr-dashboard-charts", { scrollTo: "text=Findings vs. closures" });
await shot("33-mgr-dashboard-heatmap", { scrollTo: "text=Where findings happen" });
await shot("34-mgr-dashboard-incidents", { scrollTo: 'section[aria-label="Incidents"]' });
await shot("35-mgr-dashboard-projects", { scrollTo: "text=Project health" });
const kevinsFinding = (await db()).findings.find((f) => f.title?.includes("Rebar") || f.description?.includes("Rebar"));
await go(`/review?finding=${kevinsFinding?.id ?? ""}`); await shot("36-mgr-review");
await step("approve", async () => { await page.click('button:has-text("Approve · send to supervisor")'); await settle(1200); });
await shot("37-mgr-review-after");
await go("/corrective-actions"); await shot("38-mgr-fixes");
await go("/inspections"); await shot("39-mgr-inspections");
await step("open inspection", async () => {
  const href = await page.$$eval('main a[href^="/inspections/"]', (as) => as.map((a) => a.getAttribute("href")).find((h) => /^\/inspections\/[^/?]+$/.test(h)));
  await go(href);
});
await shot("40-mgr-inspection");
await go("/projects"); await shot("41-mgr-sites");
await go("/projects/p_markey"); await shot("42-mgr-site");
await go("/daily-reports"); await shot("43-mgr-daily-reports");
for (const tab of ["training", "permits", "ppe", "equipment", "notices"]) { await go(`/compliance?tab=${tab}`); await shot(`44-mgr-compliance-${tab}`); }
await go("/incidents"); await shot("45-mgr-incidents");
await go("/reports"); await shot("46-mgr-reports");
await go("/dashboard/tiles"); await shot("47-mgr-tiles");

// ---------- Supervisor: Justus ----------
await login("supervisor");
await shot("50-sup-dashboard");
await shot("51-sup-dashboard-lower", { scrollTo: "text=Fixes to sign off" });
await go("/check-ins"); await shot("52-sup-checkins");
await go("/corrective-actions"); await shot("53-sup-fixes");
await go("/corrective-actions?tab=check"); await shot("54-sup-fixes-signoff");
await go("/assign"); await shot("55-sup-to-assign");
const kevinId = (await db()).users.find((u) => u.email.startsWith("kevin")).id;
await go(`/corrective-actions/new?findingId=${kevinsFinding?.id ?? ""}`);
await step("pick Kevin", async () => { await page.locator(`input[name="assignedToId"][value="${kevinId}"]`).check({ force: true }); });
await shot("56-sup-assign-fix");
await step("assign", async () => { await page.locator('form:has(input[name="assignedToId"]) button[type="submit"]').first().click(); await settle(1200); });
await go("/inspections"); await shot("57-sup-inspections");
await go("/daily-report"); await shot("58-sup-daily-report");
await go("/projects/p_markey/inspections/new?templateId=t_electrical");
await step("run checklist with one failure", async () => {
  for (const g of await page.locator('section[aria-label="Details"] [role="group"]').all()) await g.locator("button").first().click().catch(() => {});
  let failed = false;
  for (let guard = 0; guard < 20; guard++) {
    const names = [...new Set(await page.locator('section input[type="radio"][name^="ui_"]').evaluateAll((els) => els.map((e) => e.name)))];
    for (const n of names) {
      const opts = page.locator(`input[name="${n}"]`);
      const labels = await opts.evaluateAll((els) => els.map((e) => e.closest("label")?.innerText.trim() ?? ""));
      const pick = !failed ? Math.max(0, labels.findIndex((l) => /fail/i.test(l))) : 0;
      await opts.nth(pick).check({ force: true });
      if (!failed) {
        failed = true;
        await page.waitForTimeout(300);
        for (const t of await page.locator("main textarea:visible, main input[type='text']:visible").all()) if (!(await t.inputValue())) await t.fill("Cord jacket split at the plug, taped over");
      }
    }
    const next = page.locator('button:has-text("Next:")');
    if (await next.count()) { await next.click(); await page.waitForTimeout(300); } else break;
  }
  // This checklist requires a photo of what was found.
  const photo = page.locator('input[type="file"][name="evidence"]');
  if (await photo.count()) { await photo.first().setInputFiles(path.join(here, "..", "public", "p_louisville.jpg")); await page.waitForTimeout(1200); }
});
await shot("59-sup-checklist-filled");
await step("finish checklist", async () => { await page.locator('main form button[type="submit"]').click(); await settle(1500); });
await shot("60-sup-checklist-done");

// ---------- The fix: Kevin, then Justus, then Patrick ----------
await login("worker");
const task = (await db()).correctiveActions.find((a) => a.findingId === kevinsFinding?.id);
await go(`/corrective-actions/${task?.id}`); await shot("61-worker-new-task");
await step("attach proof", async () => {
  await page.locator('input[type="file"]').first().setInputFiles(path.join(here, "..", "public", "p_markey.jpg"));
  await page.waitForTimeout(1200);
  await page.locator("textarea").first().fill("Cleared the offcuts to the skip and taped off the landing edge");
});
await shot("62-worker-proof");
await step("mark fixed", async () => { await page.locator('button[type="submit"]:has-text("Mark")').first().click(); await settle(1500); });
await shot("63-worker-sent");

await login("supervisor");
await go(`/corrective-actions/${task?.id}`); await shot("64-sup-signoff");
await step("approve fix", async () => { await page.locator('form:has(input[name="status"][value="verified"]) button[type="submit"]').first().click(); await settle(1200); });
await shot("65-sup-approved");

await login("manager");
await go(`/corrective-actions/${task?.id}`); await shot("66-mgr-closeout");
await step("close", async () => { await page.locator('form:has(input[name="status"][value="closed"]) button[type="submit"]').first().click(); await settle(1200); });
await shot("67-mgr-closed");

// ---------- Incident investigation: Patrick ----------
const incident = (await db()).incidents.find((i) => i.description.startsWith("Forklift clipped"));
await go(`/incidents/${incident?.id}`); await shot("70-mgr-incident");
await step("start investigating", async () => { await page.click('button:has-text("Start investigating")'); await settle(1000); });
await step("fill investigation", async () => {
  await page.fill('textarea[name="rootCause"]', "Laydown yard had no barrier between the forklift route and the temporary panel.");
  await page.fill('textarea[name="preventiveActions"]', "Concrete barriers around temporary panels; forklift route marked and a spotter for reversing.");
  await page.check('input[name="assignFix"]');
  await page.waitForTimeout(300);
  await page.selectOption('select[name="fixAssigneeId"]', kevinId).catch(async () => { await page.selectOption('select[name="fixAssigneeId"]', { index: 1 }); });
  await page.selectOption('select[name="fixWindow"]', "7d");
});
await shot("71-mgr-investigation-form", { scrollTo: "text=Investigation" });
await step("save investigation", async () => { await page.click('button:has-text("Save investigation")'); await settle(1200); });
await shot("72-mgr-investigation-saved", { scrollTo: "text=Investigation" });
await step("close incident", async () => { await page.click('button:has-text("Close out")'); await settle(1200); });
await scrollY(0); await shot("73-mgr-incident-closed", { full: true });

// ---------- Admin: Lawrence ----------
await login("admin");
await shot("80-admin-setup");
await go("/settings/team"); await shot("81-admin-team");
await go("/projects"); await shot("82-admin-sites");
await go("/projects/new"); await shot("83-admin-new-site");
await go("/settings"); await shot("84-admin-settings");
await shot("85-admin-settings-templates", { scrollTo: "#templates" });
await go("/settings/templates/t_daily"); await shot("86-admin-template");
await go("/settings/home"); await shot("87-admin-role-screens");
await go("/settings/incident-form"); await shot("88-admin-incident-form");
await go("/dashboard?view=safety"); await shot("89-admin-safety-overview");
await go("/dashboard?view=safety&project=p_markey"); await shot("90-admin-safety-site");

// ---------- Read-only client: Dana ----------
await login("client");
await shot("91-client-dashboard");
await go("/reports"); await shot("92-client-reports");

// ---------- Phones ----------
await page.setViewportSize({ width: 390, height: 844 });
for (const [role, name] of [["worker", "93-phone-worker"], ["supervisor", "94-phone-supervisor"], ["manager", "95-phone-manager"]]) {
  await login(role);
  await shot(name);
}
await login("worker");
await go("/hazards/new"); await shot("96-phone-report-hazard");
await go("/more"); await shot("97-phone-worker-more");

await browser.close();
console.log(failures.length ? `\n${failures.length} problem(s):\n${failures.join("\n")}` : "\nAll screens captured.");
