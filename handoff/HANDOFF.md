# NxtWave Robotics Lab Portal: Handoff

Written 30 December 2026, from the code in this folder. Read this first, whether you are a developer or an AI agent.

- **This file** explains the application: purpose, roles, pages, workflows, structure and what is left to do.
- **[FILE_INDEX.md](FILE_INDEX.md)** lists every source, test and database file with its purpose and exports.
- **[README.md](../README.md)** has setup steps and commands.

"Proof" means `file:line` in this repository. Line numbers were correct on the date above; if code has moved, search for the name.

## 1. Read this first

1. **Purpose:** track every piece of robotics lab equipment: where it is, what state it is in, and which one person is responsible for it.
2. **Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, PostgreSQL 16 with Drizzle ORM.
3. **UI** is in `src/app` (pages) and `src/components` (shared parts). **Business rules** are in `src/server/services` and `src/domain`.
4. **State:** the features below are built. Hosting, the production database and photo storage are not set up yet (section 11).
5. **No sample data:** there are no demo users. A new database starts with one Central Manager: NIAT ID `0`, password `admin`, for development only.
6. **This folder is not a Git repository yet.** There is no history or undo until someone creates one.

### Rules for AI agents

- Read `AGENTS.md` first. This Next.js version differs from older ones; check `node_modules/next/dist/docs/` before writing Next.js code.
- Never change an item's status directly. Go through `transition()` (section 6).
- Never edit a migration that has been applied. Add a new one.
- Never update or delete history, photos or submitted records. The database refuses it.
- Take role and lab from the session, never from the browser.
- Run `npm run verify` before saying work is finished.

## 2. What the application does

NxtWave runs robotics labs on several campuses. The Central Manager owns the Central Store and sends equipment to labs. Each lab has a Lab Manager who holds the equipment and an Instructor who approves student requests. Students borrow equipment and return it.

Three ideas run through the whole application:

- **One responsible person.** Every quantity of every item has exactly one responsible person. When items are sent, the sender stays responsible until the receiver accepts.
- **Permanent history.** Each change writes a history line that cannot be edited or deleted.
- **Photo evidence.** Hand-overs and returns each need four photos: front, back, left and right.

## 3. Roles

| Role            | Code name         | Scope                     | Main job                                        | Home          |
| --------------- | ----------------- | ------------------------- | ----------------------------------------------- | ------------- |
| Central Manager | `CENTRAL_MANAGER` | All labs                  | Stock, labs, people, movements, oversight       | `/cm`         |
| Lab Manager     | `LAB_ASSOCIATE`   | Their own lab             | Hand-overs, returns, shipments, audits, day-end | `/lm`         |
| Instructor      | `INSTRUCTOR`      | Assigned labs             | Approve or reject student requests              | `/instructor` |
| Student         | `STUDENT`         | Their own lab and records | Request, accept and return equipment            | `/student`    |

**Naming trap:** the screen says "Lab Manager" but the code says `LAB_ASSOCIATE`. They are the same role.

| Fact                            | Proof                                                                 |
| ------------------------------- | --------------------------------------------------------------------- |
| Role names and labels           | `src/contracts/domain/enums.ts:7`, `src/contracts/domain/enums.ts:15` |
| Full permission list per role   | `src/contracts/auth/permissions.ts:71`                                |
| Only one active Central Manager | `db/migrations/0002_one_active_central_manager.sql`                   |
| Central Manager page guard      | `src/data-access/server.ts:43`                                        |
| Lab Manager page guard          | `src/data-access/lm-server.ts:37`                                     |
| Instructor page guard           | `src/data-access/instructor-server.ts:28`                             |
| Student page guard              | `src/data-access/student-server.ts:38`                                |

## 4. Every page

There are 65 pages. Each role's `layout.tsx` checks the role before any page inside it is shown, and the services check permission again. Folders in brackets, such as `(cm)`, group files and do not appear in the address.

### Public

| Page               | What it does                                                                                            | Proof                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `/`                | Entry point. Sends a signed-in person to their role home, everyone else to sign-in.                     | `src/app/page.tsx:8`                           |
| `/sign-in`         | NIAT ID + password sign-in for all four roles. Also shows the password prompt after a recovery sign-in. | `src/app/(public)/sign-in/page.tsx:14`         |
| `/forgot-password` | 6-digit code recovery. **Deferred**, see section 12.                                                    | `src/app/(public)/forgot-password/page.tsx:11` |

### Central Manager

Menu: `src/components/layout/Sidebar.tsx:93`. Guard: `src/app/(cm)/cm/layout.tsx:12`.

