// End-to-end: worker reports -> manager approves -> supervisor assigns -> worker fixes
// -> supervisor approves -> manager closes. Checks the data after every step and after reloads.
import { chromium } from "playwright-core";
import { browserOptions, OUT } from "./config.mjs";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const U = { manager: "patrick@besco.example", supervisor: "justus@besco.example", worker: "kevin@besco.example" };

const browser = await chromium.launchPersistentContext(`${OUT}/profile`, { ...browserOptions, viewport: { width: 1280, height: 900 } });
const page = browser.pages()[0] ?? (await browser.newPage());
const errors = [];
page.on("pageerror", (e) => errors.push(`PAGEERROR ${e.message.split("\n")[0]}`));
page.on("console", (m) => m.type() === "error" && errors.push(`CONSOLE ${m.text().slice(0, 200)}`));

const settle = async () => { await page.waitForLoadState("load"); await page.waitForTimeout(700); };
const db = () => page.evaluate(() => JSON.parse(localStorage.getItem("smartsafe.db.v4")));
const step = (s) => console.log(`\n# ${s}`);
const fail = async (msg) => {
  console.log("FAIL:", msg, "\nURL:", page.url(), "\nTEXT:", (await page.evaluate(() => document.body.innerText)).slice(0, 1200));
  console.log(errors.join("\n"));
  await browser.close();
  process.exit(1);
};

async function login(email) {
  await page.goto(`${BASE}/login`);
  await settle();
  await page.evaluate(() => { sessionStorage.clear(); localStorage.removeItem("smartsafe.session"); });
  await page.goto(`${BASE}/login`);
  await settle();
  await page.fill("#email", email);
  await page.fill("#password", "demo1234");
  await page.click('button[type="submit"]');
  await page.waitForURL(/dashboard/, { timeout: 10000 }).catch(() => fail(`login ${email}`));
  await settle();
}

// Fresh demo data.
await page.goto(`${BASE}/login`);
await settle();
await page.evaluate(() => localStorage.clear());

step("worker reports a hazard");
await login(U.worker);
await page.goto(`${BASE}/hazards/new`);
await settle();
await page.fill('input[name="note"]', "E2E: loose rebar on the walkway");
await page.locator('input[name="category"]').first().check({ force: true });
await page.locator('input[name="risk"][value="high"]').check({ force: true });
await page.click('button:has-text("Send report")');
await page.waitForURL(/my-reports\?sent=/, { timeout: 10000 }).catch(() => fail("hazard not sent"));
const findingId = new URL(page.url()).searchParams.get("sent");
let d = await db();
const finding = d.findings.find((f) => f.id === findingId);
if (!finding) await fail("finding not in localStorage");
console.log("finding", findingId, finding.reviewerDecision, finding.projectId);
await page.reload();
await settle();
if (!(await page.evaluate(() => document.body.innerText)).includes("loose rebar")) await fail("report missing after reload");
console.log("ok: report saved and survives reload");
if (process.env.STOP === "report") { await browser.close(); process.exit(0); }

step("manager approves it in Review");
await login(U.manager);
await page.goto(`${BASE}/review?finding=${findingId}`);
await settle();
await page.click('button:has-text("Approve · send to supervisor")').catch(() => fail("no approve button"));
await page.waitForTimeout(1200);
d = await db();
console.log("decision:", d.findings.find((f) => f.id === findingId).reviewerDecision);
if (d.findings.find((f) => f.id === findingId).reviewerDecision !== "approved") await fail("not approved");

step("supervisor assigns the fix to the worker");
await login(U.supervisor);
await page.goto(`${BASE}/assign`);
await settle();
if (!(await page.evaluate(() => document.body.innerText)).includes("loose rebar")) console.log("WARN: finding not listed on /assign");
await page.goto(`${BASE}/corrective-actions/new?findingId=${findingId}`);
await settle();
const kevin = d.users.find((u) => u.email === U.worker).id;
await page.locator(`input[name="assignedToId"][value="${kevin}"]`).check({ force: true }).catch(() => fail("worker not offered as assignee"));
await page.locator('form:has(input[name="assignedToId"]) button[type="submit"]').first().click().catch(() => fail("no assign submit"));
await page.waitForTimeout(1500);
d = await db();
const task = d.correctiveActions.find((a) => a.findingId === findingId);
if (!task) await fail("task not created");
console.log("task", task.id, task.status, "->", task.assignedToId === kevin ? "kevin" : task.assignedToId);

step("worker marks it fixed");
await login(U.worker);
await page.goto(`${BASE}/corrective-actions/${task.id}`);
await settle();
// Fixes from a finding need a photo: make a tiny JPEG on the page.
const jpeg = await page.evaluate(async () => {
  const c = document.createElement("canvas"); c.width = 64; c.height = 64;
  const g = c.getContext("2d"); g.fillStyle = "#3a7"; g.fillRect(0, 0, 64, 64);
  const b = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.8));
  return Array.from(new Uint8Array(await b.arrayBuffer()));
});
const fileInput = page.locator('input[type="file"]').first();
await fileInput.setInputFiles({ name: "fixed.jpg", mimeType: "image/jpeg", buffer: Buffer.from(jpeg) }).catch(() => fail("no photo input"));
await page.waitForTimeout(800);
const ta = page.locator("textarea").first();
if (await ta.count()) await ta.fill("E2E: rebar cleared");
await page.locator('button[type="submit"]:has-text("Mark")').first().click().catch(() => fail("no mark fixed button"));
await page.waitForTimeout(2000);
d = await db();
let t = d.correctiveActions.find((a) => a.id === task.id);
console.log("status:", t.status, "photo:", t.completionPhoto?.dataUrl?.slice(0, 30));
if (t.status !== "completed") await fail("not completed");
if (process.env.STOP === "fixed") { await browser.close(); process.exit(0); }

step("supervisor approves the fix");
await login(U.supervisor);
await page.goto(`${BASE}/corrective-actions/${task.id}`);
await settle();
await page.locator('form:has(input[name="status"][value="verified"]) button[type="submit"]').first().click().catch(() => fail("no approve"));
await page.waitForTimeout(1500);
d = await db();
t = d.correctiveActions.find((a) => a.id === task.id);
console.log("status:", t.status);
if (t.status !== "verified") await fail("not verified");

step("manager closes it out");
await login(U.manager);
await page.goto(`${BASE}/corrective-actions/${task.id}`);
await settle();
await page.locator('form:has(input[name="status"][value="closed"]) button[type="submit"]').first().click().catch(() => fail("no close"));
await page.waitForTimeout(1500);
d = await db();
t = d.correctiveActions.find((a) => a.id === task.id);
console.log("status:", t.status);
if (t.status !== "closed") await fail("not closed");

step("after a full reload the photo and status are still there");
await page.reload();
await settle();
const txt = await page.evaluate(() => document.body.innerText);
console.log(txt.includes("Closed") ? "ok: closed shown" : "WARN: 'Closed' not shown");
const imgs = await page.$$eval("img", (is) => is.filter((i) => i.src.startsWith("data:image")).length);
console.log("data images on page:", imgs);
const raw = await page.evaluate(() => localStorage.getItem("smartsafe.db.v4"));
console.log("localStorage db size:", raw.length, "chars; file refs:", (raw.match(/\\u0000att:/g) || []).length);

console.log("\n== errors\n" + ([...new Set(errors)].join("\n") || "none"));
await browser.close();
