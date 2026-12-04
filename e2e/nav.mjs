// Navigation makes sense for every role: Emergency reachable on phones, one name for Sites,
// labels match the page they open, no duplicate entries in a menu, phone tabs fit each
// role's job, and the Work badge is the sum of the role's own queues.
import { chromium } from "playwright-core";
import { browserOptions } from "./config.mjs";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const ROLES = { admin: "lawrence@besco.example", manager: "patrick@besco.example", supervisor: "justus@besco.example", worker: "kevin@besco.example", readonly: "dana@walsh.example" };
const browser = await chromium.launch(browserOptions);
let failed = 0;
const ok = (name, pass, detail = "") => { if (!pass) failed++; console.log(`${pass ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); };

for (const [role, email] of Object.entries(ROLES)) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const s = async () => { await page.waitForLoadState("load"); await page.waitForTimeout(800); };
  await page.goto(`${BASE}/login`); await s();
  await page.fill("#email", email); await page.fill("#password", "demo1234");
  await page.click('button[type="submit"]'); await page.waitForURL(/dashboard/); await s();
  const tabs = await page.$$eval(".fixed.inset-x-0.bottom-0 a, nav.fixed a", (as) => as.map((a) => ({ label: a.innerText.replace(/\s+/g, " ").replace(/\d+$/, "").trim(), href: a.getAttribute("href"), badge: Number(a.innerText.match(/(\d+)\s*$/)?.[1] ?? 0) })));
  await page.goto(`${BASE}/more`); await s();
  const more = await page.$$eval("main a", (as) => as.map((a) => ({ label: a.innerText.replace(/\s+/g, " ").trim(), href: a.getAttribute("href")?.split("#")[0] })).filter((x) => x.href?.startsWith("/")));
  const title = await page.evaluate(() => document.querySelector("main h1")?.innerText.trim());
  console.log(`\n== ${role}  tabs: ${tabs.map((t) => t.label).join(" · ")}`);
  ok("Emergency reachable from the phone menu", more.some((m) => m.href === "/emergency") || tabs.some((t) => t.href === "/emergency"));
  ok("menu page is titled More (as its tab)", title === "More", title);
  const dupes = more.map((m) => m.href).filter((h, i, a) => a.indexOf(h) !== i && h !== "/settings/profile");
  ok("no two menu entries open the same page", dupes.length === 0, dupes.join(", "));
  ok("no menu entry is called Projects", !more.some((m) => /^Projects\b/.test(m.label)));
  if (role === "admin") {
    // Site pills on the Safety overview must keep the admin on the Safety overview.
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${BASE}/dashboard?view=safety`); await s();
    const pill = page.locator('main a[href*="project="]').first();
    const name = (await pill.innerText()).trim();
    await pill.click(); await s();
    const u = new URL(page.url());
    const shown = await page.evaluate(() => document.body.innerText);
    ok("site pill on Safety overview opens that site's safety picture", u.searchParams.get("view") === "safety" && !!u.searchParams.get("project") && shown.includes("SAFETY SCORE") && shown.toUpperCase().includes(name.toUpperCase()), `${u.pathname}${u.search} (${name})`);
    await page.click('main a:has-text("All sites")'); await s();
    ok("All sites pill also stays on the Safety overview", new URL(page.url()).search === "?view=safety", new URL(page.url()).search);
    await page.setViewportSize({ width: 390, height: 844 });
  }
  if (role === "supervisor") ok("supervisor's phone tabs include Check-ins, not Compliance", tabs.some((t) => t.href === "/check-ins") && !tabs.some((t) => t.href === "/compliance"));
  if (role === "readonly") ok("read-only phone tabs offer Reports, not Work", tabs.some((t) => t.href === "/reports") && !tabs.some((t) => t.href === "/work"));
  if (role === "manager") {
    const work = tabs.find((t) => t.href === "/work")?.badge ?? 0;
    await page.setViewportSize({ width: 1280, height: 900 }); await page.goto(`${BASE}/dashboard`); await s();
    const side = await page.$$eval("aside nav a", (as) => as.map((a) => ({ href: a.getAttribute("href"), n: Number(a.innerText.match(/(\d+)\s*$/)?.[1] ?? 0) })));
    const sum = side.filter((x) => x.href === "/review" || x.href === "/assign").reduce((t, x) => t + x.n, 0);
    ok("manager's Work badge = to review + to assign (as the sidebar)", work === sum, `Work ${work}, sidebar ${sum}`);
  }
  if (role !== "worker") {
    await page.setViewportSize({ width: 1280, height: 900 }); await page.goto(`${BASE}/projects`); await s();
    const sideLabel = await page.$$eval('aside nav a[href="/projects"]', (as) => as.map((a) => a.innerText.trim()));
    ok("sites are called Sites in the sidebar and on the page", sideLabel.every((l) => l === "Sites") && (await page.evaluate(() => document.querySelector("main h1")?.innerText.trim())) === "Sites", `${sideLabel.join("/")}`);
  }
  await page.context().close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll navigation checks passed.");
await browser.close();
process.exit(failed ? 1 : 0);
