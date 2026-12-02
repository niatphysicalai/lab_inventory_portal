# Backend Services

Status: **Backend phase, 2026-12-02. Awaiting review.** Owner: backend-engineer (main session).
Entry point: `src/server/services/index.ts`. Every function takes `(deps: ServiceDeps, ctx: AuthContext, …)`:
- `deps = { db, clock?, log? }`: the database (production `getDb()`, tests PGlite), an injectable clock and a structured logger.
- `ctx`: built by `src/server/auth` from the session (integration-engineer). Role and lab scope come **only** from it, never from input.

Commands return `CommandResult<T> = { ok: true, data, replayed } | { ok: false, error }` (error = the API error body, `docs/backend/ERROR_HANDLING.md`) and take an `Idempotency-Key`. Reads return data, or `null` for not found / out of scope, and throw `ServiceError('FORBIDDEN')` without the permission.
Nothing is wired to API routes or screens yet. The frontend still uses the mock (`src/data-access`). The API phase connects them.

## 1. Services and PRD requirements
| Service | Function | Kind | PRD | Notes |
|---|---|---|---|---|
| **labsService** | `list`, `options`, `get` | read | FR-02, FR-19 | Summary: staff, units held, latest submitted audit, day closed today |
| | `closingProgress`, `listClosing` | read | FR-03, W8 | Blockers: units held (any status, incl. Flagged hand-backs), incoming, open student requests |
| | `create` | command | FR-02 | One lab per college (`DUPLICATE`) |
| | `update` | command | FR-02 | Name, college name, location. College key is HOLD (Q-21) |
| | `assignStaff` | command | FR-02, W10 | Active person of the right role. One lab per Lab Associate. Instructors may cover many labs. **Replacing an LA moves everything they hold for the lab (Q-12 decision)** |
| | `beginDeactivation` | command | FR-03, W8, §9 | Active → Closing; alert to the lab's LA. **Finishes at once if nothing blocks (decision 2026-12-02)** |
| | (automatic finish) | — | FR-03 | In `shipmentsService.receive` of a hand-back: Closing → Deactivated when the last blocker clears |
| | `reactivate` | command | W9 | Deactivated → Active only (Closing → Active is Q-37, not built) |
| **peopleService** | `list`, `get` | read | FR-04 | `get` includes units the person is responsible for |
| | `create` | command | FR-04 | Lab Associate or Instructor; unique email (case-insensitive). No password created (Q-17) |
| | `update` | command | FR-04 | Name, email. A role change is refused (Q-28) |
| | `deactivate` | command | FR-04, W10 | Never deletes; ends sessions; **returns warnings** (units held, labs) (Q-29 decision: allowed with a warning) |
| | `replace` | command | W10 step 3 | Same role, active replacement; every lab the person covers; LA holdings reassigned (Q-12) |
| **stockService** | `list` | read | FR-07 | Search name / serial; filter lab, status(es), holder, central store |
| | `get`, `currentHolders` | read | FR-07 | Item + every allocation with its one status and one responsible person |
| | `historyLines` | read | FR-20, FR-21 | Permanent lines, newest first |
| | `historyEntries` | read | FR-20, **Q-22 decision** | Same lines grouped per command: one entry with a headline that expands into its lines |
| | `previewImport` | read | FR-06 (CA-10) | Dry run: validates every row and serial, saves nothing |
| | `importStock` | command | FR-06 | Whole file or nothing; every row error reported. Optional destination lab |
| | `createItem` | command | FR-06 | Same rules as one import row |
| | `correct` | command | FR-07, Q-07 | Name, unit cost, serial/tag, extra columns. **Never quantity, status, holder or lab.** One `STOCK_CORRECTED` history line |
| **shipmentsService** | `list`, `get` | read | FR-08, FR-19 | Units sent / received, item summary; lab staff see their lab only |
| | `create` | command | FR-08, W2, §9 | With Central Manager → In transit (T-01); CM stays responsible; alert to the receiving LA. Target: Active lab with an LA (Q-27 decision) |
| | `receive` (**shared receipt service**) | command | FR-09, FR-11, FR-03, §9 | Receiving LA (CM shipments, transfers) or CM (hand-backs). Per line: accept (T-02/T-03/T-04) and/or flag (T-05). Partial receipt splits. Problem + CM alert per flagged line. Lines received once (first wins) |
| **transfersService** | `listRequests`, `getRequest` | read | FR-10, FR-19 | Oldest waiting first; lab staff see their own lab's |
| | `createRequest` | command (shared, LA) | FR-10, §9 | Moves nothing; alert to the CM |
| | `decline` | command | FR-11 | Note required; first decision wins |
| | `start` | command | FR-11, W5, §9 | In lab → Reserved for transfer (T-07). With a request: request → actioned. Student-held/reserved → `ITEM_WITH_STUDENT`. Alert to the supplying LA |
| | `ship` | command (shared, source LA) | FR-11, §9 | Reserved for transfer → In transit (T-13); sender stays responsible; alert to the receiving LA |
| **handbacksService** | `listIncoming` | read | FR-03, W8 | Hand-backs In transit to the CM |
| | `ship` | command (shared, LA of a Closing lab) | FR-03, §9 | In lab → In transit (T-08); alert to the CM |
| **checklistService** | `get` | read | FR-18 | Version in force on a day (default today, IST) |
| | `update` | command | FR-18 | Add / rename / reorder / remove as one list → **new version from tomorrow**; history kept; empty list refused (Q-33) |
| **monitoringService** | `home` | read | FR-19, §9 | CM only: transfer requests to decide, flagged items, labs closing, labs not closed today; latest alerts |
| | `stockOverview` | read | FR-19 | Units per status, units held per lab |
| | `problems` | read | FR-22 | Read-only list (resolution is Q-02/Q-31) |
| | `audits`, `audit` | read | FR-16, FR-19 | Submitted audits with Missing counts (in-progress is Q-46) |
| | `dayEnd` | read | FR-17, FR-19 | Each lab: closed or not, with the checklist version used |
| | `studentLog` | read | FR-21 | Holdings + history; scoped (student: self; staff: own labs) |

