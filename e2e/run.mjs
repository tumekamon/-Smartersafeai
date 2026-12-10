// Runs every end-to-end suite against a running app and prints one summary.
// Start the app first (pnpm build && pnpm start), then: pnpm test:e2e
// One suite only: pnpm test:e2e dbtest
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const node = (file, env = {}, args = []) =>
  spawnSync(process.execPath, [path.join(here, file), ...args], { encoding: "utf8", env: { ...process.env, ...env } });

const dumps = () => {
  const out = [];
  const run = (...a) => out.push(node(...a));
  run("getdb.mjs", { RESET: "1" });
  run("dump.mjs", {}, ["supervisor", "justus@besco.example", "/dashboard", "/assign", "/corrective-actions", "/inspections", "/check-ins"]);
  run("dump.mjs", { W: "900" }, ["supervisor", "justus@besco.example", "/assign"]);
  run("dump.mjs", {}, ["manager", "patrick@besco.example", "/dashboard", "/review", "/corrective-actions", "/inspections", "/projects", "/reports"]);
  run("dump.mjs", { W: "900" }, ["manager", "patrick@besco.example", "/review"]);
  run("dump.mjs", {}, ["worker", "kevin@besco.example", "/dashboard", "/corrective-actions", "/notifications"]);
  return out;
};

// Each suite: how to run it, and how to tell a failure from its output.
const SUITES = {
  crawl: { about: "every page opens for every role", run: () => node("crawl.mjs"), bad: (o) => /^BAD |PAGEERROR|CONSOLE/m.test(o) || !/== errors\nnone/.test(o) },
  links: { about: "no link bounces or leads nowhere", run: () => node("links.mjs"), bad: (o) => /NOTFOUND|ERROR|REDIRECT (?!\/work )/.test(o) },
  dbtest: { about: "localStorage database", run: () => node("dbtest.mjs"), bad: (o) => /^FAIL/m.test(o) },
  flow: { about: "report → review → assign → fix → approve → close", run: () => node("flow.mjs"), bad: (o) => /FAIL|PAGEERROR/.test(o) },
  nav: { about: "navigation makes sense for every role", run: () => node("nav.mjs"), bad: (o) => /^FAIL/m.test(o) },
  incident: { about: "incident date/time, investigation, close rule, dashboard, print", run: () => node("incident.mjs"), bad: (o) => /^FAIL/m.test(o) },
  client: { about: "pre-task plans, permits, documents, paper checklists, discipline", run: () => node("client.mjs"), bad: (o) => /^FAIL/m.test(o) },
  inspect: { about: "run a checklist; a failed item goes to To assign", run: () => node("inspect.mjs"), bad: (o) => !/new findings: \[ '/.test(o) || !/errors: none/.test(o) },
  forms: { about: "every form saves (or refuses with a reason)", run: () => node("forms.mjs"), bad: (o) => /ERROR: /.test(o) },
  consistency: {
    about: "every page shows the same numbers as the data",
    run: () => {
      const pre = dumps().find((r) => r.status !== 0);
      return pre ?? node("check.mjs");
    },
    bad: (o) => /^FAIL/m.test(o) || !/All pages agree/.test(o),
  },
  sense: { about: "no broken values, bad plurals or impossible numbers", run: () => node("sense.mjs"), bad: (o) => /^\[(?!plural: n \+ singular noun\] "[^"]*L4 Worker|empty label\] "(Done|Next):")/m.test(o) },
};

const only = process.argv.slice(2);
let failed = 0;
for (const [name, s] of Object.entries(SUITES)) {
  if (only.length && !only.includes(name)) continue;
  const started = Date.now();
  process.stdout.write(`${name.padEnd(12)} ${s.about} … `);
  const r = s.run();
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  const bad = r.status !== 0 || s.bad(out);
  if (bad) failed++;
  console.log(`${bad ? "FAIL" : "ok"} (${Math.round((Date.now() - started) / 1000)}s)`);
  if (bad) console.log(out.split("\n").filter((l) => /FAIL|BAD|ERROR|REDIRECT|NOTFOUND|Error|^\[/.test(l)).slice(0, 15).map((l) => `    ${l}`).join("\n"));
}
console.log(failed ? `\n${failed} suite(s) failed. Details in e2e/out/.` : "\nAll suites passed.");
process.exit(failed ? 1 : 0);
