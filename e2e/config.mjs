// Shared settings for the end-to-end tests. Change with environment variables:
//   BASE_URL  where the app runs (default http://localhost:3000)
//   BROWSER   a Playwright channel: msedge (default), chrome, or "chromium" for Playwright's own
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const channel = process.env.BROWSER || "msedge";
export const browserOptions = channel === "chromium" ? { headless: true } : { channel, headless: true };
export const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "out");
fs.mkdirSync(OUT, { recursive: true });
