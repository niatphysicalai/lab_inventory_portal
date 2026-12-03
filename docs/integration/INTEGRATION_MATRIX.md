# Integration Matrix — Central Manager module

Status: **Integrated 2026-12-02. Awaiting integration review.**
Every Central Manager screen now reads from PostgreSQL through the application services and changes data only through `/api/v1`.
- **Reads:** server-rendered pages use `src/data-access/server.ts` → `service-source.ts`, which calls the services with the signed-in account's AuthContext.
- **Commands:** the browser uses `src/data-access/client.ts`, an HTTP client with an idempotency key per user intent.
- **Mock data:** remains only for unit tests and the development seed (decision 2026-12-02). There is no runtime switch and no fallback.
- **After a command:** the screen calls `router.refresh()`, and the server re-reads the database. There are no sockets and no polling (PRD §2).

## Verification legend
- **BW:** `tests/e2e/cm-integration.mjs`, browser walkthrough in Microsoft Edge against the dev server on real PostgreSQL 17 (Docker), seeded with the 40 fictional labs. **67/67 passed** on the final code.
- **WF:** `tests/e2e/cm-workflows.mjs`, the remaining workflows in the browser. **11/11 passed.**
- **ON:** `tests/e2e/cm-onboarding.mjs`, the first-password flow. **7/7 passed.**
- **PS:** `tests/e2e/cm-persistence.mjs`: refresh, navigation, sign-out and sign-in, browser storage. **9/9 passed.** Application restart verified separately (§3).
- **IT:** Vitest integration tests on PGlite. `tests/integration/api/*` call the real route files; `cross-role.test.ts` covers other roles' steps. Part of `npm run verify`: **250/250 passed.**
- **PG:** `tests/db/*`, real-PostgreSQL concurrency. **3/3 passed.**

