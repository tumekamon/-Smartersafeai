// localStorage database: persistence, corruption, big files, multi-tab, reset, auth, offline.
import { chromium } from "playwright-core";
import { browserOptions, OUT } from "./config.mjs";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const KEY = "smartsafe.db.v4";
const results = [];
const ok = (name, pass, detail = "") => { results.push({ name, pass, detail }); console.log(`${pass ? "ok  " : "FAIL"} ${name}${detail ? " — " + detail : ""}`); };
const PROFILE = `${OUT}/profile-dbtest`;
fs.rmSync(PROFILE, { recursive: true, force: true });

let ctx = await chromium.launchPersistentContext(PROFILE, { ...browserOptions, viewport: { width: 1280, height: 900 } });
let page = ctx.pages()[0];
const errors = [];
const watch = (p) => { p.on("pageerror", (e) => errors.push(e.message.split("\n")[0])); };
watch(page);
const settle = async (p = page) => { await p.waitForLoadState("load"); await p.waitForTimeout(900); };
const login = async (email, pw = "demo1234", p = page) => {
  await p.goto(`${BASE}/login`); await settle(p);
  await p.evaluate(() => { sessionStorage.clear(); localStorage.removeItem("smartsafe.session"); });
  await p.goto(`${BASE}/login`); await settle(p);
  await p.fill("#email", email); await p.fill("#password", pw);
  await p.click('button[type="submit"]');
  return p.waitForURL(/dashboard/, { timeout: 6000 }).then(() => true, () => false);
};
const db = (p = page) => p.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } }, KEY);
const text = (p = page) => p.evaluate(() => document.body.innerText);

// 1. First visit seeds and saves.
await page.goto(`${BASE}/login`); await settle();
let d = await db();
ok("first visit seeds the database", !!d && d.users.length > 5, d ? `${d.users.length} users, ${d.findings.length} findings` : "nothing saved");
const seedFindingCount = d.findings.length;

// 2. Survives a full browser restart.
await login("kevin@besco.example");
await page.goto(`${BASE}/hazards/new`); await settle();
await page.fill('input[name="note"]', "DBTEST persist across restart");
await page.locator('input[name="category"]').first().check({ force: true });
await page.locator('input[name="risk"][value="medium"]').check({ force: true });
await page.click('button:has-text("Send report")');
await page.waitForURL(/my-reports/, { timeout: 8000 }).catch(() => {});
await ctx.close();
ctx = await chromium.launchPersistentContext(PROFILE, { ...browserOptions, viewport: { width: 1280, height: 900 } });
page = ctx.pages()[0]; watch(page);
await page.goto(`${BASE}/my-reports`); await settle();
ok("data and sign-in survive a browser restart", (await text()).includes("DBTEST persist across restart"), new URL(page.url()).pathname);