| Page                              | What it does                                                                                   | Proof                                                     |
| --------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `/cm`                             | Home: waiting stock requests, transfer requests, requests to campuses, and exceptions.         | `src/app/(cm)/cm/page.tsx:15`                             |
| `/cm/stock`                       | All stock everywhere, one row per product, with where each quantity is and who is responsible. | `src/app/(cm)/cm/stock/page.tsx:77`                       |
| `/cm/stock/upload`                | Add stock by CSV upload or one item at a time.                                                 | `src/app/(cm)/cm/stock/upload/page.tsx:13`                |
| `/cm/items/[itemId]`              | One item: details, current holders, permanent history.                                         | `src/app/(cm)/cm/items/[itemId]/page.tsx:35`              |
| `/cm/problems`                    | Open and resolved equipment problems, with the resolve action.                                 | `src/app/(cm)/cm/problems/page.tsx:46`                    |
| `/cm/send`                        | Send from the Central Store to a lab, or start a campus-to-campus transfer.                    | `src/app/(cm)/cm/send/page.tsx:27`                        |
| `/cm/incoming`                    | Shipments on their way back to the Central Store.                                              | `src/app/(cm)/cm/incoming/page.tsx:22`                    |
| `/cm/incoming/[shipmentId]`       | Receive a shipment: accept what arrived, flag what is missing or damaged.                      | `src/app/(cm)/cm/incoming/[shipmentId]/page.tsx:18`       |
| `/cm/requests`                    | Requests from Lab Managers, decided requests, movements in progress, requests to campuses.     | `src/app/(cm)/cm/requests/page.tsx:57`                    |
| `/cm/requests/[requestId]`        | Review one Lab Manager request: send from Central, transfer from a campus, or decline.         | `src/app/(cm)/cm/requests/[requestId]/page.tsx:45`        |
| `/cm/requests/campus`             | Redirect to the "Requests to campuses" tab.                                                    | `src/app/(cm)/cm/requests/campus/page.tsx:4`              |
| `/cm/requests/campus/new`         | Ask a campus to send items to the Central Store.                                               | `src/app/(cm)/cm/requests/campus/new/page.tsx:13`         |
| `/cm/requests/campus/[requestId]` | Track one request to a campus: waiting, prepared, in transit, received.                        | `src/app/(cm)/cm/requests/campus/[requestId]/page.tsx:24` |
| `/cm/labs`                        | Every lab: Active, Closing or Deactivated.                                                     | `src/app/(cm)/cm/labs/page.tsx:21`                        |
| `/cm/labs/[labId]`                | One lab: items and holders, staff, audits, day-end, history.                                   | `src/app/(cm)/cm/labs/[labId]/page.tsx:52`                |
| `/cm/follow-up`                   | Current student loans and unresolved incidents across campuses.                                | `src/app/(cm)/cm/follow-up/page.tsx:11`                   |
| `/cm/audits`                      | Audit results submitted by Lab Managers (read-only).                                           | `src/app/(cm)/cm/audits/page.tsx:35`                      |
| `/cm/audits/[auditId]`            | One audit, split into In lab and With student (read-only).                                     | `src/app/(cm)/cm/audits/[auditId]/page.tsx:27`            |
| `/cm/day-end`                     | Which campuses completed the day-end checklist on a chosen day.                                | `src/app/(cm)/cm/day-end/page.tsx:53`                     |
| `/cm/student-issues`              | "Private reports": confidential issues raised to the Central Manager.                          | `src/app/(cm)/cm/student-issues/page.tsx:59`              |
| `/cm/people`                      | Create and manage staff and students, including password resets.                               | `src/app/(cm)/cm/people/page.tsx:87`                      |
| `/cm/people/[userId]`             | One staff member: profile, labs, and items they are responsible for.                           | `src/app/(cm)/cm/people/[userId]/page.tsx:22`             |
| `/cm/people/[userId]/replace`     | Replace a Lab Manager; responsibility for the lab items moves to the new person.               | `src/app/(cm)/cm/people/[userId]/replace/page.tsx:10`     |
| `/cm/students/[studentId]`        | One student's borrowing log (read-only).                                                       | `src/app/(cm)/cm/students/[studentId]/page.tsx:16`        |
| `/cm/settings/checklist`          | Edit the shared day-end checklist. Changes apply from the next day.                            | `src/app/(cm)/cm/settings/checklist/page.tsx:13`          |
| `/cm/transfers`                   | Old link, redirects to Requests.                                                               | `src/app/(cm)/cm/transfers/page.tsx:5`                    |
| `/cm/transfers/new`               | Old link, redirects to Send to lab.                                                            | `src/app/(cm)/cm/transfers/new/page.tsx:8`                |

### Lab Manager

Menu: `src/components/lm/LabManagerSidebar.tsx`. Guard: `src/app/(lm)/lm/layout.tsx:16`.

| Page                               | What it does                                                                          | Proof                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `/lm`                              | Home: today's tasks for this lab, each linking to where the work is done.             | `src/app/(lm)/lm/page.tsx:24`                              |
| `/lm/stock`                        | Everything at this lab, grouped by product (read-only).                               | `src/app/(lm)/lm/stock/page.tsx:21`                        |
| `/lm/items/[itemId]`               | One item at this lab only, with its history here.                                     | `src/app/(lm)/lm/items/[itemId]/page.tsx:37`               |
| `/lm/handover`                     | Approved requests ready to hand over, and ones waiting for the student to accept.     | `src/app/(lm)/lm/handover/page.tsx:20`                     |
| `/lm/handover/[requestId]`         | Hand over: check the request and take four photos.                                    | `src/app/(lm)/lm/handover/[requestId]/page.tsx:20`         |
| `/lm/returns`                      | Items students have returned that need checking.                                      | `src/app/(lm)/lm/returns/page.tsx:17`                      |
| `/lm/returns/[requestId]`          | Compare with the hand-over photos, take four photos, then accept or report a problem. | `src/app/(lm)/lm/returns/[requestId]/page.tsx:19`          |
| `/lm/incoming`                     | Shipments on their way to this lab.                                                   | `src/app/(lm)/lm/incoming/page.tsx:22`                     |
| `/lm/incoming/[shipmentId]`        | Check and accept a shipment, flagging anything missing or damaged.                    | `src/app/(lm)/lm/incoming/[shipmentId]/page.tsx:19`        |
| `/lm/to-ship`                      | Items reserved to leave this lab.                                                     | `src/app/(lm)/lm/to-ship/page.tsx:22`                      |
| `/lm/to-ship/[shipmentId]`         | Mark one reserved shipment as shipped.                                                | `src/app/(lm)/lm/to-ship/[shipmentId]/page.tsx:20`         |
| `/lm/requests`                     | Requests from the Central Manager, and this lab's own requests.                       | `src/app/(lm)/lm/requests/page.tsx:44`                     |
| `/lm/requests/new`                 | Ask the Central Manager for items.                                                    | `src/app/(lm)/lm/requests/new/page.tsx:14`                 |
| `/lm/requests/central/[requestId]` | Prepare items the Central Manager asked for; sending fewer needs a note.              | `src/app/(lm)/lm/requests/central/[requestId]/page.tsx:23` |
| `/lm/audits`                       | Audits of this lab, unfinished first.                                                 | `src/app/(lm)/lm/audits/page.tsx:18`                       |
| `/lm/audits/new`                   | Start an audit.                                                                       | `src/app/(lm)/lm/audits/new/page.tsx:8`                    |
| `/lm/audits/[id]`                  | Mark items present or missing. Final once submitted.                                  | `src/app/(lm)/lm/audits/[id]/page.tsx:24`                  |
| `/lm/day-end`                      | Complete today's day-end checklist.                                                   | `src/app/(lm)/lm/day-end/page.tsx:11`                      |
| `/lm/closing`                      | Only for a Closing lab: what must happen before it can be deactivated.                | `src/app/(lm)/lm/closing/page.tsx:31`                      |
| `/lm/issues`                       | Report a private issue to the Central Manager.                                        | `src/app/(lm)/lm/issues/page.tsx:8`                        |

