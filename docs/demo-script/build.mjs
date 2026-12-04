// Builds the walkthrough script PDF from content.mjs and the captured screens.
// 1) start the app and run capture.mjs (screens), 2) node docs/demo-script/build.mjs
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { faq, flow, glossary, meta, parts, roles, rules } from "./content.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const img = (name) => pathToFileURL(path.join(here, "shots", `${name}.jpg`)).href;
let commit = "";
try { commit = execSync("git rev-parse --short HEAD", { cwd: here }).toString().trim(); } catch {}
const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
const ROLE = {
  all: ["Everyone", "#44536A"],
  admin: ["L1 Admin · Lawrence", "#0B1F33"],
  manager: ["L2 Safety manager · Patrick", "#0F4C81"],
  supervisor: ["L3 Supervisor · Justus", "#7A4B00"],
  worker: ["L4 Worker · Kevin", "#0A6B3A"],
  client: ["Read-only client · Dana", "#6B3FA0"],
};
let n = 0;
const missing = [];
const screen = (s, phone) => {
  n += 1;
  if (!fs.existsSync(path.join(here, "shots", `${s.shot}.jpg`))) missing.push(s.shot);
  const [roleLabel, roleColor] = ROLE[s.who] ?? ROLE.all;
  const actions = s.do?.length ? `<div class="do"><span class="tag">Do</span><ol>${s.do.map((d) => `<li>${esc(d)}</li>`).join("")}</ol></div>` : "";
  const points = s.points?.length ? `<div class="points"><span class="tag tag-point">Point out</span><ul>${s.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div>` : "";
  if (phone) {
    return `<figure class="phone"><img src="${img(s.shot)}" alt=""><figcaption><b>${n}. ${esc(s.title)}</b><span class="role" style="--c:${roleColor}">${esc(roleLabel)}</span><p class="say">“${esc(s.say)}”</p></figcaption></figure>`;
  }
  return `<section class="screen">
    <header><span class="num">${n}</span><h3>${esc(s.title)}</h3><span class="role" style="--c:${roleColor}">${esc(roleLabel)}</span></header>
    <img class="shot" src="${img(s.shot)}" alt="">
    ${actions}
    <div class="say-block"><span class="tag tag-say">Say</span><p>“${esc(s.say)}”</p></div>
    ${points}
  </section>`;
};

// Screen numbers in document order, so the short version always points at the right ones.
const numberOf = new Map(parts.flatMap((p) => p.screens).map((sc, i) => [sc.shot, i + 1]));
const SHORT = ["01-login", "10-worker-myday", "15-worker-report-hazard", "16-worker-report-hazard-filled", "17-worker-my-reports", "30-mgr-dashboard", "36-mgr-review", "37-mgr-review-after", "55-sup-to-assign", "56-sup-assign-fix", "61-worker-new-task", "62-worker-proof", "63-worker-sent", "64-sup-signoff", "65-sup-approved", "66-mgr-closeout", "67-mgr-closed"];
const ranges = (nums) => {
  const out = [];
  for (const x of nums.sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && x === last[1] + 1) last[1] = x; else out.push([x, x]);
  }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(", ");
};
const shortList = ranges(SHORT.map((k) => numberOf.get(k)).filter(Boolean));

const flowHtml = flow
  .map(([step, who, what], i) => `<div class="flow-step"><div class="flow-n">${i + 1}</div><b>${esc(step)}</b><span>${esc(who)}</span><small>${esc(what)}</small></div>${i < flow.length - 1 ? '<div class="flow-arrow">→</div>' : ""}`)
  .join("");