// 3. A big photo goes to IndexedDB, not localStorage, and comes back after reload.
const before = (await page.evaluate((k) => localStorage.getItem(k).length, KEY));
await page.goto(`${BASE}/hazards/new`); await settle();
const big = await page.evaluate(async () => {
  const c = document.createElement("canvas"); c.width = 1600; c.height = 1200;
  const g = c.getContext("2d");
  for (let i = 0; i < 4000; i++) { g.fillStyle = `hsl(${Math.random() * 360},70%,50%)`; g.fillRect(Math.random() * 1600, Math.random() * 1200, 40, 40); }
  const b = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.92));
  return Array.from(new Uint8Array(await b.arrayBuffer()));
});
await page.locator('input[type="file"]').first().setInputFiles({ name: "big.jpg", mimeType: "image/jpeg", buffer: Buffer.from(big) });
await page.waitForTimeout(1500);
await page.fill('input[name="note"]', "DBTEST big photo");
await page.locator('input[name="category"]').nth(1).check({ force: true });
await page.locator('input[name="risk"][value="high"]').check({ force: true });
await page.click('button:has-text("Send report")');
await page.waitForURL(/my-reports/, { timeout: 10000 }).catch(() => {});
await page.waitForTimeout(800);
const raw = await page.evaluate((k) => localStorage.getItem(k), KEY);
const refs = raw.split("\\u0000att:").length - 1;
ok("big photo is kept out of localStorage", raw.length - before < 20000 && refs >= 1, `photo ${Math.round(big.length / 1024)} KB, localStorage grew ${raw.length - before} chars, ${refs} file refs`);
const idbCount = await page.evaluate(() => new Promise((r) => { const q = indexedDB.open("smartsafe-files", 1); q.onsuccess = () => { const t = q.result.transaction("files").objectStore("files").count(); t.onsuccess = () => r(t.result); }; q.onerror = () => r(-1); }));
ok("photo stored in IndexedDB", idbCount >= 1, `${idbCount} file(s)`);
await page.reload(); await settle();
d = await db();
const f = d.findings.find((x) => x.title?.includes("DBTEST big photo") || x.description?.includes("DBTEST big photo"));
const insp = f && d.inspections.find((i) => i.id === f.inspectionId);
const hasRef = !!insp && JSON.stringify(insp.evidence).includes("data:image/jpeg");
await login("patrick@besco.example");
await page.goto(`${BASE}/review?finding=${f?.id}`); await settle();
const imgOk = await page.evaluate(() => [...document.images].some((i) => i.src.startsWith("data:image/jpeg") && i.naturalWidth > 500));
ok("photo comes back after reload, from IndexedDB", imgOk, `evidence restored=${hasRef}, full-size image shown to reviewer=${imgOk}`);
await login("kevin@besco.example");

// 4. Corrupted database: the app recovers instead of crashing.
await page.evaluate((k) => localStorage.setItem(k, "{not json"), KEY);
await page.goto(`${BASE}/login`); await settle();
d = await db();
ok("corrupted data is replaced by fresh demo data (and saved)", !!d && d.users.length > 5 && !(await text()).includes("Application error"), d ? `reseeded, now on ${new URL(page.url()).pathname}` : "still broken in localStorage");

// 5. Missing tables (older copy): fills in instead of crashing.
d.checkIns = undefined; d.dailyReports = undefined;
await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY, d]);
const lin = await login("justus@besco.example");
await page.goto(`${BASE}/check-ins`); await settle();
ok("an older copy missing tables still loads", lin && !(await text()).includes("Application error"), new URL(page.url()).pathname);

// 6. Two tabs on one device: a change in one shows in the other without reload.
await page.evaluate((k) => localStorage.removeItem(k), KEY);
await login("kevin@besco.example");
const tab2 = await ctx.newPage(); watch(tab2);
await tab2.goto(`${BASE}/login`); await settle(tab2);
await tab2.evaluate(() => { sessionStorage.clear(); localStorage.removeItem("smartsafe.session"); });
await tab2.goto(`${BASE}/login`); await settle(tab2);
await tab2.fill("#email", "patrick@besco.example"); await tab2.fill("#password", "demo1234");
await tab2.click('button[type="submit"]'); await tab2.waitForURL(/dashboard/);
await tab2.goto(`${BASE}/review`); await settle(tab2);
const reviewBefore = (await text(tab2)).match(/(\d+) findings? to review/)?.[1];
await page.goto(`${BASE}/hazards/new`); await settle();
await page.fill('input[name="note"]', "DBTEST two tabs");
await page.locator('input[name="category"]').first().check({ force: true });
await page.locator('input[name="risk"][value="low"]').check({ force: true });
await page.click('button:has-text("Send report")');
await page.waitForURL(/my-reports/, { timeout: 8000 }).catch(() => {});
await tab2.waitForTimeout(1500);
const reviewAfter = (await text(tab2)).match(/(\d+) findings? to review/)?.[1];
ok("tab 2 (manager) sees tab 1's (worker) report live", Number(reviewAfter) === Number(reviewBefore) + 1, `review count ${reviewBefore} -> ${reviewAfter} without reload`);
await page.reload(); await settle();
ok("each tab keeps its own account", (await text()).includes("Kevin") && (await text(tab2)).includes("Patrick"));
await tab2.close();