### Instructor

Menu: `src/components/instructor/InstructorSidebar.tsx`. Guard: `src/app/(instructor)/instructor/layout.tsx:15`.

| Page                               | What it does                                                               | Proof                                                               |
| ---------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `/instructor`                      | Home: request board with the pending approval queue for assigned campuses. | `src/app/(instructor)/instructor/page.tsx:25`                       |
| `/instructor/requests`             | Student requests to approve.                                               | `src/app/(instructor)/instructor/requests/page.tsx:14`              |
| `/instructor/requests/[requestId]` | Review one student request and decide.                                     | `src/app/(instructor)/instructor/requests/[requestId]/page.tsx:32`  |
| `/instructor/stock`                | Equipment availability across assigned campuses (read-only).               | `src/app/(instructor)/instructor/stock/page.tsx:24`                 |
| `/instructor/items/[itemId]`       | One item across assigned campuses, with history (read-only).               | `src/app/(instructor)/instructor/items/[itemId]/page.tsx:37`        |
| `/instructor/students`             | Student records list.                                                      | `src/app/(instructor)/instructor/students/page.tsx:17`              |
| `/instructor/students/[studentId]` | One student's record.                                                      | `src/app/(instructor)/instructor/students/[studentId]/page.tsx:210` |
| `/instructor/issues`               | Report a private issue to the Central Manager.                             | `src/app/(instructor)/instructor/issues/page.tsx:8`                 |

### Student

Menu: `src/components/student/StudentSidebar.tsx`. Guard: `src/app/(student)/student/layout.tsx:15`.

| Page                            | What it does                                                                       | Proof                                                        |
| ------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `/student`                      | Home: request board, requests needing the student first.                           | `src/app/(student)/student/page.tsx:13`                      |
| `/student/stock`                | Catalogue of equipment currently in the student's own lab.                         | `src/app/(student)/student/stock/page.tsx:90`                |
| `/student/request`              | Pick parts and raise a request, or view past requests. Needs a saved phone number. | `src/app/(student)/student/request/page.tsx:19`              |
| `/student/my-items`             | The student's requested and borrowed items.                                        | `src/app/(student)/student/my-items/page.tsx:8`              |
| `/student/my-items/[requestId]` | One request or loan in detail.                                                     | `src/app/(student)/student/my-items/[requestId]/page.tsx:41` |
| `/student/issues`               | Report a private issue to the Central Manager.                                     | `src/app/(student)/student/issues/page.tsx:9`                |
| `/student/profile`              | Read-only profile, styled as a lab pass.                                           | `src/app/(student)/student/profile/page.tsx:10`              |

## 5. Main workflows

### A. A student borrows and returns equipment

| Step | Who         | What happens                                                            | Proof                                                                                                              |
| ---- | ----------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 1    | Student     | Sends a request. A saved phone number is required.                      | `src/server/services/borrowing/borrowing-service.ts:223`, `src/server/auth/recovery.ts:125`                        |
| 2    | Instructor  | Approves (items are reserved) or rejects.                               | `src/server/services/borrowing/borrowing-service.ts:304`, `src/server/services/borrowing/borrowing-service.ts:374` |
| 3    | Lab Manager | Hands over with four photos.                                            | `src/server/services/borrowing/borrowing-service.ts:405`                                                           |
| 4    | Student     | Accepts, and becomes the responsible person.                            | `src/server/services/borrowing/borrowing-service.ts:567`                                                           |
| 5    | Student     | Starts the return.                                                      | `src/server/services/borrowing/borrowing-service.ts:612`                                                           |
| 6    | Lab Manager | Takes four photos and accepts the return.                               | `src/server/services/borrowing/borrowing-service.ts:650`                                                           |
| 6b   | Lab Manager | Or records a missing or damaged problem. The student stays responsible. | `src/server/services/borrowing/borrowing-service.ts:725`                                                           |

A student can cancel their own request (`src/server/services/borrowing/borrowing-service.ts:268`). A Lab Manager can cancel a hand-over the student has not accepted, with a note (`src/server/services/borrowing/borrowing-service.ts:505`).

### B. Stock moves between places

| Movement                     | How it works                                                               | Proof                                                                                                                          |
| ---------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Stock arrives                | Central Manager uploads a CSV or adds one item.                            | `src/server/services/stock/stock-service.ts:312`, `src/server/services/stock/stock-service.ts:340`                             |
| Central Store to lab         | Central Manager sends, Lab Manager accepts or flags.                       | `src/server/services/movement/shipments-service.ts:228`, `src/server/services/movement/shipments-service.ts:272`               |
| Lab asks for items           | Lab Manager asks; Central Manager sends, transfers or declines.            | `src/server/services/movement/transfers-service.ts:121`, `src/server/services/movement/transfers-service.ts:168`               |
| Lab to lab                   | Central Manager starts it, the supplying lab ships, the other lab accepts. | `src/server/services/movement/transfers-service.ts:205`, `src/server/services/movement/transfers-service.ts:287`               |
| Central asks a lab for items | Lab Manager prepares and ships, Central Manager receives.                  | `src/server/services/movement/central-requests-service.ts:169`, `src/server/services/movement/central-requests-service.ts:233` |
| Closing a lab                | All items are handed back before the lab becomes Deactivated.              | `src/server/services/labs/labs-service.ts:316`, `src/server/services/movement/handbacks-service.ts:33`                         |

### C. Checks and reports

