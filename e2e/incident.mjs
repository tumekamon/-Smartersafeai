// Incidents end to end (Nov 30 review): date and time it happened, investigation
// (date, time, investigator, root cause, prevention), no closing before it, a printable
// page, and the dashboard's incident numbers agreeing with the Incidents page.
import { chromium } from "playwright-core";
import { browserOptions } from "./config.mjs";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const browser = await chromium.launch(browserOptions);
const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message.split("\n")[0]));
const settle = async () => { await page.waitForLoadState("load"); await page.waitForTimeout(900); };
const text = () => page.evaluate(() => document.body.innerText);
const db = () => page.evaluate(() => JSON.parse(localStorage.getItem("smartsafe.db.v4")));
let failed = 0;
const ok = (name, pass, detail = "") => { if (!pass) failed++; console.log(`${pass ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); };
async function login(email) {
  await page.goto(`${BASE}/login`); await settle();
  await page.evaluate(() => { sessionStorage.clear(); localStorage.removeItem("smartsafe.session"); });
  await page.goto(`${BASE}/login`); await settle();
  await page.fill("#email", email); await page.fill("#password", "demo1234");
  await page.click('button[type="submit"]'); await page.waitForURL(/dashboard/);
}
const openCounts = async () => {
  await page.goto(`${BASE}/incidents`); await settle();
  const list = Number((await text()).match(/(\d+) open or under investigation/)?.[1]);
  await page.goto(`${BASE}/dashboard`); await settle();
  const dash = await page.evaluate(() => {
    const dt = [...document.querySelectorAll("dt")].find((d) => d.textContent.trim() === "Open incidents");
    return Number(dt?.nextElementSibling?.textContent);
  });
  return { list, dash };
};

// The company's own required questions (Settings → Incident form): answer each one.
const answerCompanyQuestions = () =>
  page.evaluate(() => {
    const seen = new Set();
    for (const el of document.querySelectorAll('main form [name^="field_"]')) {
      if (seen.has(el.name)) continue;
      seen.add(el.name);
      if (el.type === "radio") el.click();
      else if (el.tagName === "SELECT") el.value = el.options[1]?.value ?? "";
      else if (!el.value) { el.value = "E2E answer"; el.dispatchEvent(new Event("input", { bubbles: true })); }
    }
  });

await page.goto(`${BASE}/login`); await settle();
await page.evaluate(() => localStorage.clear());

// 1. Report with a date and time two hours ago.
await login("kevin@besco.example");
await page.goto(`${BASE}/incidents/new`); await settle();
const twoHoursAgo = new Date(Date.now() - 2 * 3600_000);
const pad = (n) => String(n).padStart(2, "0");
const date = `${twoHoursAgo.getFullYear()}-${pad(twoHoursAgo.getMonth() + 1)}-${pad(twoHoursAgo.getDate())}`;
const time = `${pad(twoHoursAgo.getHours())}:${pad(twoHoursAgo.getMinutes())}`;
ok("report form asks when it happened", (await page.locator('input[name="occurredDate"]').count()) === 1 && (await page.locator('input[name="occurredTime"]').count()) === 1);
await page.locator('input[name="type"][value="property_damage"]').check({ force: true });
await page.selectOption('select[name="projectId"]', { index: 1 }).catch(() => {});
await page.fill('input[name="occurredDate"]', date);
await page.fill('input[name="occurredTime"]', time);
await page.fill('textarea[name="description"]', "E2E: forklift clipped the temporary panel enclosure");
await answerCompanyQuestions();
await page.click('main form button[type="submit"]');
await page.waitForURL(/\/incidents$/, { timeout: 8000 }).catch(() => {});
let d = await db();
const inc = d.incidents.find((i) => i.description.startsWith("E2E: forklift"));
ok("incident saved with the time it happened", !!inc?.occurredAt && Math.abs(new Date(inc.occurredAt) - twoHoursAgo) < 60_000, inc?.occurredAt);

// 2. A date in the future is refused with a message (and nothing saved).
await page.goto(`${BASE}/incidents/new`); await settle();
const tomorrow = new Date(Date.now() + 86400_000);
await page.locator('input[name="type"][value="near_miss"]').check({ force: true });
await page.selectOption('select[name="projectId"]', { index: 1 }).catch(() => {});
await page.fill('input[name="occurredDate"]', `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`);
await page.fill('textarea[name="description"]', "E2E: future incident");
await answerCompanyQuestions();
await page.evaluate(() => document.querySelector('input[name="occurredDate"]').removeAttribute("max"));
await page.click('main form button[type="submit"]');
await page.waitForTimeout(1200);
d = await db();
ok("a future date is refused with a reason", !d.incidents.some((i) => i.description === "E2E: future incident") && /can't be in the future/.test(await text()));

// 3. The manager sees it; dashboard and Incidents page agree on the open count.
await login("patrick@besco.example");
let c = await openCounts();
ok("dashboard open incidents = Incidents page", c.list === c.dash && c.list === d.incidents.filter((i) => i.status !== "closed").length, `page ${c.list}, dashboard ${c.dash}`);

// 4. Detail page: printable, start investigating, can't close without an investigation.
await page.goto(`${BASE}/incidents/${inc.id}`); await settle();
ok("incident page shows when it happened", (await text()).includes("Happened"));
ok("incident page has Print / Save PDF", (await page.locator('button:has-text("Print / Save PDF")').count()) === 1);
await page.click('button:has-text("Start investigating")');
await page.waitForTimeout(1000);
ok("close is held back until the investigation is saved", (await text()).includes("Save the investigation above to close this incident") && (await page.locator('button:has-text("Close out")').count()) === 0);

// 5. Record the investigation, then close.
await page.fill('textarea[name="rootCause"]', "Laydown yard had no barrier between the forklift route and the panel.");
await page.fill('textarea[name="preventiveActions"]', "Concrete barriers around temporary panels; forklift routes marked.");
// 5b. Turn the prevention into a tracked fix for Kevin.
const kevinId = (await db()).users.find((u) => u.email.startsWith("kevin")).id;
await page.check('input[name="assignFix"]');
await page.selectOption('select[name="fixAssigneeId"]', kevinId);
await page.selectOption('select[name="fixWindow"]', "24h");
await page.click('button:has-text("Save investigation")');
await page.waitForTimeout(1200);
d = await db();
const inv = d.incidents.find((i) => i.id === inc.id)?.investigation;
ok("investigation saved with date, time, investigator, cause, prevention", !!inv?.investigatedAt && !!inv.investigatorId && !!inv.rootCause && !!inv.preventiveActions);
const fixTask = d.correctiveActions.find((a) => a.incidentId === inc.id);
ok("prevention became a tracked fix, linked both ways", !!fixTask && d.incidents.find((i) => i.id === inc.id)?.correctiveActionId === fixTask.id && fixTask.assignedToId === kevinId && fixTask.status === "open", fixTask?.description?.slice(0, 60));
ok("incident page shows the fix and its status", /Fix\s*Not done yet/.test(await text()));
await page.click('button:has-text("Close out")');
await page.waitForTimeout(1200);
d = await db();
ok("incident closes once investigated", d.incidents.find((i) => i.id === inc.id)?.status === "closed");
c = await openCounts();
ok("open counts still agree after closing", c.list === c.dash, `page ${c.list}, dashboard ${c.dash}`);

// 5c. The fix is on Kevin's task list.
await login("kevin@besco.example");
await page.goto(`${BASE}/corrective-actions`); await settle();
ok("the fix shows on the assignee's task list", (await text()).includes("Prevent a repeat of the property damage"));
await login("patrick@besco.example");
await page.goto(`${BASE}/dashboard`); await settle();

// 6. Dashboard incidents panel: property damage and the type legend match the data.
const ninety = Date.now() - 90 * 86400_000;
const recent = d.incidents.filter((i) => new Date(i.occurredAt ?? i.reportedAt).getTime() >= ninety);
const panel = await page.evaluate(() => {
  const dt = [...document.querySelectorAll("dt")].find((x) => x.textContent.trim() === "Property damage");
  const items = [...document.querySelectorAll('section[aria-label="Incidents"] figcaption li')].map((li) => li.innerText.split("\n").map((s) => s.trim()).filter(Boolean));
  return { damage: Number(dt?.nextElementSibling?.textContent), legend: items };
});
ok("property damage (90 days) matches the data", panel.damage === recent.filter((i) => i.type === "property_damage").length, `${panel.damage}`);
ok("type legend names every type with its count", panel.legend.length === 5 && panel.legend.every((l) => l.length === 2 && !Number.isNaN(Number(l[1]))), JSON.stringify(panel.legend));

// 7. Heat map toggle switches to open findings only.
await page.click('button:has-text("Still open")');
await page.waitForTimeout(500);
ok("heat map switches to open findings", (await text()).includes("Open findings by location"));

// 8. Inspection pages can be printed.
await page.goto(`${BASE}/inspections`); await settle();
const firstInspection = await page.$$eval('a[href^="/inspections/"]', (as) => as.map((a) => a.getAttribute("href")).find((h) => /^\/inspections\/[^/?]+$/.test(h)));
await page.goto(BASE + firstInspection); await settle();
ok("inspection page has Print / Save PDF", (await page.locator('button:has-text("Print / Save PDF")').count()) === 1);

ok("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
console.log(failed ? `\n${failed} check(s) failed` : "\nAll incident checks passed.");
await browser.close();
process.exit(failed ? 1 : 0);
