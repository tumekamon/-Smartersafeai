# Checklists: how they work

This guide covers the whole life of a checklist: choosing it, filling it in, what happens to a
failed check, who is told, and how a machine is blocked and cleared.

- **Sections 1–7** explain the flow. No code knowledge needed.
- **Sections 8–13** are for developers: data, rules, files, how to extend it, and known limits.

Related guides: [tasks.md](tasks.md) (fixes), [worker-module.md](worker-module.md) (reports,
notifications, offline), [daily-check-in.md](daily-check-in.md).

## Contents

1. [The short version](#1-the-short-version)
2. [Words used here](#2-words-used-here)
3. [Who can do what](#3-who-can-do-what)
4. [The checklists](#4-the-checklists)
5. [The flow, step by step](#5-the-flow-step-by-step)
6. [Machines: "Do not use"](#6-machines-do-not-use)
7. [Who sees what, and where](#7-who-sees-what-and-where)
8. [How the parts connect](#8-how-the-parts-connect)
9. [Data](#9-data)
10. [Rules and where they are enforced](#10-rules-and-where-they-are-enforced)
11. [Files](#11-files)
12. [How to extend it](#12-how-to-extend-it)
13. [Known limits](#13-known-limits)
14. [Worked example and test script](#14-worked-example-and-test-script)

---

## 1. The short version

Someone on site runs a checklist. If everything passes, it is filed and nobody has to act. Each
**failed check becomes a hazard**, which goes straight to the site supervisor to assign. It is
finished only when **someone other than the person who fixed it** approves the fix.

```mermaid
flowchart TD
    A[Choose a checklist] --> B[Answer every check]
    B --> C{Any failed?}
    C -- No --> D[Filed under Inspections. Done]
    C -- Yes --> E[One hazard per failed check]
    E --> F[Supervisor alerted]
    E --> G[To assign list]
    E --> H{Machine checklist, and the hazard is high or critical?}
    H -- Yes --> I[Machine: Do not use]
    F --> R[Supervisor marks checklist as reviewed]
    G --> J[Supervisor assigns a person and a time window]
    J --> K[That person fixes it and sends proof]
    K --> L{Approved by someone else?}
    L -- Send back --> K
    L -- Approve --> M[Hazard resolved]
    M --> N[Machine cleared, if nothing else is open on it]
    M --> O[Safety manager or admin closes the fix]
```

Reviewing the checklist and assigning its fixes are **separate**. Marking it as reviewed records
that someone looked. It assigns nothing and clears nothing.

## 2. Words used here

| On screen | In the code | Meaning |
|---|---|---|
| Checklist (the blank form) | `InspectionTemplate` | The questions and settings |
| Inspection / completed checklist | `Inspection` | One submission: who, where, when, answers |
| Check | `ChecklistItem` | One line on the form |
| Answer | `ChecklistResponse` | `value` (pass / fail / na) and `grade` (exact button) |
| Hazard / finding | `Finding` | One failed check. `source: "checklist"` |
| Fix / task | `CorrectiveAction` | The job of putting a hazard right |
| Machine | `Asset`; its tag is stored as `assetTag` | e.g. FL-01 |
| Lead | `canVerifyActions` | L1–L3, or anyone given "Assign & verify fixes" |

**"Reviewed" means two different things:**

- `Inspection.status = "reviewed"` is set automatically on submission. It only means that no
  *safety review* is pending.
- `Inspection.acknowledgedById` is a person pressing **Mark as reviewed**.

## 3. Who can do what

| Action | L4 Worker | L3 Supervisor | L2 Safety manager | L1 Admin | Read-only |
|---|:-:|:-:|:-:|:-:|:-:|
| Run ordinary checklists | ✔ | ✔ | ✔ | ✔ | – |
| Run lead-only checklists | – | ✔ | ✔ | ✔ | – |
| Mark someone else's failed checklist as reviewed | – | ✔ | ✔ | ✔ | – |
| Assign a fix | – | ✔ | ✔ | ✔ | – |
| Complete a fix | Own | ✔ | ✔ | ✔ | – |
| Approve or send back a fix | – | ✔ | ✔ | ✔ | – |
| Approve a fix they did or were assigned | – | **No** | **No** | **No** | – |
| Close an approved fix | – | – | ✔ | ✔ | – |
| Edit checklists | – | ✔ | ✔ | ✔ | – |

- **Sites:** L3 and L4 only reach sites whose crew they are on. L1 and L2 reach every company site.
- **Extra rights** an admin can give one person:
  - "Assign & verify fixes" adds lead-only checklists, reviewing, assigning and approving.
  - "Make checklists" adds editing.
  - "Review AI findings" adds closing fixes.
- **Wording follows the right to assign:** on a failed check, people who can assign see "You can
  assign the fix once you finish". Others see "Your supervisor will assign the fix".

## 4. The checklists

| Checklist | Group | Checks | Answers | Lead only | Asks for a machine |
|---|---|:-:|---|:-:|:-:|
| Daily Site Inspection | Every day | 5 | Pass / Fail | | |
| Electrical Safety Inspection | Every day | 5 | Pass / Fail | | |
| Scissor Lift Pre-Use Inspection | Every day | 6 | Pass / Fail | | Scissor lifts |
| PPE Compliance Inspection | Every day | 4 | Pass / Fail | | |
| **Daily Equipment Inspection** | Before work starts | 25 | Condition | | Other machines |
| **Daily Excavation Inspection** | Before work starts | 18 | Pass / Fail | ✔ | |
| **Weekly Site Inspection** | Every week | 107 | Rating | ✔ | |
| **Safety Manager Audit** | When needed | 52 | Pass / Fail | ✔ | |

Those in **bold** come from the client's sample forms. The client's instruction was that they need
not look like the samples but should keep most of the information. So COVID-19 items, duplicates and
paper-only fields were dropped, and every check is worded so that **the first answer is the safe one**.

### Answer buttons and risk

| Answers | Button | Stored `value` | Stored `grade` | Risk of the hazard |
|---|---|---|---|---|
| Pass / Fail | Pass | pass | `pass` | – |
| | Fail | fail | `fail` | The check's own risk |
| Condition | Good | pass | `good` | – |
| | Repair | fail | `repair` | The check's own risk |
| | Missing | fail | `missing` | The check's own risk |
| Rating | Adequate | pass | `adequate` | – |
| | Attention | fail | `consider` | The check's own risk, **at most medium** |
| | Fix now | fail | `immediate` | The check's own risk, **at least high** |
| All | N/A | na | `na` | – |

Example: "Guardrails are properly installed" is critical. **Attention** raises a medium hazard and
**Fix now** a critical one.

**Pass rate** = passes ÷ (passes + fails). N/A is left out. If everything is N/A, it shows 100%.

## 5. The flow, step by step

### Step 1: Choose

Workers start from **My Day**, their site page or the Checklists menu. Supervisors use
**Inspections → Start inspection**, or **Start** in Today's checklists. The picker groups checklists
by how often they are run, and hides empty ones and any the person may not run.

### Step 2: Fill in

1. Confirm level and zone, then fill in any details (hour meter, soil type and so on).
2. On an equipment checklist, choose the machine. **Other** allows a typed number.
3. Work through the sections. Trades that may be absent have **Not on site**, which answers the
   whole section N/A. Core sections such as PPE cannot be skipped.
4. Every failed check needs a note saying what is wrong.
5. Add photos if the checklist allows or requires them.

**Finish** stays disabled until every check is answered, every failure has a note, and required
details, machine and photo are present. The server checks all of these again.

### Step 3: Submit

```mermaid
sequenceDiagram
    actor P as Person on site
    participant F as Form
    participant S as submitInspection (server)
    participant DB as Store
    P->>F: Finish
    F->>S: Answers, notes, details, machine, photos
    S->>S: Check role, site, lead-only, every answer and note
    alt Something is wrong
        S-->>F: Error. Answers stay on screen
    else All good
        S->>DB: Save Inspection
        loop Each failed check
            S->>DB: Save Finding (source checklist, already approved)
        end
        S->>DB: Inspection.status = reviewed
        S-->>P: Results page
    end
```

**Why failed checks skip safety review (flow rule 1, agreed 23 Nov):** a person saw the problem on
site, so there is nothing to confirm. A worker's photo hazard report is different: it still goes
to safety for review first.

### Step 4: Tell people

Notifications are **worked out from the records each time they are viewed**. Nothing is sent or
stored. `lib/notifications.ts → noticesFor(user)` decides what a person sees:

| Who | When | Notice |
|---|---|---|
| Site supervisors, except the one who ran it | A checklist raised hazards in the last 7 days | "Critical: …" (red) or "2 failed checks: …" (amber) |
| Site workers, except the one who ran it | A machine is out of service, from a check in the last 30 days | "Do not use FL-01" |
| The person assigned | A fix is given to them | "New task: …" |
| The person who ran it | Someone else is given the fix | "Fix assigned: …" |
| The person who ran it | Their checklist is marked as reviewed | "Justus reviewed your checklist" |
| The person who ran it | The fix is approved | "A hazard you reported is fixed" |

A notice counts as new if it is later than the person's last visit to Notifications. Someone who has
never opened it sees the last 3 days as new.

### Step 5: Supervisor reviews

A checklist with failures shows **Mark as reviewed** to a lead who did not run it. The name and time
are recorded once. Clean checklists need no review: signing every clean one becomes automatic
clicking.

### Step 6: Assign

The hazard appears in **To assign**, most serious first, until someone is picked. The assignee must
work on that site. Default time windows, which the supervisor can change:

| Critical | High | Medium | Low |
|:-:|:-:|:-:|:-:|
| 2 hours | 5 hours | 24 hours | 7 days |

### Step 7: Fix, approve, close

```mermaid
stateDiagram-v2
    [*] --> open: Assigned
    open --> completed: Marked fixed, with proof
    completed --> open: Sent back with a reason
    completed --> verified: Approved by someone else
    verified --> closed: Closed by safety or admin
    closed --> [*]
```

- **Proof:** hazard fixes need a photo by default.
- **Approval:** nobody can approve a fix that was assigned to them **or** that they marked as done,
  even for someone else (`isOwnFix`). A supervisor alone on a site needs a safety manager or admin.
- **Late:** the supervisor sees a fix as overdue when its window ends. The safety manager sees it at
  twice the window (flow rule 4).

### What the person who ran it sees

Failed checks appear in **My reports**:

| Stage | Meaning |
|---|---|
| With supervisor | Not assigned yet |
| Being fixed | Assigned, or fixed and waiting for approval |
| Fixed | Approved. Drops off 30 days after the check |

## 6. Machines: "Do not use"

```mermaid
stateDiagram-v2
    Usable --> OutOfService: High or critical check failed
    OutOfService --> OutOfService: New clean check (does not clear it)
    OutOfService --> OutOfService: Fix marked done, not yet approved
    OutOfService --> Usable: Every high or critical fix approved
```

`lib/equipment-status.ts → outOfService(companyId, projectId)` works this out from the records. There
is no stored flag to get out of step. A machine is out of service when **any** high or critical hazard
on it is unresolved. A hazard is resolved when its fix is `verified` or `closed`, or it was rejected.

| Situation | Result |
|---|---|
| Only low or medium failures (e.g. horn) | A fix is raised, but the machine can be used |
| Two critical failures, one approved | Still out of service |
| A later check passes everything | Still out of service |
| Same tag on two sites | Treated as two machines |

It shows on the results page, in the machine picker, under Compliance → Equipment, and in the crew's
notifications. People can still **submit** a check on a blocked machine, so re-checks are recorded.

**Older demo checks** created fixes directly, with no hazards. For those, Compliance also shows "Do not
use" if the *last* check failed. That older rule applies only to that badge.

## 7. Who sees what, and where

| Screen | Address | What it shows |
|---|---|---|
| Picker and form | `/projects/<site>/inspections/new` | Checklists this person may run |
| Results | `/inspections/<id>` | Answers, hazards, "Do not use", review |
| Inspections | `/inspections` | Submissions (leads); Today's checklists (supervisor) |
| To assign | `/assign` | Hazards with nobody on them |
| Fixes | `/corrective-actions` | Fixes to do, approve or close |
| Notifications | `/notifications` | Bell for workers and supervisors |
| My reports | `/my-reports` | What the person failed or reported |
| Site page | `/projects/<site>` | Worker: "My checklists here" |
| Compliance | `/compliance?tab=equipment` | Machine status |

**Today's checklists** (supervisor):

| Group | Shown | Counts as "not done today" |
|---|---|:-:|
| Daily | Always, done or not | ✔ |
| Weekly | Always; done means since Monday | – |
| Before work / when needed | Only once run today | – |

Nothing in the app can know that a digger will be used today, so machine and excavation checks are
never listed as missing.

## 8. How the parts connect

```mermaid
flowchart LR
    T[InspectionTemplate] -->|templateId| I[Inspection]
    U[User] -->|inspectorId| I
    U -->|acknowledgedById| I
    P[Project / site] -->|projectId| I
    A[Asset] -.->|same tag and site| I
    I -->|findingIds| F[Finding]
    F -->|correctiveActionId| C[CorrectiveAction]
    U -->|assignedToId, completedById| C
    I --> N[Notifications]
    F --> N
    C --> N
    F --> AS[To assign]
    F --> MR[My reports]
    C --> MR
    F --> E[Machine status]
    C --> E
    I --> TD[Today's checklists]
```

The boxes on the right (Notifications, To assign, My reports, Machine status, Today's checklists) are
**calculated, never stored**. Change a record and every screen follows.

## 9. Data

Types are in `lib/types.ts`. Fields that matter here:

**`InspectionTemplate`**

| Field | Meaning |
|---|---|
| `checklist` | The checks, in order |
| `cadence` | `daily`, `before_use`, `weekly`, `as_needed`. Missing = daily |
| `answerScale` | `passfail`, `condition`, `rating`. Missing = passfail |
| `leadOnly` | Only leads may run it |
| `equipment` | `scissor_lift` or `other`: asks for a machine |
| `fields` | Details asked first: text, choice or yes/no |
| `evidenceRequirement` | Photos: required, optional or disabled |
| `system` | Built-in (hazard reports). Can never be run as a checklist |

**`ChecklistItem`:** `label`, `section`, `sectionOptional` (allows "Not on site"), and `hazard` (title,
category, risk, regulation and remedy used if it fails).

**`Inspection`:** `responses`, `details`, `assetTag`, `evidence`, `findingIds`, `status`,
`acknowledgedById`, `acknowledgedAt`.

**`Finding` from a checklist:** `source: "checklist"`, `reviewerDecision: "approved"`, and `reviewerId`
is **the person who ran the checklist**, not a safety reviewer.

## 10. Rules and where they are enforced

| Rule | Where |
|---|---|
| Must have access to the site | `accessibleProject` |
| Lead-only checklists | Page hides them **and** `submitInspection` refuses |
| Every check answered; a missing answer is never N/A | `submitInspection` |
| A failure needs a note | `submitInspection` |
| Required details, machine, photo | `submitInspection` |
| Only a button on that checklist's scale is accepted | `answerOption` |
| Cannot review your own checklist | `acknowledgeInspectionAction` |
| Cannot approve your own fix | `updateCorrectiveActionStatusAction` (`isOwnFix`) |
| Assignee must work on the site | `createCorrectiveActionAction` (`worksOnSite`) |
| Checklists and checks already used cannot be deleted | `deleteTemplate`, `removeChecklistItem` |

**One rule is enforced by the form only:** "Not on site" for optional sections. The server sees each
answer as N/A, and N/A is allowed on any check.

Machine tags are saved trimmed, with single spaces, in capitals, up to 40 characters.

## 11. Files

| File | Job |
|---|---|
| `lib/checklist-library.ts` | The client's four checklists |
| `lib/checklist-answers.ts` | Answer buttons, risk adjustment, sections |
| `lib/equipment-status.ts` | Out-of-service rule, machines per checklist |
| `lib/actions/inspections.ts` | Submit, mark as reviewed |
| `lib/mock-ai.ts` → `analyzeInspection` | Failed checks → hazards (no AI involved) |
| `lib/to-assign.ts` | To assign list |
| `lib/actions/corrective-actions.ts`, `lib/task-complete.ts` | Assign, complete, send back, approve, close |
| `lib/tasks.ts` → `isOwnFix` | Self-approval rule |
| `lib/fix-window.ts` | Time windows, overdue, escalation |
| `lib/notifications.ts`, `lib/my-reports.ts` | Notices and report stages |
| `components/checklist-picker.tsx` | Tiles |
| `components/inspection-form.tsx` | The form |
| `components/checklist-results.tsx` | Answers on the results page |
| `components/checklist-followup.tsx` | "Do not use" and Mark as reviewed |
| `components/supervisor/supervisor-inspections.tsx` | List and Today's checklists |
| `components/supervisor/supervisor-inspection-view.tsx` | Supervisor's results page |

## 12. How to extend it

**Add a ready-made checklist** in `lib/checklist-library.ts`:

1. Write its sections. Each row is `[statement, hazard title, risk, regulation?]`.
2. Word every statement so that passing is safe: "Cut is free of water", not "Is there water?".
3. Add it to `CHECKLIST_LIBRARY` with a unique `id`, and set `cadence`, `answerScale` and `leadOnly`.
4. Use categories from the company's `hazardCategories` in `lib/seed.ts`.
5. Press **Reset demo data** (sign-in page or More) so the device reseeds. If the store's shape
   changed, bump the `smartsafe.db.v…` key in `lib/local-db.ts`.

Add new rows **at the end** of a section, and new sections at the end. Ids come from position
(`s3_2`), so inserting in the middle would match old answers to the wrong check once data is kept.

**Add an answer scale:** add it to `AnswerScale` and `ANSWER_SCALES`, and to `riskForGrade` if it
changes risk. Put the safe answer first.

**From the app:** Settings → Inspection templates creates and edits checklists. It does not yet offer
sections, answer scales, cadence, lead-only, machines or details. A check added there to a sectioned
checklist goes into a section called "Checks".

## 13. Known limits

| Limit | Effect |
|---|---|
| Data is on the device (localStorage) | Each device has its own copy; Reset demo data reseeds it |
| No draft saving | Leaving the form loses the answers |
| Not available offline | Unlike hazard reports and fixes |
| In-app alerts only | Nothing reaches a closed phone |
| No bell for L1 / L2 | They see escalated fixes, not each failed checklist |
| No drawn signature | "Finish and sign" records the signed-in person |
| Warning, not a lock | The app cannot stop a machine being used |
| Typed machine numbers | "FL 2" and "FL-2" are two machines |
| Photos | The first photo is shown on every hazard from that checklist |
| Checklists are not versioned | Editing a check changes its wording on old results |
| Missed weekly | Shown, but nobody is notified |
| Own fixes | Still listed under Sign off on the Fixes page, without an Approve button when opened |
| Same-millisecond submissions | Finding ids use the clock and could clash; use database ids later |
| Regulation references | Must be confirmed by a safety professional. Built to US OSHA; several samples are Canadian |
| Permits, pre-task plan, incident form, orientation | Not built yet |

## 14. Worked example and test script

Sign in with the demo accounts on the login page.

| # | As | Do | Expect |
|:-:|---|---|---|
| 1 | Kevin (L4) | Daily Equipment Inspection on FL-01; Brakes = Repair, with a note; the rest Good | Results show "Do not use FL-01" |
| 2 | Kevin | My reports | Brake defect, With supervisor |
| 3 | Justus (L3) | Bell | "Critical: Brake defect" |
| 4 | Justus | Open it, Mark as reviewed | "Reviewed by Justus Gitau" |
| 5 | Justus | Run a clean check on FL-01 | Warning; still out of service |
| 6 | Justus | Assign fix to Kevin | It leaves To assign |
| 7 | Kevin | Notifications | New task, and checklist reviewed |
| 8 | Kevin | Mark fixed, with a photo | Still out of service |
| 9 | Justus | Approve fix | FL-01 is cleared |
| 10 | Kevin | Open the picker | No weekly, audit or excavation checklist |
| 11 | Justus | Mark another person's fix done, then open it | No Approve button |
| 12 | Safety manager (L2) | Open that fix | Approve is available |
