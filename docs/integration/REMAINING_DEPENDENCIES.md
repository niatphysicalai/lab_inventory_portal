# Remaining Dependencies — after Central Manager integration (2026-12-02)

Two lists kept apart (CLAUDE.md §5): what is **verified CM implementation**, and what still needs **real cross-role integration** once other modules exist.

## 1. Workflows that need other roles' modules (verified today only through tests)
The other roles' steps run through the same services and state machine, using their own accounts and AuthContexts in automated tests: `tests/integration/api/cross-role.test.ts`, `tests/unit/services/*`. No role switching, shortcut or fake approval exists in the app.

| Workflow | CM side (built, browser-verified) | Other role's step | Tested today by | Needs (milestone) |
|---|---|---|---|---|
| Shipment receipt | Send to lab; Open shipments | Receiving LA accepts or flags: `POST /shipments/:id/receive` (route exists, the service enforces the LA) | API test with a signed-in LA (accept moves the holder; flag keeps the sender) | LA receive screen (M3) |
| Transfer shipment | Start a transfer (RESERVED) | Supplying LA marks shipped: `transfersService.ship` (no route yet) | Service with LA context, then the receiving LA accepts through the API | LA route `POST /transfers/:id/ship` + screen (M3) |
| Transfer acceptance | Transfer appears In transit | Receiving LA accepts | API test as LA | LA screen (M3) |
| Transfer request | Decline / go ahead | LA raises a request: `transfersService.createRequest` (no route yet) | Service with LA context; requests in the seed | LA route `POST /transfer-requests` + screen (M3) |
| Lab hand-back | Deactivate; Incoming; receive; lab becomes Deactivated | LA ships back: `handbacksService.ship` (no route yet) | Service with LA context, CM receives through API → Deactivated | LA route `POST /labs/:id/handbacks` + screen (M3) |
| Audit results | Audits list and detail, Missing counts, Home | LA runs and submits audits | Repository fixtures (audit + lines + submit) read through API | Audit services + screens (M3), ₹5,000 photo rule (Q-05) |
| Day-end records | Day-end monitoring, Home "not closed" | LA closes the day | Repository fixtures read through API | Day-end service + screen (M3) |
| Student-held stock blocks closure | Closing blockers on the lab page | Instructor approves, LA hands over (photo), student accepts | State-machine fixture `lendToStudent` (T-06, T-09, T-10), then API shows the WITH_STUDENT blocker | Borrowing services + screens (M4/M5) |
| Student log | Student log page | Students exist through NxtWave SSO | Seeded students | SSO provider (TD-01, Q-11, M5) |

## 2. Open product questions still shown on screens (not invented)
- **Q-07** which fields a stock correction may change: the design proposal is applied (descriptive fields only), and the screen says it awaits a decision.
- **Q-21** changing a lab's college: refused.
- **Q-06** closure of reserved, handed-over or returned items: shown as blockers.
- **Q-02 / Q-16 / Q-31** resolving Flagged items and Problems: read-only.
- **Q-35** cancel or recall: none.
- **Q-37** Closing → Active: none.
- **Q-09 / Q-10** day boundary IST: applied, not confirmed.
- **Q-23** `.xlsx`: refused with "Save as CSV".
- **Q-42** password and lockout values: engineering defaults.

## 3. Before the first deployment (blocking)
- **TD-03 production photo storage driver** (Replit Object Storage or S3-compatible). Until it is chosen, uploads in production answer "Photo storage is not set up yet". Local disk is refused in production by configuration.
- **Production configuration:**
  - `APP_ORIGIN` must be the https address, for the CSRF check and `Secure` cookies;
  - `DATABASE_URL` must point at managed PostgreSQL;
  - run `npm run db:migrate`, then `npm run bootstrap:cm` once.
- **TD-04 backups** (Q-13).

## 4. Engineering follow-ups (not blocking the CM review)
- **Code ownership:** the read models in `src/server/repositories/read/*` and `auth-records.ts` were added outside the database engineer's ownership, so they need that owner's review.
- **Test ownership:** `vitest.config.ts` `maxWorkers: 6` and the E2E scripts (`tests/e2e/cm-*.mjs`) are QA-owned; converting the scripts into Playwright specs in CI is still to do.
- **Not driven in the browser:**
  - "New temporary password" button: the API route is tested; the screen hasn't been run.
  - Student log screen: checked only with a direct page request (HTTP 200 with the student's name), not in the browser scripts.
  - Lab History tab: only rendered, not exercised.
- **Seeded photo records** have no image files (development data only).
- **Throwaway local database:** the Docker container `lab-portal-pg` and the untracked `.env.local`, for development only. Remove with `docker rm -f lab-portal-pg`.
