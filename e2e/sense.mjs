// Sense scan: read every page each role can reach and flag text that should never show.
import { chromium } from "playwright-core";
import { browserOptions, OUT } from "./config.mjs";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const ROLES = { admin: "lawrence@besco.example", manager: "patrick@besco.example", supervisor: "justus@besco.example", worker: "kevin@besco.example", readonly: "dana@walsh.example" };
const RULES = [
  ["broken value", /\b(undefined|NaN|null|Invalid Date|\[object \w+\])\b/],
  ["negative count/time", /(^|\s)-\d+\s?(d|h|m|days?|hours?|tasks?|fixes|findings?)\b|in -\d|\b-\d+% (pass|valid)/i],
  ["plural: 1 + plural noun", /(^|[^\d.,])1 (tasks|fixes|findings|reports|inspections|people|workers|sites|checks|items|days|hours|certificates|permits|incidents|check-ins|actions)\b/i],
  ["plural: n + singular noun", /(^|[^\d.,/])([02-9]|\d{2,}) (task|fix|finding|report|inspection|worker|site|check|item|day|hour|certificate|permit|incident|check-in|action)\b(?![-\w])/i],
  ["article: a + vowel", /\ba (Electrical|Egress|Excavation|Equipment|Emergency|OSHA|Hot|hour|AI|Overdue|Incident|Inspection|item)\b/],
  ["doubled word", /\b(\w{3,}) \1\b/i],
  ["empty label", /:\s*$|·\s*·|\(\s*\)/m],
];
const ok = new Set(["Daily Daily"]);
const browser = await chromium.launch({ ...browserOptions });
const hits = [];
for (const [role, email] of Object.entries(ROLES)) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await page.goto(`${BASE}/login`); await page.waitForTimeout(1200);
  await page.fill("#email", email); await page.fill("#password", "demo1234");
  await page.click('button[type="submit"]'); await page.waitForURL(/dashboard/);
  const pattern = (p) => p.replace(/\/(ca|i|f|p|t|u|inc|cert|ev)_[\w-]+/g, "/$1_*").replace(/=[\w-]+/g, "=*");
  const seenPattern = new Map(); const queue = ["/dashboard", "/dashboard?view=safety"]; const seen = new Set(queue);
  let visited = 0;
  while (queue.length && visited < 220) {
    const href = queue.shift(); visited++;
    await page.goto(BASE + href); await page.waitForLoadState("load"); await page.waitForTimeout(450);
    const lines = (await page.evaluate(() => document.body.innerText)).split("\n").map((l) => l.trim()).filter(Boolean);
    for (const line of lines) for (const [rule, re] of RULES) {
      const m = line.match(re);
      if (m && !ok.has(m[0])) hits.push({ role, page: href, rule, text: line.slice(0, 140) });
    }
    for (const l of await page.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href")))) {
      if (!l || !l.startsWith("/") || l.startsWith("//")) continue;
      const pat = pattern(l); const n = seenPattern.get(pat) ?? 0;
      if (seen.has(l) || n >= 2) continue;
      seenPattern.set(pat, n + 1); seen.add(l); queue.push(l);
    }
  }
  console.log(`${role}: ${visited} pages`);
  await page.context().close();
}
// One line per distinct (rule, text), with where it was seen.
const grouped = new Map();
for (const h of hits) {
  const k = `${h.rule}|${h.text}`;
  const g = grouped.get(k) ?? { ...h, where: new Set() };
  g.where.add(`${h.role}:${h.page}`);
  grouped.set(k, g);
}
fs.writeFileSync(`${OUT}/sense.json`, JSON.stringify([...grouped.values()].map((g) => ({ ...g, where: [...g.where] })), null, 1));
for (const g of grouped.values()) console.log(`[${g.rule}] "${g.text}"  — ${[...g.where].slice(0, 3).join(", ")}${g.where.size > 3 ? ` +${g.where.size - 3}` : ""}`);
await browser.close();
