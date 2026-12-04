// Follow every internal link each role can see. Flags: redirects (link to a page the
// person can't use), not-found pages, runtime errors. Detail pages capped per pattern.
import { chromium } from "playwright-core";
import { browserOptions, OUT } from "./config.mjs";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const ROLES = {
  admin: "lawrence@besco.example",
  manager: "patrick@besco.example",
  supervisor: "justus@besco.example",
  worker: "kevin@besco.example",
  readonly: "dana@walsh.example",
};
const ONLY = process.argv[2];
const browser = await chromium.launch({ ...browserOptions });
const report = [];

for (const [role, email] of Object.entries(ROLES)) {
  if (ONLY && role !== ONLY) continue;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  let where = "";
  page.on("pageerror", (e) => errors.push(`${where} PAGEERROR ${e.message.split("\n")[0]}`));
  page.on("console", (m) => m.type() === "error" && !/favicon|Failed to load resource/.test(m.text()) && errors.push(`${where} CONSOLE ${m.text().slice(0, 160)}`));
  await page.goto(`${BASE}/login`); await page.waitForTimeout(1200);
  await page.fill("#email", email); await page.fill("#password", "demo1234");
  await page.click('button[type="submit"]'); await page.waitForURL(/dashboard/);

  const pattern = (p) => p.replace(/\/(ca|i|f|p|t|u|inc|cert|ev)_[\w-]+/g, "/$1_*").replace(/=[\w-]+/g, "=*");
  const seenPattern = new Map();
  const queue = ["/dashboard"];
  const seen = new Set(queue);
  const linkedFrom = new Map();
  let visited = 0;
  while (queue.length && visited < 260) {
    const href = queue.shift();
    where = href;
    visited++;
    await page.goto(BASE + href);
    await page.waitForLoadState("load");
    await page.waitForTimeout(500);
    const final = new URL(page.url());
    const want = new URL(BASE + href);
    const text = await page.evaluate(() => document.body.innerText);
    if (final.pathname !== want.pathname) report.push({ role, kind: "REDIRECT", href, to: final.pathname + final.search, from: linkedFrom.get(href) });
    if (/could not be found|^404$/m.test(text)) report.push({ role, kind: "NOTFOUND", href, from: linkedFrom.get(href) });
    const links = await page.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href")));
    for (const l of links) {
      if (!l || !l.startsWith("/") || l.startsWith("//") || l.startsWith("/_next")) continue;
      const pat = pattern(l);
      const n = seenPattern.get(pat) ?? 0;
      if (seen.has(l) || n >= 2) continue;
      seenPattern.set(pat, n + 1);
      seen.add(l);
      linkedFrom.set(l, href);
      queue.push(l);
    }
  }
  for (const e of new Set(errors)) report.push({ role, kind: "ERROR", href: e });
  console.log(`${role}: visited ${visited}, queue left ${queue.length}`);
  await ctx.close();
}
fs.writeFileSync(`${OUT}/links${ONLY ? "-" + ONLY : ""}.json`, JSON.stringify(report, null, 1));
for (const r of report) console.log(`${r.role.padEnd(10)} ${r.kind.padEnd(8)} ${r.href}${r.to ? " -> " + r.to : ""}${r.from ? "   (linked from " + r.from + ")" : ""}`);
await browser.close();
