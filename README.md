# -Smartersafeai
 Smartersafeai is a modern workplace health and safety management system designed to help organizations manage risks, inspections, incidents, compliance, training, and safety records from one platform .

## Run it on your own computer (offline)

You need [Node.js](https://nodejs.org) 20 or newer and [pnpm](https://pnpm.io) (`npm install -g pnpm`).

```bash
pnpm install        # once, needs internet to download packages
pnpm dev            # starts the app at http://localhost:3000
```

After `pnpm install` the app runs fully offline: there is no external database or API to reach.
For a production-like run use `pnpm build` then `pnpm start`.

### Demo accounts

Every account starts with the password `demo1234` (change it under More → My profile).
The sign-in page has one-tap buttons for each:

| Level | Person | Email |
|---|---|---|
| L1 Admin (owner) | Lawrence Kibet | lawrence@besco.example |
| L2 Safety Manager | Patrick Murani | patrick@besco.example |
| L2 Safety Manager | Amon Tumek | amon@besco.example |
| L3 Supervisor | Justus Gitau | justus@besco.example |
| L4 Worker | Kevin Otieno | kevin@besco.example |

## The database: localStorage on the device (MVP)

There is no database server. The whole database lives **in the browser, on the device**:

- The first visit fills it with realistic demo data from `lib/seed.ts`.
- After every change it is saved to localStorage, under the key `smartsafe.db.v2`. Photos and
  certificate files are too big for localStorage, so they go to IndexedDB and the saved JSON
  keeps a reference (`lib/local-db.ts`).
- Data survives reloads, browser restarts, server restarts and redeploys. Every account signed in
  **on the same device** sees the same data, so the full flow (worker → manager → supervisor → worker)
  can be shown on one phone or laptop. Two tabs can be signed in as two different people, and a
  change in one tab shows in the other.
- **Reset demo data** (on the sign-in page, and under More) wipes the device and reseeds, with dates
  starting from today. Use it before each walk-through.
- The server stores nothing. It only serves the app, and the app works with no signal once loaded.

Every read and write still goes through the functions in `lib/db.ts`, and what used to be server
actions (`lib/actions/*`) now run in the browser against that store (`lib/client-actions.ts`). So
adding a real database (e.g. Postgres) later means swapping the store, not rewriting the screens.
Data on one device is never seen on another, which is expected for this MVP.

What is stored (types in `lib/types.ts`):

| Table | What it holds |
|---|---|
| companies | Name, brand colour, hazard categories, what each role sees, custom incident questions |
| users | Name, email, role level (L1–L4), read-only flag, extra permissions, active flag |
| credentials | Salted, stretched SHA-256 password hashes, kept apart from users (`lib/password.ts`) |
| projects | Sites: levels, zones, crew (who works there) |
| templates | Inspection checklists and the hazard each item maps to |
| inspections | Who inspected what, where, answers and photos |
| findings | Hazards raised by the (simulated) AI or reported from site, and the review decision |
| correctiveActions | Fixes: owner, due date, open → done → verified → closed |
| incidents | Near misses, injuries, damage, with answers to the company's own questions |
| certifications, permits, ppeItems, assets, gcNotices | Compliance records |

The "AI" is also simulated (`lib/mock-ai.ts`): failed checklist items become findings, and photo
checks on hazard reports are labelled "simulated" until a real vision model is connected.

## Client walkthrough script

[`walkthrough/SmartSafe-Walkthrough-Script.pdf`](walkthrough/SmartSafe-Walkthrough-Script.pdf) takes a
client through the whole system, screen by screen, for every role: what to click, what to say and what
to point out, with the roles, the core flow, and likely questions with answers. Anyone can present it.

All 80 screenshots are in `walkthrough/screenshots/`. To refresh them after the app changes: start the app,
then `node walkthrough/capture.mjs` (screenshots) and `node walkthrough/build.mjs` (the PDF). The words live
in `walkthrough/content.mjs`.

## Testing it end to end

The `e2e/` folder drives the real app in a browser and checks it for every role: every page and
link, the localStorage database, every form, the main flows, incidents, that all pages agree on
shared numbers, and that no page shows broken values.

```bash
pnpm build && pnpm start      # in one terminal
pnpm test:e2e                 # in another: about 25 minutes, prints a pass/fail summary
pnpm test:e2e incident flow   # or just some suites
```

It uses Microsoft Edge by default (`BROWSER=chrome` or `BROWSER=chromium` to change, `BASE_URL`
for another address). Results and screenshots go to `e2e/out/` (not committed). Run it before
every demo.

## How things work

- **Incidents**: each one records when it happened (date and time) and, once looked into, the
  investigation: when, by whom, the root cause and what will stop it happening again. An incident
  can't be closed until it has been investigated. Its page prints as a report (Print / Save PDF),
  as do inspections. Managers see open incidents, incident types and property damage on Home.

- [Checklists](docs/checklists.md): running one, failed checks, alerts, machines marked "Do not use"
- [Tasks and fixes](docs/tasks.md)
- [Daily check-in](docs/daily-check-in.md)
- [Certifications](docs/certifications.md)
- [Worker module](docs/worker-module.md)

## Security in this prototype

Because the database is on the device, this MVP is **a demo, not a secure system**: anyone holding
the device can read or change its data in the browser's storage. Real security comes with the server
database.

- Passwords are stored only as salted hashes; sign-in errors never reveal whether an email exists.
- After 5 wrong passwords for one email, sign-in on that tab pauses for 15 minutes.
- A sign-in lasts 7 days on the device; each tab remembers its own account.
- Deactivated accounts lose access immediately.
- Location and device data (EXIF) are removed from uploaded JPEG photos.
- Standard security headers are sent on every page (no framing, no MIME sniffing, HSTS).
- The code is.
- New update of admin dashoard 