**Shared cross-role operations** implemented now (needed to verify CM flows, SYSTEM_ARCHITECTURE §8): receipt (LA), transfer request (LA), transfer ship (LA), hand-back ship (LA). Their routes and screens come in the LA milestone. Borrowing transitions (T-06, T-09 – T-12) exist in the state machine and are exercised by test fixtures only. There are no borrowing services yet.

## 2. Not built (undefined in the PRD — never invented)
Leaving Flagged / resolving problems (Q-02, Q-16, Q-31) · cancel or recall of shipments and transfers (Q-35) · Closing → Active (Q-37) · status change after an audit Missing or a bad return (Q-03) · first password / reset (Q-17) · editing a lab's college key (Q-21) · partial fulfilment of a transfer request from several labs (Q-40).

## 3. Product-owner decisions applied (2026-12-02, recorded as D-024)
| Question | Decision | Where |
|---|---|---|
| Q-12 reassignment scope | All lab-held items of the outgoing LA, all at once, one history line per allocation | `labs/reassign.ts` |
| Q-27 shipment targets | Active lab with a Lab Associate (matches the mock) | `domain/inventory/transitions.ts` `requireReceivable` |
| Q-29 deactivating staff | Allowed, with a warning listing units held and labs | `peopleService.deactivate` |
| Empty lab at deactivation | Finishes at once when nothing blocks | `labs/closure.ts` |
| Q-22 creation history | Each step its own permanent line (no step skipped); shown as **one expandable entry** per command (`historyEntries`) | `domain/inventory/history-groups.ts` |

## 4. Files
`src/domain/{errors,time}.ts`, `src/domain/inventory/{transitions,history-groups}.ts`, `src/domain/labs/lifecycle.ts`, `src/domain/movement/receipt.ts`, `src/domain/stock/import-rows.ts`, `src/domain/audit/checklist.ts` · `src/server/services/shared/{command,context,errors,mappers,transition}.ts`, `labs/{labs-service,closure,reassign}.ts`, `people/people-service.ts`, `stock/stock-service.ts`, `movement/{shared,shipments-service,transfers-service,handbacks-service}.ts`, `audit/checklist-service.ts`, `overview/monitoring-service.ts`, `index.ts` · `src/server/alerts/alerts.ts` · read models `src/server/repositories/read/*` (database-engineer's area, added at backend's request; see HANDOFF).
