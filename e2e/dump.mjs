import { chromium } from "playwright-core";
import { browserOptions, OUT } from "./config.mjs";
import fs from "node:fs";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const [role, email, ...paths] = process.argv.slice(2);
const browser = await chromium.launchPersistentContext(`${OUT}/profile`, { ...browserOptions, viewport: { width: Number(process.env.W || 1280), height: 900 } });
const page = browser.pages()[0] ?? (await browser.newPage());
const settle = async () => { await page.waitForLoadState("load"); await page.waitForTimeout(800); };
await page.goto(`${BASE}/login`); await settle();
if (process.env.RESET) await page.evaluate(() => localStorage.clear());
await page.evaluate(() => { sessionStorage.clear(); localStorage.removeItem("smartsafe.session"); });
await page.goto(`${BASE}/login`); await settle();
await page.fill("#email", email); await page.fill("#password", "demo1234");
await page.click('button[type="submit"]'); await page.waitForURL(/dashboard/); await settle();
fs.mkdirSync(OUT, { recursive: true });
let all = "";
for (const p of paths) {
  await page.goto(BASE + p); await settle();
  const t = await page.evaluate(() => document.body.innerText.replace(/\n{2,}/g, "\n"));
  all += `\n\n######## ${role} ${p} -> ${new URL(page.url()).pathname}\n${t}`;
}
fs.writeFileSync(`${OUT}/${role}${process.env.W ? "-" + process.env.W : ""}.txt`, all);
await browser.close();