| Task               | How it works                                                                                         | Proof                                                                                                                                           |
| ------------------ | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Audit              | Lab Manager marks items present or missing, then submits. Items above the ₹5,000 limit need a photo. | `src/server/services/audit/audit-run-service.ts:173`, `src/server/services/audit/audit-run-service.ts:243`, `src/contracts/domain/enums.ts:163` |
| Day-end checklist  | Lab Manager closes the day. The Central Manager edits the list.                                      | `src/server/services/audit/day-end-service.ts:89`, `src/server/services/audit/checklist-service.ts:44`                                          |
| Equipment problems | Created from receipts, audits and returns. The Central Manager resolves them.                        | `src/server/services/overview/problem-resolution-service.ts:149`                                                                                |
| Private reports    | Students, Instructors and Lab Managers report to the Central Manager only.                           | `src/server/services/overview/student-issues-service.ts:232`, `src/server/services/overview/student-issues-service.ts:273`                      |

## 6. Item statuses and allowed changes

An item quantity is always in one of nine statuses (`src/contracts/domain/enums.ts:23`). These 17 changes are the only ones allowed. The rules are checked by `applyTransition` (`src/domain/inventory/transitions.ts:421`) and saved by `transition()` (`src/server/services/shared/transition.ts:78`).

| ID   | Action                | Who              | From                  | To                    | Responsibility             | Photo    | Note     | Proof                                     |
| ---- | --------------------- | ---------------- | --------------------- | --------------------- | -------------------------- | -------- | -------- | ----------------------------------------- |
| T-01 | `SHIP_TO_LAB`         | Central Manager  | With Central Manager  | In transit            | Unchanged                  | none     | none     | `src/domain/inventory/transitions.ts:93`  |
| T-02 | `ACCEPT_SHIPMENT`     | Lab Manager      | In transit            | In lab                | Moves to the person acting | none     | none     | `src/domain/inventory/transitions.ts:106` |
| T-03 | `ACCEPT_TRANSFER`     | Lab Manager      | In transit            | In lab                | Moves to the person acting | none     | none     | `src/domain/inventory/transitions.ts:120` |
| T-04 | `ACCEPT_HANDBACK`     | Central Manager  | In transit            | With Central Manager  | Moves to the person acting | none     | none     | `src/domain/inventory/transitions.ts:134` |
| T-05 | `FLAG_ON_RECEIPT`     | Whoever receives | In transit            | Flagged               | Unchanged                  | optional | required | `src/domain/inventory/transitions.ts:148` |
| T-06 | `APPROVE_FOR_STUDENT` | Instructor       | In lab                | Reserved for student  | Unchanged                  | none     | none     | `src/domain/inventory/transitions.ts:162` |
| T-07 | `START_TRANSFER`      | Central Manager  | In lab                | Reserved for transfer | Unchanged                  | none     | none     | `src/domain/inventory/transitions.ts:175` |
| T-08 | `SHIP_HANDBACK`       | Lab Manager      | In lab                | In transit            | Unchanged                  | none     | none     | `src/domain/inventory/transitions.ts:188` |
| T-09 | `HAND_OVER`           | Lab Manager      | Reserved for student  | Handed over           | Unchanged                  | required | none     | `src/domain/inventory/transitions.ts:201` |
| T-10 | `STUDENT_ACCEPT`      | Student          | Handed over           | With student          | Moves to the person acting | none     | none     | `src/domain/inventory/transitions.ts:227` |
| T-11 | `START_RETURN`        | Student          | With student          | Returned              | Unchanged                  | none     | none     | `src/domain/inventory/transitions.ts:240` |
| T-12 | `ACCEPT_RETURN`       | Lab Manager      | Returned              | In lab                | Moves to the person acting | required | none     | `src/domain/inventory/transitions.ts:253` |
| T-13 | `SHIP_TRANSFER`       | Lab Manager      | Reserved for transfer | In transit            | Unchanged                  | none     | none     | `src/domain/inventory/transitions.ts:266` |
| T-14 | `PREPARE_FOR_CENTRAL` | Lab Manager      | In lab                | Reserved for transfer | Unchanged                  | none     | none     | `src/domain/inventory/transitions.ts:280` |
| T-15 | `SHIP_TO_CENTRAL`     | Lab Manager      | Reserved for transfer | In transit            | Unchanged                  | none     | none     | `src/domain/inventory/transitions.ts:293` |
| T-16 | `ACCEPT_FROM_LAB`     | Central Manager  | In transit            | With Central Manager  | Moves to the person acting | none     | none     | `src/domain/inventory/transitions.ts:307` |
| T-17 | `CANCEL_HANDOVER`     | Lab Manager      | Handed over           | In lab                | Unchanged                  | none     | required | `src/domain/inventory/transitions.ts:214` |

**Not decided yet:** there is no action that takes an item out of Flagged, and no way to recall a shipment. Both were left out on purpose until the product owner decides (`src/domain/inventory/transitions.ts:9`).

## 7. Folder structure

```text
5.0_lab_manager_v2/
├── handoff/              This document and the file index
├── db/
│   ├── migrations/       SQL that builds the database, in order (0000 to 0011)
│   └── roles/            Limited database user for the running app
├── public/               Logos, 216 part images, sample CSV files
├── src/
│   ├── app/              UI PAGES and API addresses
│   │   ├── (public)/     Sign-in, forgot password
│   │   ├── (cm)/cm/      Central Manager pages
│   │   ├── (lm)/lm/      Lab Manager pages
│   │   ├── (instructor)/ Instructor pages
│   │   ├── (student)/    Student pages
│   │   ├── api/v1/       API routes (thin; no business rules)
│   │   └── globals.css   Colours, fonts and other design tokens
│   ├── components/       SHARED UI PARTS
│   │   ├── ui/           Buttons, tables, dialogs, fields
│   │   ├── layout/       Header, Central Manager sidebar, sign-out
│   │   ├── domain/       Status badge, four-photo input, history timeline
│   │   ├── flow/         Request board and flowchart
│   │   └── lm/ instructor/ student/ brand/ copy/
│   ├── client/           Browser helpers (formatting, running commands)
│   ├── contracts/        Shared types, validation, roles, permissions
│   ├── data-access/      How pages read data and buttons send commands
│   ├── domain/           Pure rules, no database (status changes, closing, receipts)
│   └── server/
│       ├── auth/         Sign-in, sessions, passwords, recovery
│       ├── config/       Checks environment settings at start-up
│       ├── db/           Tables, connection, migration and setup scripts
│       ├── http/         Shared API wrapper and endpoint handlers
│       ├── import/       CSV and Excel stock import
│       ├── repositories/ Database reads and writes
│       ├── services/     BUSINESS LOGIC, one folder per area
│       └── storage/      Saves and loads photos
└── tests/                unit, integration, security, db, e2e, perf
```