// 7. Sign-in rules.
ok("wrong password is refused", !(await login("kevin@besco.example", "nope")) && /incorrect/i.test(await text()));
ok("unknown email is refused the same way", !(await login("nobody@besco.example", "demo1234")) && /incorrect/i.test(await text()));
for (let i = 0; i < 6; i++) await login("amon@besco.example", "bad" + i);
ok("5 wrong tries lock the account for a while", /Too many failed attempts/i.test(await text()));

// 8. Change password, then it persists and the old one stops working.
await login("kevin@besco.example");
await page.goto(`${BASE}/settings/profile`); await settle();
await page.getByText("Change password", { exact: true }).first().click().catch(() => {});
await page.waitForTimeout(400);
const pwFields = page.locator('input[type="password"]');
const nPw = await pwFields.count();
if (nPw >= 2) {
  await pwFields.nth(0).fill("demo1234");
  await pwFields.nth(1).fill("newpass123");
  if (nPw >= 3) await pwFields.nth(2).fill("newpass123");
  await page.locator('form:has(input[type="password"]) button[type="submit"]').first().click();
  await page.waitForTimeout(800);
  console.log("   password form says:", (await text()).split(String.fromCharCode(10)).filter((l) => /password/i.test(l)).slice(-2).join(" / "));
  const okNew = await login("kevin@besco.example", "newpass123");
  const okOld = await login("kevin@besco.example", "demo1234");
  ok("changed password works, old one doesn't", okNew && !okOld, `new=${okNew} old=${okOld}`);
  d = await db();
  ok("password stored hashed, not in plain text", !JSON.stringify(d).includes("newpass123") && !!d.credentials?.[d.users.find((u) => u.email.startsWith("kevin")).id]);
} else ok("change password form found", false, `${nPw} password fields`);

// 9. Deactivated account is shut out at once.
await page.evaluate((k) => { const d = JSON.parse(localStorage.getItem(k)); d.users.find((u) => u.email.startsWith("priya")).active = false; localStorage.setItem(k, JSON.stringify(d)); }, KEY);
await page.goto(`${BASE}/login`); await settle();
ok("deactivated account can't sign in", !(await login("priya@besco.example")));

// 10. Reset demo data: wipes changes, reseeds.
await login("kevin@besco.example", "newpass123");
await page.goto(`${BASE}/more`); await settle();
await page.click('button:has-text("Reset demo data")');
await page.click('button:has-text("Tap again")');
await page.waitForTimeout(1500);
d = await db();
ok("reset demo data reseeds", d.findings.length === seedFindingCount && !JSON.stringify(d.findings).includes("DBTEST"), `${d.findings.length} findings (seed ${seedFindingCount})`);
ok("reset also restores demo passwords", await login("kevin@besco.example", "demo1234"));

// 11. Offline after load: keep working.
await page.goto(`${BASE}/dashboard`); await settle();
await ctx.setOffline(true);
let offlineNav = true;
try {
  await page.click('a[href="/corrective-actions"]', { timeout: 3000 });
  await page.waitForTimeout(2500);
  offlineNav = new URL(page.url()).pathname === "/corrective-actions" && (await text()).includes("My tasks");
} catch { offlineNav = false; }
ok("moving between screens with no signal", offlineNav, new URL(page.url()).pathname);
await ctx.setOffline(false);

// 12. Storage size.
const size = await page.evaluate((k) => localStorage.getItem(k).length, KEY);
ok("database fits comfortably in localStorage", size < 2_000_000, `${(size / 1024).toFixed(0)} K chars of ~5,000 K`);

ok("no page errors during the DB tests", errors.length === 0, errors.slice(0, 3).join(" | "));
fs.writeFileSync(`${OUT}/dbtest.json`, JSON.stringify(results, null, 1));
await ctx.close();
