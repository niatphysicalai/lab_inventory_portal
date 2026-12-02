# Test Plan — Central Manager module (QA phase)

Date: 2026-12-02 · Owner: Lead QA Engineer · Source of truth: `Lab Inventory Portal — PRD.pdf` (1 Dec 2026), `CLAUDE.md`.

## 1. Scope
**In scope:** the Central Manager (CM) module and the shared architecture it relies on: auth, access layer, status engine, history, photos and data integrity.
**Out of scope:** the Lab Associate, Instructor and Student screens, which aren't built yet (CLAUDE.md §5).

Where a CM workflow needs another role to act, that step is verified through the **shared domain contract**: real services called with that role's own test identity, on a throwaway database. These results are reported separately as **"verified through fixtures"**, never as completed end-to-end workflows.

## 2. Environments and data
| Level | Environment | Data |
|---|---|---|
| Unit, service, API integration, security | Vitest `unit` project; in-memory PGlite, a fresh database per test | Fictional fixtures (`example.org`) |
| Real PostgreSQL (concurrency, restricted role) | Vitest `db` project; Docker PostgreSQL 17, database `lab_portal_test` (name must contain "test") | Fictional, created per run |
| Browser E2E and performance | `next dev` on the QA database **`lab_portal_qa`** (recreated per run, app connects as the restricted role `lab_portal_app`), Microsoft Edge via Playwright | Development seed: 40 labs, 158 people, 145 items (all fictional). Scaled run adds fictional CSV imports |

The product owner's development database `lab_portal` is never used by QA. No external NxtWave system is contacted. NxtWave SSO isn't integrated, so student sign-in isn't tested.

## 3. Test types and where they live
| Type | Location | Command |
|---|---|---|
| Unit (domain state machine, contracts, components) | `tests/unit/**` | `npm test` |
| DB integration (constraints, triggers, append-only) | `tests/integration/db/**` | `npm test` |
| API integration, authorization, cross-role contract | `tests/integration/api/**` | `npm test` |
| QA requirement gaps | `tests/integration/qa/**` | `npm test` |
| Security and negative tests | `tests/security/**` | `npm test` |
| Concurrency and restricted role (real PostgreSQL) | `tests/db/**` | `npm run test:db` (needs `TEST_DATABASE_URL`) |
| Browser E2E, persistence, regression | `tests/e2e/*.mjs` (standalone Playwright scripts, Edge) | `E2E_CM_PASSWORD=… E2E_BASE=… node tests/e2e/<script>.mjs` |
| Performance | `tests/perf/measure.mjs` | `E2E_CM_PASSWORD=… node tests/perf/measure.mjs [--scale N]` |

## 4. Entry and exit criteria
**Entry:** `npm run verify` is green; migrations apply to a fresh database; the seed loads.

**Exit:**
- every mandatory scenario has an executed test with a recorded result;
- every failure is either fixed and re-tested, or logged in `BUG_REPORT.md` with an owner;
- the regression suite has been re-run after fixes;
- performance is measured at seed scale and at a scaled dataset.

**Release readiness:** QA can't declare the module release-ready while a critical or high-severity issue is open. That includes S2, backups (see `docs/audits/SECURITY_AUDIT.md`).

## 5. Concurrency acceptance criteria (applied in `tests/db/qa-concurrency.test.ts`)
- Of several incompatible actions, exactly one succeeds. The rest get `ITEM_CHANGED` ("the item has changed").
- Total quantity is conserved and never negative.
- Every allocation has one valid status and one responsible person.
- History lines equal the committed operations: losers write none.
- Losers leave no partial rows behind (no extra shipments or lines).

## 6. Reporting
- `TEST_CASES.md`: case ID, PRD requirement, preconditions, steps, expected result, automation reference.
- `TEST_RESULTS.md`: actual result, Pass/Fail/Blocked and evidence for each executed run. Unexecuted tests are marked **Not run**, never Pass.
- `BUG_REPORT.md`: defects with severity, owner and status.
- `PERFORMANCE_REPORT.md`: measured timings only. The PRD sets no numerical performance target.
