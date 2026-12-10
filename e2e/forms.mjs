// Fill and submit every form, as the role that owns it. Reports for each submit:
// which tables changed in localStorage, where it went, any message or error.
import { chromium } from "playwright-core";
import { browserOptions, OUT } from "./config.mjs";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const U = { admin: "lawrence@besco.example", manager: "patrick@besco.example", supervisor: "justus@besco.example", worker: "kevin@besco.example" };
const CASES = [
  ["admin", "/projects/new"],
  ["admin", "/projects/p_markey/edit"],
  ["admin", "/settings/team"],
  ["admin", "/settings"],
  ["admin", "/settings/home"],
  ["admin", "/settings/incident-form"],
  ["admin", "/settings/templates/t_daily"],
  ["admin", "/settings/profile"],
  ["manager", "/dashboard/tiles"],
  ["manager", "/compliance/permits/new?type=Hot%20Work"],
  ["manager", "/discipline/new"],
  ["supervisor", "/pre-task-plans/new"],
  ["supervisor", "/projects/p_markey/inspections/upload"],
  ["manager", "/compliance/training/new"],
  ["manager", "/compliance/notices/new"],
  ["manager", "/compliance/ppe/new"],
  ["manager", "/compliance/equipment/new"],
  ["manager", "/incidents/new"],
  ["manager", "/incidents/new?kind=full"],
  ["manager", "/corrective-actions/new"],
  ["supervisor", "/daily-report"],
  ["supervisor", "/projects/p_markey/inspections/new"],
  ["supervisor", "/check-ins"],
  ["worker", "/settings/profile/certifications/new"],
  ["worker", "/incidents/new"],
  ["worker", "/check-in"],
];
const ONLY = process.argv[2];

const browser = await chromium.launch({ ...browserOptions });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["geolocation", "camera"], geolocation: { latitude: 38.0322, longitude: -84.5085 } });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message.split("\n")[0]));
const settle = async () => { await page.waitForLoadState("load"); await page.waitForTimeout(900); };
const snapshot = () => page.evaluate(() => JSON.parse(localStorage.getItem("smartsafe.db.v5")));
const changed = (a, b) => Object.keys(b).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => (Array.isArray(b[k]) && Array.isArray(a[k]) && b[k].length !== a[k].length ? `${k}(${a[k].length}→${b[k].length})` : k));
let who = "";
async function login(role) {
  if (who === role) return;
  await page.goto(`${BASE}/login`); await settle();
  await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
  await page.goto(`${BASE}/login`); await settle();
  await page.fill("#email", U[role]); await page.fill("#password", "demo1234");
  await page.click('button[type="submit"]');
  await page.waitForURL(/dashboard/, { timeout: 8000 }).catch(async () => { console.log('LOGIN STUCK', role, page.url(), (await page.evaluate(() => document.body.innerText)).slice(0, 400).split(String.fromCharCode(10)).join(' | ')); process.exit(1); });
  who = role;
}
const jpeg = await (async () => {
  await page.goto(`${BASE}/login`); await settle();
  return page.evaluate(async () => { const c = document.createElement("canvas"); c.width = 640; c.height = 480; const g = c.getContext("2d"); g.fillStyle = "#e33"; g.fillRect(0, 0, 640, 480); g.fillStyle = "#fff"; g.fillRect(200, 150, 240, 180); const b = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85)); return Array.from(new Uint8Array(await b.arrayBuffer())); });
})();
await page.evaluate(() => localStorage.clear());

