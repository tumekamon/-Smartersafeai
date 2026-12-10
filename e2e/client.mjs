// The client's December requests, end to end: pre-task plans everyone signs, permits from a
// template, full incident report, group + paper checklists, disciplinary actions, hazards to
// both supervisor and safety, and the safety manager's numbers.
import { chromium } from "playwright-core";
import { browserOptions, OUT } from "./config.mjs";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const U = { manager: "patrick@besco.example", supervisor: "justus@besco.example", worker: "kevin@besco.example", client: "dana@walsh.example", director: "director@besco.example" };
const browser = await chromium.launch({ ...browserOptions });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
page.setDefaultTimeout(6000);
page.on("pageerror", (e) => console.log(`FAIL pageerror ${page.url()} ${e.message.split("\n")[0]}`));
const ok = (name, pass, extra = "") => console.log(`${pass ? "ok  " : "FAIL"} ${name}${pass ? "" : ` ${extra}`}`);
const settle = async (ms = 900) => { await page.waitForLoadState("load"); await page.waitForTimeout(ms); };
const go = async (p) => { await page.goto(BASE + p); await settle(); };
const db = () => page.evaluate(() => JSON.parse(localStorage.getItem("smartsafe.db.v4")));
const text = () => page.evaluate(() => document.querySelector("main").innerText);
const shot = (n) => page.screenshot({ path: `${OUT}/client-${n}.png`, fullPage: true });
async function login(role) {
  await page.goto(`${BASE}/login`); await settle(500);
  await page.evaluate(() => { sessionStorage.clear(); localStorage.removeItem("smartsafe.session"); });
  await page.goto(`${BASE}/login`); await settle(500);
  await page.fill("#email", U[role]); await page.fill("#password", "demo1234");
  await page.click('button[type="submit"]'); await page.waitForURL(/dashboard/); await settle();
}
async function draw() {
  const box = page.locator("main canvas");
  await box.scrollIntoViewIfNeeded();
  const b = await box.boundingBox();
  await page.mouse.move(b.x + 30, b.y + 90); await page.mouse.down();
  for (let i = 1; i < 12; i++) await page.mouse.move(b.x + 30 + i * 20, b.y + 90 - (i % 2) * 45);
  await page.mouse.up(); await page.waitForTimeout(150);
}
const answerAll = async (n = 1) => {
  for (const g of await page.locator("main li[role=group]").all()) await g.locator("label").nth(n - 1).click();
};
const pdf = { name: "ob-extract.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF") };
async function step(name, fn) {
  try { await fn(); } catch (e) { ok(name, false, e.message.split("\n").slice(0, 3).join(" ")); await shot(`fail-${name.replace(/\W+/g, "-")}`).catch(() => {}); }
}

await page.goto(`${BASE}/login`); await settle(); await page.evaluate(() => localStorage.clear());

