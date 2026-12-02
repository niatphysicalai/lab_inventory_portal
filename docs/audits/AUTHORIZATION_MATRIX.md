# Authorization Matrix — `/api/v1` (Central Manager module)

Identity, role and lab scope come **only** from the database session (`buildAuthContext`); nothing in the body, query or headers is trusted.
**Columns:** **Anon** = no session · **CM** = Central Manager · **LA** = Lab Associate · **Ins** = Instructor · **Stu** = Student (a session created the way SSO will create it).

**Cell legend:**
- **Allowed:** permitted.
- **Own lab:** scoped to the person's labs (other labs → 404).
- **Own:** own records only.
- **Uploaded or own labs:** photos the person uploaded, or that are attached to their labs' records.
- **403 / 401:** refused.

**Pages:** `/cm/**` requires an active Central Manager session. Others are redirected to sign-in (no session or another role) or to the change-password step (temporary password).

**Evidence keys:**
- **M:** `tests/integration/api/authorization.test.ts` (30 Central Manager operations × no session, Lab Associate, Instructor and student → 401/403, nothing changed);
- **R:** `tests/unit/services/read-scope.test.ts`;
- **A:** `tests/security/attacks.test.ts`;
- **H:** `tests/security/hardening.test.ts`;
- **X:** `tests/integration/api/{auth,endpoints,cross-role}.test.ts`.

| Endpoint | Anon | CM | LA | Ins | Stu | Evidence |
|---|---|---|---|---|---|---|
| POST /auth/sign-in | Allowed (CSRF + throttle) | Allowed | Allowed | Allowed | n/a (no password) | X, H |
| POST /auth/sign-out | Allowed (no-op) | Allowed | Allowed | Allowed | Allowed | X |
| GET /auth/session | 401 | Allowed | Allowed | Allowed | Allowed | X |
| POST /auth/change-password | 401 | Allowed (5 wrong / 15 min) | Allowed | Allowed | 403 | X, H |
| GET /home | 401 | Allowed | 403 | 403 | 403 | M, X |
| GET /labs, /labs/options, /labs/:id, /labs/:id/closing | 401 | Allowed | 403 | 403 | 403 | M |
| POST /labs · PATCH /labs/:id · PUT /labs/:id/staff · POST /labs/:id/deactivate, /reactivate | 401 | Allowed | 403 | 403 | 403 | M, A (forged role and fields ignored) |
| GET /staff, /staff/:id | 401 | Allowed | 403 | 403 | 403 | M |
| POST /staff · PATCH /staff/:id · POST /staff/:id/deactivate, /reset-password, /reassign | 401 | Allowed (LA and Instructor accounts only; never a CM) | 403 | 403 | 403 | M, A (invalid replacements refused, nothing changed) |
| GET /stock, /stock/overview, /items/:id | 401 | Allowed | 403 | 403 | 403 | M |
| POST /stock/imports, /stock/imports/preview | 401 | Allowed | 403 (before the body is read) | 403 | 403 | M, H |
| POST /items · PATCH /items/:id | 401 | Allowed (descriptive fields only) | 403 | 403 | 403 | M, A |
| GET /items/:id/history | 401 | Allowed | Own lab (lines touching their lab) | Own lab | Own (lines where they were responsible) | R |
| POST /shipments | 401 | Allowed | 403 | 403 | 403 | M |
| GET /shipments, /shipments/:id | 401 | Allowed | Own lab | 403 | 403 | R, A |
| POST /shipments/:id/receive | 401 | **Hand-backs only**; a shipment to a lab → 403 | Own lab, as the receiving LA (receiver = the session, never the body) | 403 (before the body) | 403 | X, A |
| GET /transfer-requests, /:id | 401 | Allowed | Own lab | 403 | 403 | R, X |
| POST /transfer-requests/:id/decline · POST /transfers | 401 | Allowed | 403 | 403 | 403 | M |
| GET /problems | 401 | Allowed | 403 | 403 | 403 | M |
| GET /audits, /audits/:id | 401 | Allowed | Own lab | 403 | 403 | R |
| GET /checklist | 401 | Allowed | Allowed | 403 | 403 | X |
| PUT /checklist | 401 | Allowed | 403 | 403 | 403 | M |
| GET /day-end | 401 | Allowed | 403 | 403 | 403 | M |
| GET /students/:id/log | 401 | Allowed | Own lab (students of their lab) | Own lab | Own (self only) | R |
| POST /photos | 401 | Allowed | Allowed (before the body) | 403 | 403 | X, H |
| GET /photos/:id | 401 | Allowed | Uploaded or own labs | Uploaded or own labs | Uploaded or own labs | X, H |
| Attaching a photo as evidence (flag) | — | Own uploads, once | Own uploads, once | — | — | H |
| Any route with a temporary password (except session, change-password, sign-out) | — | 403 until changed | 403 | 403 | — | X |
| Any non-GET request without a matching `Origin` | 403 CSRF | 403 | 403 | 403 | 403 | X |

## Not exposed yet (future roles; services exist and are scoped)
- `POST /transfer-requests` (LA), `POST /transfers/:id/ship` (supplying LA), `POST /labs/:id/handbacks` (LA of a Closing lab).
- Borrowing routes (Instructor and Student).

Their services already enforce role, lab scope and holder rules through the shared state machine (`tests/unit/domain/transitions.test.ts`, `tests/integration/api/cross-role.test.ts`). Routes for them must declare `permission` so it's checked before the body is read.

## Business rules the Central Manager cannot bypass
- **Receipts:** organisation-wide visibility doesn't let the Central Manager accept a shipment addressed to a lab (403); only that lab's Lab Associate can.
- **Shipping and transfers:** the Central Manager can't ship stock that isn't With Central Manager, transfer student-held or student-reserved stock, or ship to a lab that isn't Active with a Lab Associate.
- **Labs and history:** a lab can't be deactivated while stock is outstanding. History can't be edited through any route, which export only GET for history, photos and problems.
