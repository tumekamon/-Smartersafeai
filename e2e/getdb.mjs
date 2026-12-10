import { chromium } from "playwright-core";
import { browserOptions, OUT } from "./config.mjs";
import fs from "node:fs";
const browser = await chromium.launchPersistentContext(`${OUT}/profile`, { ...browserOptions, viewport: { width: 1280, height: 900 } });
const page = browser.pages()[0] ?? (await browser.newPage());
await page.goto(`${process.env.BASE_URL || "http://localhost:3000"}/login`); await page.waitForTimeout(1500);
if (process.env.RESET) { await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(1500); }
fs.writeFileSync(`${OUT}/db.json`, await page.evaluate(() => localStorage.getItem("smartsafe.db.v5")));
await browser.close();