## 1. Screens
| Screen / UI action | API operation | Backend service | Database effect | Verified |
|---|---|---|---|---|
| **Sign-in** (S-00): email + password | `POST /auth/sign-in` | `signIn` (auth) | `auth_attempts` row; `sessions` row (token hash) | BW (field errors, wrong password, success), IT |
| Sign-in with a temporary password → "Set a new password" | `POST /auth/change-password` | `changePassword` | `users.password_hash`, `must_change_password=false`; other sessions deleted | ON, IT |
| **Sign out** (header) | `POST /auth/sign-out` | `destroySession` | `sessions` row deleted | BW, PS |
| Page access `/cm/**` | — (server guard) | `resolvePageAccess` | reads `sessions` + `users` | BW (unauthenticated redirect), ON (wrong role refused), IT |
| **Home** (S-01): pending work, alerts | read | `monitoringService.home` | reads transfer requests, flagged stock, closing labs, day-end, alerts | BW (4 links as designed), IT cross-role (counts) |
| Header **item search** | `GET /stock?q=` | `stockService.list` | read | BW (status + holder in results, one click to item) |
| **Labs** list / filter | read | `labsService.list` | read | BW |
| Lab detail tabs (Items, Staff, Audits, Day-end, History) | read | `labsService.get`, `history`, `monitoringService.audits/dayEnd` | read | BW |
| **Create lab** | `POST /labs` | `labsService.create` | `labs` row | BW (validation, duplicate college with design wording, created), PS |
| **Edit lab** | `PATCH /labs/:id` | `labsService.update` | `labs` (version + 1) | WF |
| **Assign staff** (Staff tab › Change staff) | `PUT /labs/:id/staff` | `labsService.assignStaff` | `labs`; when the LA changes, held `allocations.responsible_user_id` + one `RESPONSIBILITY_REASSIGNED` history line each | WF, IT |
| **Deactivate lab** | `POST /labs/:id/deactivate` | `labsService.beginDeactivation` | `labs.lifecycle` CLOSING (or DEACTIVATED at once if empty) + alert to the LA | BW (closing blockers; empty lab → Deactivated with the accurate message), WF, IT |
| **Reactivate lab** | `POST /labs/:id/reactivate` | `labsService.reactivate` | `labs.lifecycle` ACTIVE | WF |
| **People** list / detail | read | `peopleService.list/get` | read | BW |
| **Add person** → one-time password dialog | `POST /staff` | `peopleService.create` | `users` row (Argon2id hash, must change) | BW (duplicate email with design wording), ON |
| Person › New temporary password | `POST /staff/:id/reset-password` | `peopleService.resetPassword` | `users.password_hash`; sessions deleted | IT (route); button present on the person page (not driven in the browser) |
| **Deactivate person** | `POST /staff/:id/deactivate` | `peopleService.deactivate` | `users.status` DEACTIVATED; sessions deleted | BW, WF, IT |
| **Replace staff** (wizard) | `PUT /labs/:id/staff` then `POST /staff/:id/deactivate` | `assignStaff` (+ reassignment) | as assign staff + old account deactivated | WF (review copy, new LA shown, old account kept as Deactivated), IT |
| **Stock** list, filters, selection | `GET /stock` (pages read server-side) | `stockService.list` | read | BW (status filter, selection bar) |
| **Upload stock** (CSV) | `POST /stock/imports/preview`, `POST /stock/imports` | `previewImport`, `importStock` | items + allocations + `STOCK_CREATED` history (+ shipment if destination), all-or-nothing | BW (invalid file: row errors, nothing saved; valid file saved and searchable), IT (Excel 415, oversize 413) |
| **Add one item** | `POST /items` | `stockService.createItem` | item + allocation + history | BW (validation), WF (success; **double-clicked confirm creates exactly one**) |
| **Correct item** | `PATCH /items/:id` | `stockService.correct` | `items` (version + 1) + `STOCK_CORRECTED` line | WF (saved, shown in history; **stale second tab gets "changed first", nothing saved, typed input kept**) |
| **Item details and history** | read (`?grouped=true` on the API) | `stockService.get`, `historyLines` | read | BW (Where it is, history, problem link opens the entry) |
| **Send to lab** (wizard, prefilled from selection) | `POST /shipments` | `shipmentsService.create` | split/move allocations → In transit; shipment + lines; history; alert to the LA | BW (prefill, sent, appears in Open shipments), IT, PG (two sessions race) |
| **Incoming hand-back** receipt (accept / flag + photo) | `POST /photos`, `POST /shipments/:id/receive` | `photosService.upload`, `shipmentsService.receive` | photo object + `photos` row; allocations → With CM / Flagged; problem; alert; shipment COMPLETED; lab may become Deactivated | BW (reason and note required, real PNG uploaded, received, "stays Closing", flag in Problems, photo shown on the item history), IT cross-role |
| **Transfer requests**: decline | `POST /transfer-requests/:id/decline` | `transfersService.decline` | request DECLINED + note | BW (note required, declined + toast), IT |
| **Start a transfer** (from a request or new) | `POST /transfers` | `transfersService.start` | allocations → Reserved for transfer; RESERVED shipment; request ACTIONED; alert | BW, IT (student-held items refused), IT cross-role (ship + accept) |
| **Problems** | read | `monitoringService.problems` | read | BW |
| **Audits** list / detail, photo viewer | read; `GET /photos/:id` | `monitoringService.audits/audit`, `photosService.get` | read | BW (both groups; seed photos without files show "can't be shown right now"), IT cross-role |
| **Day-end** (Audits › Day-end) | read | `monitoringService.dayEnd` | read | BW (not-closed filter), IT cross-role |
| **Checklist settings** | `PUT /checklist` | `checklistService.update` | new `checklist_versions` + items from tomorrow | BW (save disabled until changed; saved for tomorrow), IT |
| **Student log** | read | `monitoringService.studentLog` | read | Manual HTTP check on the real DB (page 200 with the student's name); IT (scoping). Not in BW |

## 2. Cross-screen consistency
- **One allocation, every screen:** after a Lab Associate accepts a shipment, the item detail, the stock list (In lab filter), the lab's units held and the screen data source all show the same status, quantity and holder (IT `cross-role.test.ts`).
- **Home matches its target screens:** Home's counts match the target lists; e.g. "1 of 2 active labs · Lab B" matches the day-end screen (IT).
- **Every step of an item's history:**
  - **Hand-back:** the problem appears in Problems, and its link opens that item's history entry (BW).
- **Sidebar badges:** the Incoming and Transfer requests counts come from the same queries and refresh on the next page load (BW).

## 3. Persistence (real PostgreSQL)
| Check | Result |
|---|---|
| Browser refresh | PASS (lab page after reload) |
| Navigation away and back | PASS |
| Sign-out → protected page needs a session → sign in again → data still there | PASS |
| **Application restart** | PASS: production build (`next start`, port 3100, same database). A record created earlier was found; the server was stopped and started again; the record was found again, and **a session created before the restart was still valid** (sessions live in the database). Run on the build before the final copy-only screen changes. |
| Browser storage | PASS: no `localStorage` or `sessionStorage` keys. The only cookie is `lip_session` (HttpOnly), unreadable by page scripts. |

## 4. Defects found and fixed during integration
1. **Server actions removed:** the temporary server-action transport (D-022) is gone. The header's sign-out form used a server action; it's now a client button calling the API.
2. **Home links:** they didn't match the approved design (one pointed at a non-existent `/cm/day-end`). They now follow S-01.
3. **Problems link:** it pointed at `/cm/stock/:id`. It now opens `/cm/items/:id?entry=…#history`.
4. **Hand-back receipt confirmation:** it was replaced by "already received" as soon as the page refreshed from the database. The editor now stays mounted and keeps the confirmed result.
5. **Duplicate messages:** college, email, Lab Associate and serial lacked the designed wording and field errors. Now aligned with SCREEN_SPECIFICATIONS.
6. **One-time password:** it was never shown after adding a person, so the person couldn't sign in. Added the one-time dialog and a "New temporary password" button (Q-17 decision).
7. **Out-of-date copy:** screens still said "awaiting a product decision" for Q-12, Q-17, Q-22 and Q-29, now decided. Updated; Q-06, Q-07 and Q-21 notes remain because those are still open.
8. **Empty-lab deactivation message:** the toast said "is closing" when an empty lab was Deactivated straight away. Now accurate.
9. **Database pool:** it had no error listener, so a dropped idle connection would have crashed the server process. Added.
10. **Seeded photo records:** they have no image files. The thumbnail showed a broken image; it now says the photo can't be shown.
11. **Test suite reliability:** too many in-process databases started at once on a 16-core machine. Vitest workers are capped at 6.