### How the code is separated

```text
Page or button -> data-access -> API route -> http handler -> service -> domain rule
                                                                 |
                                                                 v
                                                      repository -> PostgreSQL
```

Pages that only read data call services directly on the server. Buttons that change something always go through the API.

A `_components` folder inside a page folder holds parts used only by that page. Parts used by several pages go in `src/components`.

### Where to change things

| You want to change               | Go to                                                                       |
| -------------------------------- | --------------------------------------------------------------------------- |
| A page's layout or text          | `src/app/(role)/.../page.tsx` and its `_components`                         |
| Colours or fonts everywhere      | `src/app/globals.css:7`                                                     |
| A shared button, table or dialog | `src/components/ui/`                                                        |
| A sidebar menu                   | The menu file listed under each role in section 4                           |
| Logo                             | `src/components/brand/BrandMark.tsx`, `src/components/layout/BrandLogo.tsx` |
| Wording of a status              | `src/contracts/domain/enums.ts:36`                                          |
| Who may do what                  | `src/contracts/auth/permissions.ts:71`                                      |
| A business rule                  | `src/server/services/<area>/`                                               |
| A status change rule             | `src/domain/inventory/transitions.ts:91`                                    |
| A database table                 | `src/server/db/schema/`, then `npm run db:generate` and review the SQL      |
| Part images                      | `public/component-images/` and `src/contracts/component-images.json`        |

## 8. How sign-in and safety work

| Topic                     | How it works                                                             | Proof                                                             |
| ------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Sign-in                   | NIAT ID and password. Passwords are stored as Argon2id hashes.           | `src/server/auth/sign-in.ts:79`, `src/server/auth/password.ts:11` |
| Repeated wrong passwords  | After 5 failures in 15 minutes, each try must wait, up to 60 seconds.    | `src/server/auth/sign-in.ts:30`                                   |
| Sessions                  | Kept in the database. By default they end after 12 idle hours or 7 days. | `src/server/config/env.ts:13`                                     |
| Requests from other sites | Every change must come from the app's own address.                       | `src/server/http/handler.ts:233`                                  |
| Double clicks             | Each command has a key, so repeating it does not act twice.              | `src/server/services/shared/command.ts:60`                        |
| Permanent records         | Database triggers refuse edits and deletes.                              | `db/migrations/0001_integrity.sql:8`                              |
| Limited database user     | The live app should connect as `lab_portal_app`.                         | `db/roles/restricted-app-role.sql`                                |
| Security headers          | Set for every response.                                                  | `next.config.ts:30`                                               |

New staff and students start with the password `nxtwave` (`src/server/auth/password.ts:32`). They can change it in Account security. The Central Manager can reset it from People, which sets it back to `nxtwave` and signs the person out (`src/server/services/people/people-service.ts:189`, `src/server/services/people/students-service.ts:265`).

## 9. Database

29 tables. Money is stored in paise and times in UTC; days are shown in Indian time.

| Table                    | Holds                                                                               | Proof                                   |
| ------------------------ | ----------------------------------------------------------------------------------- | --------------------------------------- |
| `users`                  | All people, all four roles                                                          | `src/server/db/schema/access.ts:19`     |
| `sessions`               | Signed-in sessions                                                                  | `src/server/db/schema/access.ts:71`     |
| `auth_attempts`          | Sign-in attempts, used for throttling                                               | `src/server/db/schema/access.ts:91`     |
| `password_reset_otps`    | Recovery codes (hashed)                                                             | `src/server/db/schema/access.ts:107`    |
| `labs`                   | Campus labs, their status and staff                                                 | `src/server/db/schema/access.ts:133`    |
| `audits`                 | Lab audits                                                                          | `src/server/db/schema/audit.ts:20`      |
| `audit_lines`            | Each item in an audit                                                               | `src/server/db/schema/audit.ts:46`      |
| `checklist_versions`     | Versions of the day-end checklist                                                   | `src/server/db/schema/audit.ts:80`      |
| `checklist_items`        | Lines of a checklist version                                                        | `src/server/db/schema/audit.ts:93`      |
| `day_end_records`        | Completed day-end checklists                                                        | `src/server/db/schema/audit.ts:111`     |
| `student_requests`       | Student borrow requests                                                             | `src/server/db/schema/borrowing.ts:20`  |
| `handover_photos`        | Four hand-over photos                                                               | `src/server/db/schema/borrowing.ts:65`  |
| `return_photos`          | Return photos                                                                       | `src/server/db/schema/borrowing.ts:87`  |
| `items`                  | Items and total quantity                                                            | `src/server/db/schema/inventory.ts:33`  |
| `allocations`            | **Core table**: how many of an item, in which status, where, and who is responsible | `src/server/db/schema/inventory.ts:73`  |
| `photos`                 | Evidence photo records (the file itself is in photo storage)                        | `src/server/db/schema/inventory.ts:140` |
| `history_lines`          | Permanent history, one line per change                                              | `src/server/db/schema/inventory.ts:166` |
| `shipments`              | Movements between places                                                            | `src/server/db/schema/movement.ts:29`   |
| `shipment_lines`         | Items in a shipment                                                                 | `src/server/db/schema/movement.ts:91`   |
| `transfer_requests`      | Lab Manager asks for items                                                          | `src/server/db/schema/movement.ts:138`  |
| `transfer_request_lines` | Items in that request                                                               | `src/server/db/schema/movement.ts:173`  |
| `central_requests`       | Central Manager asks a campus for items                                             | `src/server/db/schema/movement.ts:198`  |
| `central_request_lines`  | Items in that request                                                               | `src/server/db/schema/movement.ts:235`  |
| `problems`               | Missing or damaged equipment                                                        | `src/server/db/schema/overview.ts:22`   |
| `problem_resolutions`    | How a problem was resolved                                                          | `src/server/db/schema/overview.ts:53`   |
| `student_issues`         | Private reports                                                                     | `src/server/db/schema/overview.ts:78`   |
| `alerts`                 | Alerts for people                                                                   | `src/server/db/schema/overview.ts:109`  |
| `idempotency_keys`       | Stops a repeated click from acting twice                                            | `src/server/db/schema/overview.ts:125`  |
| `issue_events`           | History of private reports                                                          | `src/server/db/schema/overview.ts:145`  |