// Fill every visible control of one form with something sensible.
async function fill(form, stamp) {
  return form.evaluate((f, stamp) => {
    const iso = (d) => d.toISOString().slice(0, 10);
    const today = new Date();
    const later = new Date(Date.now() + 200 * 86400000);
    const earlier = new Date(Date.now() - 100 * 86400000);
    const set = (el, v) => { const proto = Object.getPrototypeOf(el); const desc = Object.getOwnPropertyDescriptor(proto, "value"); desc.set.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
    const radios = new Set();
    for (const el of f.querySelectorAll("input, select, textarea")) {
      if (el.disabled || el.readOnly) continue;
      const name = el.getAttribute("name") || "";
      const t = (el.getAttribute("type") || el.tagName).toLowerCase();
      if (t === "hidden" || t === "file" || t === "submit" || t === "button") continue;
      if (t === "radio") { if (!radios.has(name)) { radios.add(name); if (!f.querySelector(`input[name="${name}"]:checked`)) { el.checked = true; el.click(); } } continue; }
      if (t === "checkbox") { if (!el.checked) el.click(); continue; }
      if (t === "select") { const opt = [...el.options].find((o) => o.value && !o.disabled); if (opt && !el.value) set(el, opt.value); continue; }
      if (el.value && t !== "password") continue;
      if (t === "email") set(el, `test.${stamp}@besco.example`);
      else if (t === "password") set(el, name === "current" ? "demo1234" : "newpass123");
      else if (t === "number") set(el, el.min ? String(Math.max(Number(el.min), 5)) : "5");
      else if (t === "date") set(el, /expir|until|end|due/i.test(name) ? iso(later) : /issue|start|from|date/i.test(name) ? iso(earlier) : iso(today));
      else if (t === "datetime-local") set(el, (/end|until|expires/i.test(name) ? new Date(Date.now() + 8 * 3600000) : new Date(Date.now() + 3600000)).toISOString().slice(0, 16));
      else if (t === "time") set(el, "08:00");
      else if (t === "tel") set(el, "+1 859 555 0101");
      else if (t === "color") set(el, "#0f4c81");
      else if (t === "url") set(el, "https://example.com");
      else set(el, `Test ${name || t} ${stamp}`.slice(0, el.maxLength > 0 ? el.maxLength : 80));
    }
  }, stamp);
}

const rows = [];
let n = 0;
for (const [role, path] of CASES) {
  if (ONLY && !path.includes(ONLY)) continue;
  await login(role);
  await page.goto(BASE + path); await settle();
  const landed = new URL(page.url()).pathname;
  if (landed !== path.split("?")[0]) { rows.push({ role, path, form: "-", result: `REDIRECTED to ${landed}` }); continue; }
  const count = await page.locator("main form").count();
  if (!count) rows.push({ role, path, form: "-", result: "no form on page" });
  for (let i = 0; i < Math.min(count, 6); i++) {
    await page.goto(BASE + path); await settle();
    const form = page.locator("main form").nth(i);
    if (!(await form.isVisible().catch(() => false))) continue;
    const label = ((await form.locator('button[type="submit"], button:not([type])').last().innerText().catch(() => "")) || "?").replace(/\s+/g, " ").slice(0, 40);
    if (/log out|sign out/i.test(label)) continue;
    n++;
    const files = form.locator('input[type="file"]');
    for (let k = 0; k < (await files.count()); k++) await files.nth(k).setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: Buffer.from(jpeg) }).catch(() => {});
    await page.waitForTimeout(600);
    await fill(form, `${n}${Date.now() % 10000}`);
    const before = await snapshot();
    const errBefore = errors.length;
    const btn = form.locator('button[type="submit"], button:not([type])').last();
    await btn.click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(1600);
    const after = await snapshot();
    const diff = changed(before, after);
    const msg = (await page.evaluate(() => [...document.querySelectorAll('[role="alert"], .text-critical, .tone-critical, [aria-live]')].map((e) => e.textContent.trim()).filter((t) => t && t.length < 160).slice(0, 2).join(" / "))) || "";
    rows.push({ role, path, form: label, changed: diff.join(", ") || "—", to: new URL(page.url()).pathname + new URL(page.url()).search, msg, err: errors.slice(errBefore).join(" | ") });
  }
}
fs.writeFileSync(`${OUT}/forms.json`, JSON.stringify(rows, null, 1));
for (const r of rows) console.log(`${r.role.padEnd(10)} ${r.path.padEnd(38)} [${r.form}] ${r.result ?? `changed: ${r.changed}  → ${r.to}${r.msg ? `  msg: ${r.msg}` : ""}${r.err ? `  ERROR: ${r.err}` : ""}`}`);
await browser.close();