await step("pre-task plan", async () => {
  await login("supervisor");
  await go("/dashboard"); await shot("sup-dashboard");
  await go("/pre-task-plans/new");
  await page.fill("[name=task]", "E2E plan");
  for (const f of ["step", "hazard", "control"]) await page.fill(`[name=${f}]`, `${f} one`);
  await answerAll(2);
  const kevin = page.locator("main label", { hasText: "Kevin" }).first(); await kevin.click();
  await page.click('main form button[type="submit"]'); await settle();
  ok("a 'No' answer stops the plan", /pre-task-plans\/new/.test(page.url()) && (await page.locator('[role=alert]').count()) > 0, page.url());
  ok("a refusal keeps what was typed", (await page.inputValue("[name=task]")) === "E2E plan");
  await answerAll(1); await shot("ptp-new");
  await page.click('main form button[type="submit"]'); await settle();
  ok("plan saved and opened", /pre-task-plans\/(?!new)/.test(page.url()), page.url());
  const submit = page.locator("main button", { hasText: /Submit to safety|still to sign/ });
  ok("can't submit before everyone signs", await submit.isDisabled());
  await page.click('button[aria-label="Sign your name"]'); await draw(); await page.click("text=Save signature"); await settle();
  ok("lead signed, worker not yet", /1 of 2 signed/.test(await text()), await text());
  const url = new URL(page.url()).pathname;
  await login("worker");
  await go("/dashboard");
  ok("worker is asked to sign on Home", /Sign today's pre-task plan/.test(await text()));
  await go("/notifications"); ok("worker is notified to sign", /Sign today's pre-task plan/.test(await text()));
  await go(url); await page.click('button[aria-label="Sign your name"]'); await draw(); await page.click("text=Save signature"); await settle();
  ok("both signed", /2 of 2 signed/.test(await text()));
  await login("supervisor"); await go(url);
  await page.click("text=Submit to safety"); await settle();
  ok("submitted", /Submitted, to review/.test(await text()));
  await login("manager"); await go("/dashboard"); const before = await text(); await shot("manager-dashboard");
  ok("manager dashboard shows the numbers", /Safety audits done/.test(before) && /PTPs submitted/.test(before) && /PTPs reviewed/.test(before));
  const num = (t, l) => Number(t.match(new RegExp(`${l}\\s+(\\d+)`))?.[1]);
  await go(url); await page.fill("[name=note]", "Good plan"); await page.click("text=Mark reviewed"); await settle(); await shot("ptp");
  ok("reviewed with a comment", /Reviewed by Patrick/.test(await text()) && /Good plan/.test(await text()));
  await go("/dashboard"); const after = await text();
  ok("reviewed count went up by one", num(after, "PTPs reviewed") === num(before, "PTPs reviewed") + 1, `${num(before, "PTPs reviewed")} -> ${num(after, "PTPs reviewed")}`);
  const d = await db(); const p = d.preTaskPlans.find((x) => x.task === "E2E plan");
  ok("data: two signatures, submitted, reviewed", p?.signoffs.length === 2 && p.signoffs.every((s) => s.signature && s.signedAt) && p.status === "reviewed");
});

await step("permit", async () => {
  await go("/compliance/permits/new"); await shot("permit-types");
  ok("seven permit types", (await page.locator("main ul a").count()) === 7);
  await page.click("main >> text=LOTO").catch(() => page.locator("main ul a").last().click()); await settle();
  ok("type opens its template", /type=/.test(page.url()));
  await page.fill("main [name=description]", "E2E permit");
  for (const el of await page.locator("main [name^=field_]").all()) (await el.evaluate((e) => e.tagName)) === "SELECT" ? await el.selectOption({ index: 1 }) : await el.fill("e2e");
  await answerAll(1); await shot("permit-form");
  await page.click('main form button[type="submit"]'); await settle();
  ok("issued and opened", /permits\/(?!new)/.test(page.url()), `${page.url()} ${await page.locator("[role=alert]").allInnerTexts()}`);
  await shot("permit");
  await page.check("main form input[type=checkbox]"); await page.fill("[name=closeNote]", "All clear"); await page.click("text=Close permit"); await settle();
  ok("closed out with a note", /Closed/.test(await text()) && /All clear/.test(await text()));
  await go("/reports/permits"); await shot("permit-report");
  ok("in the permit report", /E2E permit/.test(await text()));
  const n = (await db()).permits.length;
  await go("/compliance/permits/new?type=Confined%20Space"); await page.fill("main [name=description]", "no attendant");
  ok("confined space needs an attendant", await page.locator("[name=attendantId]").evaluate((e) => e.required));
  ok("nothing issued by opening a form", (await db()).permits.length === n);
});

await step("full incident report", async () => {
  await login("supervisor"); await go("/incidents/new"); ok("quick report has no documents", (await page.locator("input[type=file]").count()) === 0);
  await page.click("text=Full report with documents"); await settle();
  for (const el of await page.locator("main form textarea[required], main form input[type=text][required], main form input:not([type])[required]").all()) if (!(await el.inputValue())) await el.fill("E2E incident");
  for (const el of await page.locator("main form select[required]").all()) if (!(await el.inputValue())) await el.selectOption({ index: 1 });
  const names = new Set(await page.locator("main form input[type=radio]").evaluateAll((r) => r.map((x) => x.name)));
  for (const n of names) if (!(await page.locator(`input[name="${n}"]:checked`).count())) await page.locator(`label:has(input[name="${n}"])`).first().click();
  await page.fill("[name=obNumber]", "OB 99/2026"); await page.fill("[name=witnessName]", "Wit Ness"); await page.fill("[name=witnessStatement]", "I saw it");
  await page.setInputFiles("[name=doc_ob]", pdf); await page.setInputFiles("[name=doc_witness]", { ...pdf, name: "statement.pdf" }); await shot("incident-full");
  await page.click('main form button[type="submit"]'); await settle(1500);
  const t = await text(); await shot("incident");
  ok("full report shows OB, witness and documents", /OB 99\/2026/.test(t) && /Wit Ness/.test(t) && /ob-extract\.pdf/.test(t) && /statement\.pdf/.test(t), `${page.url()} ${t.slice(0, 300)}`);
  await page.setInputFiles("[name=document]", { ...pdf, name: "later.pdf" }); await page.click('main form:has([name=document]) button[type="submit"]'); await settle(1200);
  ok("document added later", /later\.pdf/.test(await text()));
  await page.click('button[aria-label="Remove later.pdf"]'); await settle();
  ok("document removed", !/later\.pdf/.test(await text()));
  const inc = new URL(page.url()).pathname;
  await page.reload(); await settle(1200);
  const [popup] = await Promise.all([page.context().waitForEvent("page", { timeout: 4000 }).catch(() => null), page.locator("main li", { hasText: "ob-extract.pdf" }).getByText("Open").click()]);
  ok("document still opens after a reload", !!popup); await popup?.close();
  await login("client"); await go(inc);
  ok("read-only can't change documents", (await page.locator("[name=document]").count()) === 0);
});

await step("group checklist", async () => {
  await login("supervisor"); await go("/projects/p_markey/inspections/new?templateId=t_daily");
  for (const g of await page.locator('section[aria-label="Details"] [role="group"]:visible').all()) await g.locator("button").first().click().catch(() => {});
  await page.locator("main details summary", { hasText: "group" }).click();
  await page.locator("main details button", { hasText: "Kevin" }).click(); await shot("group-form");
  ok("group picker", /you and 1 more/.test(await text()));
  const names = [...new Set(await page.locator('input[type="radio"][name^="ui_"]').evaluateAll((e) => e.map((x) => x.name)))];
  for (const n of names) await page.locator(`input[name="${n}"]`).first().check({ force: true });
  await page.getByLabel("Comment (optional)", { exact: true }).first().fill("Passed, but tidy up");
  await page.fill("textarea[name=comment]", "Group done"); await shot("group-form");
  await page.click('main form button[type="submit"]'); await settle(1800);
  const i = (await db()).inspections.find((x) => x.comment === "Group done");
  ok("saved with a comment on a passed check and two people to sign", i?.signoffs?.length === 2 && i.responses.some((r) => r.value === "pass" && /tidy up/.test(r.note ?? "")), `${page.url()} ${await page.locator("[role=alert]").allInnerTexts()}`);
  await go(`/inspections/${i.id}`); await shot("group-result");
  ok("comment shown on the passed check", /tidy up/.test(await text()));
  await page.click('button[aria-label="Sign your name"]'); await draw(); await page.click("text=Save signature"); await settle();
  await page.click('button[aria-label^="Sign: hand this device to Kevin"]'); await draw(); await page.click("text=Save signature"); await settle();
  ok("group signed, one on the lead's device", /2 of 2 signed/.test(await text()) && /'s device/.test(await text()));
});

await step("paper checklist", async () => {
  await login("supervisor"); await go("/projects/p_markey/inspections/upload"); await shot("paper");
  await page.selectOption("[name=templateId]", "t_safety_audit"); await page.waitForTimeout(300);
  for (const el of await page.locator("main [name^=field_]").all()) (await el.evaluate((e) => e.tagName)) === "SELECT" ? await el.selectOption({ index: 1 }) : await el.fill("e2e");
  await page.setInputFiles("[name=paper]", pdf);
  await page.selectOption('[aria-label="Add a failed check"]', { index: 1 }); await page.locator('input[placeholder="What\'s wrong?"]').fill("Broken on paper");
  await page.locator("main label", { hasText: "Kevin" }).first().click(); await page.fill("[name=comment]", "Group walk");
  const n = (await db()).findings.length;
  await page.click('main form button[type="submit"]'); await settle(1500);
  const d = await db(); const i = d.inspections.find((x) => x.paper);
  ok("uploaded with file, signer and comment", !!i && i.paper.files.length === 1 && i.signoffs.some((s) => s.onPaper) && i.comment === "Group walk", `${page.url()} ${await page.locator("[role=alert]").allInnerTexts()}`);
  ok("the failed check became a finding", d.findings.length === n + 1);
  await go(`/inspections/${i.id}`); await shot("paper-result");
  ok("shown on the checklist", /Done on paper/.test(await text()) && /Group walk/.test(await text()) && /Signed on the paper copy/.test(await text()));
  await login("worker"); await go(`/inspections/${i.id}`);
  ok("a person who signed it can open it", /Group walk/.test(await text()), page.url());
});

await step("hazard to both", async () => {
  await login("worker");
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem("smartsafe.db.v4")); window.n = d.findings.length; });
  const d = await db(); const f = d.findings.find((x) => x.source === "field" && x.reviewerDecision === "pending" && x.projectId === "p_markey");
  ok("seed has a field hazard waiting", !!f);
  if (!f) return;
  for (const who of ["supervisor", "manager"]) { await login(who); await go("/notifications"); ok(`${who} is told about it`, (await text()).includes(`Hazard reported: ${f.title}`)); }
  await login("supervisor"); await go("/assign"); await shot("assign"); ok("supervisor sees it with safety", /REPORTED, WITH SAFETY/i.test(await text()) && (await text()).includes(f.title));
});