## 10. API

88 endpoints in 76 route files. All go through one wrapper, `api()` (`src/server/http/handler.ts:220`), which checks the origin, session, permission and input.

| Method | Path                                            | Handler                                    | Handler proof                                          |
| ------ | ----------------------------------------------- | ------------------------------------------ | ------------------------------------------------------ |
| GET    | `/api/v1/audits/[id]`                           | `auditing.audit`                           | `src/server/http/endpoints.ts:360`                     |
| GET    | `/api/v1/audits`                                | `auditing.audits`                          | `src/server/http/endpoints.ts:357`                     |
| POST   | `/api/v1/auth/change-password`                  | `auth.changePassword`                      | `src/server/http/endpoints.ts:98`                      |
| PATCH  | `/api/v1/auth/recovery/contact`                 | `auth.updateRecoveryContact`               | `src/server/http/endpoints.ts:147`                     |
| POST   | `/api/v1/auth/recovery/lookup`                  | `auth.recoveryLookup`                      | `src/server/http/endpoints.ts:108`                     |
| POST   | `/api/v1/auth/recovery/request-otp`             | `auth.recoveryRequestOtp`                  | `src/server/http/endpoints.ts:117`                     |
| POST   | `/api/v1/auth/recovery/verify-otp`              | `auth.recoveryVerifyOtp`                   | `src/server/http/endpoints.ts:129`                     |
| GET    | `/api/v1/auth/session`                          | `auth.session`                             | `src/server/http/endpoints.ts:90`                      |
| POST   | `/api/v1/auth/sign-in`                          | `auth.signIn`                              | `src/server/http/endpoints.ts:65`                      |
| POST   | `/api/v1/auth/sign-out`                         | `auth.signOut`                             | `src/server/http/endpoints.ts:83`                      |
| POST   | `/api/v1/auth/skip-password-change`             | `auth.skipPasswordChange`                  | `src/server/http/endpoints.ts:103`                     |
| POST   | `/api/v1/central-requests/[id]/prepare`         | `centralRequests.prepare`                  | `src/server/http/endpoints-movement-lm.ts:34`          |
| GET    | `/api/v1/central-requests/[id]`                 | `centralRequests.get`                      | `src/server/http/endpoints-movement-lm.ts:30`          |
| GET    | `/api/v1/central-requests`                      | `centralRequests.list`                     | `src/server/http/endpoints-movement-lm.ts:23`          |
| POST   | `/api/v1/central-requests`                      | `centralRequests.create`                   | `src/server/http/endpoints-movement-lm.ts:26`          |
| GET    | `/api/v1/checklist`                             | `auditing.getChecklist`                    | `src/server/http/endpoints.ts:364`                     |
| PUT    | `/api/v1/checklist`                             | `auditing.updateChecklist`                 | `src/server/http/endpoints.ts:368`                     |
| GET    | `/api/v1/day-end`                               | `auditing.dayEnd`                          | `src/server/http/endpoints.ts:371`                     |
| GET    | `/api/v1/home`                                  | `overview.home`                            | `src/server/http/endpoints.ts:156`                     |
| GET    | `/api/v1/items/[id]/history`                    | `stock.itemHistory`                        | `src/server/http/endpoints.ts:307`                     |
| GET    | `/api/v1/items/[id]`                            | `stock.getItem`                            | `src/server/http/endpoints.ts:298`                     |
| PATCH  | `/api/v1/items/[id]`                            | `stock.correctItem`                        | `src/server/http/endpoints.ts:303`                     |
| POST   | `/api/v1/items`                                 | `stock.createItem`                         | `src/server/http/endpoints.ts:295`                     |
| GET    | `/api/v1/labs/[id]/closing`                     | `labs.closing`                             | `src/server/http/endpoints.ts:195`                     |
| POST   | `/api/v1/labs/[id]/deactivate`                  | `labs.deactivate`                          | `src/server/http/endpoints.ts:189`                     |
| POST   | `/api/v1/labs/[id]/reactivate`                  | `labs.reactivate`                          | `src/server/http/endpoints.ts:192`                     |
| GET    | `/api/v1/labs/[id]`                             | `labs.get`                                 | `src/server/http/endpoints.ts:179`                     |
| PATCH  | `/api/v1/labs/[id]`                             | `labs.update`                              | `src/server/http/endpoints.ts:183`                     |
| PUT    | `/api/v1/labs/[id]/staff`                       | `labs.assignStaff`                         | `src/server/http/endpoints.ts:186`                     |
| GET    | `/api/v1/labs/options`                          | `labs.options`                             | `src/server/http/endpoints.ts:178`                     |
| GET    | `/api/v1/labs`                                  | `labs.list`                                | `src/server/http/endpoints.ts:172`                     |
| POST   | `/api/v1/labs`                                  | `labs.create`                              | `src/server/http/endpoints.ts:175`                     |
| PUT    | `/api/v1/lm/audits/[id]/marks`                  | `lmAuditing.saveMarks`                     | `src/server/http/endpoints-audit-lm.ts:25`             |
| GET    | `/api/v1/lm/audits/[id]`                        | `lmAuditing.audit`                         | `src/server/http/endpoints-audit-lm.ts:21`             |
| POST   | `/api/v1/lm/audits/[id]/submit`                 | `lmAuditing.submitAudit`                   | `src/server/http/endpoints-audit-lm.ts:28`             |
| GET    | `/api/v1/lm/audits`                             | `lmAuditing.audits`                        | `src/server/http/endpoints-audit-lm.ts:15`             |
| POST   | `/api/v1/lm/audits`                             | `lmAuditing.startAudit`                    | `src/server/http/endpoints-audit-lm.ts:18`             |
| POST   | `/api/v1/lm/closing/handbacks`                  | `lmAuditing.shipHandback`                  | `src/server/http/endpoints-audit-lm.ts:40`             |
| GET    | `/api/v1/lm/closing`                            | `lmAuditing.closing`                       | `src/server/http/endpoints-audit-lm.ts:37`             |
| POST   | `/api/v1/lm/day-end/close`                      | `lmAuditing.closeDay`                      | `src/server/http/endpoints-audit-lm.ts:34`             |
| GET    | `/api/v1/lm/day-end`                            | `lmAuditing.dayEnd`                        | `src/server/http/endpoints-audit-lm.ts:31`             |
| POST   | `/api/v1/lm/transfer-requests`                  | `lmTransfers.createRequest`                | `src/server/http/endpoints-movement-lm.ts:46`          |
| GET    | `/api/v1/photos/[id]`                           | `photos.get`                               | `src/server/http/endpoints.ts:397`                     |
| POST   | `/api/v1/photos`                                | `photos.upload`                            | `src/server/http/endpoints.ts:379`                     |
| POST   | `/api/v1/problems/[id]/resolve`                 | inline in route file                       | `src/app/api/v1/problems/[id]/resolve/route.ts:6`      |
| GET    | `/api/v1/problems`                              | `overview.problems`                        | `src/server/http/endpoints.ts:157`                     |
| POST   | `/api/v1/returns/[id]/accept`                   | `borrowing.acceptReturn`                   | `src/server/http/endpoints-borrowing.ts:35`            |
| POST   | `/api/v1/returns/[id]/problem`                  | `borrowing.recordReturnProblem`            | `src/server/http/endpoints-borrowing.ts:38`            |
| POST   | `/api/v1/shipments/[id]/receive`                | `shipments.receive`                        | `src/server/http/endpoints.ts:331`                     |
| GET    | `/api/v1/shipments/[id]`                        | `shipments.get`                            | `src/server/http/endpoints.ts:326`                     |
| POST   | `/api/v1/shipments/[id]/ship-to-central`        | `centralRequests.ship`                     | `src/server/http/endpoints-movement-lm.ts:37`          |
| GET    | `/api/v1/shipments`                             | `shipments.list`                           | `src/server/http/endpoints.ts:320`                     |
| POST   | `/api/v1/shipments`                             | `shipments.create`                         | `src/server/http/endpoints.ts:323`                     |
| POST   | `/api/v1/staff/[id]/deactivate`                 | `staff.deactivate`                         | `src/server/http/endpoints.ts:217`                     |
| POST   | `/api/v1/staff/[id]/reassign`                   | `staff.reassign`                           | `src/server/http/endpoints.ts:224`                     |
| POST   | `/api/v1/staff/[id]/reset-password`             | `staff.resetPassword`                      | `src/server/http/endpoints.ts:220`                     |
| GET    | `/api/v1/staff/[id]`                            | `staff.get`                                | `src/server/http/endpoints.ts:210`                     |
| PATCH  | `/api/v1/staff/[id]`                            | `staff.update`                             | `src/server/http/endpoints.ts:214`                     |
| GET    | `/api/v1/staff`                                 | `staff.list`                               | `src/server/http/endpoints.ts:204`                     |
| POST   | `/api/v1/staff`                                 | `staff.create`                             | `src/server/http/endpoints.ts:207`                     |
| POST   | `/api/v1/stock/imports/preview`                 | `stock.previewImport`                      | `src/server/http/endpoints.ts:283`                     |
| POST   | `/api/v1/stock/imports`                         | `stock.import`                             | `src/server/http/endpoints.ts:263`                     |
| GET    | `/api/v1/stock/overview`                        | `overview.stockOverview`                   | `src/server/http/endpoints.ts:164`                     |
| GET    | `/api/v1/stock`                                 | `stock.list`                               | `src/server/http/endpoints.ts:259`                     |
| POST   | `/api/v1/student-issues/[id]/verify`            | inline in route file                       | `src/app/api/v1/student-issues/[id]/verify/route.ts:6` |
| GET    | `/api/v1/student-issues`                        | inline in route file                       | `src/app/api/v1/student-issues/route.ts:6`             |
| POST   | `/api/v1/student-issues`                        | inline in route file                       | `src/app/api/v1/student-issues/route.ts:20`            |
| POST   | `/api/v1/student-requests/[id]/accept`          | `borrowingInstructorStudent.studentAccept` | `src/server/http/endpoints-borrowing-is.ts:32`         |
| POST   | `/api/v1/student-requests/[id]/approve`         | `borrowingInstructorStudent.approve`       | `src/server/http/endpoints-borrowing-is.ts:26`         |
| POST   | `/api/v1/student-requests/[id]/cancel-handover` | `borrowing.cancelHandOver`                 | `src/server/http/endpoints-borrowing.ts:32`            |
| POST   | `/api/v1/student-requests/[id]/cancel`          | `borrowingInstructorStudent.cancelRequest` | `src/server/http/endpoints-borrowing-is.ts:23`         |
| POST   | `/api/v1/student-requests/[id]/handover`        | `borrowing.handOver`                       | `src/server/http/endpoints-borrowing.ts:29`            |
| POST   | `/api/v1/student-requests/[id]/reject`          | `borrowingInstructorStudent.reject`        | `src/server/http/endpoints-borrowing-is.ts:29`         |
| POST   | `/api/v1/student-requests/[id]/return`          | `borrowingInstructorStudent.startReturn`   | `src/server/http/endpoints-borrowing-is.ts:35`         |
| GET    | `/api/v1/student-requests/[id]`                 | `borrowing.get`                            | `src/server/http/endpoints-borrowing.ts:25`            |
| GET    | `/api/v1/student-requests`                      | `borrowing.list`                           | `src/server/http/endpoints-borrowing.ts:22`            |
| POST   | `/api/v1/student-requests`                      | `borrowingInstructorStudent.createRequest` | `src/server/http/endpoints-borrowing-is.ts:19`         |
| POST   | `/api/v1/students/[id]/deactivate`              | `students.deactivate`                      | `src/server/http/endpoints.ts:251`                     |
| GET    | `/api/v1/students/[id]/log`                     | `overview.studentLog`                      | `src/server/http/endpoints.ts:160`                     |
| POST   | `/api/v1/students/[id]/reset-password`          | `students.resetPassword`                   | `src/server/http/endpoints.ts:248`                     |
| POST   | `/api/v1/students/import`                       | `students.bulkImport`                      | `src/server/http/endpoints.ts:245`                     |
| GET    | `/api/v1/students`                              | `students.list`                            | `src/server/http/endpoints.ts:239`                     |
| POST   | `/api/v1/students`                              | `students.create`                          | `src/server/http/endpoints.ts:242`                     |
| POST   | `/api/v1/transfer-requests/[id]/decline`        | `transfers.decline`                        | `src/server/http/endpoints.ts:346`                     |
| GET    | `/api/v1/transfer-requests/[id]`                | `transfers.getRequest`                     | `src/server/http/endpoints.ts:342`                     |
| GET    | `/api/v1/transfer-requests`                     | `transfers.listRequests`                   | `src/server/http/endpoints.ts:339`                     |
| POST   | `/api/v1/transfers/[id]/ship`                   | `lmTransfers.ship`                         | `src/server/http/endpoints-movement-lm.ts:43`          |
| POST   | `/api/v1/transfers`                             | `transfers.start`                          | `src/server/http/endpoints.ts:349`                     |