const toc = parts.map((p) => `<li><a href="#${p.id}">${esc(p.title)}</a> <span>${p.screens.length} screen${p.screens.length === 1 ? "" : "s"}</span></li>`).join("");

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(meta.title)} · ${esc(meta.subtitle)}</title>
<style>
  @page { size: A4; margin: 14mm 13mm 16mm; }
  :root { --ink:#0B1F33; --blue:#0F4C81; --tint:#DCEBF7; --body:#44536A; --ground:#F4F7FA; --hivis:#FFC20E; }
  * { box-sizing: border-box; }
  body { margin:0; font: 10.5pt/1.5 "Segoe UI", system-ui, sans-serif; color: var(--ink); }
  h1,h2,h3 { font-family: Georgia, "Source Serif 4", serif; margin: 0; }
  .mono { font-family: ui-monospace, Consolas, monospace; letter-spacing: .08em; text-transform: uppercase; font-size: 8pt; }
  .cover { height: 260mm; display:flex; flex-direction:column; justify-content:space-between; background: var(--ink); color:#fff; margin: -14mm -13mm 0; padding: 24mm 20mm; page-break-after: always; }
  .brand { display:flex; align-items:center; gap:10px; font: 700 18pt Georgia, serif; }
  .tick { width:34px; height:34px; border-radius:9px; background: var(--hivis); color: var(--ink); display:flex; align-items:center; justify-content:center; font-size:20px; }
  .cover h1 { font-size: 40pt; line-height: 1.05; margin-top: 8mm; }
  .cover .promise { font-size: 15pt; color:#c9daec; margin-top: 6mm; max-width: 140mm; }
  .cover .meta { color:#c9daec; font-size: 9.5pt; }
  .cover .bar { height:4px; width: 60mm; background: var(--hivis); margin: 8mm 0; }
  h2.part { font-size: 21pt; padding-top: 2mm; border-top: 3px solid var(--blue); margin: 0 0 3mm; page-break-before: always; }
  h2.plain { font-size: 18pt; border-top: 3px solid var(--blue); padding-top: 2mm; margin: 6mm 0 3mm; }
  .intro { color: var(--body); font-size: 11pt; margin: 0 0 5mm; }
  .box { background: var(--ground); border-radius: 10px; padding: 4mm 5mm; margin: 3mm 0 5mm; }
  .box h4 { margin: 0 0 2mm; font-size: 10.5pt; }
  table { width:100%; border-collapse: collapse; font-size: 9.5pt; margin: 2mm 0 5mm; }
  th, td { text-align:left; vertical-align: top; padding: 2.2mm 2mm; border-bottom: 1px solid #d5dde6; }
  th { font-family: ui-monospace, Consolas, monospace; font-size: 7.5pt; letter-spacing: .06em; text-transform: uppercase; color: var(--body); }
  td.lvl { font-weight: 700; color: var(--blue); white-space: nowrap; }
  .flow { display:flex; align-items:stretch; gap: 1.5mm; margin: 3mm 0 4mm; }
  .flow-step { flex:1; background: var(--tint); border-radius: 8px; padding: 2.5mm; display:flex; flex-direction:column; gap: .6mm; }
  .flow-step b { font-size: 10pt; } .flow-step span { font-size: 8pt; color: var(--blue); font-weight:600; } .flow-step small { font-size: 7.6pt; color: var(--body); line-height: 1.3; }
  .flow-n { width: 18px; height: 18px; border-radius: 50%; background: var(--ink); color:#fff; font-size: 8pt; display:flex; align-items:center; justify-content:center; }
  .flow-arrow { align-self:center; color: var(--blue); font-weight: 700; }
  ul.rules li, .points li, .do li { margin: .8mm 0; }
  .toc { columns: 1; padding-left: 0; list-style: none; } .toc li { display:flex; justify-content:space-between; border-bottom: 1px dotted #c3ccd6; padding: 1.4mm 0; } .toc a { color: var(--ink); text-decoration: none; font-weight: 600; } .toc span { color: var(--body); font-size: 9pt; }
  .screen { page-break-inside: avoid; break-inside: avoid; margin: 0 0 7mm; padding-bottom: 5mm; border-bottom: 1px solid #e3e8ee; }
  .screen header { display:flex; align-items:center; gap: 3mm; margin-bottom: 2.5mm; }
  .num { width: 24px; height: 24px; border-radius: 7px; background: var(--hivis); font-weight: 700; display:flex; align-items:center; justify-content:center; font-size: 9.5pt; flex-shrink: 0; }
  .screen h3 { font-size: 13.5pt; flex: 1; }
  .role { font-size: 7.6pt; font-weight: 700; color: #fff; background: var(--c); border-radius: 999px; padding: 1mm 2.6mm; white-space: nowrap; }
  img.shot { width: 100%; border-radius: 8px; border: 1px solid #d5dde6; display:block; margin-bottom: 3mm; }
  .tag { display:inline-block; font: 700 7.5pt ui-monospace, Consolas, monospace; letter-spacing: .08em; text-transform: uppercase; background: var(--ink); color:#fff; border-radius: 4px; padding: .5mm 1.8mm; margin-bottom: 1mm; }
  .tag-say { background: var(--blue); } .tag-point { background: #5b6b80; }
  .do ol, .points ul { margin: 0 0 2mm; padding-left: 5mm; }
  .say-block { background: var(--tint); border-left: 4px solid var(--blue); border-radius: 0 8px 8px 0; padding: 2.5mm 4mm; margin: 1mm 0 2.5mm; }
  .say-block p { margin: 0; font-size: 11pt; font-style: italic; }
  .phones { display:grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; }
  .phone { margin: 0; page-break-inside: avoid; } .phone img { width: 100%; border-radius: 12px; border: 1px solid #d5dde6; }
  .phone figcaption { font-size: 9pt; margin-top: 2mm; display:flex; flex-direction:column; gap: 1mm; } .phone .role { align-self: flex-start; }
  .phone .say { margin: 0; font-style: italic; color: var(--body); }
  .qa { page-break-inside: avoid; margin: 0 0 3.5mm; } .qa b { display:block; font-size: 10.5pt; } .qa p { margin: .8mm 0 0; color: #2b3a4d; }
  .note { color: var(--body); font-size: 9pt; }
</style></head><body>

<section class="cover">
  <div class="brand"><span class="tick">✓</span> SmartSafe</div>
  <div>
    <div class="mono" style="color:#FFC20E">Client walkthrough script</div>
    <h1>The whole system,<br>screen by screen.</h1>
    <div class="bar"></div>
    <p class="promise">“${esc(meta.promise)}”<br><br>Read this top to bottom while you click through the app. Every screen has what to do, what to say, and what to point out.</p>
  </div>
  <div class="meta">Prepared ${esc(today)}${commit ? ` · app version ${esc(commit)}` : ""} · Demo company: BESCO Electric · 3 sites · 4 role levels</div>
</section>

<h2 class="plain">How to use this script</h2>
<p>Each step is laid out the same way, so anyone can present it, even someone seeing SmartSafe for the first time.</p>
<div class="box">
  <p style="margin:0 0 1.5mm"><span class="tag">Do</span> what to click.</p>
  <p style="margin:0 0 1.5mm"><span class="tag tag-say">Say</span> read it aloud, word for word or in your own words.</p>
  <p style="margin:0"><span class="tag tag-point">Point out</span> details worth showing on screen if there's time or interest.</p>
</div>
<p><b>Full walkthrough:</b> about 40 minutes (Parts 1–9). <b>Short version, about 15 minutes:</b> screens ${shortList}. That is: sign in, the worker's day and a hazard report, the safety manager's dashboard and review, the supervisor assigning it, and closing the loop. Then take questions with the answers at the back.</p>

<h2 class="plain">Before the client arrives</h2>
<div class="box"><ol style="margin:0;padding-left:5mm">
  <li>Start the app and open it in Chrome or Edge on a laptop, at full width.</li>
  <li>On the sign-in page, press <b>Reset demo data</b>, then <b>tap again</b> to confirm. Everything starts fresh, dated from today.</li>
  <li>Sign in with the one-tap demo accounts. The password for every account is <b>demo1234</b>.</li>
  <li>Optional: have a phone ready to show Part 9 on a real device.</li>
  <li>Numbers in this script (such as "8 to assign") are examples. The demo data is dated from the day you reset it, so the exact counts vary a little. The way they move together does not.</li>
</ol></div>

<h2 class="plain">Contents</h2>
<ul class="toc">
  <li><a href="#roles">The roles</a> <span>who's who</span></li>
  <li><a href="#flow">The core flow</a> <span>how a hazard becomes a closed record</span></li>
  ${toc}
  <li><a href="#closing">Closing the walkthrough</a> <span>what to say at the end</span></li>
  <li><a href="#faq">Likely questions and answers</a> <span>${faq.length} questions</span></li>
  <li><a href="#glossary">Glossary</a> <span>the words used</span></li>
</ul>

<h2 class="part" id="roles">The roles</h2>
<p class="intro">SmartSafe has four role levels, plus a read-only view for clients. Everyone uses the same app; each sees what their job needs.</p>
<table><thead><tr><th>Level</th><th>Role</th><th>Demo person</th><th>Sign in with</th><th>What they do</th></tr></thead><tbody>
${roles.map(([l, r, p, e, w]) => `<tr><td class="lvl">${esc(l)}</td><td><b>${esc(r)}</b></td><td>${esc(p)}</td><td class="note">${esc(e)}</td><td>${esc(w)}</td></tr>`).join("")}
</tbody></table>
<div class="box"><h4>Say</h4><p style="margin:0;font-style:italic">“Safety lives at four levels. The owner sets things up. Safety managers watch every site and confirm what's a real hazard. Supervisors run a site day to day. Workers do the work and see the hazards first. SmartSafe gives each of them exactly their part, and connects them.”</p></div>

<h2 class="plain" id="flow">The core flow</h2>
<p class="intro">Everything in SmartSafe serves one loop: a hazard is reported, confirmed, assigned, fixed with proof, signed off and closed. Part 5 follows one real report through all six steps.</p>
<div class="flow">${flowHtml}</div>
<div class="box"><h4>The rules that make it “proved”</h4><ul class="rules" style="margin:0;padding-left:5mm">${rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></div>
<div class="box"><h4>Say</h4><p style="margin:0;font-style:italic">“A worker reports a hazard in three taps. A safety manager confirms it. The supervisor picks who fixes it and how fast. The worker fixes it and proves it with a photo. Someone else signs it off, and safety closes it. At the end, every step has a name and a time. We're going to watch that happen live.”</p></div>

${parts
  .map(
    (p) => `<h2 class="part" id="${p.id}">${esc(p.title)}</h2><p class="intro">${esc(p.intro)}</p>${
      p.phone ? `<div class="phones">${p.screens.map((s) => screen(s, true)).join("")}</div>` : p.screens.map((s) => screen(s, false)).join("")
    }`
  )
  .join("")}

<h2 class="part" id="closing">Closing the walkthrough</h2>
<div class="box"><h4>Say</h4><p style="margin:0;font-style:italic">“That's SmartSafe end to end. A worker reported a hazard in seconds. Safety confirmed it, the supervisor gave it to the right person with a deadline, the fix was proved with a photo and signed off by someone else, and the record closed with every name and time on it. Incidents get investigated, and what will stop them happening again becomes a tracked task. Managers see the whole company at a glance, and clients see progress without being able to change anything. The next step is a dry run with your team, then a three-month pilot on your sites, using your own forms.”</p></div>
<div class="box"><h4>Before you leave the room</h4><ul style="margin:0;padding-left:5mm"><li>Agree the date for the dry run and the sites for the pilot.</li><li>Ask for their checklists, permits and incident forms if they haven't sent them.</li><li>Ask which dashboard numbers matter most to their managers.</li><li>Press Reset demo data if someone else will demo on this device next.</li></ul></div>

<h2 class="part" id="faq">Likely questions and answers</h2>
<p class="intro">Answers you can give as they are. Where something is planned rather than built, the answer says so; never promise more than this.</p>
${faq.map(([q, a]) => `<div class="qa"><b>${esc(q)}</b><p>${esc(a)}</p></div>`).join("")}

<h2 class="plain" id="glossary">Glossary</h2>
<table><tbody>${glossary.map(([t, d]) => `<tr><td style="width:42mm"><b>${esc(t)}</b></td><td>${esc(d)}</td></tr>`).join("")}</tbody></table>
<p class="note">Screens in this script were captured from the app${commit ? ` (version ${esc(commit)})` : ""} with fresh demo data. To refresh them after the app changes: start the app, run <code>node docs/demo-script/capture.mjs</code>, then <code>node docs/demo-script/build.mjs</code>.</p>
</body></html>`;

if (missing.length) console.log("Missing screenshots:", missing.join(", "));
const htmlFile = path.join(here, "SmartSafe-Walkthrough-Script.html");
fs.writeFileSync(htmlFile, html);
const channel = process.env.BROWSER || "msedge";
const browser = await chromium.launch(channel === "chromium" ? { headless: true } : { channel, headless: true });
const page = await browser.newPage();
await page.goto(pathToFileURL(htmlFile).href, { waitUntil: "load" });
await page.waitForTimeout(800);
const pdf = path.join(here, "SmartSafe-Walkthrough-Script.pdf");
await page.pdf({
  path: pdf,
  format: "A4",
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: "<span></span>",
  footerTemplate: `<div style="width:100%;font:8px 'Segoe UI',sans-serif;color:#44536A;padding:0 13mm;display:flex;justify-content:space-between"><span>SmartSafe · Client walkthrough script</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
  margin: { top: "14mm", bottom: "16mm", left: "13mm", right: "13mm" },
});
await browser.close();
if (!process.env.KEEP_HTML) fs.unlinkSync(htmlFile);
const size = (fs.statSync(pdf).size / 1024 / 1024).toFixed(1);
console.log(`Built ${path.relative(process.cwd(), pdf)} (${n} screens, ${size} MB)`);