await step("discipline", async () => {
  await login("supervisor"); await go("/discipline/new");
  ok("supervisor gives only verbal or written", (await page.locator("[name=level]").count()) === 2);
  const kevinId = await page.locator("[name=userId] option", { hasText: "Kevin" }).getAttribute("value");
  await page.selectOption("[name=userId]", kevinId); await page.locator("label:has([name=level])").first().click();
  await page.selectOption("[name=category]", { index: 1 }); await page.fill("main [name=description]", "E2E what"); await page.fill("[name=expectation]", "E2E expect"); await shot("discipline-new");
  await page.click('main form button[type="submit"]'); await settle();
  const url = new URL(page.url()).pathname; ok("recorded", /discipline\/(?!new)/.test(url), url);
  await login("worker"); await go("/discipline"); ok("worker sees only their own", (await page.locator("main li").count()) === (await db()).disciplinaryActions.filter((x) => x.userId === kevinId).length);
  await go("/discipline/new"); ok("worker can't issue one", /\/discipline$/.test(page.url()), page.url());
  await go(url); await draw(); await page.locator("main button", { hasText: /^Sign$/ }).click(); await settle(); await shot("discipline");
  ok("worker signed", (await page.locator('img[alt^="Signature"]').count()) === 1);
  await login("client"); await go(url); ok("client can't see it", /could not be found|not found|404/i.test(await page.evaluate(() => document.body.innerText)));
  await login("manager"); await go("/discipline"); ok("safety sees it", /Kevin/.test(await text()));
});
await step("director", async () => {
  await login("director"); await shot("director");
  ok("the director opens on the safety picture", /view=safety/.test(page.url()) && /Safety audits done/.test(await text()), page.url());
  await go("/discipline"); ok("the director sees disciplinary actions", (await page.locator("main li").count()) >= 3);
});
await page.setViewportSize({ width: 390, height: 844 });
await login("supervisor");
for (const p of ["/pre-task-plans", "/pre-task-plans/new", "/compliance/permits/new?type=Hot%20Work", "/reports/permits", "/discipline/new", "/incidents/new?kind=full", "/projects/p_markey/inspections/upload"]) {
  await go(p); ok(`fits a phone: ${p}`, await page.evaluate(() => document.documentElement.scrollWidth <= 391));
}
await go("/pre-task-plans/new"); await shot("m-ptp-new");
await browser.close();