## 11. What is left: hosting and database

Not started. This is for whoever takes over deployment.

1. **Create a Git repository** and make the first commit. `.gitignore` already excludes secrets.
2. **Create a PostgreSQL 16 database.** Run `npm run db:migrate` as the owner, and run the app as `lab_portal_app`.
3. **Choose where photos are stored.** On a developer's computer, photos are saved in a folder. A live site needs permanent storage, and the only one built so far is Replit App Storage.
   - Hosting on Replit: set `PHOTO_STORAGE_DRIVER=replit` and test one upload.
   - Hosting anywhere else: write a new storage driver first. It needs two functions, `put` and `get` (`src/server/storage/photo-store.ts:10`), and must be connected in `src/server/http/runtime.ts:79` and allowed in `src/server/config/env.ts:15`.
   - Without this, students cannot receive or return equipment, because both steps need photos.
4. **Set the environment** from `.env.example`. `APP_ORIGIN` must be the live `https://` address. Set `TRUSTED_PROXY_HOPS` for the host; at `0` there is no sign-in limit per network address.
5. **Create the live Central Manager** with `npm run bootstrap:cm -- --niat-id 0 --name "Full Name"`. It prints a random password once. Do not use `0` / `admin` on a live site.
6. **Set up backups** for the database and the photos.

