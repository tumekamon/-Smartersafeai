// Run a checklist end to end as the supervisor: fail one item, pass the rest, submit.
// Expect: an inspection saved, a finding created that skips review (flow rule 1) and
// lands on To assign, with the same count on every page that shows it.
import { chromium } from "playwright-core";
import { browserOptions, OUT } from "./config.mjs";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const browser = await chromium.launch({ ...browserOptions });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message.split("\n")[0]));
const s = async () => { await page.waitForLoadState("load"); await page.waitForTimeout(900); };
const db = () => page.evaluate(() => JSON.parse(localStorage.getItem("smartsafe.db.v4")));
await page.goto(`${BASE}/login`); await s();
await page.evaluate(() => localStorage.clear()); await page.reload(); await s();
await page.fill("#email", "justus@besco.example"); await page.fill("#password", "demo1234"); await page.click('button[type="submit"]'); await page.waitForURL(/dashboard/);
const before = await db();
await page.goto(`${BASE}/projects/p_markey/inspections/new`); await s();
const firstLink = await page.$$eval('a[href*="inspections/new?templateId="]', (as) => as.map((a) => a.getAttribute("href")));
console.log("checklists offered:", firstLink.length);
await page.goto(BASE + firstLink.find((h) => h.includes("t_daily")) ?? firstLink[0]); await s();
// Details chips (level/zone etc.): pick the first of each group.
for (const g of await page.locator('section[aria-label="Details"] [role="group"]:visible').all()) await g.locator("button").first().click().catch(() => {});
let failed = false;
for (let guard = 0; guard < 20; guard++) {
  const items = page.locator('section input[type="radio"][name^="ui_"]');
  const names = [...new Set(await items.evaluateAll((els) => els.map((e) => e.name)))];
  for (const n of names) {
    const opts = page.locator(`input[name="${n}"]`);
    const count = await opts.count();
    // First item ever: the "fail" option (last); everything else: the first (pass).
    const labels = await opts.evaluateAll((els) => els.map((e) => e.closest("label")?.innerText.trim() ?? ""));
    const pick = !failed ? Math.max(0, labels.findIndex((l) => /fail|no|unsafe|bad/i.test(l))) : 0;
    await opts.nth(pick).check({ force: true });
    if (!failed) {
      failed = true;
      await page.waitForTimeout(300);
      for (const t of await page.locator("main textarea:visible, main input[type='text']:visible").all()) if (!(await t.inputValue())) await t.fill("E2E: cord frayed at the plug").catch(() => {});
    }
  }
  const next = page.locator('button:has-text("Next:")');
  if (await next.count()) { await next.click(); await page.waitForTimeout(300); } else break;
}
const submit = page.locator('main form button[type="submit"]');
console.log("submit enabled:", await submit.isEnabled(), "label:", (await submit.innerText()).trim());
await submit.click();
await page.waitForTimeout(2500);
const after = await db();
const newInsp = after.inspections.length - before.inspections.length;
const newFindings = after.findings.filter((f) => !before.findings.some((b) => b.id === f.id));
console.log("landed on:", new URL(page.url()).pathname + new URL(page.url()).search);
console.log("new inspections:", newInsp, "| new findings:", newFindings.map((f) => `${f.title} [${f.reviewerDecision}, ${f.riskLevel}]`));
const toAssign = (d) => d.findings.filter((f) => (f.reviewerDecision === "approved" || f.reviewerDecision === "overridden") && !f.correctiveActionId && f.projectId === "p_markey").length;
console.log("to assign on Markey:", toAssign(before), "->", toAssign(after));
await page.goto(`${BASE}/assign`); await s();
console.log("assign page says:", (await page.evaluate(() => document.body.innerText)).match(/(\d+) to assign/)?.[0], "| sidebar:", await page.locator('aside a[href="/assign"]').innerText());
console.log("errors:", errs.length ? errs : "none");
await browser.close();
