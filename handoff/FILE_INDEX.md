# File index

Every source, test, database and config file: its size, what it does, and what it exports with line numbers.
Purpose text comes from each file's own comments. "Note at line N" means the comment describes that part of the file rather than the whole file. Start with [HANDOFF.md](HANDOFF.md).

## `db/migrations/`

| File                                  | Lines | Purpose                                                                                                                                                                                                                                                                                                              | Exports (line) |
| ------------------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `0000_core_schema.sql`                | 445   | No description in the file; see exports.                                                                                                                                                                                                                                                                             | -              |
| `0001_integrity.sql`                  | 272   | 0001_integrity — cross-row integrity rules that table definitions cannot express (D-010, D-011, D-012). Error codes: 23001 restrict_violation (append-only / no-delete), 23514 check_violation (rule broken). Each statement is separated by a drizzle statement-breakpoint so every driver runs them one at a time. | -              |
| `0002_one_active_central_manager.sql` | 0     | No description in the file; see exports.                                                                                                                                                                                                                                                                             | -              |
| `0003_cm_refinement.sql`              | 16    | No description in the file; see exports.                                                                                                                                                                                                                                                                             | -              |
| `0004_lab_manager.sql`                | 81    | No description in the file; see exports.                                                                                                                                                                                                                                                                             | -              |
| `0005_student_password_signin.sql`    | 1     | No description in the file; see exports.                                                                                                                                                                                                                                                                             | -              |
| `0006_niat_id_signin.sql`             | 3     | No description in the file; see exports.                                                                                                                                                                                                                                                                             | -              |
| `0007_ops_improvements.sql`           | 15    | No description in the file; see exports.                                                                                                                                                                                                                                                                             | -              |
| `0008_item_images.sql`                | 0     | No description in the file; see exports.                                                                                                                                                                                                                                                                             | -              |
| `0009_student_issues.sql`             | 22    | No description in the file; see exports.                                                                                                                                                                                                                                                                             | -              |
| `0010_accountability.sql`             | 64    | No description in the file; see exports.                                                                                                                                                                                                                                                                             | -              |
| `0011_password_recovery.sql`          | 29    | No description in the file; see exports.                                                                                                                                                                                                                                                                             | -              |

## `db/roles/`

| File                      | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                         | Exports (line) |
| ------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `restricted-app-role.sql` | 45    | Restricted runtime role for the application (security audit S1, TD-05, D-011). WHY: the append-only triggers (0001_integrity) stop UPDATE/DELETE/TRUNCATE on history and evidence, but the OWNER of a table can disable or drop its triggers. If the application logs in as the owner (or a superuser), a single SQL-injection or credential leak could rewrite history. The application therefore logs in as ` | -              |

## `src/`

| File                      | Lines | Purpose                                                                                                                                                                                                                                                                                                         | Exports (line) |
| ------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `instrumentation-node.ts` | 23    | Node.js-only start-up check, loaded by src/instrumentation.ts. Validates the environment once when the server starts. On invalid settings it exits: Next.js would otherwise only log the failure and keep serving, so a misconfigured deployment would look healthy. Replit then keeps the previous deployment. | -              |
| `instrumentation.ts`      | 7     | Runs once when the Next.js server starts (not during `next build`). The Node.js-only check lives in instrumentation-node.ts (Next.js pattern: keeps Node APIs out of the Edge bundle).                                                                                                                          | `register` (5) |

## `src/app/`

| File          | Lines | Purpose                                                                                       | Exports (line)                     |
| ------------- | ----- | --------------------------------------------------------------------------------------------- | ---------------------------------- |
| `globals.css` | 234   | Global styles and all design tokens (colours, fonts, spacing).                                | -                                  |
| `layout.tsx`  | 29    | No description in the file; see exports.                                                      | `metadata` (12), `RootLayout` (23) |
| `page.tsx`    | 11    | Page `/`. Entry point. Sends a signed-in person to their role home, everyone else to sign-in. | `dynamic` (5), `RootPage` (8)      |

## `src/app/(cm)/cm/`

| File            | Lines | Purpose                                                                                                           | Exports (line)                             |
| --------------- | ----- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `error.tsx`     | 35    | Note at line 7: Page-level load failure (COMPONENT_SPECIFICATIONS §21). No technical details beyond a reference.  | `CentralManagerError` (8)                  |
| `layout.tsx`    | 52    | Note at line 10: Central Manager shell. Every /cm page is guarded here (and every command re-checks server-side). | `dynamic` (8), `CentralManagerLayout` (11) |
| `loading.tsx`   | 23    | Skeleton while a Central Manager page loads. Subtle, layout-stable, respects reduced motion.                      | `Loading` (2)                              |
| `not-found.tsx` | 19    | No description in the file; see exports.                                                                          | `NotFound` (5)                             |
| `page.tsx`      | 50    | Page `/cm`. Home: waiting stock requests, transfer requests, requests to campuses, and exceptions.                | `metadata` (8), `HomePage` (15)            |

## `src/app/(cm)/cm/_home/`

| File                 | Lines | Purpose                                                                                                                         | Exports (line)                                                                     |
| -------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `Card.tsx`           | 88    | Note at line 8: A dashboard panel: title, optional count or metadata, content sized by what it holds, and optional header link. | `Card` (9), `CardEmpty` (82), `ageLabel` (86)                                      |
| `Exceptions.tsx`     | 32    | Note at line 5: Compact exception indicators (D-030 §2): two links, no lists. Each goes to the page where the work is done.     | `ExceptionLinks` (8)                                                               |
| `OperationCards.tsx` | 130   | Note at line 12: Status shown as the tile's big number; the tile fill carries the tone.                                         | `LabOperationsCard` (17)                                                           |
| `RequestCards.tsx`   | 279   | Note at line 49: Reason is cut to two lines on screen; the full text stays in the page and in the hover title.                  | `StockRequestsCard` (62), `TransferRequestsCard` (134), `CampusRequestsCard` (205) |

## `src/app/(cm)/cm/audits/`

| File               | Lines | Purpose                                                                                                                 | Exports (line)                                                                                                       |
| ------------------ | ----- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `AuditFilters.tsx` | 165   | Note at line 10: Filters for the Audits and Day-End Checklist pages. They write to the URL so the page stays shareable. | `CampusFilter` (40), `AuditDateRange` (66), `AuditMissingFilter` (103), `AuditResetFilters` (128), `DayPicker` (153) |
| `page.tsx`         | 186   | Page `/cm/audits`. Audit results submitted by Lab Managers (read-only).                                                 | `metadata` (24), `AuditsPage` (35)                                                                                   |

## `src/app/(cm)/cm/audits/[auditId]/`

| File       | Lines | Purpose                                                                                 | Exports (line)                    |
| ---------- | ----- | --------------------------------------------------------------------------------------- | --------------------------------- |
| `page.tsx` | 348   | Page `/cm/audits/[auditId]`. One audit, split into In lab and With student (read-only). | `metadata` (24), `AuditPage` (27) |

## `src/app/(cm)/cm/day-end/`

| File       | Lines | Purpose                                                                             | Exports (line)                     |
| ---------- | ----- | ----------------------------------------------------------------------------------- | ---------------------------------- |
| `page.tsx` | 358   | Page `/cm/day-end`. Which campuses completed the day-end checklist on a chosen day. | `metadata` (31), `DayEndPage` (53) |

## `src/app/(cm)/cm/follow-up/`

| File       | Lines | Purpose                                                                               | Exports (line)  |
| ---------- | ----- | ------------------------------------------------------------------------------------- | --------------- |
| `page.tsx` | 100   | Page `/cm/follow-up`. Current student loans and unresolved incidents across campuses. | `FollowUp` (11) |

## `src/app/(cm)/cm/incoming/`

| File       | Lines | Purpose                                                                | Exports (line)                       |
| ---------- | ----- | ---------------------------------------------------------------------- | ------------------------------------ |
| `page.tsx` | 182   | Page `/cm/incoming`. Shipments on their way back to the Central Store. | `metadata` (16), `IncomingPage` (22) |

## `src/app/(cm)/cm/incoming/[shipmentId]/`

| File                | Lines | Purpose                                                                                                                                                                                                                   | Exports (line)                      |
| ------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `ReceiptEditor.tsx` | 667   | Note at line 31: Receive incoming items at the Central Store (FR-09 hand-backs & D-030 campus-requested shipments). For each line, enter how many arrived; the rest are flagged (reason + note required, photo optional). | `ReceiptEditor` (35)                |
| `page.tsx`          | 150   | Page `/cm/incoming/[shipmentId]`. Receive a shipment: accept what arrived, flag what is missing or damaged.                                                                                                               | `metadata` (12), `ReceivePage` (18) |

## `src/app/(cm)/cm/items/[itemId]/`

| File                    | Lines | Purpose                                                                                                                                                                                                                                    | Exports (line)                   |
| ----------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| `CorrectItemDrawer.tsx` | 236   | Note at line 18: Stock correction (FR-07). Which details may be corrected is awaiting a product decision (Q-07); this follows the design proposal: descriptive fields only. Status, quantity, lab and responsible person are not editable. | `CorrectItemDrawer` (22)         |
| `page.tsx`              | 329   | Page `/cm/items/[itemId]`. One item: details, current holders, permanent history.                                                                                                                                                          | `metadata` (19), `ItemPage` (35) |

## `src/app/(cm)/cm/labs/`

| File       | Lines | Purpose                                                     | Exports (line)                   |
| ---------- | ----- | ----------------------------------------------------------- | -------------------------------- |
| `page.tsx` | 176   | Page `/cm/labs`. Every lab: Active, Closing or Deactivated. | `metadata` (18), `LabsPage` (21) |

## `src/app/(cm)/cm/labs/[labId]/`

| File       | Lines | Purpose                                                                               | Exports (line)                  |
| ---------- | ----- | ------------------------------------------------------------------------------------- | ------------------------------- |
| `page.tsx` | 496   | Page `/cm/labs/[labId]`. One lab: items and holders, staff, audits, day-end, history. | `metadata` (46), `LabPage` (52) |

## `src/app/(cm)/cm/labs/_components/`

| File                     | Lines | Purpose                                                                                                                                        | Exports (line)                           |
| ------------------------ | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `AssignStaffDrawer.tsx`  | 191   | Note at line 19: Change a lab's Lab Manager / Instructor (FR-02) with a confirmation of what changes (INTERACTION_PATTERNS 2.3).               | `AssignStaffDrawer` (20)                 |
| `LabFormDrawer.tsx`      | 306   | Note at line 30: Create lab (S-02a) or edit its details. Staff assignment on create is optional; editing staff uses AssignStaffDrawer.         | `StaffOption` (18), `LabFormDrawer` (31) |
| `LabLifecycleButton.tsx` | 157   | Note at line 17: Deactivate (Active → Closing) or Reactivate (Deactivated → Active) with a confirmation (FR-03, INTERACTION_PATTERNS 2.4/2.6). | `LabLifecycleButton` (18)                |
| `staff-options.ts`       | 22    | Note at line 6: Active Lab Associates (with their current lab) and Instructors for assignment pickers.                                         | `staffOptions` (7)                       |

## `src/app/(cm)/cm/people/`

| File       | Lines | Purpose                                                                             | Exports (line)                     |
| ---------- | ----- | ----------------------------------------------------------------------------------- | ---------------------------------- |
| `page.tsx` | 382   | Page `/cm/people`. Create and manage staff and students, including password resets. | `metadata` (27), `PeoplePage` (87) |

## `src/app/(cm)/cm/people/[userId]/`

| File       | Lines | Purpose                                                                                          | Exports (line)                     |
| ---------- | ----- | ------------------------------------------------------------------------------------------------ | ---------------------------------- |
| `page.tsx` | 275   | Page `/cm/people/[userId]`. One staff member: profile, labs, and items they are responsible for. | `metadata` (19), `PersonPage` (22) |

## `src/app/(cm)/cm/people/[userId]/replace/`

| File                | Lines | Purpose                                                                                                                                                                                                                                       | Exports (line)                     |
| ------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `ReplaceWizard.tsx` | 215   | Note at line 19: W10 Replace a Lab Manager. Assigning the new person (PUT /labs/:id/staff) also moves everything the old one holds for the lab, with a history line each (Q-12 decision 2026-12-02); then the old account may be deactivated. | `ReplaceWizard` (24)               |
| `page.tsx`          | 56    | Page `/cm/people/[userId]/replace`. Replace a Lab Manager; responsibility for the lab items moves to the new person.                                                                                                                          | `metadata` (7), `ReplacePage` (10) |

## `src/app/(cm)/cm/people/_components/`

| File                          | Lines | Purpose                                                                                                                                                                                                                               | Exports (line)                 |
| ----------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `DeactivatePersonButton.tsx`  | 112   | Note at line 17: Deactivate a staff account (FR-04; INTERACTION_PATTERNS 2.8). Never deletes; history keeps the name.                                                                                                                 | `DeactivatePersonButton` (18)  |
| `ImportStudentsDrawer.tsx`    | 186   | No description in the file; see exports.                                                                                                                                                                                              | `ImportStudentsDrawer` (55)    |
| `PersonFormDrawer.tsx`        | 624   | Note at line 30: Add or edit a Lab Manager / Instructor (FR-04; design S-03). Role is fixed after creation (Q-28).                                                                                                                    | `PersonFormDrawer` (31)        |
| `ResetPasswordButton.tsx`     | 72    | Note at line 12: Q-17 decision: give a person a new one-time temporary password (e.g. they forgot theirs).                                                                                                                            | `ResetPasswordButton` (13)     |
| `StudentFormDrawer.tsx`       | 184   | No description in the file; see exports.                                                                                                                                                                                              | `StudentFormDrawer` (19)       |
| `StudentRowActions.tsx`       | 101   | No description in the file; see exports.                                                                                                                                                                                              | `StudentRowActions` (12)       |
| `TemporaryPasswordDialog.tsx` | 106   | Note at line 9: Shows a one-time temporary password (Q-17 decision 2026-12-02). It is displayed only here, only once: the portal stores only its hash and sends no email. The person must choose their own password at first sign-in. | `TemporaryPasswordDialog` (13) |

## `src/app/(cm)/cm/problems/`

| File       | Lines | Purpose                                                                             | Exports (line)                       |
| ---------- | ----- | ----------------------------------------------------------------------------------- | ------------------------------------ |
| `page.tsx` | 268   | Page `/cm/problems`. Open and resolved equipment problems, with the resolve action. | `metadata` (31), `ProblemsPage` (46) |

## `src/app/(cm)/cm/problems/_components/`

| File                       | Lines | Purpose                                  | Exports (line)              |
| -------------------------- | ----- | ---------------------------------------- | --------------------------- |
| `ResolveProblemButton.tsx` | 157   | No description in the file; see exports. | `ResolveProblemButton` (35) |

## `src/app/(cm)/cm/requests/`

| File                 | Lines | Purpose                                                                                                                 | Exports (line)                                                                                                                                                                     |
| -------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DeclineButton.tsx`  | 106   | Note at line 14: Decline a transfer request with a required note to the Lab Manager (FR-11; INTERACTION_PATTERNS 2.15). | `DeclineButton` (15)                                                                                                                                                               |
| `movement-parts.tsx` | 164   | Note at line 21: Segmented source filter links inside a tab (route-based, like Tabs).                                   | `KindFilter` (10), `KIND_FILTERS` (12), `kindOf` (18), `KindFilterBar` (22), `MovementTypeBadge` (69), `MovementProgress` (85), `MovementResponsible` (134), `MovementRoute` (153) |
| `page.tsx`           | 652   | Page `/cm/requests`. Requests from Lab Managers, decided requests, movements in progress, requests to campuses.         | `metadata` (40), `RequestsPage` (57)                                                                                                                                               |

## `src/app/(cm)/cm/requests/[requestId]/`

| File       | Lines | Purpose                                                                                                                 | Exports (line)                            |
| ---------- | ----- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `page.tsx` | 552   | Page `/cm/requests/[requestId]`. Review one Lab Manager request: send from Central, transfer from a campus, or decline. | `metadata` (36), `RequestReviewPage` (45) |

## `src/app/(cm)/cm/requests/campus/`

| File               | Lines | Purpose                                                                       | Exports (line)                                                                                                          |
| ------------------ | ----- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `campus-parts.tsx` | 75    | Note at line 9: Steps shown on a Central Manager request to a campus (D-030). | `CAMPUS_REQUEST_STEPS` (10), `stageIndex` (13), `stageText` (20), `CampusRequestProgress` (34), `requestItemsText` (69) |
| `page.tsx`         | 6     | Page `/cm/requests/campus`. Redirect to the "Requests to campuses" tab.       | `CampusRequestsIndex` (4)                                                                                               |

## `src/app/(cm)/cm/requests/campus/[requestId]/`

| File       | Lines | Purpose                                                                                                         | Exports (line)                            |
| ---------- | ----- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `page.tsx` | 150   | Page `/cm/requests/campus/[requestId]`. Track one request to a campus: waiting, prepared, in transit, received. | `metadata` (18), `CampusRequestPage` (24) |

## `src/app/(cm)/cm/requests/campus/new/`