## 12. Decisions and known gaps

### Decided by the project owner, 30 December 2026

| Topic                           | Decision                                                                                                                                                   |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shared first password `nxtwave` | **Accepted.** The Central Manager can reset any staff or student password, and complaints are handled in person. The app does not force a password change. |
| Sending codes by email or SMS   | **On hold.** No Resend, Twilio or webhook setup for now. The code stays in place.                                                                          |
| Forgot password                 | **On hold.** The page and code exist, but a live site cannot send codes until a service is set up.                                                         |
| Phone number                    | **Required** before raising a request. It is collected as contact information.                                                                             |
| Hosting and database            | Handled by the next developer.                                                                                                                             |

**While forgot-password is on hold, keep the Central Manager's password safe.** No other role can reset it, and `bootstrap:cm` refuses to run while an active Central Manager exists (`src/server/auth/bootstrap-cm.ts:4`).

### Known gaps

- `npm run test:e2e` finds 0 tests. The files in `tests/e2e` are scripts run by hand, and some expect sample data that was removed.
- Code comments mention a `docs/` folder and IDs such as `FR-14` or `D-030`. That folder is not in this project. FR means a product requirement, D a decision, Q an open question.
- `npm audit` reports 6 moderate warnings, all from the Replit storage package. No fix was available on 30 December 2026.
- Some comments describe older plans, such as NxtWave single sign-on, which is not built (`src/server/auth/sso/types.ts:2`). A comment in `src/server/http/handler.ts:4` describes a forced password change that does not exist. Trust the code over comments.

## 13. Running and testing

Setup steps are in [README.md](../README.md). Short version: `npm ci`, copy `.env.example` to `.env.local` and fill it in, `npm run db:migrate`, `npm run db:setup-cm`, `npm run dev`.

Results on 30 December 2026, before this document was added:

| Check                                    | Command                                                     | Result                                            |
| ---------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------- |
| Unit, integration and security tests     | `npm test`                                                  | 384 passed in 40 files                            |
| Real PostgreSQL tests                    | `npm run test:db`                                           | 10 passed in 4 files                              |
| Lint, types, formatting                  | `npm run lint`, `npm run typecheck`, `npm run format:check` | Passed                                            |
| Production build                         | `npm run build`                                             | Passed                                            |
| Production photo upload away from Replit | Manual test                                                 | Failed with error 500, as explained in section 11 |

`npm run test:db` needs `TEST_DATABASE_URL` set to a throwaway database with "test" in its name; otherwise its tests are skipped.

To try the whole workflow by hand: sign in as Central Manager, create a Lab Manager and an Instructor, create a lab and assign them, add a student and some stock, send stock to the lab, then follow workflow A in section 5.