| File                    | Lines | Purpose                                                                                                                                                                                                                                     | Exports (line)                              |
| ----------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `CampusRequestForm.tsx` | 336   | Note at line 30: Ask a campus for items (D-030). Step 1 chooses the campus (its In lab stock loads with the page); step 2 the quantities; step 3 the reason and optional instructions; one confirmation shows what will (and won't) change. | `CampusRequestForm` (34)                    |
| `page.tsx`              | 53    | Page `/cm/requests/campus/new`. Ask a campus to send items to the Central Store.                                                                                                                                                            | `metadata` (7), `NewCampusRequestPage` (13) |

## `src/app/(cm)/cm/send/`

| File             | Lines | Purpose                                                                                                       | Exports (line)                                              |
| ---------------- | ----- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `SendWizard.tsx` | 997   | Note at line 34: Which source the server loaded `rows` for: the Central Store, or one campus (`lab:&lt;id>`). | `SourceKey` (35), `SendRequestRef` (38), `SendWizard` (107) |
| `load-stock.ts`  | 24    | Note at line 6: Upper bound on rows offered in one Send to lab list (100 per page, the contract's maximum).   | `listAllStock` (13)                                         |
| `page.tsx`       | 116   | Page `/cm/send`. Send from the Central Store to a lab, or start a campus-to-campus transfer.                  | `metadata` (11), `SendPage` (27)                            |

## `src/app/(cm)/cm/settings/checklist/`

| File                  | Lines | Purpose                                                                                                                                                                               | Exports (line)                                |
| --------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `ChecklistEditor.tsx` | 333   | Note at line 35: Edit the day-end checklist (FR-18): add, rename, reorder (drag, or Move up / Move down for keyboard users — WCAG 2.5.7) and remove. Changes apply from the next day. | `ChecklistEditor` (39)                        |
| `page.tsx`            | 162   | Page `/cm/settings/checklist`. Edit the shared day-end checklist. Changes apply from the next day.                                                                                    | `metadata` (10), `ChecklistSettingsPage` (13) |

## `src/app/(cm)/cm/stock/`

| File                   | Lines | Purpose                                                                                                                                                                                                                          | Exports (line)                    |
| ---------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `StockFilters.tsx`     | 113   | Note at line 11: Search, location and status filters for the Stock page. Values live in the URL (shareable, survive back navigation); changing one returns to page 1. Lab options come from lab records (passed in by the page). | `StockFilters` (15)               |
| `StockGroupsTable.tsx` | 285   | Note at line 40: A move always starts from one specific allocation and place (Send is owned by the movement screens).                                                                                                            | `StockGroupsTable` (143)          |
| `page.tsx`             | 153   | Page `/cm/stock`. All stock everywhere, one row per product, with where each quantity is and who is responsible.                                                                                                                 | `metadata` (18), `StockPage` (77) |

## `src/app/(cm)/cm/stock/upload/`

| File                 | Lines | Purpose                                                                                                                                                                                                 | Exports (line)                                |
| -------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `AddOneItemForm.tsx` | 471   | Note at line 29: Add one item (FR-06). Same rules as a spreadsheet row; destination is kept for "Add another".                                                                                          | `AddOneLabOption` (23), `AddOneItemForm` (30) |
| `UploadFileFlow.tsx` | 695   | Note at line 58: Upload a stock CSV file (FR-06; design S-05). Nothing appears imported unless every row is valid: when the check fails only the row errors are shown — never a preview of "good" rows. | `UploadLabOption` (38), `UploadFileFlow` (62) |
| `page.tsx`           | 61    | Page `/cm/stock/upload`. Add stock by CSV upload or one item at a time.                                                                                                                                 | `metadata` (10), `UploadStockPage` (13)       |

## `src/app/(cm)/cm/student-issues/`

| File       | Lines | Purpose                                                                                          | Exports (line)                                          |
| ---------- | ----- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| `page.tsx` | 270   | Page `/cm/student-issues`. "Private reports": confidential issues raised to the Central Manager. | `metadata` (37), `CentralManagerStudentIssuesPage` (59) |

## `src/app/(cm)/cm/student-issues/_components/`

| File                    | Lines | Purpose                                  | Exports (line)           |
| ----------------------- | ----- | ---------------------------------------- | ------------------------ |
| `VerifyIssueButton.tsx` | 171   | No description in the file; see exports. | `VerifyIssueButton` (31) |

## `src/app/(cm)/cm/students/[studentId]/`

| File       | Lines | Purpose                                                                   | Exports (line)                         |
| ---------- | ----- | ------------------------------------------------------------------------- | -------------------------------------- |
| `page.tsx` | 152   | Page `/cm/students/[studentId]`. One student's borrowing log (read-only). | `metadata` (13), `StudentLogPage` (16) |

## `src/app/(cm)/cm/transfers/`

| File       | Lines | Purpose                                                | Exports (line)          |
| ---------- | ----- | ------------------------------------------------------ | ----------------------- |
| `page.tsx` | 18    | Page `/cm/transfers`. Old link, redirects to Requests. | `TransfersRedirect` (5) |

## `src/app/(cm)/cm/transfers/new/`

| File       | Lines | Purpose                                                       | Exports (line)              |
| ---------- | ----- | ------------------------------------------------------------- | --------------------------- |
| `page.tsx` | 22    | Page `/cm/transfers/new`. Old link, redirects to Send to lab. | `StartTransferRedirect` (8) |

## `src/app/(instructor)/instructor/`

| File         | Lines | Purpose                                                                                                                                                                        | Exports (line)                             |
| ------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| `error.tsx`  | 35    | Note at line 7: Page-level load failure. Plain language with no technical details beyond a reference.                                                                          | `InstructorError` (8)                      |
| `layout.tsx` | 50    | Note at line 10: Instructor shell. Every /instructor page is guarded here and every service call re-checks role and assigned campuses from the authenticated database session. | `dynamic` (8), `InstructorLayout` (14)     |
| `page.tsx`   | 146   | Page `/instructor`. Home: request board with the pending approval queue for assigned campuses.                                                                                 | `metadata` (13), `InstructorHomePage` (25) |

## `src/app/(instructor)/instructor/_components/`

| File                  | Lines | Purpose                                                                                        | Exports (line)          |
| --------------------- | ----- | ---------------------------------------------------------------------------------------------- | ----------------------- |
| `CampusFilter.tsx`    | 63    | Note at line 14: Accessible assigned-campus selector synced to `?labId=` in the URL.           | `CampusFilter` (15)     |
| `InstructorBoard.tsx` | 417   | Note at line 88: Approve or reject the ticked parts of one request, without leaving the board. | `InstructorBoard` (324) |

## `src/app/(instructor)/instructor/issues/`

| File       | Lines | Purpose                                                                   | Exports (line)                        |
| ---------- | ----- | ------------------------------------------------------------------------- | ------------------------------------- |
| `page.tsx` | 18    | Page `/instructor/issues`. Report a private issue to the Central Manager. | `metadata` (5), `StaffIssuesPage` (8) |

## `src/app/(instructor)/instructor/items/[itemId]/`

| File       | Lines | Purpose                                                                                         | Exports (line)                                   |
| ---------- | ----- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `page.tsx` | 272   | Page `/instructor/items/[itemId]`. One item across assigned campuses, with history (read-only). | `metadata` (17), `InstructorItemDetailPage` (37) |

## `src/app/(instructor)/instructor/requests/`

| File       | Lines | Purpose                                                   | Exports (line)                                 |
| ---------- | ----- | --------------------------------------------------------- | ---------------------------------------------- |
| `page.tsx` | 113   | Page `/instructor/requests`. Student requests to approve. | `metadata` (10), `InstructorRequestsPage` (14) |

## `src/app/(instructor)/instructor/requests/[requestId]/`

| File       | Lines | Purpose                                                                         | Exports (line)                                      |
| ---------- | ----- | ------------------------------------------------------------------------------- | --------------------------------------------------- |
| `page.tsx` | 411   | Page `/instructor/requests/[requestId]`. Review one student request and decide. | `metadata` (30), `InstructorRequestDetailPage` (32) |

## `src/app/(instructor)/instructor/requests/_components/`

| File                           | Lines | Purpose                                                                                                                                                                                                                    | Exports (line)                                              |
| ------------------------------ | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `InstructorRequestsClient.tsx` | 367   | No description in the file; see exports.                                                                                                                                                                                   | `InstructorRequestsClient` (39)                             |
| `RequestDecisionActions.tsx`   | 258   | Note at line 33: Reusable Approve + Reject controls for Instructor request review (quick-review drawer and detail page). Never mutates UI optimistically: waits for server confirmation, then refreshes and shows a toast. | `RequestDecisionTarget` (21), `RequestDecisionActions` (37) |

## `src/app/(instructor)/instructor/stock/`

| File       | Lines | Purpose                                                                                | Exports (line)                              |
| ---------- | ----- | -------------------------------------------------------------------------------------- | ------------------------------------------- |
| `page.tsx` | 92    | Page `/instructor/stock`. Equipment availability across assigned campuses (read-only). | `metadata` (13), `InstructorStockPage` (24) |

## `src/app/(instructor)/instructor/stock/_components/`

| File                         | Lines | Purpose                                                                                                                                                                                         | Exports (line)                |
| ---------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `InstructorStockFilters.tsx` | 113   | Note at line 15: URL-backed Assigned Campus and Inventory Status filters for Instructor Stock. Changing any filter updates the URL query string and resets pagination to page 1.                | `InstructorStockFilters` (19) |
| `InstructorStockTable.tsx`   | 353   | Note at line 140: Read-only grouped stock table across the Instructor's assigned campuses. Product rows show availability and assigned-campus totals; expanding reveals individual allocations. | `InstructorStockTable` (144)  |

## `src/app/(instructor)/instructor/students/`

| File       | Lines | Purpose                                            | Exports (line)                                 |
| ---------- | ----- | -------------------------------------------------- | ---------------------------------------------- |
| `page.tsx` | 151   | Page `/instructor/students`. Student records list. | `metadata` (15), `InstructorStudentsPage` (17) |

## `src/app/(instructor)/instructor/students/[studentId]/`

| File       | Lines | Purpose                                                        | Exports (line)                                       |
| ---------- | ----- | -------------------------------------------------------------- | ---------------------------------------------------- |
| `page.tsx` | 445   | Page `/instructor/students/[studentId]`. One student's record. | `metadata` (21), `InstructorStudentDetailPage` (210) |

## `src/app/(instructor)/instructor/students/_components/`

| File                           | Lines | Purpose                                                                               | Exports (line)                  |
| ------------------------------ | ----- | ------------------------------------------------------------------------------------- | ------------------------------- |
| `InstructorStudentsFilter.tsx` | 55    | Note at line 13: Accessible assigned-campus filter that updates `?labId=` in the URL. | `InstructorStudentsFilter` (14) |

## `src/app/(lm)/lm/`

| File            | Lines | Purpose                                                                                                                                                                                                                                                                              | Exports (line)                             |
| --------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| `error.tsx`     | 31    | Note at line 7: Page-level load failure (COMPONENT_SPECIFICATIONS §21). No technical details beyond a reference.                                                                                                                                                                     | `LabManagerError` (8)                      |
| `layout.tsx`    | 51    | Note at line 10: Lab Manager shell (D-030). Every /lm page is guarded here and every service call re-checks role and lab from the session. There is no global item search: the existing search is not lab-scoped, so it is left out rather than risk showing another campus's items. | `dynamic` (8), `LabManagerLayout` (15)     |
| `loading.tsx`   | 23    | Skeleton while a Lab Manager page loads. No spinner, no shimmer.                                                                                                                                                                                                                     | `Loading` (2)                              |
| `not-found.tsx` | 15    | No description in the file; see exports.                                                                                                                                                                                                                                             | `NotFound` (5)                             |
| `page.tsx`      | 63    | Page `/lm`. Home: today's tasks for this lab, each linking to where the work is done.                                                                                                                                                                                                | `metadata` (18), `LabManagerHomePage` (24) |

## `src/app/(lm)/lm/_home/`

| File            | Lines | Purpose                                                                                     | Exports (line)                                                                                                                |
| --------------- | ----- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `HomeCards.tsx` | 259   | Note at line 19: Headings wrap instead of cutting: the title is what tells the cards apart. | `HandoverCard` (106), `IncomingCard` (134), `RequestsCard` (158), `ToShipCard` (182), `ReturnsCard` (206), `DayEndCard` (225) |

## `src/app/(lm)/lm/audits/`

| File       | Lines | Purpose                                                  | Exports (line)                       |
| ---------- | ----- | -------------------------------------------------------- | ------------------------------------ |
| `page.tsx` | 150   | Page `/lm/audits`. Audits of this lab, unfinished first. | `metadata` (15), `LmAuditsPage` (18) |

## `src/app/(lm)/lm/audits/[id]/`

| File              | Lines | Purpose                                                                                             | Exports (line)                      |
| ----------------- | ----- | --------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `AuditRunner.tsx` | 350   | Note at line 48: Step 1: mark every item. Step 2: review and submit (one confirmation, then final). | `AuditRunner` (49)                  |
| `page.tsx`        | 147   | Page `/lm/audits/[id]`. Mark items present or missing. Final once submitted.                        | `metadata` (16), `LmAuditPage` (24) |

## `src/app/(lm)/lm/audits/new/`

| File               | Lines | Purpose                                                                                                           | Exports (line)                     |
| ------------------ | ----- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `NewAuditForm.tsx` | 51    | Note at line 12: One job: pick the audit date, then start. A future date is refused here and again on the server. | `NewAuditForm` (13)                |
| `page.tsx`         | 20    | Page `/lm/audits/new`. Start an audit.                                                                            | `metadata` (6), `NewAuditPage` (8) |

## `src/app/(lm)/lm/closing/`

| File               | Lines | Purpose                                                                                                                | Exports (line)                        |
| ------------------ | ----- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `HandbackForm.tsx` | 138   | Note at line 17: Choose stock and quantities, confirm once. There is no cancel after sending (not defined by the PRD). | `HandbackForm` (18)                   |
| `page.tsx`         | 164   | Page `/lm/closing`. Only for a Closing lab: what must happen before it can be deactivated.                             | `metadata` (21), `LmClosingPage` (31) |

## `src/app/(lm)/lm/day-end/`

| File             | Lines | Purpose                                                                                                                                                                             | Exports (line)                      |
| ---------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `DayEndForm.tsx` | 112   | Note at line 16: Ticks stay on this page until the day is closed (no draft is stored), so reloading clears them. A closed day shows its saved list with what was ticked, read-only. | `DayEndForm` (20)                   |
| `page.tsx`       | 33    | Page `/lm/day-end`. Complete today's day-end checklist.                                                                                                                             | `metadata` (8), `LmDayEndPage` (11) |

## `src/app/(lm)/lm/handover/`

| File       | Lines | Purpose                                                                                                | Exports (line)                            |
| ---------- | ----- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| `page.tsx` | 141   | Page `/lm/handover`. Approved requests ready to hand over, and ones waiting for the student to accept. | `metadata` (13), `HandoverQueuePage` (20) |

## `src/app/(lm)/lm/handover/[requestId]/`

| File                       | Lines | Purpose                                                                                                                                                                                                        | Exports (line)                       |
| -------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `CancelHandOverButton.tsx` | 103   | No description in the file; see exports.                                                                                                                                                                       | `CancelHandOverButton` (14)          |
| `HandOverPanel.tsx`        | 115   | Note at line 18: One main job: four photos, then "Hand over" (disabled until all four are added), then one confirmation that shows what will change. The task leaves the queue only after the server confirms. | `HandOverPanel` (22)                 |
| `page.tsx`                 | 99    | Page `/lm/handover/[requestId]`. Hand over: check the request and take four photos.                                                                                                                            | `metadata` (17), `HandOverPage` (20) |

## `src/app/(lm)/lm/handover/_parts/`

| File                   | Lines | Purpose                                                                                                | Exports (line)                                               |
| ---------------------- | ----- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| `HandoverPhotoSet.tsx` | 60    | Note at line 9: The four original hand-over photos (read-only). Older records may have one photo only. | `HandoverPhotoSet` (10)                                      |
| `RequestFacts.tsx`     | 83    | Note at line 8: "Rahul (HYD2401)".                                                                     | `studentLabel` (9), `UnitStatuses` (13), `RequestFacts` (26) |

## `src/app/(lm)/lm/incoming/`

| File       | Lines | Purpose                                                  | Exports (line)                         |
| ---------- | ----- | -------------------------------------------------------- | -------------------------------------- |
| `page.tsx` | 103   | Page `/lm/incoming`. Shipments on their way to this lab. | `metadata` (16), `LmIncomingPage` (22) |

## `src/app/(lm)/lm/incoming/[shipmentId]/`

| File                  | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                        | Exports (line)                                 |
| --------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| `LmReceiptEditor.tsx` | 343   | Note at line 30: Lab Manager receipt (FR-09, FR-11; shared receipt service). For each item line received now: how many arrived (accepted, → In lab, you become responsible); the rest are flagged (reason and note required, photo optional; the sender stays responsible). Accepted + flagged always equals what was sent on that line. Lines left for later stay In transit. | `LmReceiptEditor` (36)                         |
| `page.tsx`            | 80    | Page `/lm/incoming/[shipmentId]`. Check and accept a shipment, flagging anything missing or damaged.                                                                                                                                                                                                                                                                           | `metadata` (13), `LmIncomingShipmentPage` (19) |

## `src/app/(lm)/lm/issues/`

| File       | Lines | Purpose                                                           | Exports (line)                        |
| ---------- | ----- | ----------------------------------------------------------------- | ------------------------------------- |
| `page.tsx` | 18    | Page `/lm/issues`. Report a private issue to the Central Manager. | `metadata` (5), `StaffIssuesPage` (8) |

## `src/app/(lm)/lm/items/[itemId]/`

| File       | Lines | Purpose                                                                      | Exports (line)                             |
| ---------- | ----- | ---------------------------------------------------------------------------- | ------------------------------------------ |
| `page.tsx` | 179   | Page `/lm/items/[itemId]`. One item at this lab only, with its history here. | `metadata` (18), `LabManagerItemPage` (37) |

## `src/app/(lm)/lm/requests/`

| File       | Lines | Purpose                                                                              | Exports (line)                         |
| ---------- | ----- | ------------------------------------------------------------------------------------ | -------------------------------------- |
| `page.tsx` | 277   | Page `/lm/requests`. Requests from the Central Manager, and this lab's own requests. | `metadata` (22), `LmRequestsPage` (44) |

## `src/app/(lm)/lm/requests/central/[requestId]/`

| File              | Lines | Purpose                                                                                                            | Exports (line)                               |
| ----------------- | ----- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| `PrepareForm.tsx` | 241   | Note at line 20: Splits a quantity over the In lab stock lines of one item, in order (never more than each holds). | `PrepareForm` (37)                           |
| `page.tsx`        | 130   | Page `/lm/requests/central/[requestId]`. Prepare items the Central Manager asked for; sending fewer needs a note.  | `metadata` (17), `LmCentralRequestPage` (23) |

## `src/app/(lm)/lm/requests/new/`

| File                 | Lines | Purpose                                                                                                                    | Exports (line)                          |
| -------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `NewRequestForm.tsx` | 252   | Note at line 30: FR-10 request form: items from the catalogue (searchable) or described in words, quantities and a reason. | `NewRequestForm` (31)                   |
| `page.tsx`           | 38    | Page `/lm/requests/new`. Ask the Central Manager for items.                                                                | `metadata` (8), `LmNewRequestPage` (14) |

## `src/app/(lm)/lm/returns/`

| File       | Lines | Purpose                                                              | Exports (line)                      |
| ---------- | ----- | -------------------------------------------------------------------- | ----------------------------------- |
| `page.tsx` | 89    | Page `/lm/returns`. Items students have returned that need checking. | `metadata` (14), `ReturnsPage` (17) |

## `src/app/(lm)/lm/returns/[requestId]/`

| File              | Lines | Purpose                                                                                                                                                                                                                                                  | Exports (line)                          |
| ----------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `ReturnPanel.tsx` | 240   | Note at line 28: FR-15 return check. Main job: four photos (+ optional condition note) → "Accept return" (Returned → In lab, the Lab Manager becomes responsible). Secondary: report the return as missing or damaged (note + photo; shown in Problems). | `ReturnPanel` (32)                      |
| `page.tsx`        | 93    | Page `/lm/returns/[requestId]`. Compare with the hand-over photos, take four photos, then accept or report a problem.                                                                                                                                    | `metadata` (16), `ReturnCheckPage` (19) |

## `src/app/(lm)/lm/stock/`

| File                | Lines | Purpose                                                                                                                                                                                                                                                                                 | Exports (line)                              |
| ------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `LabStockTable.tsx` | 213   | Note at line 83: Stock at this lab grouped by product. The product row shows totals only; each allocation (one quantity, one status, one responsible person) is in the expandable breakdown. Read-only: stock changes only through the hand-over, return, receiving and shipping pages. | `LabStockTable` (88)                        |
| `StatusFilter.tsx`  | 32    | Note at line 7: Status filter for the Lab Manager Stock page. The value lives in the URL; changing it returns to page 1.                                                                                                                                                                | `StatusFilter` (8)                          |
| `page.tsx`          | 77    | Page `/lm/stock`. Everything at this lab, grouped by product (read-only).                                                                                                                                                                                                               | `metadata` (15), `LabManagerStockPage` (21) |

## `src/app/(lm)/lm/to-ship/`

| File       | Lines | Purpose                                               | Exports (line)                       |
| ---------- | ----- | ----------------------------------------------------- | ------------------------------------ |
| `page.tsx` | 95    | Page `/lm/to-ship`. Items reserved to leave this lab. | `metadata` (16), `LmToShipPage` (22) |

## `src/app/(lm)/lm/to-ship/[shipmentId]/`

| File            | Lines | Purpose                                                                                                               | Exports (line)                     |
| --------------- | ----- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `ShipPanel.tsx` | 96    | Note at line 15: One "Mark as shipped" with a confirmation that shows the change (T-13 transfer, T-15 Central Store). | `ShipPanel` (16)                   |
| `page.tsx`      | 98    | Page `/lm/to-ship/[shipmentId]`. Mark one reserved shipment as shipped.                                               | `metadata` (14), `LmShipPage` (20) |

## `src/app/(public)/forgot-password/`

| File                     | Lines | Purpose                                                                       | Exports (line)                                           |
| ------------------------ | ----- | ----------------------------------------------------------------------------- | -------------------------------------------------------- |
| `ForgotPasswordForm.tsx` | 321   | No description in the file; see exports.                                      | `ForgotPasswordForm` (21)                                |
| `page.tsx`               | 70    | Page `/forgot-password`. 6-digit code recovery. **Deferred**, see section 12. | `metadata` (8), `dynamic` (9), `ForgotPasswordPage` (11) |

## `src/app/(public)/sign-in/`

| File                     | Lines | Purpose                                                                                                                                                                                                                                                                                                    | Exports (line)                                     |
| ------------------------ | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `ChangePasswordForm.tsx` | 267   | Note at line 15: Password & recovery setup screen shown: - On first sign-in with an initial/default password (asks current + new password + recovery email/phone), OR - Right after OTP sign-in (`viaOtp`: no current password needed; user can set a new password or skip directly into their workspace). | `ChangePasswordForm` (20)                          |
| `SignInForm.tsx`         | 92    | No description in the file; see exports.                                                                                                                                                                                                                                                                   | `SignInForm` (14)                                  |
| `page.tsx`               | 130   | Page `/sign-in`. NIAT ID + password sign-in for all four roles. Also shows the password prompt after a recovery sign-in.                                                                                                                                                                                   | `metadata` (11), `dynamic` (12), `SignInPage` (14) |

## `src/app/(student)/student/`

| File         | Lines | Purpose                                                                                                                                               | Exports (line)                         |
| ------------ | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `error.tsx`  | 31    | Note at line 7: Page-level load failure. Plain language with no technical details beyond a reference.                                                 | `StudentError` (8)                     |
| `layout.tsx` | 50    | Note at line 10: Student Portal shell. Every /student page is guarded here and scoped strictly to the signed-in student's own records and campus lab. | `dynamic` (8), `StudentLayout` (14)    |
| `page.tsx`   | 48    | Page `/student`. Home: request board, requests needing the student first.                                                                             | `metadata` (7), `StudentHomePage` (13) |

## `src/app/(student)/student/_components/`

| File               | Lines | Purpose                                                                                                  | Exports (line)      |
| ------------------ | ----- | -------------------------------------------------------------------------------------------------------- | ------------------- |
| `StudentBoard.tsx` | 341   | Note at line 83: Student Home: raise a request on the left, follow each one as a flowchart on the right. | `StudentBoard` (84) |

## `src/app/(student)/student/issues/`

| File       | Lines | Purpose                                                                | Exports (line)                          |
| ---------- | ----- | ---------------------------------------------------------------------- | --------------------------------------- |
| `page.tsx` | 21    | Page `/student/issues`. Report a private issue to the Central Manager. | `metadata` (6), `StudentIssuesPage` (9) |

## `src/app/(student)/student/my-items/`

| File       | Lines | Purpose                                                               | Exports (line)                           |
| ---------- | ----- | --------------------------------------------------------------------- | ---------------------------------------- |
| `page.tsx` | 20    | Page `/student/my-items`. The student's requested and borrowed items. | `metadata` (6), `StudentMyItemsPage` (8) |

## `src/app/(student)/student/my-items/[requestId]/`

| File       | Lines | Purpose                                                              | Exports (line)                                   |
| ---------- | ----- | -------------------------------------------------------------------- | ------------------------------------------------ |
| `page.tsx` | 225   | Page `/student/my-items/[requestId]`. One request or loan in detail. | `metadata` (19), `StudentRequestDetailPage` (41) |

## `src/app/(student)/student/my-items/_components/`

| File                       | Lines | Purpose                                                                                                                                                                                                                                     | Exports (line)                                                |
| -------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `HandoverPhotoGallery.tsx` | 192   | Note at line 23: Read-only gallery of the Lab Manager's 4-sided handover photos (Front, Back, Left, Right), legacy single handover photo, and optional return inspection photo. Strictly read-only: no upload, replace, or delete controls. | `HandoverPhotoGalleryProps` (11), `HandoverPhotoGallery` (28) |
| `MyItemsClient.tsx`        | 905   | Note at line 48: Reusable contextual action buttons + confirmation dialogs for Accepting a handover or Starting a return. Used on both the My Items list and the request detail page.                                                       | `StudentItemActionButtons` (52), `MyItemsClient` (510)        |

## `src/app/(student)/student/profile/`

| File       | Lines | Purpose                                                           | Exports (line)                            |
| ---------- | ----- | ----------------------------------------------------------------- | ----------------------------------------- |
| `page.tsx` | 196   | Page `/student/profile`. Read-only profile, styled as a lab pass. | `metadata` (7), `StudentProfilePage` (10) |

## `src/app/(student)/student/request/`

| File       | Lines | Purpose                                                                                                     | Exports (line)                             |
| ---------- | ----- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `page.tsx` | 107   | Page `/student/request`. Pick parts and raise a request, or view past requests. Needs a saved phone number. | `metadata` (13), `StudentRequestPage` (19) |

## `src/app/(student)/student/request/_components/`

| File                      | Lines | Purpose                                                                                              | Exports (line)                       |
| ------------------------- | ----- | ---------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `PartPicker.tsx`          | 521   | Note at line 80: Pick parts from the photo grid, then send them together from the bar at the bottom. | `PickerItem` (19), `PartPicker` (81) |
| `StudentRequestsList.tsx` | 203   | No description in the file; see exports.                                                             | `StudentRequestsList` (36)           |

## `src/app/(student)/student/stock/`

| File       | Lines | Purpose                                                                           | Exports (line)                           |
| ---------- | ----- | --------------------------------------------------------------------------------- | ---------------------------------------- |
| `page.tsx` | 209   | Page `/student/stock`. Catalogue of equipment currently in the student's own lab. | `metadata` (17), `StudentStockPage` (90) |

## `src/app/api/v1/audits/`

| File       | Lines | Purpose                         | Exports (line)           |
| ---------- | ----- | ------------------------------- | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/audits` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/audits/[id]/`

| File       | Lines | Purpose                              | Exports (line)           |
| ---------- | ----- | ------------------------------------ | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/audits/[id]` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/auth/change-password/`

| File       | Lines | Purpose                                        | Exports (line)            |
| ---------- | ----- | ---------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/auth/change-password` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/auth/recovery/contact/`

| File       | Lines | Purpose                                          | Exports (line)             |
| ---------- | ----- | ------------------------------------------------ | -------------------------- |
| `route.ts` | 6     | API route: PATCH `/api/v1/auth/recovery/contact` | `runtime` (4), `PATCH` (6) |

## `src/app/api/v1/auth/recovery/lookup/`

| File       | Lines | Purpose                                        | Exports (line)            |
| ---------- | ----- | ---------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/auth/recovery/lookup` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/auth/recovery/request-otp/`

| File       | Lines | Purpose                                             | Exports (line)            |
| ---------- | ----- | --------------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/auth/recovery/request-otp` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/auth/recovery/verify-otp/`

| File       | Lines | Purpose                                            | Exports (line)            |
| ---------- | ----- | -------------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/auth/recovery/verify-otp` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/auth/session/`

| File       | Lines | Purpose                               | Exports (line)           |
| ---------- | ----- | ------------------------------------- | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/auth/session` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/auth/sign-in/`

| File       | Lines | Purpose                                | Exports (line)            |
| ---------- | ----- | -------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/auth/sign-in` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/auth/sign-out/`

| File       | Lines | Purpose                                 | Exports (line)            |
| ---------- | ----- | --------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/auth/sign-out` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/auth/skip-password-change/`

| File       | Lines | Purpose                                             | Exports (line)            |
| ---------- | ----- | --------------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/auth/skip-password-change` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/central-requests/`

| File       | Lines | Purpose                                         | Exports (line)                       |
| ---------- | ----- | ----------------------------------------------- | ------------------------------------ |
| `route.ts` | 7     | API route: GET, POST `/api/v1/central-requests` | `runtime` (4), `GET` (6), `POST` (7) |

## `src/app/api/v1/central-requests/[id]/`

| File       | Lines | Purpose                                        | Exports (line)           |
| ---------- | ----- | ---------------------------------------------- | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/central-requests/[id]` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/central-requests/[id]/prepare/`

| File       | Lines | Purpose                                                 | Exports (line)            |
| ---------- | ----- | ------------------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/central-requests/[id]/prepare` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/checklist/`

| File       | Lines | Purpose                                 | Exports (line)                      |
| ---------- | ----- | --------------------------------------- | ----------------------------------- |
| `route.ts` | 7     | API route: GET, PUT `/api/v1/checklist` | `runtime` (4), `GET` (6), `PUT` (7) |

## `src/app/api/v1/day-end/`

| File       | Lines | Purpose                          | Exports (line)           |
| ---------- | ----- | -------------------------------- | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/day-end` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/home/`

| File       | Lines | Purpose                       | Exports (line)           |
| ---------- | ----- | ----------------------------- | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/home` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/items/`

| File       | Lines | Purpose                         | Exports (line)            |
| ---------- | ----- | ------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/items` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/items/[id]/`

| File       | Lines | Purpose                                    | Exports (line)                        |
| ---------- | ----- | ------------------------------------------ | ------------------------------------- |
| `route.ts` | 7     | API route: GET, PATCH `/api/v1/items/[id]` | `runtime` (4), `GET` (6), `PATCH` (7) |

## `src/app/api/v1/items/[id]/history/`

| File       | Lines | Purpose                                     | Exports (line)           |
| ---------- | ----- | ------------------------------------------- | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/items/[id]/history` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/labs/`

| File       | Lines | Purpose                             | Exports (line)                       |
| ---------- | ----- | ----------------------------------- | ------------------------------------ |
| `route.ts` | 7     | API route: GET, POST `/api/v1/labs` | `runtime` (4), `GET` (6), `POST` (7) |

## `src/app/api/v1/labs/[id]/`

| File       | Lines | Purpose                                   | Exports (line)                        |
| ---------- | ----- | ----------------------------------------- | ------------------------------------- |
| `route.ts` | 7     | API route: GET, PATCH `/api/v1/labs/[id]` | `runtime` (4), `GET` (6), `PATCH` (7) |

## `src/app/api/v1/labs/[id]/closing/`

| File       | Lines | Purpose                                    | Exports (line)           |
| ---------- | ----- | ------------------------------------------ | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/labs/[id]/closing` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/labs/[id]/deactivate/`

| File       | Lines | Purpose                                        | Exports (line)            |
| ---------- | ----- | ---------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/labs/[id]/deactivate` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/labs/[id]/reactivate/`

| File       | Lines | Purpose                                        | Exports (line)            |
| ---------- | ----- | ---------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/labs/[id]/reactivate` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/labs/[id]/staff/`

| File       | Lines | Purpose                                  | Exports (line)           |
| ---------- | ----- | ---------------------------------------- | ------------------------ |
| `route.ts` | 6     | API route: PUT `/api/v1/labs/[id]/staff` | `runtime` (4), `PUT` (6) |

## `src/app/api/v1/labs/options/`

| File       | Lines | Purpose                               | Exports (line)           |
| ---------- | ----- | ------------------------------------- | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/labs/options` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/lm/audits/`

| File       | Lines | Purpose                                  | Exports (line)                       |
| ---------- | ----- | ---------------------------------------- | ------------------------------------ |
| `route.ts` | 7     | API route: GET, POST `/api/v1/lm/audits` | `runtime` (4), `GET` (6), `POST` (7) |

## `src/app/api/v1/lm/audits/[id]/`

| File       | Lines | Purpose                                 | Exports (line)           |
| ---------- | ----- | --------------------------------------- | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/lm/audits/[id]` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/lm/audits/[id]/marks/`

| File       | Lines | Purpose                                       | Exports (line)           |
| ---------- | ----- | --------------------------------------------- | ------------------------ |
| `route.ts` | 6     | API route: PUT `/api/v1/lm/audits/[id]/marks` | `runtime` (4), `PUT` (6) |

## `src/app/api/v1/lm/audits/[id]/submit/`

| File       | Lines | Purpose                                         | Exports (line)            |
| ---------- | ----- | ----------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/lm/audits/[id]/submit` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/lm/closing/`

| File       | Lines | Purpose                             | Exports (line)           |
| ---------- | ----- | ----------------------------------- | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/lm/closing` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/lm/closing/handbacks/`

| File       | Lines | Purpose                                        | Exports (line)            |
| ---------- | ----- | ---------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/lm/closing/handbacks` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/lm/day-end/`

| File       | Lines | Purpose                             | Exports (line)           |
| ---------- | ----- | ----------------------------------- | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/lm/day-end` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/lm/day-end/close/`

| File       | Lines | Purpose                                    | Exports (line)            |
| ---------- | ----- | ------------------------------------------ | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/lm/day-end/close` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/lm/transfer-requests/`

| File       | Lines | Purpose                                        | Exports (line)            |
| ---------- | ----- | ---------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/lm/transfer-requests` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/photos/`

| File       | Lines | Purpose                          | Exports (line)            |
| ---------- | ----- | -------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/photos` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/photos/[id]/`

| File       | Lines | Purpose                              | Exports (line)           |
| ---------- | ----- | ------------------------------------ | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/photos/[id]` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/problems/`

| File       | Lines | Purpose                           | Exports (line)           |
| ---------- | ----- | --------------------------------- | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/problems` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/problems/[id]/resolve/`

| File       | Lines | Purpose                                         | Exports (line)            |
| ---------- | ----- | ----------------------------------------------- | ------------------------- |
| `route.ts` | 8     | API route: POST `/api/v1/problems/[id]/resolve` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/returns/[id]/accept/`

| File       | Lines | Purpose                                       | Exports (line)            |
| ---------- | ----- | --------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/returns/[id]/accept` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/returns/[id]/problem/`

| File       | Lines | Purpose                                        | Exports (line)            |
| ---------- | ----- | ---------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/returns/[id]/problem` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/shipments/`

| File       | Lines | Purpose                                  | Exports (line)                       |
| ---------- | ----- | ---------------------------------------- | ------------------------------------ |
| `route.ts` | 7     | API route: GET, POST `/api/v1/shipments` | `runtime` (4), `GET` (6), `POST` (7) |

## `src/app/api/v1/shipments/[id]/`

| File       | Lines | Purpose                                 | Exports (line)           |
| ---------- | ----- | --------------------------------------- | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/shipments/[id]` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/shipments/[id]/receive/`

| File       | Lines | Purpose                                          | Exports (line)            |
| ---------- | ----- | ------------------------------------------------ | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/shipments/[id]/receive` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/shipments/[id]/ship-to-central/`

| File       | Lines | Purpose                                                  | Exports (line)            |
| ---------- | ----- | -------------------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/shipments/[id]/ship-to-central` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/staff/`

| File       | Lines | Purpose                              | Exports (line)                       |
| ---------- | ----- | ------------------------------------ | ------------------------------------ |
| `route.ts` | 7     | API route: GET, POST `/api/v1/staff` | `runtime` (4), `GET` (6), `POST` (7) |

## `src/app/api/v1/staff/[id]/`

| File       | Lines | Purpose                                    | Exports (line)                        |
| ---------- | ----- | ------------------------------------------ | ------------------------------------- |
| `route.ts` | 7     | API route: GET, PATCH `/api/v1/staff/[id]` | `runtime` (4), `GET` (6), `PATCH` (7) |

## `src/app/api/v1/staff/[id]/deactivate/`

| File       | Lines | Purpose                                         | Exports (line)            |
| ---------- | ----- | ----------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/staff/[id]/deactivate` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/staff/[id]/reassign/`

| File       | Lines | Purpose                                       | Exports (line)            |
| ---------- | ----- | --------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/staff/[id]/reassign` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/staff/[id]/reset-password/`

| File       | Lines | Purpose                                             | Exports (line)            |
| ---------- | ----- | --------------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/staff/[id]/reset-password` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/stock/`

| File       | Lines | Purpose                        | Exports (line)           |
| ---------- | ----- | ------------------------------ | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/stock` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/stock/imports/`

| File       | Lines | Purpose                                 | Exports (line)            |
| ---------- | ----- | --------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/stock/imports` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/stock/imports/preview/`

| File       | Lines | Purpose                                         | Exports (line)            |
| ---------- | ----- | ----------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/stock/imports/preview` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/stock/overview/`

| File       | Lines | Purpose                                 | Exports (line)           |
| ---------- | ----- | --------------------------------------- | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/stock/overview` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/student-issues/`

| File       | Lines | Purpose                                       | Exports (line)                        |
| ---------- | ----- | --------------------------------------------- | ------------------------------------- |
| `route.ts` | 28    | API route: GET, POST `/api/v1/student-issues` | `runtime` (4), `GET` (6), `POST` (20) |

## `src/app/api/v1/student-issues/[id]/verify/`

| File       | Lines | Purpose                                              | Exports (line)            |
| ---------- | ----- | ---------------------------------------------------- | ------------------------- |
| `route.ts` | 13    | API route: POST `/api/v1/student-issues/[id]/verify` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/student-requests/`

| File       | Lines | Purpose                                         | Exports (line)                       |
| ---------- | ----- | ----------------------------------------------- | ------------------------------------ |
| `route.ts` | 8     | API route: GET, POST `/api/v1/student-requests` | `runtime` (5), `GET` (7), `POST` (8) |

## `src/app/api/v1/student-requests/[id]/`

| File       | Lines | Purpose                                        | Exports (line)           |
| ---------- | ----- | ---------------------------------------------- | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/student-requests/[id]` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/student-requests/[id]/accept/`

| File       | Lines | Purpose                                                | Exports (line)            |
| ---------- | ----- | ------------------------------------------------------ | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/student-requests/[id]/accept` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/student-requests/[id]/approve/`

| File       | Lines | Purpose                                                 | Exports (line)            |
| ---------- | ----- | ------------------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/student-requests/[id]/approve` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/student-requests/[id]/cancel/`

| File       | Lines | Purpose                                                | Exports (line)            |
| ---------- | ----- | ------------------------------------------------------ | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/student-requests/[id]/cancel` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/student-requests/[id]/cancel-handover/`

| File       | Lines | Purpose                                                         | Exports (line)            |
| ---------- | ----- | --------------------------------------------------------------- | ------------------------- |
| `route.ts` | 5     | API route: POST `/api/v1/student-requests/[id]/cancel-handover` | `runtime` (3), `POST` (5) |

## `src/app/api/v1/student-requests/[id]/handover/`

| File       | Lines | Purpose                                                  | Exports (line)            |
| ---------- | ----- | -------------------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/student-requests/[id]/handover` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/student-requests/[id]/reject/`

| File       | Lines | Purpose                                                | Exports (line)            |
| ---------- | ----- | ------------------------------------------------------ | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/student-requests/[id]/reject` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/student-requests/[id]/return/`

| File       | Lines | Purpose                                                | Exports (line)            |
| ---------- | ----- | ------------------------------------------------------ | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/student-requests/[id]/return` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/students/`

| File       | Lines | Purpose                                 | Exports (line)                       |
| ---------- | ----- | --------------------------------------- | ------------------------------------ |
| `route.ts` | 6     | API route: GET, POST `/api/v1/students` | `runtime` (3), `GET` (5), `POST` (6) |

## `src/app/api/v1/students/[id]/deactivate/`

| File       | Lines | Purpose                                            | Exports (line)            |
| ---------- | ----- | -------------------------------------------------- | ------------------------- |
| `route.ts` | 5     | API route: POST `/api/v1/students/[id]/deactivate` | `runtime` (3), `POST` (5) |

## `src/app/api/v1/students/[id]/log/`

| File       | Lines | Purpose                                    | Exports (line)           |
| ---------- | ----- | ------------------------------------------ | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/students/[id]/log` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/students/[id]/reset-password/`

| File       | Lines | Purpose                                                | Exports (line)            |
| ---------- | ----- | ------------------------------------------------------ | ------------------------- |
| `route.ts` | 5     | API route: POST `/api/v1/students/[id]/reset-password` | `runtime` (3), `POST` (5) |

## `src/app/api/v1/students/import/`

| File       | Lines | Purpose                                   | Exports (line)            |
| ---------- | ----- | ----------------------------------------- | ------------------------- |
| `route.ts` | 5     | API route: POST `/api/v1/students/import` | `runtime` (3), `POST` (5) |

## `src/app/api/v1/transfer-requests/`

| File       | Lines | Purpose                                    | Exports (line)           |
| ---------- | ----- | ------------------------------------------ | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/transfer-requests` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/transfer-requests/[id]/`

| File       | Lines | Purpose                                         | Exports (line)           |
| ---------- | ----- | ----------------------------------------------- | ------------------------ |
| `route.ts` | 6     | API route: GET `/api/v1/transfer-requests/[id]` | `runtime` (4), `GET` (6) |

## `src/app/api/v1/transfer-requests/[id]/decline/`

| File       | Lines | Purpose                                                  | Exports (line)            |
| ---------- | ----- | -------------------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/transfer-requests/[id]/decline` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/transfers/`

| File       | Lines | Purpose                             | Exports (line)            |
| ---------- | ----- | ----------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/transfers` | `runtime` (4), `POST` (6) |

## `src/app/api/v1/transfers/[id]/ship/`

| File       | Lines | Purpose                                       | Exports (line)            |
| ---------- | ----- | --------------------------------------------- | ------------------------- |
| `route.ts` | 6     | API route: POST `/api/v1/transfers/[id]/ship` | `runtime` (4), `POST` (6) |

## `src/client/`

| File               | Lines | Purpose                                                                                                                                                                                                                                                                   | Exports (line)                                                                                                                                                                                                                                            |
| ------------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format.ts`        | 72    | Display formatting (DESIGN_SYSTEM §6). Isomorphic: safe in server and client components.                                                                                                                                                                                  | `formatMoney` (26), `formatCount` (30), `units` (34), `plural` (38), `formatDate` (43), `formatTime` (48), `formatDateTime` (52), `istDay` (57), `addDays` (61), `parseRupees` (68)                                                                       |
| `presenters.ts`    | 72    | Pure presentation helpers. They derive what to SHOW from contract data; they never decide business rules.                                                                                                                                                                 | `DeactivationBlocker` (6), `deactivationBlockers` (22), `canSendToLab` (65), `isSenderResponsible` (70)                                                                                                                                                   |
| `request-flow.ts`  | 219   | Note at line 4: The fields the request board needs; both the Student and the Instructor records satisfy it.                                                                                                                                                               | `FlowPart` (5), `RequestGroup` (21), `StepState` (28), `StepId` (29), `FlowStep` (31), `groupRequests` (46), `isReadyToAccept` (90), `isWithStudent` (91), `totalUnits` (92), `GroupState` (95), `groupState` (97), `flowSteps` (105), `groupLabel` (202) |
| `run-each.ts`      | 44    | Note at line 9: Runs one command per part, one after another, and reports each result. A refused part does not stop the others. `keys` holds the idempotency keys: a part whose outcome is unknown keeps its key, so trying again cannot send it twice.                   | `FailedPart` (4), `runEach` (14)                                                                                                                                                                                                                          |
| `search-params.ts` | 45    | Note at line 5: Parses page search params with a contract schema; invalid values fall back to the schema defaults.                                                                                                                                                        | `RawSearchParams` (3), `parseQuery` (6), `first` (23), `withParams` (28)                                                                                                                                                                                  |
| `use-command.ts`   | 59    | Note at line 9: Runs one user intent (INTERACTION_PATTERNS §1): - one idempotency key per intent, reused if the same attempt is retried after an unexpected failure; - pending state while the command runs (never optimistic); - the server's error is kept for display. | `CommandError` (7), `useCommand` (15)                                                                                                                                                                                                                     |
| `use-pinned.ts`    | 36    | Note at line 5: Click shows one entry; Ctrl or Cmd + click pins several side by side. When `allowEmpty` is false (default), falls back to the first entry. When `allowEmpty` is true, unpinning the last item clears the selection cleanly.                               | `usePinned` (10)                                                                                                                                                                                                                                          |

## `src/components/brand/`

| File            | Lines | Purpose                                                                                                                                                                                                               | Exports (line)                                                |
| --------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `BrandMark.tsx` | 72    | Note at line 3: Official NxtWave logo image (public/nxtwave-logo.png). SINGLE PLACE TO CONFIGURE IT (D-030 §7). Preserves original logo proportions and colors across Central Manager, Lab Manager, and future roles. | `BRAND_LOGO_SRC` (7), `BrandMarkProps` (15), `BrandMark` (30) |

## `src/components/copy/`

| File        | Lines | Purpose                                                                                                                                                                                                                                                               | Exports (line)                                                                                                                                                                                               |
| ----------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `labels.ts` | 75    | Plain-language UI copy (DESIGN_SYSTEM §6; PRD §7, §11). Status labels themselves come from src/contracts/domain/enums.ts so the exact PRD wording has one source. User-facing role terminology maps LAB_ASSOCIATE → "Lab Manager" without altering backend contracts. | `displayRole` (17), `PROBLEM_SOURCE_LABEL` (22), `FLAG_REASON_LABEL` (28), `SHIPMENT_KIND_LABEL` (33), `HISTORY_PHRASE` (41), `LIFECYCLE_HELP` (62), `PENDING_WORK_LABEL` (68), `PENDING_DECISION_NOTE` (75) |

## `src/components/domain/`

| File                       | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                            | Exports (line)                                                                                                                            |
| -------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `DeactivationBlockers.tsx` | 63    | Note at line 7: What still prevents a Closing lab from becoming Deactivated (design S-02b). There is no "finish" button.                                                                                                                                                                                                                                                                                                           | `DeactivationBlockers` (8)                                                                                                                |
| `FourSidePhotos.tsx`       | 269   | Note at line 33: D-030 hand-over photos: four labelled slots (front, back, left side, right side). Each photo comes from the computer's camera OR an image file (CLAUDE.md §12); if neither works the screen says so and the hand-over stays open. Each photo is uploaded as soon as it is taken (handover or return) and the parent receives the ids. The browser warns about the same image in two slots; the server checks aga… | `FourSidePhotos` (40)                                                                                                                     |
| `HistoryTimeline.tsx`      | 108   | Note at line 17: Permanent, read-only history (FR-20; COMPONENT_SPECIFICATIONS §16). Newest first, grouped by IST day. There are deliberately no edit, delete or hide controls.                                                                                                                                                                                                                                                    | `HistoryTimeline` (21)                                                                                                                    |
| `ItemThumbnail.tsx`        | 69    | Note at line 16: Product thumbnail for inventory items. Renders the component image when available, or a subtle neutral placeholder icon when `src` is missing (for card/detail layouts).                                                                                                                                                                                                                                          | `ItemThumbnail` (20)                                                                                                                      |
| `PhoneRequiredModal.tsx`   | 153   | Note at line 15: Shown when a signed-in user without a saved phone number tries to raise a request. Saves the compulsory phone number (and optional email) to their account, then immediately continues the request flow.                                                                                                                                                                                                          | `PhoneRequiredModal` (20)                                                                                                                 |
| `PhotoInput.tsx`           | 215   | Note at line 17: Upload per photo step. FLAG (the default) keeps the original behaviour for existing screens.                                                                                                                                                                                                                                                                                                                      | `PhotoInput` (29), `CameraDialog` (124)                                                                                                   |
| `PhotoThumb.tsx`           | 79    | Note at line 9: Evidence thumbnail + viewer (COMPONENT_SPECIFICATIONS §17). Read-only: no replace or delete. If the image can't be loaded (e.g. development seed records that have no image file), a labelled placeholder says so instead of a broken image.                                                                                                                                                                       | `PhotoThumb` (14)                                                                                                                         |
| `ReportIssueClient.tsx`    | 223   | No description in the file; see exports.                                                                                                                                                                                                                                                                                                                                                                                           | `ReportIssueClient` (58)                                                                                                                  |
| `Responsible.tsx`          | 22    | Note at line 5: "Name" with "Role · sender" underneath (COMPONENT_SPECIFICATIONS §23 ResponsibleCell).                                                                                                                                                                                                                                                                                                                             | `Responsible` (6)                                                                                                                         |
| `StatusBadge.tsx`          | 123   | Note at line 28: Fixed inventory status → semantic tone + icon mapping. Colour is never the only signal.                                                                                                                                                                                                                                                                                                                           | `StatusBadge` (41), `LabStatusBadge` (57), `AccountBadge` (66), `MarkBadge` (77), `RequestStatusBadge` (100), `studentProgressIcon` (110) |

## `src/components/flow/`

| File                     | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                         | Exports (line)                                                   |
| ------------------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `DotBoard.tsx`           | 207   | Note at line 42: Dotted board: drag empty space to pan, Ctrl + wheel or buttons to zoom, and Ctrl + drag any DraggableBoardItem to place it freely anywhere on the canvas.                                                                                                                                                                                                      | `DotBoardContextValue` (22), `useDotBoard` (38), `DotBoard` (46) |
| `DraggableBoardItem.tsx` | 189   | Note at line 27: Wraps any card or flowchart inside a `DotBoard` so it can be freely positioned anywhere on the canvas: - Hold Ctrl (or Cmd on macOS) and drag anywhere on the item, OR - Drag the minimal 6-dot grip centered cleanly underneath the item (never overlaps card content). All moved items snap back cleanly via `DotBoard`'s single global "Reset view" button. | `DraggableBoardItem` (34)                                        |
| `PartImage.tsx`          | 27    | Note at line 5: Plain part photo with a neutral stand-in; size and shape come from `className`.                                                                                                                                                                                                                                                                                 | `PartImage` (6)                                                  |
| `RequestFlowchart.tsx`   | 486   | Note at line 10: One colour set per request, so several requests stay easy to tell apart.                                                                                                                                                                                                                                                                                       | `FLOW_COLORS` (11), `colorIndex` (27), `RequestFlowchart` (263)  |

## `src/components/instructor/`

| File                    | Lines | Purpose                                                                                                   | Exports (line)                                          |
| ----------------------- | ----- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `InstructorSidebar.tsx` | 245   | Note at line 23: Extra path prefixes that keep this item active (e.g. item detail pages belong to Stock). | `InstructorSidebarProps` (30), `InstructorSidebar` (69) |

## `src/components/layout/`

| File                       | Lines | Purpose                                                                                                                                                                         | Exports (line)                                      |
| -------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `BrandLogo.tsx`            | 54    | Note at line 3: Official NxtWave brand mark using the supplied company logo (public/nxtwave-logo.png). Never stretches, recolors or substitutes the asset.                      | `BrandLogo` (7)                                     |
| `ChangePasswordButton.tsx` | 298   | Note at line 20: In-app Password & Recovery Contact modal in the top utility bar across all 4 roles (Central Manager, Lab Manager, Instructor, Student).                        | `ChangePasswordButton` (24)                         |
| `GlobalSearch.tsx`         | 173   | Note at line 13: "Find an item" combobox. Results show status and responsible person directly, supporting rapid item lookups from any Central Manager screen.                   | `GlobalSearch` (17)                                 |
| `Header.tsx`               | 17    | Note at line 5: Top utility header: global item search and account session action.                                                                                              | `Header` (6)                                        |
| `Sidebar.tsx`              | 296   | Note at line 32: Extra path prefixes that keep this item active (e.g. item pages belong to Stock).                                                                              | `Sidebar` (65)                                      |
| `SidebarToggle.tsx`        | 72    | Note at line 5: Minimal rounded-square sidebar toggle glyph (outer squircle + inset left divider) shared across Central Manager, Lab Manager, Instructor, and Student sidebars. | `SidebarToggleIcon` (9), `SidebarToggleButton` (32) |
| `SignOutButton.tsx`        | 27    | Note at line 8: Ends the session through POST /api/v1/auth/sign-out, then reloads the sign-in page.                                                                             | `SignOutButton` (9)                                 |

## `src/components/lm/`

| File                    | Lines | Purpose                                                                                       | Exports (line)                                                                                                                                                                                            |
| ----------------------- | ----- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LabManagerSidebar.tsx` | 281   | Note at line 29: Extra path prefixes that keep this item active (item pages belong to Stock). | `LabManagerSidebarProps` (35), `LabManagerSidebar` (76)                                                                                                                                                   |
| `parts.tsx`             | 87    | Note at line 5: White card surface used by every Lab Manager panel.                           | `CARD` (6), `FLUSH_TABLE` (9), `COMPACT_TABLE` (13), `ACTION_TABLE` (17), `EMPTY_IN_PANEL` (20), `EMPTY_NOTE` (24), `ACTION_BAR` (28), `TEXT_LINK` (31), `BUTTON_BAR` (35), `IconTile` (39), `Panel` (54) |

## `src/components/student/`

| File                 | Lines | Purpose                                                   | Exports (line)                                    |
| -------------------- | ----- | --------------------------------------------------------- | ------------------------------------------------- |
| `StudentSidebar.tsx` | 216   | Note at line 62: Calm, focused 5-item student navigation. | `StudentSidebarProps` (30), `StudentSidebar` (63) |

## `src/components/ui/`

| File                     | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                           | Exports (line)                                                                                                                                  |
| ------------------------ | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `Badge.tsx`              | 40    | Note at line 16: Status pill: optional semantic icon + text. Colour is never the only signal (WCAG AA).                                                                                                                                                                                                                                                                                                                           | `Tone` (5), `toneClass` (7), `Badge` (17)                                                                                                       |
| `Banner.tsx`             | 57    | No description in the file; see exports.                                                                                                                                                                                                                                                                                                                                                                                          | `Banner` (30)                                                                                                                                   |
| `Button.tsx`             | 108   | No description in the file; see exports.                                                                                                                                                                                                                                                                                                                                                                                          | `ButtonVariant` (6), `ButtonSize` (7), `buttonClass` (27), `Button` (42), `LinkButton` (72), `IconButton` (88)                                  |
| `Card.tsx`               | 46    | Note at line 4: Clean bordered operational surface with restrained elevation.                                                                                                                                                                                                                                                                                                                                                     | `Card` (5), `Section` (15)                                                                                                                      |
| `ChangeSummary.tsx`      | 28    | Note at line 4: What will change, shown before every state-changing confirmation (PRD §7; COMPONENT_SPECIFICATIONS §14).                                                                                                                                                                                                                                                                                                          | `ChangeSummary` (5), `Change` (19)                                                                                                              |
| `Combobox.tsx`           | 276   | Note at line 7: Shared select / searchable combobox. Preserves full WAI-ARIA keyboard navigation and viewport-aware positioning so menus never clip inside tables or narrow viewports.                                                                                                                                                                                                                                            | `ComboboxOption` (11), `ComboboxProps` (19), `Combobox` (36)                                                                                    |
| `CommandErrorBanner.tsx` | 43    | Note at line 8: Plain-language error from a command (INTERACTION_PATTERNS §1). Conflicts offer a reload.                                                                                                                                                                                                                                                                                                                          | `CommandErrorBanner` (9)                                                                                                                        |
| `ConfirmDialog.tsx`      | 69    | Note at line 9: One confirmation per state change (PRD §7). Stays open on failure with the server's message; cannot be dismissed while pending.                                                                                                                                                                                                                                                                                   | `ConfirmDialog` (13)                                                                                                                            |
| `Disclosure.tsx`         | 29    | Note at line 5: Native &lt;details> disclosure: keyboard accessible, no client JavaScript.                                                                                                                                                                                                                                                                                                                                        | `Disclosure` (6)                                                                                                                                |
| `EmptyState.tsx`         | 36    | Note at line 5: Optional icon + title + concise guidance + optional action. Restrained enterprise style without illustrations.                                                                                                                                                                                                                                                                                                    | `EmptyState` (6)                                                                                                                                |
| `Field.tsx`              | 91    | Note at line 5: Control styling without a width, for inline controls (filters, quantities).                                                                                                                                                                                                                                                                                                                                       | `controlClass` (6), `inputClass` (10), `Field` (16), `describedBy` (52), `TextInput` (60), `Select` (64), `Textarea` (72), `QuantityInput` (81) |
| `FieldError.tsx`         | 58    | Note at line 8: After a failed submit, move focus to the FIRST invalid field of the same form or dialog (INTERACTION_PATTERNS "Validation failure", COMPONENT_SPECIFICATIONS §6, ACCESSIBILITY.md). Focusing the field makes screen readers announce its error, which is linked with aria-describedby. Runs once per frame even when several errors appear together, and never moves focus if the person is already on an invali… | `focusFirstInvalid` (43), `FieldError` (48)                                                                                                     |
| `ListToolbar.tsx`        | 157   | Note at line 10: Writes filter changes to the URL (shareable, survives back navigation) and resets to page 1.                                                                                                                                                                                                                                                                                                                     | `Toolbar` (27), `SearchField` (41), `FilterSelect` (91), `DateFilter` (131), `CheckboxFilter` (144)                                             |
| `Modal.tsx`              | 118   | Note at line 7: Dialog and drawer built on native &lt;dialog> (modal, inert background, Esc handling). Focus returns to the element that opened it.                                                                                                                                                                                                                                                                               | `Modal` (11)                                                                                                                                    |
| `NotificationBadge.tsx`  | 41    | Note at line 10: Small count pill for navigation (work waiting for the Central Manager). Hidden at 0. The number is visible; screen readers hear "3 waiting" (or the given `label`).                                                                                                                                                                                                                                              | `NotificationBadge` (14)                                                                                                                        |
| `PageHeader.tsx`         | 71    | Note at line 9: Breadcrumbs + the page's single &lt;h1> + concise supporting description + primary/secondary actions.                                                                                                                                                                                                                                                                                                             | `Crumb` (4), `PageHeader` (10)                                                                                                                  |
| `Pagination.tsx`         | 107   | Note at line 21: Page-based pagination with shareable URLs.                                                                                                                                                                                                                                                                                                                                                                       | `Pagination` (22)                                                                                                                               |
| `PasswordInput.tsx`      | 35    | Note at line 8: Password input with an inline show/hide visibility toggle.                                                                                                                                                                                                                                                                                                                                                        | `PasswordInput` (9)                                                                                                                             |
| `Stepper.tsx`            | 49    | Note at line 5: Numbered steps for multi-step flows (Send to lab, transfers, replace).                                                                                                                                                                                                                                                                                                                                            | `Stepper` (6)                                                                                                                                   |
| `Table.tsx`              | 102   | Note at line 4: Data table primitives. Real table semantics; numbers right-aligned; contained horizontal scroll only when needed.                                                                                                                                                                                                                                                                                                 | `Table` (5), `Th` (42), `Td` (63), `Tr` (89), `Sub` (98)                                                                                        |
| `Tabs.tsx`               | 37    | Note at line 5: Route-based tabs: every tab has its own URL.                                                                                                                                                                                                                                                                                                                                                                      | `Tabs` (6)                                                                                                                                      |
| `Toast.tsx`              | 56    | Note at line 17: One toast at a time, 5 s, paused while hovered or focused (COMPONENT_SPECIFICATIONS §22).                                                                                                                                                                                                                                                                                                                        | `ToastProvider` (18), `useToast` (54)                                                                                                           |
| `Tooltip.tsx`            | 39    | Note at line 4: Simple CSS tooltip: shows on hover and on keyboard focus inside its trigger. Short text only; never put information needed to finish a task here. Set `focusable` when wrapping plain text (such as a truncated value) so keyboard users can reach it.                                                                                                                                                            | `Tooltip` (9)                                                                                                                                   |
| `cn.ts`                  | 4     | Joins class names, skipping falsy values.                                                                                                                                                                                                                                                                                                                                                                                         | `cn` (2)                                                                                                                                        |

## `src/contracts/`

| File                    | Lines | Purpose                                                                                   | Exports (line)                                                                                                                                                                                                       |
| ----------------------- | ----- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `component-images.json` | 1082  | Maps part names to the images in public/component-images.                                 | -                                                                                                                                                                                                                    |
| `index.ts`              | 16    | Public entry point for shared contracts (isomorphic: safe for client and server).         | -                                                                                                                                                                                                                    |
| `student-issues.ts`     | 45    | Isomorphic types and labels for Student Issues escalated directly to the Central Manager. | `STUDENT_ISSUE_CATEGORIES` (3), `StudentIssueCategory` (4), `STUDENT_ISSUE_STATUSES` (6), `StudentIssueStatus` (7), `STUDENT_ISSUE_CATEGORY_LABELS` (9), `STUDENT_ISSUE_STATUS_LABELS` (15), `StudentIssueView` (21) |

## `src/contracts/api/`

| File           | Lines | Purpose                                                                                                    | Exports (line)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------- | ----- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `audit.ts`     | 56    | Audits, checklist, day-end — API_CONTRACTS.md §9.9.                                                        | `AuditListQuery` (7), `AuditListQuery` (13), `AuditSummary` (15), `AuditLineView` (25), `AuditDetail` (36), `ChecklistQuery` (40), `ChecklistQuery` (41), `UpdateChecklistRequest` (44), `UpdateChecklistRequest` (49), `DayEndQuery` (51), `DayEndQuery` (52), `CloseDayRequest` (55), `CloseDayRequest` (56)                                                                                                                                                                                                                                                                   |
| `auth.ts`      | 74    | Auth & password recovery endpoints — API_CONTRACTS.md §9.1.                                                | `SignInRequest` (4), `SignInRequest` (8), `OTP_CHANNELS` (10), `OtpChannel` (11), `MIN_PASSWORD_LENGTH` (14), `ChangePasswordRequest` (16), `ChangePasswordRequest` (24), `SkipPasswordChangeRequest` (26), `SkipPasswordChangeRequest` (30), `UpdateRecoveryContactRequest` (32), `UpdateRecoveryContactRequest` (36), `RecoveryLookupRequest` (38), `RecoveryLookupRequest` (41), `RequestOtpRequest` (43), `RequestOtpRequest` (47), `VerifyOtpRequest` (49), `VerifyOtpRequest` (56), `RecoveryChannelOption` (58), `RecoveryLookupResponse` (63), `RequestOtpResponse` (67) |
| `common.ts`    | 112   | API envelope, errors, pagination, idempotency — 🔒 contract (docs/architecture/API_CONTRACTS.md §1, §4–7). | `API_BASE_PATH` (7), `IDEMPOTENCY_HEADER` (8), `SESSION_COOKIE_NAME` (9), `Uuid` (11), `IsoDate` (12), `IsoDateTime` (13), `ExpectedVersion` (15), `ERROR_CODES` (18), `ErrorCode` (40), `ERROR_HTTP_STATUS` (42), `ApiErrorSchema` (65), `ApiError` (84), `ApiData` (87), `ListQuery` (92), `ListQuery` (98), `Page` (100), `ApiList` (106), `Note` (112)                                                                                                                                                                                                                       |
| `labs.ts`      | 68    | Lab endpoints — API_CONTRACTS.md §9.2.                                                                     | `LabListQuery` (10), `LabListQuery` (11), `CreateLabRequest` (17), `CreateLabRequest` (23), `UpdateLabRequest` (26), `UpdateLabRequest` (32), `AssignLabStaffRequest` (34), `AssignLabStaffRequest` (39), `LabLifecycleCommand` (41), `LabLifecycleCommand` (42), `PersonRef` (44), `LabSummary` (50), `LabDetail` (64)                                                                                                                                                                                                                                                          |
| `overview.ts`  | 59    | Home, Problems, student log — API_CONTRACTS.md §9.10.                                                      | `PENDING_WORK_KINDS` (9), `PendingWorkKind` (15), `PendingWorkLine` (17), `AlertView` (24), `HomeResponse` (33), `ProblemListQuery` (38), `ProblemListQuery` (42), `ProblemView` (44), `StudentLogResponse` (56)                                                                                                                                                                                                                                                                                                                                                                 |
| `photos.ts`    | 15    | Photos — API_CONTRACTS.md §9.11. Size and format limits pending Q-41.                                      | `DEFAULT_MAX_PHOTO_BYTES` (6), `ACCEPTED_PHOTO_TYPES` (7), `PhotoUploadFields` (10), `PhotoUploadFields` (11), `PhotoUploadResponse` (13)                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `shipments.ts` | 87    | Shipments, receiving and hand-backs — API_CONTRACTS.md §9.5–9.6.                                           | `AllocationPick` (13), `AllocationPick` (18), `ShipmentNote` (22), `CreateShipmentRequest` (29), `CreateShipmentRequest` (36), `ShipmentListQuery` (38), `ShipmentListQuery` (44), `ReceiptLine` (47), `ReceiptLine` (60), `ReceiveShipmentRequest` (62), `ReceiveShipmentRequest` (66), `CreateHandbackRequest` (69), `CreateHandbackRequest` (70), `ShipmentSummary` (72)                                                                                                                                                                                                      |
| `staff.ts`     | 59    | Staff endpoints — API_CONTRACTS.md §9.3.                                                                   | `StaffListQuery` (18), `StaffListQuery` (22), `CreateStaffRequest` (24), `CreateStaffRequest` (30), `UpdateStaffRequest` (33), `UpdateStaffRequest` (39), `DeactivateStaffRequest` (41), `DeactivateStaffRequest` (42), `StaffSummary` (44), `CreateStaffResponse` (56)                                                                                                                                                                                                                                                                                                          |
| `stock.ts`     | 59    | Stock and item endpoints — API_CONTRACTS.md §9.4.                                                          | `StockListQuery` (7), `StockListQuery` (12), `ImportRow` (18), `ImportRow` (26), `CreateItemRequest` (29), `CreateItemRequest` (30), `ImportResult` (32), `StockRow` (38), `ItemDetail` (50), `HistoryLineView` (54)                                                                                                                                                                                                                                                                                                                                                             |
| `transfers.ts` | 52    | Transfer requests and transfers — API_CONTRACTS.md §9.7.                                                   | `TransferRequestListQuery` (7), `TransferRequestListQuery` (11), `CreateTransferRequestRequest` (14), `CreateTransferRequestRequest` (26), `DeclineTransferRequestRequest` (28), `DeclineTransferRequestRequest` (32), `StartTransferRequest` (35), `StartTransferRequest` (48), `ShipTransferRequest` (51), `ShipTransferRequest` (52)                                                                                                                                                                                                                                          |

## `src/contracts/auth/`

| File             | Lines | Purpose                                                                                                                                                                                                 | Exports (line)                                                                           |
| ---------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `context.ts`     | 35    | Authentication context — 🔒 contract (docs/architecture/API_CONTRACTS.md §2, AUTHENTICATION.md §3–4). Built ONLY by src/server/auth/context.ts from the session and database. Never from request input. | `LabScope` (9), `AuthContext` (17), `SessionUser` (28)                                   |
| `home-path.ts`   | 11    | Note at line 3: Where each role lands after signing in (D-030). Role always comes from the authenticated account.                                                                                       | `homePathFor` (6)                                                                        |
| `permissions.ts` | 160   | Permissions and role mapping — 🔒 contract (docs/architecture/API_CONTRACTS.md §3). Source: docs/product/ROLE_PERMISSIONS.md §2. Every permission is ALSO scope-checked in services.                    | `PERMISSIONS` (7), `Permission` (69), `ROLE_PERMISSIONS` (71), `roleHasPermission` (158) |
| `recovery.ts`    | 79    | Pure normalization and masking helpers for password-recovery contacts (email & phone). Lives in contracts so both server services and UI forms share the exact same validation rules.                   | `parseRecoveryEmail` (9), `parseRecoveryPhone` (27), `maskEmail` (61), `maskPhone` (69)  |

## `src/contracts/domain/`

| File          | Lines | Purpose                                                                                                                                                                                                                   | Exports (line)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `entities.ts` | 274   | Shared domain entity interfaces — 🔒 contract (docs/architecture/DATA_MODEL.md §2). Money is integer paise. Timestamps are ISO-8601 UTC strings. Days are 'YYYY-MM-DD' (Asia/Kolkata, TD-09).                             | `UUID` (23), `ISODateTime` (24), `ISODate` (25), `User` (27), `Lab` (48), `Item` (67), `Allocation` (85), `HistoryLine` (104), `Photo` (128), `ShipmentLine` (139), `Shipment` (155), `TransferRequest` (177), `StudentRequest` (193), `Audit` (209), `AuditLine` (219), `ChecklistVersion` (232), `DayEndRecord` (241), `Problem` (252), `Alert` (267)                                                                                                                                                                                                                                                                                |
| `enums.ts`    | 163   | Shared domain enumerations — 🔒 contract (docs/architecture/DATA_MODEL.md §1). Code values are stable identifiers; LABELS are the exact PRD wording shown to people. Changes require an approved docs/DECISIONS.md entry. | `ROLES` (7), `Role` (8), `STAFF_ROLES` (9), `StaffRole` (10), `CREATABLE_STAFF_ROLES` (12), `CreatableStaffRole` (13), `ROLE_LABEL` (15), `INVENTORY_STATUSES` (23), `InventoryStatus` (34), `INVENTORY_STATUS_LABEL` (36), `NON_TRANSFERABLE_STATUSES` (49), `LAB_LIFECYCLES` (57), `LabLifecycle` (58), `LAB_LIFECYCLE_LABEL` (59), `REQUEST_STATUSES` (66), `RequestStatus` (74), `REQUEST_STATUS_LABEL` (75), `ACCOUNT_STATUSES` (84), `AccountStatus` (85), `SHIPMENT_KINDS` (91), `ShipmentKind` (97), `SHIPMENT_STATES` (99), `ShipmentState` (100), `TRANSFER_REQUEST_STATES` (103), `TransferRequestState` (104), and 19 more |

## `src/data-access/`

| File                     | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                           | Exports (line)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------ | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `client-borrowing-is.ts` | 73    | Browser command helpers for Instructor and Student borrowing actions. Every call goes through the shared `send()` helper (same-origin cookie, CSRF Origin, Idempotency-Key).                                                                                                                                                                                                                                                      | `createStudentRequest` (8), `cancelStudentRequest` (20), `approveStudentRequest` (29), `rejectStudentRequest` (43), `acceptStudentHandover` (57), `startStudentReturn` (66)                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `client.ts`              | 351   | The ONLY module client components import commands from (integration phase, 2026-12-02). Every command is an HTTP call to `/api/v1` (D-008), with the same function signatures the screens used during the mock phase, so the approved UI is unchanged. The temporary server-action transport (D-022) is gone. - Idempotency: the caller's key (one per user intent, `useCommand`) goes in `Idempotency-Key`. - E…                 | `send` (51), `signIn` (106), `changePassword` (112), `skipPasswordChange` (130), `getSession` (137), `updateRecoveryContact` (141), `lookupRecoveryChannels` (148), `requestRecoveryOtp` (152), `verifyRecoveryOtp` (158), `signOut` (166), `searchItems` (177), `createLab` (190), `updateLab` (192), `assignLabStaff` (194), `deactivateLab` (196), `reactivateLab` (198), `createStaff` (203), `updateStaff` (205), `deactivateStaff` (207), `resetStaffPassword` (209), `createStudent` (214), `bulkImportStudents` (232), `resetStudentPassword` (238), `deactivateStudent` (241), `resolveProblem` (251), and 16 more |
| `instructor-server.ts`   | 71    | Note at line 14: Server-side access guard for every /instructor page. Role and assigned campuses come ONLY from the authenticated database session (D-014).                                                                                                                                                                                                                                                                       | `InstructorContext` (18), `requireInstructor` (28)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `lm-server.ts`           | 71    | Note at line 13: Server-side access for Lab Manager pages (D-030). SHARED CONTRACT for every /lm page and lm data module. - Role and campus come ONLY from the database session (D-014): a Lab Manager can never pick a campus. - No session → sign-in; temporary password → change it; another role → refused. - A Lab Manager with no assigned lab (or a Deactivated lab) is sent to sign-in with reason=no-lab. - Every read … | `LabManagerContext` (21), `requireLabManager` (37)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `server.ts`              | 66    | Note at line 13: Server-side data access for Central Manager pages (integration phase, 2026-12-02). Reads go to the application services with the signed-in account's AuthContext — the same services and checks as `/api/v1` (SYSTEM_ARCHITECTURE §3). There is NO mock fallback: if the database or configuration is missing, pages fail loudly. Mock fixtures remain only for tests and the development seed (decision 2026-1… | `getPageAccess` (22), `getCurrentUser` (30), `requireCentralManager` (39), `requireCentralManagerContext` (43), `getDataSource` (55)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `service-source.ts`      | 350   | Note at line 19: The real implementation of `CentralManagerDataSource` (integration phase): every method calls an application service with the signed-in Central Manager's AuthContext. Screens use the reads; the browser sends commands through `/api/v1` (src/data-access/client.ts). The command methods here exist so the interface stays complete for server-side callers; they run the same services and checks.           | `createServiceDataSource` (33)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `student-server.ts`      | 87    | Note at line 14: Server-side access guard for every /student page. Identity and campus mapping come ONLY from the authenticated database session (NxtWave SSO contract). Students whose college has no lab (or a deactivated lab) can still view Profile & historical My items, while Stock and Request show clear plain-language unavailable states.                                                                             | `StudentContext` (20), `requireStudent` (38)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `types.ts`               | 204   | The Central Manager data-access interface. Screens depend ONLY on these interfaces. Implemented by `src/data-access/service-source.ts` (application services, integration phase); `src/mocks/**` implements them only for tests. (Reads: services; commands: the `/api/v1` client) without touching visual components. Method names mirror docs/architecture/API_CONTRACTS.md §9.                                                 | `CentralManagerReads` (69), `CentralManagerCommands` (148), `CentralManagerDataSource` (200)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `views-audits.ts`        | 52    | View types for the Audits and Day-End Checklist pages (D-029). Contracts stay untouched.                                                                                                                                                                                                                                                                                                                                          | `AuditsPageQuery` (6), `ChecklistAnswerView` (15), `DayEndChecklistRowView` (23), `DayEndStatusFilter` (28), `parseDayEndStatus` (31), `summariseDayEnd` (41)                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `views-home.ts`          | 87    | View types for the Central Manager Home dashboard (D-029, simplified by D-030 §2). Everything here is derived from real records (transfer requests, Central Manager requests, shipments, day-end records, labs). Timestamps are ISO strings.                                                                                                                                                                                      | `DashboardRequestLine` (7), `DashboardTransferRequest` (27), `DashboardStockRequest` (34), `DashboardCampusRequest` (40), `DashboardClosingLab` (55), `DashboardLabOperations` (62), `DashboardView` (69), `NavCountsView` (80)                                                                                                                                                                                                                                                                                                                                                                                             |
| `views-lm-audits.ts`     | 143   | Lab Manager audit, day-end and lab-closure view types and request schemas (D-030). Isomorphic: imported by the services, the API routes and the pages. Contracts in `src/contracts` stay untouched.                                                                                                                                                                                                                               | `StartAuditRequest` (12), `StartAuditRequest` (13), `AuditMarkInput` (16), `AuditMarkInput` (21), `SaveAuditMarksRequest` (23), `SaveAuditMarksRequest` (24), `SubmitAuditRequest` (27), `SubmitAuditRequest` (31), `LmAuditListItem` (33), `LmAuditLineView` (45), `LmAuditDetail` (58), `LmDayEndItem` (71), `LmDayEndView` (79), `LmDayEndSummary` (89), `LmClosingStudentItem` (100), `LmClosingStockLine` (108), `LmClosingHandback` (116), `LmClosingView` (126), `LmClosingSummary` (138)                                                                                                                            |
| `views-lm-borrowing.ts`  | 107   | View shapes for student hand-over and returns (FR-14, FR-15, D-030). Isomorphic: no server imports. Produced by src/server/services/borrowing and read by Lab Manager pages and Home (Agent 2).                                                                                                                                                                                                                                   | `PHOTO_POSITION_LABEL` (9), `PersonRef` (16), `BorrowingPhoto` (21), `BorrowingRequestSummary` (28), `BorrowingRequestDetail` (56), `BorrowingList` (70), `HandOverInput` (75), `HandOverResult` (80), `AcceptReturnInput` (86), `AcceptReturnResult` (92), `ReturnProblemInput` (97), `ReturnProblemResult` (104)                                                                                                                                                                                                                                                                                                          |
| `views-lm-movement.ts`   | 165   | View types for Central Manager requests to campuses (D-030) and Lab Manager movement pages (Incoming, Requests, To ship). Owned by the movement agent. Plain JSON shapes (ISO date strings).                                                                                                                                                                                                                                      | `CentralRequestLineView` (8), `CentralRequestView` (16), `CentralRequestStage` (38), `CentralRequestProgressView` (40), `InLabStockLineView` (57), `InLabStockGroupView` (68), `LmSummary` (77), `LmIncomingSummaryItem` (82), `LmCentralRequestSummaryItem` (93), `LmToShipSummaryItem` (102), `CatalogueEntryView` (114), `CENTRAL_STORE` (121), `centralRequestStage` (124), `groupInLabStock` (135), `withProgress` (154)                                                                                                                                                                                               |
| `views-movement.ts`      | 30    | View types for Send to lab, Requests and Movements in progress (CM refinement, D-029). Owned by the movement agent; screens import them alongside `src/data-access/views.ts`.                                                                                                                                                                                                                                                     | `MovementView` (9), `MovementQuery` (17), `InLabHolderView` (25)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `views-stock.ts`         | 74    | Stock page view models (CM refinement, Agent 2). Grouped product view of the Stock page. GROUPING RULE (there is no product id in the schema): - A quantity-tracked item (no serial or tag) is its own product: grouped by item id. Two items are never merged because their names look alike. - Serialized units (one item per physical unit) are grouped when their name is EXACTLY equal after trimming, col…                  | `CENTRAL_STORE` (18), `StockGroupsQuery` (20), `StockGroupsQuery` (24), `StockGroupsQueryInput` (26), `AVAILABLE_STATUSES` (29), `StockPlaceView` (31), `StockAllocationView` (34), `StockGroupView` (49), `StockGroupsView` (70)                                                                                                                                                                                                                                                                                                                                                                                           |
| `views.ts`               | 152   | Frontend view types. Most screens use the approved contracts in `src/contracts/**` directly. Where a screen needs data the approved contract does not yet carry, the extension is declared HERE (never by editing contracts) and is listed as a proposed contract addition (CA-xx) in docs/frontend/MOCK_DATA_CONTRACT.md §4 for the system-architect to accept or reject.                                                        | `NamedRef` (30), `CommandResult` (36), `LabOption` (39), `PendingWorkLineView` (49), `AlertLineView` (53), `HomeView` (57), `ShipmentLineView` (63), `ShipmentView` (67), `ShipmentSummaryView` (75), `TransferRequestView` (82), `DayEndRowView` (89), `StudentLogView` (96), `StockQueryView` (110), `ImportPreview` (113), `CorrectItemRequest` (122), `ReceiveResult` (131), `StaffDetailView` (140)                                                                                                                                                                                                                    |

## `src/data-access/instructor/`

| File         | Lines | Purpose                                                                                                                                                                                           | Exports (line)                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `queries.ts` | 746   | Note at line 38: Resolves an optional campus filter, ignoring anything outside the Instructor's assigned labs.                                                                                    | `groupPendingRequests` (122), `getInstructorNavCounts` (125), `getInstructorHome` (131), `listInstructorRequests` (148), `getInstructorRequestDetail` (199), `listInstructorStock` (273), `getInstructorItemDetail` (446), `listInstructorStudents` (553), `getInstructorStudentLog` (642)                                                                                                                                                                                         |
| `views.ts`   | 181   | Isomorphic view models for Instructor pages (Home, Requests to approve, Stock, Student records). No server imports; shared between Server Components, Client Components, and data-access queries. | `AssignedLabRef` (15), `InstructorNavCounts` (23), `InstructorRequestSummary` (27), `InstructorRequestDetail` (46), `InstructorHomeData` (53), `InstructorRequestsPageData` (62), `InstructorStockAllocationView` (73), `InstructorStockGroupView` (85), `InstructorStockPageData` (99), `InstructorItemDetailView` (106), `InstructorStudentSummary` (123), `InstructorStudentRecordsPageData` (135), `InstructorStudentRequestRecord` (140), `InstructorStudentDetailData` (159) |

## `src/data-access/lm/`

| File             | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                 | Exports (line)                                                                                                                                                                                                                                                                                           |
| ---------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `audits.ts`      | 58    | Note at line 15: Server-side readers for the Lab Manager audit, day-end and closing pages, and the summaries Home shows. The lab and permissions come from the session only (`requireLabManager`); services re-check both. Summary signatures (for Home): - `lmDayEndToday(): Promise&lt;LmDayEndSummary>` -> `{ closed, done, total, versionEffectiveFrom }` - `lmClosingSummary(): Promise&lt;LmClosingSummary>` -> `{ closing, stud… | `lmAudits` (25), `lmAudit` (30), `lmDayEnd` (35), `lmDayEndToday` (40), `lmClosing` (45), `lmClosingSummary` (50), `lmAuditsInProgress` (55)                                                                                                                                                             |
| `borrowing.ts`   | 41    | Note at line 6: Server-side reads for Lab Manager hand-over and returns (FR-14, FR-15, D-030). Each call takes the role and campus ONLY from the session (`requireLabManager`) and runs the borrowing service, which re-checks permission and scope. For Home (Agent 2): lmPendingHandovers(): Promise&lt;BorrowingList> Approved + Reserved for student — "Ready to hand over" (tasks) lmPendingReturns(): Promise&lt;Borrowi…         | `lmPendingHandovers` (18), `lmAwaitingStudentAcceptance` (23), `lmPendingReturns` (28), `lmBorrowingRequest` (34)                                                                                                                                                                                        |
| `home-views.ts`  | 79    | Lab Manager Home view models (D-030). Client-safe types. COUNT DEFINITIONS (shared by Home cards and the sidebar badges; see lm-home-service.ts): - handover : approved student requests (Instructor-approved) with units Reserved for student at this lab. - incoming : shipments In transit whose destination is this lab (Central Store sends and lab transfers). - requests : Central Manager requests to t…                        | `LmNavCounts` (11), `PendingHandoverRow` (19), `IncomingRow` (27), `CentralRequestRow` (35), `ToShipRow` (43), `ReturnRow` (51), `DayEndProgress` (58), `LmHomeSummary` (68)                                                                                                                             |
| `home.ts`        | 16    | Note at line 6: Home summary for the signed-in Lab Manager's own lab (lab comes from the session only).                                                                                                                                                                                                                                                                                                                                 | `getLmHomeSummary` (7), `getLmNavCounts` (13)                                                                                                                                                                                                                                                            |
| `movement.ts`    | 196   | Note at line 21: Server-side reads for Lab Manager movement pages (D-030): Incoming, Requests and To ship. Every function takes the signed-in Lab Manager and campus from the session (`requireLabManager`) and calls the application services with that AuthContext, so permission and lab scope are re-checked on every read.                                                                                                         | `listLmIncoming` (34), `getLmShipment` (48), `lmIncomingSummary` (61), `listLmCentralRequests` (80), `getLmCentralRequest` (98), `lmInLabUnitsByItem` (123), `lmCentralRequestsSummary` (133), `listLmTransferRequests` (151), `lmRequestCatalogue` (160), `listLmToShip` (168), `lmToShipSummary` (182) |
| `stock-views.ts` | 75    | Lab Manager stock view models (D-030). Client-safe types and query contract only. Same grouping rule as the Central Manager Stock page (src/data-access/views-stock.ts) but every number covers ONE lab: the Lab Manager's own. "Available" = units In lab (there is no Central Store here).                                                                                                                                            | `LAB_STOCK_STATUSES` (12), `LabStockQuery` (17), `LabStockQuery` (23), `LAB_AVAILABLE_STATUSES` (25), `LabStockAllocationView` (27), `LabStockGroupView` (40), `LabStockView` (56), `LabItemView` (62)                                                                                                   |
| `stock.ts`       | 27    | Note at line 8: Stock at the signed-in Lab Manager's lab. The lab is never read from the URL.                                                                                                                                                                                                                                                                                                                                           | `listLabStock` (9), `getLabItem` (15), `listLabItemHistory` (21)                                                                                                                                                                                                                                         |

## `src/data-access/lm-client/`

| File           | Lines | Purpose                                                                                                                                                                                                                                                                                     | Exports (line)                                                                                                                                                              |
| -------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `audits.ts`    | 30    | Browser commands for Lab Manager audits, day-end and lab closure. Every call is an HTTP request (D-008).                                                                                                                                                                                    | `startAudit` (6), `saveAuditMarks` (9), `submitAudit` (12), `closeDay` (24), `shipHandback` (27)                                                                            |
| `borrowing.ts` | 49    | Browser commands for Lab Manager hand-over and returns (FR-14, FR-15, D-030). Every command is an HTTP call to `/api/v1` through the shared `send()` (idempotency key, plain-language error envelope).                                                                                      | `handOver` (17), `cancelHandOver` (20), `acceptReturn` (32), `reportReturnProblem` (35), `uploadStepPhoto` (39), `uploadHandoverPhoto` (47), `uploadReturnPhoto` (49)       |
| `movement.ts`  | 44    | Browser commands for Lab Manager movement pages (D-030). Each is one HTTP call to `/api/v1` through the shared `send()` (idempotency key per user intent; plain-language errors returned as-is for the screen). Receiving uses the shared `receiveShipment` from src/data-access/client.ts. | `PrepareCentralRequestBody` (17), `PrepareCentralRequestResult` (23), `prepareCentralRequest` (31), `shipToCentral` (35), `shipTransfer` (39), `createTransferRequest` (43) |

## `src/data-access/student/`

| File         | Lines | Purpose                                                                                                                                                                                                | Exports (line)                                                                                                                                                                                                                                                                                                                       |
| ------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `queries.ts` | 283   | Note at line 115: Only IN_LAB items at the student's own active campus lab (PRD FR-12). Never exposes Central Store, other campuses, unit cost, or non-IN_LAB allocations.                             | `getStudentNavCounts` (157), `getStudentHome` (164), `listStudentAvailableStock` (176), `getStudentRequestPageData` (202), `getStudentMyItems` (226), `getStudentRequestDetail` (253), `getStudentProfile` (277)                                                                                                                     |
| `views.ts`   | 187   | Isomorphic view models for Student pages (Home, Stock, Request, My items, My profile). No server imports. Plain-language presentation helpers keep request lifecycle distinct from inventory statuses. | `StudentLabContext` (14), `StudentNavCounts` (22), `StudentCatalogItem` (27), `StudentBorrowingRecord` (40), `StudentRequestDetailData` (70), `StudentHomeData` (75), `StudentStockPageData` (83), `StudentRequestPageData` (91), `StudentMyItemsPageData` (101), `StudentProfileData` (109), `describeStudentRequestProgress` (123) |

## `src/domain/`

| File        | Lines | Purpose                                                                                                                                                                                                         | Exports (line)                                                                                      |
| ----------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `errors.ts` | 43    | Domain rule violations. Pure: no I/O. Codes are a subset of the API error codes (src/contracts/api/common.ts ERROR_CODES) so the HTTP layer maps them 1:1.                                                      | `DomainErrorCode` (5), `RowError` (18), `FieldError` (24), `DomainError` (29), `isDomainError` (43) |
| `time.ts`   | 22    | Calendar days for day-end and the checklist (TD-09): computed in Asia/Kolkata (IST, UTC+05:30, no DST). Pending product confirmation under Q-09 / Q-10. Time is always passed in; nothing here reads the clock. | `istDay` (8), `addDays` (13), `checklistEffectiveFrom` (20)                                         |

## `src/domain/audit/`

| File           | Lines | Purpose                                                                                                                                                                                                                                                   | Exports (line)                                |
| -------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `checklist.ts` | 54    | Day-end checklist editing (FR-18). The CM saves the whole list (add, rename, reorder, remove); each save becomes a NEW version effective from the next IST day (D-023 item 3). Earlier versions and the day-end records that used them are never changed. | `ChecklistEdit` (8), `validateChecklist` (14) |

## `src/domain/inventory/`

| File                | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                          | Exports (line)                                                                                                                                                                                                                                                                 |
| ------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `history-groups.ts` | 49    | History presentation grouping (Q-22, product-owner decision 2026-12-02): lines written by ONE command share a correlation id and are shown as a single entry that expands into its detailed lines. Storage is unchanged: every status change is still its own permanent line ("no step is skipped").                                                                                                             | `GroupableLine` (8), `HistoryGroup` (15), `groupHistory` (29)                                                                                                                                                                                                                  |
| `transitions.ts`    | 781   | The inventory state machine (SYSTEM_ARCHITECTURE §5, docs/product/STATE_TRANSITIONS.md §2.1). One declarative table (T-01 – T-13) plus one pure function, `applyTransition`, that every service calls before it writes `allocations.status`. It validates actor role, lab assignment, current status, current responsible person, quantity, evidence and lab lifecycle, and returns the new placement plus the … | `Actor` (25), `AllocationSnapshot` (32), `LabSnapshot` (45), `TransitionAction` (53), `TransitionRule` (72), `TRANSITIONS` (91), `TransitionInput` (322), `Placement` (339), `TransitionHistory` (349), `TransitionOutcome` (364), `inLabScope` (377), `applyTransition` (421) |

## `src/domain/labs/`

| File           | Lines | Purpose                                                                                                                                                                                                                                                     | Exports (line)                                                                                                                                                  |
| -------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lifecycle.ts` | 70    | Lab lifecycle (FR-03, W8–W9; docs/product/STATE_TRANSITIONS.md §3). Separate from inventory status. Active → Closing (CM) → Deactivated (when nothing blocks) → Active (CM reactivates). Never deleted. Not defined, so not built: Closing → Active (Q-37). | `ClosureState` (16), `ClosureBlocker` (22), `closureBlockers` (28), `assertCanBeginDeactivation` (45), `canFinishDeactivation` (54), `assertCanReactivate` (62) |

## `src/domain/movement/`

| File            | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                          | Exports (line)                                                                                                                                             |
| --------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fulfilment.ts` | 57    | Request fulfilment options (D-029). SHARED CONTRACT used by Home and Requests so both classify a waiting Lab Associate request the same way. This is a PRESENTATION classification only: it is not a request state, it reserves nothing and it never chooses a source on the Central Manager's behalf. - 'CENTRAL_STORE': every line names a known item and the Central Store holds enough of it (With Central … | `FulfilmentOption` (11), `RequestLineForFulfilment` (13), `CentralAvailability` (19), `LineFulfilment` (21), `lineFulfilment` (28), `classifyRequest` (45) |
| `receipt.ts`    | 42    | Receipt rules shared by every receiver (FR-09): CM→lab shipments and lab→lab transfers (receiving Lab Associate) and hand-backs (Central Manager). Accepted + flagged must equal what was sent; flagged units need a reason and a note; a photo is optional (T-05).                                                                                                                                              | `ReceiptLineInput` (9), `validateReceiptLine` (16)                                                                                                         |

## `src/domain/stock/`

| File             | Lines | Purpose                                                                                                                                                                                                                                                                   | Exports (line)                                                       |
| ---------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `categories.ts`  | 22    | No description in the file; see exports.                                                                                                                                                                                                                                  | `categoriesFor` (6)                                                  |
| `import-rows.ts` | 130   | Stock rows (FR-06): one shared rule set for the spreadsheet import and "Add one item". The whole file is refused if any row is invalid; this function reports every problem at once. Limits pending Q-25; "serial or tag means quantity 1" is D-023 item 4, pending Q-24. | `StockRowInput` (10), `ValidStockRow` (19), `validateStockRows` (37) |
| `spreadsheet.ts` | 43    | RFC 4180 CSV: quoted fields, "" escapes, CRLF or LF, optional UTF-8 BOM. Blank lines are skipped.                                                                                                                                                                         | `parseCsvText` (2), `spreadsheetCsv` (38)                            |

## `src/server/alerts/`

| File        | Lines | Purpose                                                                                                                                                                                                | Exports (line)                                                              |
| ----------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `alerts.ts` | 39    | Home-screen alerts (PRD §9). Written in the same transaction as the change that causes them; shown on the person's next page load. No email, SMS or WhatsApp is ever sent. Read state is pending Q-30. | `ALERT_TYPES` (8), `AlertType` (17), `AlertSubject` (19), `raiseAlert` (21) |

## `src/server/auth/`

| File               | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                           | Exports (line)                                                                                                                                                                                                              |
| ------------------ | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bootstrap-cli.ts` | 39    | `npm run bootstrap:cm -- --niat-id 0 --name "Full Name" [--email you@org]` — see bootstrap-cm.ts. Uses DATABASE_URL from the environment. Prints the temporary password once; it is never stored in plain text.                                                                                                                                                                                                   | -                                                                                                                                                                                                                           |
| `bootstrap-cm.ts`  | 40    | Operator-only creation of the first Central Manager (Q-18 / TD-07, product-owner decision 2026-12-02). Run from a shell by whoever deploys (`npm run bootstrap:cm -- --email … --name …`). Not reachable over HTTP. - Refuses if an active Central Manager already exists (the PRD has one Central Manager). - Generates a random temporary password, prints it ONCE, stores only its Argon2id hash. - The accou… | `bootstrapCentralManager` (11)                                                                                                                                                                                              |
| `otp-delivery.ts`  | 180   | Pluggable OTP delivery for Forgot Password (Email + SMS). Email providers (in priority order): 1. Resend HTTP API (`RESEND_API_KEY` + `OTP_EMAIL_FROM`) 2. Custom webhook (`OTP_EMAIL_WEBHOOK_URL`, optional `OTP_WEBHOOK_SECRET`) SMS providers (in priority order): 1. Twilio REST API (`TWILIO_ACCOUNT_SID` + `TWILIO_AUTH_TOKEN` + `TWILIO_FROM_NUMBER`) 2. Custom webhook (`OTP_SMS_WEBHOOK_URL`, optiona…   | `OtpMessage` (20), `OtpDeliveryResult` (28), `OtpDeliveryProvider` (34), `OtpDeliveryConfig` (38), `createOtpDeliveryProvider` (132)                                                                                        |
| `page-guard.ts`    | 71    | Page protection (AUTHENTICATION.md §4). Server Components call `requirePageRole('CENTRAL_MANAGER')` from their route-group layout: no session → /sign-in; temporary password → /sign-in?reason=change-password; another role → /sign-in?reason=role (PRD §12 C-13: a direct link to another role's screen is refused). Product-owner decision 2026-12-02: built and tested now; the /cm pages switch from the m…  | `PageAccess` (22), `resolvePageAccess` (29), `requirePageRole` (52)                                                                                                                                                         |
| `password.ts`      | 57    | Staff passwords (AUTHENTICATION.md §2): Argon2id with the OWASP minimum parameters, stored in the hash string so they can be raised later. Password policy values are pending Q-42.                                                                                                                                                                                                                               | `ARGON2_OPTIONS` (9), `hashPassword` (11), `verifyPassword` (19), `DEFAULT_INITIAL_PASSWORD` (32), `generateTemporaryPassword` (38), `newPasswordProblem` (43)                                                              |
| `recovery.ts`      | 453   | Password recovery via 6-digit OTP (Email or Phone) + recovery contact management. Applies to all active roles (Central Manager, Lab Manager, Instructor, Student). Security invariants: - Only salted SHA-256 hashes of OTP codes are stored (never plaintext). - Advisory locks serialize per-NIAT-ID OTP requests and verifications. - Cooldown (60s), per-NIAT-ID window (5 sends / 15 min), per-IP window (…  | `OTP_POLICY` (40), `hashOtpCode` (52), `resolveContactPatch` (66), `requireUserPhone` (125), `updateRecoveryContact` (140), `lookupRecoveryChannels` (159), `requestPasswordResetOtp` (202), `verifyPasswordResetOtp` (340) |
| `session.ts`       | 145   | Database-backed sessions and the authenticated context (AUTHENTICATION.md §3–4, D-014, D-015). - The cookie carries 32 random bytes (base64url); only their SHA-256 hash is stored. - Idle timeout (sliding, refreshed at most every 15 minutes) and an absolute maximum. - Every request re-checks that the account is ACTIVE; a deactivated account's sessions are deleted. - Role and lab scope are loaded fr… | `SessionPolicy` (19), `newSessionToken` (27), `hashToken` (28), `createSession` (36), `ResolvedSession` (60), `resolveSession` (68), `destroySession` (96), `sessionUser` (100), `buildAuthContext` (110)                   |
| `sign-in.ts`       | 250   | Sign-in (staff and students), password change and attempt throttling (AUTHENTICATION.md §2). FR-01: staff and (for now, instead of NxtWave SSO) students use email and password; deactivated accounts can't sign in. There is no self-registration: accounts are created only by the Central Manager or the operator command. Throttling (security audit S3; values are engineering defaults pending Q-42): - A…  | `THROTTLE` (30), `SIGN_IN_FAILED` (39), `SignInResult` (41), `requiredDelaySeconds` (51), `signIn` (79), `changePassword` (139), `skipPasswordChange` (227)                                                                 |

## `src/server/auth/sso/`

| File          | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                          | Exports (line)                        |
| ------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `complete.ts` | 20    | Shared finish step for any future SSO provider: create or refresh the student from verified claims, then issue the normal database session. Not reachable over HTTP until a real provider exists (TD-01).                                                                                                                                                                                                        | `completeStudentSignIn` (9)           |
| `types.ts`    | 25    | Future NxtWave SSO (AUTHENTICATION.md §5, D-016, TD-01, Q-11). INTERFACE ONLY. The protocol, endpoints, client credentials and claim names are not known yet, so no provider exists in production code and no SSO route is exposed. When the specification arrives, a provider implements this interface; `completeStudentSignIn` then upserts the student (read-only profile, FR-05) and creates the SAME data… | `SsoIdentity` (9), `SsoProvider` (20) |

## `src/server/config/`

| File     | Lines | Purpose                                                                                                                                                                   | Exports (line)            |
| -------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `env.ts` | 101   | Note at line 4: Environment configuration, validated once at first use (DEPLOYMENT_ARCHITECTURE.md §3). Fails fast on missing or unsafe values. Secrets have no defaults. | `Env` (77), `getEnv` (81) |

## `src/server/db/`

| File         | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                          | Exports (line)          |
| ------------ | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| `client.ts`  | 33    | Note at line 7: Single shared connection pool and Drizzle instance (D-009). Created lazily so that importing this module never opens a connection at build time.                                                                                                                                                                                                                                                 | `getDb` (14), `Db` (33) |
| `migrate.ts` | 51    | Applies committed SQL migrations from db/migrations (idempotent). Run with `npm run db:migrate`. Executed as a standalone script (tsx), so it does not import 'server-only' modules. Runs as the table OWNER: MIGRATION_DATABASE_URL, or DATABASE_URL when no separate owner is configured. Afterwards it re-applies db/roles/restricted-app-role.sql, so the restricted runtime role (if it exists) has exactl… | -                       |

## `src/server/db/schema/`

| File           | Lines | Purpose                                                                                                                                                                                                     | Exports (line)                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `access.ts`    | 172   | Access module: people, sessions, sign-in throttling, campus labs and staff assignment.                                                                                                                      | `users` (19), `sessions` (71), `authAttempts` (91), `passwordResetOtps` (107), `labs` (133)                                                                                                                                                                                                                                                                                                                                                          |
| `audit.ts`     | 132   | Audit module: audits + lines (FR-16), versioned day-end checklist (FR-18) and day-end records (FR-17).                                                                                                      | `audits` (20), `auditLines` (46), `checklistVersions` (80), `checklistItems` (93), `dayEndRecords` (111)                                                                                                                                                                                                                                                                                                                                             |
| `borrowing.ts` | 107   | Borrowing module (shared foundation for the Student and Instructor milestones): student requests.                                                                                                           | `studentRequests` (20), `handoverPhotos` (65), `returnPhotos` (87)                                                                                                                                                                                                                                                                                                                                                                                   |
| `enums.ts`     | 42    | PostgreSQL enums generated from the shared contract enumerations (🔒 src/contracts/domain/enums.ts), so the database can only ever hold approved values (e.g. exactly the nine PRD inventory statuses).     | `roleEnum` (26), `accountStatusEnum` (27), `inventoryStatusEnum` (28), `labLifecycleEnum` (29), `requestStatusEnum` (30), `shipmentKindEnum` (31), `shipmentStateEnum` (32), `transferRequestStateEnum` (33), `centralRequestStateEnum` (34), `photoPositionEnum` (35), `photoStepEnum` (36), `photoContentTypeEnum` (37), `historyEventTypeEnum` (38), `auditGroupEnum` (39), `auditMarkEnum` (40), `problemSourceEnum` (41), `flagReasonEnum` (42) |
| `index.ts`     | 11    | Drizzle schema barrel — owned by database-engineer (🔒 contract). See docs/database/SCHEMA.md. Table-level integrity is declared here; cross-row rules (triggers) live in db/migrations/0001_integrity.sql. | -                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `inventory.ts` | 205   | Inventory module: items (catalogue), allocations (tracking unit: one status + one responsible person, D-010), append-only history and photo evidence.                                                       | `items` (33), `allocations` (73), `photos` (140), `historyLines` (166)                                                                                                                                                                                                                                                                                                                                                                               |
| `movement.ts`  | 251   | Movement module: shipments (CM→lab), lab-to-lab transfers and closing-lab hand-backs; transfer requests.                                                                                                    | `shipments` (29), `shipmentLines` (91), `transferRequests` (138), `transferRequestLines` (173), `centralRequests` (198), `centralRequestLines` (235)                                                                                                                                                                                                                                                                                                 |
| `overview.ts`  | 156   | Overview + system: problems (FR-22), alerts (§9), idempotency keys (D-013).                                                                                                                                 | `problems` (22), `problemResolutions` (53), `studentIssues` (78), `alerts` (109), `idempotencyKeys` (125), `issueEvents` (145)                                                                                                                                                                                                                                                                                                                       |

## `src/server/db/seed/`

| File                    | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                         | Exports (line)                                                                                                                                                    |
| ----------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `attach-item-images.ts` | 181   | Idempotent CLI to attach product thumbnails (`/component-images/...`) to existing rows in `items`. Safe for both development and Replit production databases: - Only updates `items.image_url` (never touches quantities, allocations, history, users, or labs). - Skips items that already have `image_url` unless `--overwrite` is passed. - Supports `--dry-run` to preview matches without writing. Usage:… | -                                                                                                                                                                 |
| `cli.ts`                | 51    | Database setup CLI (run via `tsx`; no mock users or demo labs): npm run db:setup-cm Creates the single Central Manager account (NIAT ID: 0, password: admin) npm run db:attach:item-images Matches catalog images from `public/component-images` to items in DB                                                                                                                                                 | -                                                                                                                                                                 |
| `dev-accounts.ts`       | 58    | DEVELOPMENT ONLY: password hashing for seeded accounts and a development Central Manager. The production way to create the first Central Manager is still an open product decision (Q-18, TD-07).                                                                                                                                                                                                               | `ARGON2_OPTIONS` (11), `hashPassword` (13), `INITIAL_STUDENT_PASSWORD` (18), `generateDevPassword` (21), `assertDevelopment` (25), `createDevCentralManager` (37) |

## `src/server/http/`

| File                        | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                           | Exports (line)                                                                                                                                                                                                                                                       |
| --------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `endpoints-audit-lm.ts`     | 43    | `/api/v1/lm/...` endpoints for Lab Manager audits, day-end and lab closure (D-030). Each handler calls ONE application service. The lab always comes from the signed-in account; no request carries a lab id.                                                                                                                                                                                                     | `lmAuditing` (14)                                                                                                                                                                                                                                                    |
| `endpoints-borrowing-is.ts` | 38    | Thin `/api/v1` endpoints for Instructor and Student borrowing commands, reusing the existing approved `borrowingService` (src/server/services/borrowing/borrowing-service.ts) without modifying any backend business rules, state machine, or authorization logic. POST /api/v1/student-requests Student creates a borrowing request (FR-12) POST /api/v1/student-requests/:id/cancel Student ca…                 | `borrowingInstructorStudent` (18)                                                                                                                                                                                                                                    |
| `endpoints-borrowing.ts`    | 41    | `/api/v1` endpoints for Lab Manager hand-over and returns (FR-14, FR-15, D-030). Each handler only reads the request and calls ONE borrowing service function; the route files under src/app/api/v1 re-export these. Instructor and Student steps (approve, reject, accept, start a return) have NO endpoint yet: their modules are not built (D-030 §5). They run only through the shared services from tests …  | `borrowing` (21)                                                                                                                                                                                                                                                     |
| `endpoints-movement-lm.ts`  | 50    | `/api/v1` endpoints for Lab Manager movement and Central Manager requests to campuses (D-030). Same pattern as src/server/http/endpoints.ts: each handler only reads the request and calls ONE application service. Permissions, lab scope, state rules, idempotency and transactions are enforced in the services. GET /central-requests list (CM all campuses; Lab Manager own campus) …                        | `centralRequests` (22), `lmTransfers` (42)                                                                                                                                                                                                                           |
| `endpoints.ts`              | 411   | `/api/v1` endpoints for the Central Manager milestone (docs/api/ENDPOINTS.md). Each handler only reads the request and calls ONE application service; the route files under src/app/api/v1 re-export these. Route names follow docs/architecture/API_CONTRACTS.md §9.                                                                                                                                             | `auth` (64), `overview` (155), `labs` (171), `staff` (203), `students` (238), `stock` (258), `shipments` (319), `transfers` (338), `auditing` (356), `photos` (378)                                                                                                  |
| `handler.ts`                | 342   | The one wrapper every `/api/v1` route uses (SYSTEM_ARCHITECTURE §3, API_CONTRACTS §1–7). In order: request id → CSRF Origin check (non-GET) → session → AuthContext (from the database only) → "must change password" gate → path ids → query keys → body (JSON or multipart, size-limited) → the handler (which only calls an application service) → response envelope. Handlers contain no business rules: per… | `RouteParams` (23), `RouteContext` (24), `RouteHandler` (27), `ApiOptions` (29), `ApiRequest` (49), `ApiResult` (65), `jsonResponse` (74), `errorResponse` (89), `readCookie` (93), `clientIp` (113), `sessionCookie` (152), `clearSessionCookie` (157), `api` (220) |
| `query-keys.ts`             | 2     | Query keys shared by every list endpoint (API_CONTRACTS §5 ListQuery).                                                                                                                                                                                                                                                                                                                                            | `LIST_KEYS` (2)                                                                                                                                                                                                                                                      |
| `runtime.ts`                | 98    | What API handlers need at request time: service deps (db, clock, log), configuration and photo storage. Built lazily on the first request (never at import or build time). Tests install a PGlite runtime with `setHttpRuntimeForTests`; production reads the validated environment (src/server/config/env.ts).                                                                                                   | `HttpConfig` (13), `HttpRuntime` (26), `setHttpRuntimeForTests` (37), `getHttpRuntime` (57)                                                                                                                                                                          |

## `src/server/import/`

| File           | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                           | Exports (line)                                                      |
| -------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `stock-csv.ts` | 109   | Stock file parsing (FR-06, D-018 `StockFileParser`). Product-owner decision 2026-12-02 (Q-23 / TD-06): CSV now; .xlsx is refused with a clear message until the format is decided (D-018 names read-excel-file). Columns (case-insensitive, same as public/samples/*.csv): Name, Quantity, Unit cost (rupees, up to two decimals), Serial or tag number; any other column is kept as an extra column. Row valida… | `StockFileParser` (10), `rupeesToPaise` (33), `csvStockParser` (42) |

## `src/server/import/workbook/`

| File                      | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                     | Exports (line)                                                                                                                                                                                                                                                                                                                                           |
| ------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apply.ts`                | 238   | Writes an import plan into the portal database in ONE transaction (D-031). Uses the existing repositories and every database rule (quantity conservation, holder rules, append-only history). If anything fails, nothing is written. What is written, per product: one item created With Central Manager in the Central Store (one STOCK_CREATED history line), then each source line's quantity moved onto tha…            | `ApplyResult` (26), `batchIdOf` (35), `preflight` (40), `applyPlan` (89)                                                                                                                                                                                                                                                                                 |
| `cli.ts`                  | 173   | Real-data import of a university-wise inventory register (D-031). npm run import:inventory -- --file &lt;workbook.xlsx> [--decisions &lt;decisions.json>] --report-dir &lt;dir> [--write-decisions-template &lt;decisions.json>] [--apply] - Default is a DRY RUN: parse, validate, plan and write the report; nothing is written to the database. - --apply writes the plan in one transaction (see apply.ts) to the data… | -                                                                                                                                                                                                                                                                                                                                                        |
| `university-inventory.ts` | 569   | Parser + planner for university-wise component inventory registers (D-031). RULES ONLY — no company data lives in the codebase. The workbook and the decisions file are read at run time from private paths outside the repository. Source semantics (established from the register itself, D-031): - One worksheet per campus; an optional "INDEX" sheet lists labs and their dispatch status. - "Qty"/"QUANTI…            | `SourceField` (14), `mapHeader` (28), `productKey` (46), `IssueType` (55), `Issue` (70), `SourceLine` (81), `IndexEntry` (98), `ParsedRegister` (104), `parseRegister` (135), `CampusDecision` (332), `Decisions` (347), `PlannedLab` (357), `PlannedProduct` (366), `PlannedLine` (377), `ImportPlan` (386), `buildPlan` (402), `indexCandidates` (543) |
| `xlsx-reader.ts`          | 150   | Minimal, read-only .xlsx reader (no third-party dependency). Reads the workbook's zip container with Node's built-in zlib and returns every sheet's non-empty cells as text. It never writes the workbook. Supported: shared strings, inline strings, numbers, booleans (checkboxes), formula results (cached values), sheet visibility. Not needed for inventory registers and not supported: styles/number fo…            | `XlsxCell` (14), `XlsxSheet` (23), `readXlsx` (95)                                                                                                                                                                                                                                                                                                       |

## `src/server/repositories/`

| File       | Lines | Purpose                                                                                                                                                                                                                                                                                                               | Exports (line)                                                                                                                                                                                                                                                   |
| ---------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts` | 13    | Data repositories — owned by database-engineer. Data access only: no business rules (those live in src/domain and src/server/services). Every write that changes a versioned row checks `expectedVersion`. Append-only tables (history, photos, problems, day-end, checklist versions) have no update/delete methods. | -                                                                                                                                                                                                                                                                |
| `types.ts` | 66    | Note at line 6: Anything that can run queries: the database or an open transaction (PgTransaction extends PgDatabase). Works for node-postgres (production) and PGlite (tests) alike.                                                                                                                                 | `Schema` (4), `DbExecutor` (10), `ConflictError` (13), `NotFoundError` (24), `QuantityError` (33), `dbErrorCode` (42), `dbConstraint` (53), `PG_UNIQUE_VIOLATION` (63), `PG_CHECK_VIOLATION` (64), `PG_RESTRICT_VIOLATION` (65), `PG_FOREIGN_KEY_VIOLATION` (66) |

## `src/server/repositories/access/`

| File                     | Lines | Purpose                                                                                                                                                                                                                                                                    | Exports (line)                                                                                                                                                                                       |
| ------------------------ | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth-records.ts`        | 96    | Session and sign-in throttling queries for authentication (AUTHENTICATION.md §2–3). Added in the API/auth phase at the integration/API engineer's request (see docs/HANDOFF.md). Sessions are deletable (they are not history); auth attempts are throttling records only. | `AuthRecordsRepository` (11), `authRecordsRepository` (36)                                                                                                                                           |
| `password-reset-otps.ts` | 90    | Data access for password recovery OTPs (salted SHA-256 hashes only).                                                                                                                                                                                                       | `PasswordResetOtpRow` (6), `PasswordResetOtpsRepository` (8), `passwordResetOtpsRepository` (33)                                                                                                     |
| `people-and-labs.ts`     | 324   | Note at line 11: Case-insensitive lookup by NIAT ID (primary sign-in identifier for all roles).                                                                                                                                                                            | `UserRow` (5), `LabRow` (6), `SessionRow` (7), `UsersRepository` (9), `usersRepository` (96), `LabsRepository` (208), `labsRepository` (262), `SessionsRepository` (292), `sessionsRepository` (306) |

## `src/server/repositories/audit/`

| File             | Lines | Purpose                                                                                                                                                                                 | Exports (line)                                                                                                                                                                                                                                                             |
| ---------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `records.ts`     | 140   | Note at line 17: Versioned day-end checklist (FR-18). Append-only: a change is always a new version.                                                                                    | `ChecklistVersionRow` (11), `ChecklistItemRow` (12), `DayEndRow` (13), `AuditRow` (14), `AuditLineRow` (15), `ChecklistsRepository` (18), `checklistsRepository` (32), `DayEndRepository` (63), `dayEndRepository` (74), `AuditsRepository` (89), `auditsRepository` (107) |
| `run-records.ts` | 181   | Lab Manager audit run (FR-16): reads and writes for starting, marking and submitting an audit. Lines are frozen by the database once the audit is submitted (migration 0001 section 8). | `AuditListRow` (11), `listAuditsForLab` (22), `AuditLineRecord` (56), `auditLinesWithCost` (70), `findAudit` (102), `lockAudit` (107), `auditableAllocations` (113), `allocationsByIds` (126), `setLineMark` (131), `LabHoldingRecord` (140), `labHoldings` (151)          |

## `src/server/repositories/borrowing/`

| File           | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                    | Exports (line)                                                                |
| -------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `borrowing.ts` | 312   | Borrowing data access (FR-12 – FR-15, D-030): student requests, their allocations and the four handover photos. Data access only: no business rules (those live in src/server/services/borrowing). Every write that changes a versioned row checks the expected version, so the first action wins. `handover_photos` is append-only (trigger in 0004): there are deliberately no update or delete methods. | `StudentRequestRow` (24), `HandoverPhotoRow` (25), `borrowingRepository` (27) |

## `src/server/repositories/inventory/`

| File             | Lines | Purpose                                                                                                                                                                        | Exports (line)                                                                                                                                                               |
| ---------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `allocations.ts` | 160   | Note at line 13: Where a quantity ends up: exactly one status and one responsible person (D-010).                                                                              | `AllocationRow` (11), `Placement` (14), `MoveQuantityInput` (24), `AllocationsRepository` (31), `allocationsRepository` (64)                                                 |
| `history.ts`     | 58    | Note at line 10: Append-only by design: there is deliberately NO update or delete method (FR-20, D-011). The database rejects UPDATE/DELETE/TRUNCATE as well (0001_integrity). | `HistoryRow` (5), `NewHistoryLine` (6), `PhotoRow` (7), `NewPhoto` (8), `HistoryRepository` (14), `historyRepository` (23), `PhotosRepository` (44), `photosRepository` (49) |
| `items.ts`       | 77    | Note at line 19: Creates an item and its first allocation together (both are needed for quantity conservation at commit).                                                      | `ItemRow` (11), `NewItem` (12), `ItemsRepository` (18), `itemsRepository` (36)                                                                                               |

## `src/server/repositories/movement/`

| File                  | Lines | Purpose                                                                                                                                                                                                                                                                                                              | Exports (line)                                                                                                                                                                                                                                                        |
| --------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `central-requests.ts` | 81    | D-030 Central Manager requests to a campus. Data access only: no business rules (those live in src/server/services/movement/central-requests-service.ts). Requests and their lines are never deleted (triggers); lines never change after insert; the header changes once (WAITING → ACTIONED) with a version check. | `CentralRequestRow` (10), `CentralRequestLineRow` (11), `centralRequestsRepository` (13)                                                                                                                                                                              |
| `shipments.ts`        | 198   | Note at line 31: Adds lines after the shipment header exists (allocations are moved with the shipment id first).                                                                                                                                                                                                     | `ShipmentRow` (10), `ShipmentLineRow` (11), `NewShipment` (12), `NewShipmentLine` (13), `TransferRequestRow` (14), `LineReceipt` (16), `ShipmentsRepository` (25), `shipmentsRepository` (52), `TransferRequestsRepository` (121), `transferRequestsRepository` (147) |

## `src/server/repositories/overview/`

| File         | Lines | Purpose                                                                                | Exports (line)                                                                                                                                                                                                               |
| ------------ | ----- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `records.ts` | 110   | Note at line 8: Problems (FR-22). Append-only; resolution lifecycle pending Q-02/Q-31. | `ProblemRow` (5), `AlertRow` (6), `ProblemsRepository` (9), `problemsRepository` (18), `AlertsRepository` (38), `alertsRepository` (43), `IdempotencyClaim` (58), `IdempotencyRepository` (68), `idempotencyRepository` (85) |

## `src/server/repositories/read/`

| File                       | Lines | Purpose                                                                                                                                                                                                                    | Exports (line)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `audits-day-end.ts`        | 145   | Read models for the Audits and Day-End Checklist pages (D-029, FR-16, FR-17, FR-18). Read-only. Audit dates and day-end days are IST calendar days stored as dates, so range filters are plain inclusive date comparisons. | `AuditFilter` (25), `listSubmittedAudits` (33), `DayEndChecklistRecord` (82), `dayEndChecklistRows` (96)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `dashboard.ts`             | 123   | Read models for the Central Manager Home dashboard (D-029, D-030 §2). Read-only, no business rules. Counts here define the sidebar badges too, so Home and the sidebar always agree.                                       | `centralAvailability` (20), `dashboardCounts` (43), `OutstandingCampusRequestRow` (61), `outstandingCampusRequests` (77)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `index.ts`                 | 7     | Read models (queries for screens). Read-only; no business rules. Added in the backend phase at backend-engineer's request; database-engineer reviews (docs/HANDOFF.md).                                                    | -                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `labs-and-people.ts`       | 221   | Read models for labs, closure progress and staff (FR-02 – FR-04, FR-19, W8, W10). Read-only. Added in the backend phase at backend-engineer's request (see docs/HANDOFF.md).                                               | `LabSummaryRecord` (12), `listLabSummaries` (32), `closureState` (93), `allocationsHeldFor` (133), `activeCentralManagerIds` (145), `StaffRecord` (154), `listStaff` (167)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `movement-and-overview.ts` | 756   | Read models for shipments, transfer requests, problems, audits, day-end and Home (FR-08 – FR-11, FR-16 – FR-19, FR-22). Read-only. Added in the backend phase at backend-engineer's request (HANDOFF).                     | `ShipmentFilter` (53), `ShipmentSummaryRecord` (65), `listShipmentSummaries` (92), `shipmentLinesWithItems` (186), `TransferRequestRecord` (197), `listTransferRequests` (215), `centralAvailabilityByItem` (270), `InLabHolderRecord` (292), `inLabHoldersByItem` (300), `ProblemRecord` (332), `listProblems` (345), `AuditSummaryRecord` (392), `listAuditSummaries` (403), `auditLinesWithNames` (455), `dayEndRows` (478), `homeCounts` (503), `alertsFor` (532), `CentralRequestRecord` (543), `listCentralRequests` (566), `InLabAllocationRecord` (644), `inLabAllocationsAtLab` (658), `requestCatalogue` (688), `countIncomingForCentral` (711), `shipmentHistory` (725) |
| `photos.ts`                | 34    | Which labs a photo belongs to, for authorized photo retrieval (API_CONTRACTS §9.11: a photo is readable when it is referenced by a record the caller may read). Read-only. Added in the API/auth phase (see HANDOFF).      | `photoLabIds` (8), `photoReferenceCount` (23)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `stock-and-history.ts`     | 404   | Read models for stock, holders and history (FR-07, FR-20, FR-21). Read-only queries; no business rules. Added in the backend phase at backend-engineer's request (see docs/HANDOFF.md).                                    | `StockFilter` (11), `StockRowRecord` (23), `listStockRows` (54), `unitsByStatus` (115), `HistoryRecord` (131), `listHistory` (161), `StockGroupFilter` (218), `StockGroupAllocationRecord` (257), `listStockGroupAllocations` (285), `listItemAllocationsAtLab` (393)                                                                                                                                                                                                                                                                                                                                                                                                              |

## `src/server/services/`

| File       | Lines | Purpose                                                                                                                                                                                                                                                                                        | Exports (line) |
| ---------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `index.ts` | 16    | Application services (backend-engineer). The only way pages and API handlers read or change data. Every function takes `ServiceDeps` (db, clock, log) and an `AuthContext` built by src/server/auth. Commands return `CommandResult&lt;T>` and run in one transaction with an idempotency key. | -              |

## `src/server/services/audit/`

| File                      | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                           | Exports (line)                           |
| ------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `audit-run-service.ts`    | 356   | Running an audit as a Lab Manager (FR-16, W6). Role and lab come only from the authenticated context. - Start: pick a date (today or earlier, IST). The audit lists every allocation In lab and With student at the lab at that moment (D-010 allocations; quantity split lines stay separate). - Mark: Present or Missing per line, saved as a draft any time (lines stay editable until submit). - Submit: ev…  | `ownLabId` (49), `auditRunService` (134) |
| `checklist-service.ts`    | 68    | Day-end checklist (FR-18). The Central Manager edits one global list: add, rename, reorder or remove. Every save is a NEW version effective from the next IST day (TD-09 / Q-10); today's list and every past day-end record keep the version they used. Nothing is ever overwritten (append-only, D-023).                                                                                                        | `checklistService` (31)                  |
| `closing-view-service.ts` | 97    | Read model for the Lab Manager "Closing" screen (FR-03, W8). Shows what must happen before a Closing lab can be deactivated. Sending items back goes through `handbacksService.ship`; the Central Manager's receipt finishes the deactivation (`labs/closure.ts`). Nothing here changes data.                                                                                                                     | `closingViewService` (42)                |
| `day-end-service.ts`      | 149   | Day-end checklist as a Lab Manager (FR-17, W7). One record per lab per IST day. Today's list is the checklist version in force today (a Central Manager change applies from the next day, FR-18). The day closes only when every item is ticked; the record keeps the version it used and can't be changed afterwards (append-only table). Ticks live on the page until the day is closed: no draft table (see h… | `dayEndService` (70)                     |

## `src/server/services/borrowing/`

| File                   | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                          | Exports (line)                                                                                                                                                                                                                       |
| ---------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `borrowing-service.ts` | 875   | Student borrowing (FR-12 – FR-15, W3, W4) with D-030 four-photo hand-over. Every status change goes through the one state machine (`transition()`, T-06 and T-09 – T-12) inside `runCommand` (idempotency key, one transaction, version checks, one permanent history line per change, first action wins). Authorization comes only from the AuthContext: permission + lab scope, and the state machine re-chec… | `borrowingService` (220), `statusLabel` (875)                                                                                                                                                                                        |
| `schemas.ts`           | 68    | Input schemas for borrowing commands (FR-12 – FR-15, D-030). Kept with the service (not in 🔒 src/contracts) until the orchestrator promotes them. Ids are UUIDs; texts are trimmed and bounded.                                                                                                                                                                                                                 | `CreateStudentRequestInput` (12), `ApproveInput` (18), `RejectInput` (26), `StudentStepInput` (31), `HandOverInput` (34), `CancelHandOverInput` (48), `AcceptReturnInput` (53), `ReturnProblemInput` (59), `BorrowingListQuery` (66) |

## `src/server/services/labs/`

| File              | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                           | Exports (line)                                                          |
| ----------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `closure.ts`      | 31    | Lab closure evaluation, shared by "begin deactivation" (labs service) and hand-back receipt (shipments service). FR-03: a Closing lab becomes Deactivated as soon as nothing blocks it. Product-owner decision 2026-12-02: if nothing blocks when deactivation begins, it finishes at once.                                                                                                                       | `blockersFor` (14), `finishDeactivationIfClear` (19)                    |
| `labs-service.ts` | 372   | Lab management (FR-02, FR-03, FR-19 Labs, W7 – W9). Central Manager only. Labs are never deleted.                                                                                                                                                                                                                                                                                                                 | `AssignStaffResult` (118), `ClosingProgress` (122), `labsService` (128) |
| `reassign.ts`     | 52    | Staff replacement — reassigning inventory (FR-04, W10). Product-owner decision 2026-12-02 (Q-12): everything the outgoing Lab Associate is responsible for at that lab moves to the incoming one — In lab, Reserved for student, Handed over, Reserved for transfer, and In transit or Flagged where they are the sender — all at once, in one transaction, with one permanent history line per allocation. Stat… | `reassignLabHoldings` (12)                                              |

## `src/server/services/lm/`

| File                 | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                          | Exports (line)                               |
| -------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `lm-home-service.ts` | 342   | Lab Manager Home summary and sidebar counts (D-030). Read-only, scoped to ONE lab taken from the context. Each pending-work kind has ONE count query and ONE row query that share a single `where` definition, so the Home card total and the sidebar badge can never disagree (`navCounts` reuses the same count functions). No analytics, no data from other labs, no Central Manager data beyond the request… | `HOME_CARD_ROWS` (49), `lmHomeService` (279) |
| `lm-scope.ts`        | 12    | Note at line 4: The one lab a Lab Manager works in, taken ONLY from the authenticated context (D-014). Any other shape (Central Manager, student, a staff account without a lab) is refused: these services are for a campus.                                                                                                                                                                                    | `labIdOf` (8)                                |

## `src/server/services/movement/`

| File                          | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                           | Exports (line)                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `central-requests-service.ts` | 401   | Central Manager requests to a campus (D-030 §3). Shared domain operations for two roles: - Central Manager: `create` asks one Active campus (with a Lab Manager) for items and quantities, with a reason and optional instructions. Asking moves nothing. - Campus Lab Manager: `prepare` picks In lab stock at their own lab (never student-held, reserved or moving stock) — In lab → Reserved for transfer (…  | `CreateCentralRequestInput` (54), `CreateCentralRequestInput` (63), `PrepareCentralRequestInput` (65), `PrepareCentralRequestInput` (71), `ShipToCentralInput` (73), `ShipToCentralInput` (74), `CentralRequestListQuery` (76), `centralRequestView` (83), `CentralRequestServiceView` (100), `CentralRequestCreated` (102), `CentralRequestPrepared` (109), `centralRequestsService` (119) |
| `handbacks-service.ts`        | 88    | Lab hand-back (FR-03, W8). While a lab is Closing, its Lab Associate ships In lab stock back (T-08; they stay responsible while it travels). The Central Manager receives it through the shared receipt service (shipmentsService.receive): accepted units → With Central Manager (T-04), missing or damaged → Flagged with the Lab Associate still responsible (T-05). Accepting the last item finishes the lab… | `handbacksService` (20)                                                                                                                                                                                                                                                                                                                                                                     |
| `movement-reads-service.ts`   | 123   | Reads for Requests and Movements in progress (CM refinement, D-029). Read-only: opening a request or looking at where an item is held reserves nothing and changes nothing. - Central Store availability per item (used with `classifyRequest` / `lineFulfilment`). - Campuses holding an item In lab (request review; never student-held, reserved or moving stock). - Movements: Central Store shipments and …  | `movementReadsService` (39)                                                                                                                                                                                                                                                                                                                                                                 |
| `shared.ts`                   | 146   | Building blocks shared by shipments, transfers and hand-backs. All run inside the caller's transaction.                                                                                                                                                                                                                                                                                                           | `Pick` (21), `assertDistinctPicks` (28), `moveIntoShipment` (43), `assertPhoto` (91), `alertCentralManagers` (110), `lockWaitingRequest` (128)                                                                                                                                                                                                                                              |
| `shipments-service.ts`        | 420   | Shipments (FR-08) and the shared receipt service (FR-09, FR-11 acceptance, FR-03 hand-back receipt). Send: With Central Manager → In transit (T-01); the CM stays responsible until the lab accepts. Receive (any receiver, one service): per line, accept some units (→ In lab, or → With Central Manager for a hand-back) and flag the rest (→ Flagged, the sender stays responsible, a Problem is recorded).…  | `shipmentEntity` (53), `shipmentSummaryView` (83), `shipFromCentral` (110), `ReceiveResult` (161), `shipmentsService` (176)                                                                                                                                                                                                                                                                 |
| `transfers-service.ts`        | 336   | Transfers (FR-10, FR-11, W5). A Lab Associate asks; the Central Manager declines with a note or goes ahead. Going ahead (or a CM-initiated transfer) reserves In lab stock at the supplying lab (T-07, Reserved for transfer); the supplying Lab Associate marks it shipped (T-13, In transit, they stay responsible); the receiving Lab Associate accepts or flags through the shared receipt service (T-03 / T… | `StartTransferCommand` (82), `transfersService` (87)                                                                                                                                                                                                                                                                                                                                        |

## `src/server/services/overview/`

| File                            | Lines | Purpose                                                                                                                                                                                                                                                                                             | Exports (line)                                                                                                                                                                                             |
| ------------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dashboard-service.ts`          | 147   | Central Manager Home dashboard (D-029, simplified by D-030 §2): decision-oriented reads derived entirely from real records. Read-only. Nothing is stored for the dashboard and nothing is invented: "Supplying campus" is never guessed. Pages refresh on load; there are no live updates (PRD §2). | `campusRequestProgress` (35), `dashboardService` (41)                                                                                                                                                      |
| `follow-up.ts`                  | 85    | No description in the file; see exports.                                                                                                                                                                                                                                                            | `studentFollowUp` (16)                                                                                                                                                                                     |
| `monitoring-service.ts`         | 328   | Central Manager monitoring reads (FR-19, FR-21, FR-22, FR-16 results, FR-17 day-end, §9 alerts). Read-only: nothing here changes data. Pages refresh on load; there are no live updates (§2).                                                                                                       | `monitoringService` (99)                                                                                                                                                                                   |
| `problem-resolution-service.ts` | 235   | Central Manager Problem resolution: list Open/Resolved problems and resolve with a required note (REPAIRED, WRITTEN_OFF, or DISMISSED). Uses the append-only `problem_resolutions` table so `problems` stays immutable.                                                                             | `RESOLUTION_KINDS` (27), `ResolutionKind` (28), `ResolveProblemInput` (30), `ProblemWithResolutionRow` (35), `countOpenProblems` (53), `listProblemsWithResolution` (62), `problemResolutionService` (148) |
| `student-issues-service.ts`     | 329   | No description in the file; see exports.                                                                                                                                                                                                                                                            | `CreateStudentIssueInput` (22), `VerifyStudentIssueInput` (28), `countOpenStudentIssues` (49), `listAllStudentIssues` (140), `studentIssuesService` (205)                                                  |

## `src/server/services/people/`

| File                  | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                            | Exports (line)                                                                                                                                                                                                                                                                                                                             |
| --------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `people-service.ts`   | 333   | People management (FR-04, W10). The Central Manager creates, edits, deactivates and replaces Lab Associates and Instructors. People are never deleted; their name stays on every history line. Role changes are refused (Q-28; also enforced by the database). Duplicate emails are refused. First-password delivery is pending Q-17: no password is created here. | `ResetPasswordRequest` (71), `ReplaceStaffRequest` (80), `DeactivateStaffResult` (85), `ReplaceStaffResult` (90), `peopleService` (97)                                                                                                                                                                                                     |
| `students-service.ts` | 317   | Central Manager student account management: list, create, bulk CSV import, reset password, deactivate. Students sign in with NIAT ID + password (default initial password: 'nxtwave').                                                                                                                                                                             | `StudentListQuery` (26), `StudentListQuery` (30), `CreateStudentRequest` (32), `CreateStudentRequest` (38), `BulkImportStudentsRequest` (40), `BulkImportStudentsRequest` (53), `DeactivateStudentRequest` (55), `ResetStudentPasswordRequest` (56), `StudentAccountSummary` (60), `BulkImportStudentsResult` (71), `studentsService` (82) |

## `src/server/services/photos/`

| File                | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                           | Exports (line)       |
| ------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `photos-service.ts` | 89    | Photos (API_CONTRACTS §9.11, D-017, PRD §8 photo steps). Upload: size and REAL image type are checked (the declared type is not trusted), the object is written once to photo storage, then the metadata row is inserted (outside any domain transaction, §8). An unused photo is harmless and kept. Retrieval: the Central Manager may read any photo; other people only photos attached to records of their ow… | `photosService` (27) |

## `src/server/services/shared/`

| File            | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                           | Exports (line)                                                                                                                  |
| --------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `command.ts`    | 117   | The one way a command runs (docs/backend/TRANSACTION_RULES.md): authorize (by the caller, before) → BEGIN → claim idempotency key → work (locks, versions, domain rules, writes, history, alerts) → store the response → COMMIT. Any error rolls back everything, including the idempotency claim, so a retry runs again cleanly. Deferred database checks (quantity conservation) run at COMMIT; a failure ther… | `CommandResult` (20), `CommandSpec` (23), `requestHash` (50), `runCommand` (60)                                                 |
| `context.ts`    | 57    | What every service needs: a database handle, a clock and a logger. Passed in (never imported globally), so tests run services against PGlite with a fixed clock, and production passes `getDb()`.                                                                                                                                                                                                                 | `ServiceLogEvent` (11), `ServiceDeps` (19), `nowOf` (26), `actorOf` (29), `requirePermission` (46), `requireLabScope` (51)      |
| `errors.ts`     | 148   | Service errors and the single mapping from any thrown error to the API error body (docs/backend/ERROR_HANDLING.md). Messages are plain language (PRD §7): what is wrong, what to do next.                                                                                                                                                                                                                         | `ApiErrorBody` (19), `ServiceError` (21), `toApiError` (64), `safeErrorDetail` (132), `forbidden` (145), `notFound` (147)       |
| `mappers.ts`    | 66    | Small helpers shared by services: input parsing, paging and row → contract mapping.                                                                                                                                                                                                                                                                                                                               | `parseInput` (9), `iso` (21), `isoRequired` (22), `toList` (24), `labEntity` (40), `itemEntity` (55)                            |
| `transition.ts` | 127   | Runs ONE state-machine transition inside the caller's transaction: lock the allocation → compare its version → applyTransition (pure rules) → move or split the quantity → write exactly one permanent history line. Nothing here commits; the surrounding command transaction does, or rolls everything back.                                                                                                    | `newCorrelationId` (28), `labSnapshot` (30), `lockLabs` (39), `TransitionStep` (52), `TransitionResult` (70), `transition` (78) |

## `src/server/services/stock/`

| File                      | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                           | Exports (line)                                                                                                                                                 |
| ------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lab-stock-service.ts`    | 184   | Lab-scoped stock reads for the Lab Manager (D-030). Read-only. The lab is ALWAYS taken from the authenticated context (labIdOf); no query field can choose another lab. Everything here covers allocations at that lab, or moving to it, and history lines that involve it. An item with nothing at the lab answers "not found", the same as an item that does not exist (D-014). The Central Manager keeps usi…  | `labAllocationView` (40), `buildLabStockGroups` (69), `labStockService` (103)                                                                                  |
| `stock-groups-service.ts` | 122   | Stock page, grouped by product (CM refinement, FR-07). Read-only. One row per product with its allocation breakdown. Grouping rule and the meaning of "available" are defined in src/data-access/views-stock.ts (and the SQL product key in src/server/repositories/read/stock-and-history.ts): quantity-tracked items group by item id; serialized units group by exact normalized name + unit cost. Search an…  | `allocationView` (32), `buildStockGroups` (67), `stockGroupsService` (102)                                                                                     |
| `stock-service.ts`        | 464   | Stock management (FR-06, FR-07, FR-20, FR-21). - Create one item or import a file: every row valid, or nothing is saved. - New stock is With Central Manager; with a destination lab it is also shipped in the same transaction (Q-22 decision 2026-12-02: two permanent history lines, one correlation id, shown as one expandable entry). - Correction changes descriptive fields only (Q-07 design proposal):… | `MAX_IMPORT_ROWS` (40), `ImportStockCommand` (42), `CorrectItemCommand` (47), `ImportPreview` (60), `HistoryEntry` (67), `lineView` (74), `stockService` (203) |

## `src/server/storage/`

| File                    | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                          | Exports (line)                                                                                                              |
| ----------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `photo-store.ts`        | 83    | Photo storage (D-017). Write-once: there is NO overwrite and NO delete. Database rows hold a relative storage key, so photo references stay valid across deployments. Drivers: `local` (development and tests only; refused in production by config) and `memory` (tests). The production driver (Replit Object Storage or S3-compatible) is TD-03, decided before first deployment.                             | `PhotoStore` (10), `assertSafeKey` (18), `createLocalPhotoStore` (23), `createMemoryPhotoStore` (53), `sniffImageType` (69) |
| `replit-photo-store.ts` | 62    | Production photo driver: Replit App Storage (TD-03, decided 2026-12-02; D-028). Same write-once contract as every driver: no overwrite and no delete. Keys are server-generated (date + UUID), so two uploads never share a key; `put` still refuses an existing key. Limits (documented in docs/deployment/BACKUP_AND_RECOVERY.md): - App Storage has no object versioning or retention lock, so the bucket's … | `AppStorageClient` (15), `createAppStoragePhotoStore` (31), `connectAppStoragePhotoStore` (58)                              |

## `tests/db/`

| File                           | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                           | Exports (line)              |
| ------------------------------ | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `concurrency.test.ts`          | 100   | Real-PostgreSQL concurrency suite (npm run test:db). Needs TEST_DATABASE_URL pointing at a THROWAWAY database whose name contains "test"; migrations are applied to it. Skipped when the variable is not set (PGlite, used by the integration tests, has a single connection and cannot show two sessions blocking each other).                                                                                   | -                           |
| `qa-concurrency.test.ts`       | 282   | QA phase (2026-12-02): concurrency stress on real PostgreSQL (npm run test:db). Needs TEST_DATABASE_URL pointing at a THROWAWAY database whose name contains "test"; skipped otherwise. Test IDs refer to docs/testing/TEST_CASES.md. Every scenario races several sessions, each on its own connection pool, then checks the QA acceptance criteria: only one incompatible action succeeds; quantities are con…  | -                           |
| `restricted-role.test.ts`      | 236   | Security audit S1 (real PostgreSQL, `npm run test:db`): the application can run as the restricted role `lab_portal_app`, and that role cannot edit, delete or truncate history or evidence, nor disable or drop the triggers that protect them. Needs TEST_DATABASE_URL (a throwaway database whose name contains "test") whose user may create roles and SET ROLE. Skipped otherwise. The role's password is ne… | -                           |
| `services-concurrency.test.ts` | 131   | Real-PostgreSQL concurrency for the application services (npm run test:db). Needs TEST_DATABASE_URL pointing at a THROWAWAY database whose name contains "test". Skipped otherwise (PGlite has a single connection). Two sessions on separate pools send the same stock at the same moment (exactly one wins), and a double-clicked receipt arrives twice with the same idempotency key (applied once, replayed … | -                           |
| `shared-cm.ts`                 | 22    | The one active Central Manager of a real-PostgreSQL test database (migration 0002 allows only one). Reused across runs and suites; created only if missing.                                                                                                                                                                                                                                                       | `activeCentralManager` (10) |

## `tests/e2e/`

| File                 | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                 | Exports (line) |
| -------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `cm-integration.mjs` | 431   | Central Manager browser walkthrough against the REAL database (integration phase). npm run db:migrate && npm run db:seed (fresh database), then npm run dev [E2E_CM_NIAT_ID=0] E2E_CM_PASSWORD=&lt;dev CM password> node tests/e2e/cm-integration.mjs &lt;screenshot-dir> Uses the installed Microsoft Edge (Playwright channel 'msedge'). Every action writes to PostgreSQL, so one-off flows (hand-back receipt, w…   | -              |
| `cm-onboarding.mjs`  | 90    | First-password flow in the browser against the REAL database (Q-17 decision). Not part of `npm test`. [E2E_CM_NIAT_ID=0] E2E_CM_PASSWORD=… E2E_BASE=http://localhost:3000 node tests/e2e/cm-onboarding.mjs CM adds a Lab Associate by NIAT ID (no email) → the initial password is shown → the person signs in with their NIAT ID → is asked to set their own → is then refused the Central Manager area.               | -              |
| `cm-persistence.mjs` | 111   | Persistence checks against the REAL database (integration phase). Not part of `npm test`. [E2E_CM_NIAT_ID=0] E2E_CM_PASSWORD=… E2E_BASE=http://localhost:3000 node tests/e2e/cm-persistence.mjs write &lt;state-file> → signs in, creates a lab and corrects an item through the UI, then verifies them after a browser refresh, navigation, and sign-out + sign-in; checks that nothing is kept in browser storage…    | -              |
| `cm-walkthrough.mjs` | 408   | Central Manager browser walkthrough (frontend phase). Drives a RUNNING dev server with mock data. npm run dev (in another terminal) node tests/e2e/cm-walkthrough.mjs &lt;screenshot-dir> Uses the installed Microsoft Edge (Playwright channel 'msedge'). Mock data is in server memory, so one-off flows (hand-back receipt, waiting requests) are skipped once used up; restart the dev server to res…               | -              |
| `cm-workflows.mjs`   | 177   | Remaining Central Manager workflows in the browser against the REAL database (integration phase). [E2E_CM_NIAT_ID=0] E2E_CM_PASSWORD=… E2E_BASE=http://localhost:3000 node tests/e2e/cm-workflows.mjs Lab edit · staff assignment · staff replacement · empty-lab deactivation and reactivation · stock correction · a stale-state conflict between two tabs (input kept) · add one item · a double-clicked subm…       | -              |
| `ui-audit.mjs`       | 269   | UI/UX + accessibility inspection of the running app against the development seed (UI/UX audit phase). [E2E_CM_NIAT_ID=0] E2E_CM_PASSWORD=… [E2E_BASE=http://localhost:3000] node tests/e2e/ui-audit.mjs &lt;outDir> &lt;label> For 31 Central Manager screens at 1280×800, 1366×768, 1440×900 and 1920×1080: screenshots, horizontal scroll, overflowing cells, sub-12px text, axe-core (WCAG 2.1 A/AA + best practice… | -              |

## `tests/fixtures/`

| File           | Lines | Purpose                                                                                                                                                                                                         | Exports (line)                                          |
| -------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `db-actors.ts` | 109   | Test-only people and labs inserted straight into a test database (never used by production code).                                                                                                               | `insertActors` (7), `Actors` (91), `expectDbError` (94) |
| `test-db.ts`   | 17    | Test database: a fresh in-process PostgreSQL (PGlite, Postgres compiled to WebAssembly) with every committed migration applied. Same SQL, triggers and constraints as production PostgreSQL; single connection. | `createTestDb` (10), `TestDb` (17)                      |

## `tests/integration/api/`

| File                                   | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                 | Exports (line)                                                                                                                                            |
| -------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `api-helpers.ts`                       | 135   | Test-only harness for the `/api/v1` route handlers: a fresh PGlite database, a memory photo store, real accounts with Argon2id passwords, and real sign-in through the API. Requests go through the exact route files under src/app/api/v1 — the same code Next.js runs.                                                                                                                                | `ORIGIN` (18), `PASSWORD` (19), `NOW` (20), `setupApi` (22), `ApiEnv` (74), `cookieFrom` (76), `CallOptions` (81), `call` (95), `json` (124), `PNG` (131) |
| `auth.test.ts`                         | 565   | Note at line 344: Puts the CM back on a must-change password, as a reset would, and signs them in.                                                                                                                                                                                                                                                                                                      | -                                                                                                                                                         |
| `authorization.test.ts`                | 279   | Server-side authorization through the real routes: identity, role and lab come only from the session. Direct API calls can't do anything the UI hides (AUTHENTICATION.md §6, CLAUDE.md §6).                                                                                                                                                                                                             | -                                                                                                                                                         |
| `borrowing-instructor-student.test.ts` | 421   | Cross-role HTTP API integration tests for the complete 4-role borrowing lifecycle (Student → Instructor → Lab Manager → Student → Lab Manager → Central Manager) plus negative & authorization checks for Instructor and Student routes.                                                                                                                                                                | -                                                                                                                                                         |
| `cross-role.test.ts`                   | 307   | Cross-role dependencies of the Central Manager workflows (integration phase). Other roles act with their OWN signed-in accounts and contexts through the same API routes and services: no role switching, no shortcut, no fake approval. Lab Associate steps whose routes arrive in M3 (transfer ship, hand-back ship, audits, day-end) call the shared services with that Lab Associate's AuthContext. | -                                                                                                                                                         |
| `endpoints.test.ts`                    | 516   | Note at line 2: Central Manager endpoints end to end through the real routes: happy paths, validation, conflicts, duplicate submissions, uploads and unexpected database errors.                                                                                                                                                                                                                        | -                                                                                                                                                         |
| `movement-lm.test.ts`                  | 227   | D-030 movement routes through the exact route files: Central Manager requests to a campus, Lab Manager prepare and ship, Lab Manager transfer ship and "ask for items". Each role uses its own signed-in account.                                                                                                                                                                                       | -                                                                                                                                                         |
| `password-recovery.test.ts`            | 437   | No description in the file; see exports.                                                                                                                                                                                                                                                                                                                                                                | -                                                                                                                                                         |

## `tests/integration/db/`

| File                                | Lines | Purpose                                                                                                                 | Exports (line) |
| ----------------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------- | -------------- |
| `append-only.test.ts`               | 256   | No description in the file; see exports.                                                                                | -              |
| `constraints.test.ts`               | 330   | No description in the file; see exports.                                                                                | -              |
| `quantity-and-transactions.test.ts` | 398   | Note at line 54: Ships `qty` from a central allocation to Lab A in one transaction (shipment + split + line + history). | -              |
| `smoke.test.ts`                     | 10    | No description in the file; see exports.                                                                                | -              |

## `tests/integration/lm/`

| File                                | Lines | Purpose                                                                                                                                                                                                                                                                                                                | Exports (line) |
| ----------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `lm-audits-day-end-closing.test.ts` | 558   | Lab Manager cross-role QA (D-030): audits, day-end, lab closure and lab isolation, on a real in-process PostgreSQL (PGlite) with the real services. The Lab Manager and Central Manager act with their OWN contexts; the Student step is the shared engine through the existing fixture. No role switching, no bypass. | -              |

## `tests/integration/qa/`

| File                       | Lines | Purpose                                                                                                                                                                                                                                                                                                   | Exports (line) |
| -------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `requirement-gaps.test.ts` | 355   | QA phase (2026-12-02): scenarios from the mandatory QA list that earlier suites did not cover directly. Test IDs refer to docs/testing/TEST_CASES.md. Real route files and services on a throwaway PGlite database; other roles act through their own test identities (fixtures), never through a bypass. | -              |

## `tests/perf/`

| File          | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                           | Exports (line) |
| ------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `measure.mjs` | 221   | QA performance measurement (2026-12-02). Runs against a QA server whose database holds only fictional seed data. [E2E_CM_NIAT_ID=0] E2E_CM_PASSWORD=… E2E_BASE=http://localhost:3000 node tests/perf/measure.mjs [--scale N] [--label text] Measures API response times (sequential, warm, N samples each) and full page loads in Microsoft Edge. --scale N first adds N CSV imports of 500 fictional items each… | -              |

## `tests/security/`

| File                | Lines | Purpose                                                                                                                                                                                                                                                                                                         | Exports (line) |
| ------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `attacks.test.ts`   | 578   | Security regression tests (security audit, 2026-12-02). Every test attacks the REAL /api/v1 route files against a throwaway in-process PostgreSQL (PGlite) with test identities. Nothing touches a shared database. See docs/audits/SECURITY_AUDIT.md and DATA_INTEGRITY_AUDIT.md for the findings these guard. | -              |
| `hardening.test.ts` | 320   | Regression tests for the security audit fixes S3–S10 (2026-12-02). Real route files, throwaway PGlite. S1 (restricted database role) is covered on real PostgreSQL in tests/db/restricted-role.test.ts.                                                                                                         | -              |

## `tests/unit/contracts/`

| File                | Lines | Purpose                                  | Exports (line) |
| ------------------- | ----- | ---------------------------------------- | -------------- |
| `contracts.test.ts` | 127   | No description in the file; see exports. | -              |

## `tests/unit/deployment/`

| File                        | Lines | Purpose                                                                                                                                                                                                                                                                                                       | Exports (line) |
| --------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `deployment-config.test.ts` | 122   | Deployment readiness (2026-12-02): environment validation and the Replit App Storage photo driver (D-028). The driver is exercised against an in-memory fake of the App Storage client; the real bucket can only be reached from a Replit App, so that check is part of docs/deployment/RELEASE_CHECKLIST.md. | -              |

## `tests/unit/domain/`

| File                          | Lines | Purpose                                                       | Exports (line) |
| ----------------------------- | ----- | ------------------------------------------------------------- | -------------- |
| `fulfilment.test.ts`          | 41    | No description in the file; see exports.                      | -              |
| `portal-enhancements.test.ts` | 38    | No description in the file; see exports.                      | -              |
| `recovery.test.ts`            | 36    | No description in the file; see exports.                      | -              |
| `rules.test.ts`               | 196   | No description in the file; see exports.                      | -              |
| `transitions.test.ts`         | 501   | Note at line 63: One valid input per table row (T-01 – T-17). | -              |

## `tests/unit/frontend/`

| File                        | Lines | Purpose                                                                                                                                                                                           | Exports (line) |
| --------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `http-client.test.ts`       | 98    | The browser command client (src/data-access/client.ts): request shape, idempotency key, error envelopes, empty and non-JSON responses, network failures. fetch is stubbed; no server is involved. | -              |
| `presenters.test.ts`        | 83    | No description in the file; see exports.                                                                                                                                                          | -              |
| `request-flow.test.ts`      | 79    | No description in the file; see exports.                                                                                                                                                          | -              |
| `shell-primitives.test.ts`  | 47    | Note at line 2: Shell primitives: NotificationBadge text/hiding, Table truncation helper classes. Server-rendered, no DOM.                                                                        | -              |
| `views-lm-movement.test.ts` | 39    | No description in the file; see exports.                                                                                                                                                          | -              |

## `tests/unit/import/`

| File                           | Lines | Purpose                                                                                                      | Exports (line) |
| ------------------------------ | ----- | ------------------------------------------------------------------------------------------------------------ | -------------- |
| `university-inventory.test.ts` | 267   | Real-data importer (D-031) — verified with SYNTHETIC registers only. No company data is used or stored here. | -              |

## `tests/unit/services/`

| File                                 | Lines | Purpose                                                                                                                                                                                                                                                                                                                                                                                                   | Exports (line)                                                                                                                                                                                                 |
| ------------------------------------ | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `audits-day-end.test.ts`             | 163   | Note at line 24: Inserts a submitted audit for a lab with one line marked as given.                                                                                                                                                                                                                                                                                                                       | -                                                                                                                                                                                                              |
| `borrowing.test.ts`                  | 713   | Student borrowing with D-030 four-photo hand-over (FR-12 – FR-15, W3, W4). Instructor and Student steps run through the SAME shared services with their own AuthContexts (no role switching; their screens are later modules).                                                                                                                                                                            | -                                                                                                                                                                                                              |
| `central-requests.test.ts`           | 649   | D-030 Central Manager requests to a campus, and Lab Manager movement steps (incoming receipt, transfer ship). Every role's step runs through the SAME shared services with that role's own AuthContext — no role switching.                                                                                                                                                                               | -                                                                                                                                                                                                              |
| `dashboard.test.ts`                  | 295   | Note at line 26: Inserts an ACTIONED request to Lab A with a LAB_TO_CENTRAL shipment in the given state (test fixture).                                                                                                                                                                                                                                                                                   | -                                                                                                                                                                                                              |
| `helpers.ts`                         | 194   | Test-only setup for service tests: a fresh PGlite database with every migration, real people and labs, and real AuthContexts built from the permissions contract. Nothing here ships in production code. Other roles' steps (Lab Associate, Instructor, Student) run through the SAME services and state machine with their own contexts — there is no role switching or bypass (SYSTEM_ARCHITECTURE §8). | `NOW` (22), `contextFor` (24), `setup` (39), `Env` (72), `key` (74), `ok` (76), `failsWith` (84), `createStock` (91), `allocationsOf` (110), `unitsByStatus` (114), `lendToStudent` (122), `insertPhoto` (180) |
| `labs-and-people.test.ts`            | 636   | No description in the file; see exports.                                                                                                                                                                                                                                                                                                                                                                  | -                                                                                                                                                                                                              |
| `lm-home-stock.test.ts`              | 379   | Lab Manager Home, sidebar counts and lab-scoped Stock (D-030, Agent 2). Runs the real services against PGlite. Other roles' steps (Instructor approval, student hand-over and return) use the shared fixtures in helpers.ts.                                                                                                                                                                              | -                                                                                                                                                                                                              |
| `monitoring-and-reliability.test.ts` | 360   | No description in the file; see exports.                                                                                                                                                                                                                                                                                                                                                                  | -                                                                                                                                                                                                              |
| `movement-d029.test.ts`              | 399   | D-029 movement rules: Central Store fulfilment of a Lab Associate request, the immutable movement note, and a campus-to-campus transfer carried through to a partial acceptance. Lab Associate steps (ship, accept, flag) run only here, through the SAME services with a Lab Associate AuthContext — there is no UI path for them.                                                                       | -                                                                                                                                                                                                              |
| `read-scope.test.ts`                 | 115   | Read scoping (D-014): permissions shared by several roles (shipment.read, item.history.read, audit.read, studentLog.read, home.read) must never expose other labs' or other people's data.                                                                                                                                                                                                                | -                                                                                                                                                                                                              |
| `shipments.test.ts`                  | 349   | No description in the file; see exports.                                                                                                                                                                                                                                                                                                                                                                  | -                                                                                                                                                                                                              |
| `stock.test.ts`                      | 230   | No description in the file; see exports.                                                                                                                                                                                                                                                                                                                                                                  | -                                                                                                                                                                                                              |
| `transfers.test.ts`                  | 331   | Note at line 28: Puts `quantity` units In lab at Lab A (shipped by the CM, accepted by Lab A's Lab Associate).                                                                                                                                                                                                                                                                                            | -                                                                                                                                                                                                              |
