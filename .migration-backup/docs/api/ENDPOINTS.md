# API Endpoints — `/api/v1` (Central Manager milestone)

Status: **Implemented 2026-12-02 (API and authentication phase). Awaiting review.**
This is the as-built contract. It follows `docs/architecture/API_CONTRACTS.md` §9 (route names unchanged) and the shared Zod schemas in `src/contracts/api/**`.
- **Code:** routes in `src/app/api/v1/**/route.ts`, which are thin re-exports. Handlers are in `src/server/http/endpoints.ts`; the wrapper is in `src/server/http/handler.ts`.
- **Logic:** every handler calls exactly one application service (`docs/backend/SERVICES.md`).
- **Not yet connected:** the frontend is still on the mock data source (frontend integration is the next phase).

## 1. Conventions (all endpoints)
| Topic | Rule |
|---|---|
| Auth | Cookie `lip_session` (HttpOnly, SameSite=Lax, Secure on https, Max-Age 7 days). No bearer tokens. Role and lab come **only** from the session. |
| CSRF | Every non-GET request must carry `Origin` equal to `APP_ORIGIN`. Otherwise `403 CSRF_REJECTED`; a missing `Origin` is also refused. |
| Idempotency | Every POST/PUT/PATCH command needs `Idempotency-Key: <uuid>`. The exceptions are `auth/*` and photo upload. Same key + same body → the stored response is replayed, with header `Idempotent-Replayed: true`. Same key + different body → `422 IDEMPOTENCY_KEY_REUSED`. A failed request doesn't use up its key. |
| Concurrency | Commands on versioned rows send `expectedVersion`. If someone acted first → `409 ITEM_CHANGED` with `error.current.version`. |
| Success | `200`/`201` `{ "data": … }`; lists `{ "data": [...], "page": { page, pageSize, total, totalPages } }`; `204` no body. |
| Errors | `{ "error": { code, message, action?, fieldErrors?, rowErrors?, current?, requestId } }`. Status from `ERROR_HTTP_STATUS`. Messages are plain language; no stack traces, SQL or secrets (`docs/backend/ERROR_HANDLING.md`). Every response has `X-Request-Id` and `Cache-Control: no-store`. |
| Lists | `page` (≥1), `pageSize` (1–100, default 25), `q`, `sort`, plus each endpoint's filters. **Unknown query keys → 422.** |
| Ids | Path ids must be UUIDs. Anything else, or an id outside your lab scope → `404 NOT_FOUND`. |
| Limits | JSON body ≤ 1 MB (413). Import file ≤ `MAX_IMPORT_BYTES` (default 5 MB). Photo ≤ `MAX_PHOTO_BYTES` (default 10 MB). |
| Common errors | **Every session endpoint:** `401 UNAUTHENTICATED` (no or expired session, or account deactivated); `403 FORBIDDEN` (role lacks the permission, or a temporary password must be changed first). **Every command:** `400 BAD_REQUEST` (malformed JSON, missing key), `403 CSRF_REJECTED`, `422 VALIDATION_FAILED` (`fieldErrors`), `422 IDEMPOTENCY_KEY_REUSED`. **Any request:** `500 INTERNAL` ("Nothing was saved"). The tables below list only endpoint-specific errors. |

Roles: **CM** = Central Manager. "CM only" means every other role gets `403`, even calling directly (tested).

## 2. Authentication (§9.1; FR-01, AUTHENTICATION.md)
| Method & path | Role | Request | Response | Specific errors | PRD |
|---|---|---|---|---|---|
| `POST /auth/sign-in` | public | `SignInRequest { email, password }` | `200 { user: SessionUser, mustChangePassword }` + `Set-Cookie` | `401` (one generic message for wrong password, unknown email or deactivated account), `429 RATE_LIMITED` (5 failures per email or 20 per IP in 15 min) | FR-01 |
| `POST /auth/sign-out` | any (session optional) | — | `204`, cookie cleared | — | FR-01 |
| `GET /auth/session` | any staff session | — | `{ user, labScope, mustChangePassword }` | 401 | FR-01 |
| `POST /auth/change-password` | any staff session (also with a temporary password) | `ChangePasswordRequest { currentPassword, newPassword (≥12) }` | `204`; ends the person's other sessions | `422` wrong current password, too short, equal to email or to the current password | FR-01, Q-17 |
| SSO `start` / `callback` | — | **Not built.** Interface only (`src/server/auth/sso/*`, TD-01). | — | — | FR-05 |

Example:
```http
POST /api/v1/auth/sign-in
Origin: https://portal.example
Content-Type: application/json

{ "email": "cm@example.org", "password": "correct horse battery staple" }
```
```http
200 OK
Set-Cookie: lip_session=Qm9…; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800; Secure

{ "data": { "user": { "id": "4f…", "name": "Asha Rao", "role": "CENTRAL_MANAGER", "email": "cm@example.org" }, "mustChangePassword": false } }
```
**Temporary passwords (Q-17 decision):**
- After signing in with a temporary password, only `auth/session`, `auth/change-password` and `auth/sign-out` work. Everything else gets `403` "You need to set a new password first."
- **First Central Manager (Q-18 decision):** `npm run bootstrap:cm -- --email … --name …`. Operator shell only, never over HTTP; refuses if an active CM exists.

## 3. Home, problems, student log (§9.10)
| Method & path | Role | Request | Response | Specific errors | PRD |
|---|---|---|---|---|---|
| `GET /home` | CM only | — | `{ pending: { kind, count, href, detail }[], alerts: { id, type, subjectType, subjectId, createdAt, href, message, labName }[] }` | — | FR-19, §9 |
| `GET /problems` | CM only | `ListQuery & { labId?, source? }` | `ProblemView[]` + page | 422 bad source | FR-22 |
| `GET /students/:id/log` | CM; LA/Instructor of the student's lab; the student | — | `{ student, holding: StockRow[], history: HistoryLine[] }` | 404 out of scope | FR-21 |
| `GET /stock/overview` | CM only | — | `{ byStatus: Record<status, units>, totalUnits, labs: { id, name, lifecycle, unitsHeld }[] }` | — | FR-19 |

Example: `GET /api/v1/home` →
```json
{ "data": { "pending": [ { "kind": "TRANSFER_REQUESTS_TO_DECIDE", "count": 1, "href": "/cm/transfers", "detail": "1 waiting for your decision" }, … ],
  "alerts": [ { "id": "…", "type": "FLAGGED_ON_RECEIPT", "message": "Items were flagged as missing or damaged on receipt.", "labName": "Lab A", "href": "/cm/problems", … } ] } }
```

## 4. Labs (§9.2)
| Method & path | Role | Request | Response | Specific errors | PRD |
|---|---|---|---|---|---|
| `GET /labs` | CM only | `ListQuery & { lifecycle? }` | `LabSummary[]` + page | 422 | FR-02, FR-19 |
| `POST /labs` | CM only | `CreateLabRequest { name, collegeKey, collegeName, location }` | `201 Lab` | `409 DUPLICATE` (college already has a lab) | FR-02 |
| `GET /labs/options` | CM only | — | `{ id, name, collegeName, lifecycle, labAssociate, instructor }[]` (CA-01) | — | FR-08, FR-11 |
| `GET /labs/:id` | CM only | — | `LabDetail` (summary + collegeKey + allocations) | 404 | FR-02 |
| `PATCH /labs/:id` | CM only | `UpdateLabRequest { expectedVersion, name?, collegeName?, location? }`; college key on HOLD (Q-21) | `Lab` | 409 ITEM_CHANGED | FR-02 |
| `PUT /labs/:id/staff` | CM only | `AssignLabStaffRequest { expectedVersion, labAssociateId\|null, instructorId\|null }` | `Lab & { reassigned: { allocations, units } }` | 409 DUPLICATE (LA already on another lab), 422 wrong role or deactivated person | FR-02, W10, Q-12 |
| `POST /labs/:id/deactivate` | CM only | `{ expectedVersion }` | `Lab & { blockers }`: CLOSING, or DEACTIVATED at once if nothing blocks | 409 LAB_NOT_ACTIVE | FR-03, W8 |
| `POST /labs/:id/reactivate` | CM only | `{ expectedVersion }` | `Lab` (ACTIVE) | 409 TRANSITION_NOT_ALLOWED (Closing or Active) | W9 |
| `GET /labs/:id/closing` | CM only | — | `{ lab, blockers: { kind, status?, units }[], canFinish }` | 404 | FR-03 |

Example: `POST /labs/{id}/deactivate` `{ "expectedVersion": 4 }` → `200 { "data": { "id": "…", "lifecycle": "CLOSING", "version": 5, "blockers": [ { "kind": "HELD", "status": "IN_LAB", "units": 12 } ], … } }`

## 5. Staff (§9.3)
| Method & path | Role | Request | Response | Specific errors | PRD |
|---|---|---|---|---|---|
| `GET /staff` | CM only | `ListQuery & { role?, status? }` | `StaffSummary[]` + page | — | FR-04 |
| `POST /staff` | CM only | `CreateStaffRequest { name, email, role: LAB_ASSOCIATE\|INSTRUCTOR }` | `201 { staff, temporaryPassword }`. The password is shown **once**; a replay returns `temporaryPasswordShownOnce: true` without it | 409 DUPLICATE email (case-insensitive), 422 role CENTRAL_MANAGER | FR-04, Q-17 |
| `GET /staff/:id` | CM only | — | `StaffSummary & { responsibleUnits }` | 404 | FR-04 |
| `PATCH /staff/:id` | CM only | `UpdateStaffRequest { expectedVersion, name?, email? }`; `role` refused | `StaffSummary` | 409 DUPLICATE, 422 role change | FR-04, Q-28 |
| `POST /staff/:id/deactivate` | CM only | `{ expectedVersion }` | `StaffSummary & { warnings: { responsibleUnits, labs } }`; sessions ended | 409 already deactivated | FR-04, Q-29 |
| `POST /staff/:id/reset-password` | CM only | `{ expectedVersion? }` | `{ temporaryPassword }` (once); sessions ended | 409 deactivated | Q-17 |
| `POST /staff/:id/reassign` | CM only | `{ expectedVersion, toUserId }` | `{ replaced, replacement, labs, reassigned: { allocations, units } }` | 422 different role or deactivated; 409 DUPLICATE (LA already on a lab) | W10, Q-12 |

Example: `POST /staff` `{ "name": "Priya", "email": "priya@example.org", "role": "LAB_ASSOCIATE" }` → `201 { "data": { "staff": { "id": "…", "status": "ACTIVE", "labs": [], "version": 1, … }, "temporaryPassword": "x2Lq…22 chars" } }`

## 6. Stock and items (§9.4)
| Method & path | Role | Request | Response | Specific errors | PRD |
|---|---|---|---|---|---|
| `GET /stock` | CM only | `ListQuery & { labId?, status? (repeatable), holderId?, central? }` | `StockRow[]` + page | 422 unknown status | FR-07 |
| `POST /stock/imports` | CM only (+ shipment.create with a destination) | multipart: `file` (.csv), `destinationLabId?` | `201 { createdItems, itemIds, shipmentId? }` | `415` Excel or non-CSV ("Save as CSV"), `413` too large, `422` with `rowErrors[{ row, column, message }]` (every bad row; **nothing saved**), 409/422 invalid destination | FR-06, Q-22/23 |
| `POST /stock/imports/preview` | CM only | multipart `file` | `{ fileName, rowCount, unitCount, totalValuePaise, rows }`; saves nothing | as above | FR-06 (CA-10) |
| `POST /items` | CM only | `CreateItemRequest { name, quantity, unitCostPaise, serialOrTag?, extra?, destinationLabId? }` | `201 Item & { shipmentId? }` | 422 duplicate serial or serial with quantity ≠ 1 (`rowErrors`) | FR-06 |
| `GET /items/:id` | CM only | — | `ItemDetail` (item + allocations with status and holder) | 404 | FR-07 |
| `PATCH /items/:id` | CM only | `{ expectedVersion, name?, unitCostPaise?, serialOrTag?, extra?, reason? }`; quantity, status, holder and lab refused | `Item`; writes a `STOCK_CORRECTED` history line | 409, 409 DUPLICATE serial, 422 "nothing changed" / forbidden field | FR-07, Q-07 |
| `GET /items/:id/history` | CM (all); lab staff (lines touching their labs); student (own lines) | `page, pageSize, grouped?=true\|false` | `HistoryLineView[]` + page, or with `grouped=true` `{ correlationId, occurredAt, headline, lines[] }[]` + page | 422 | FR-20, Q-22 |

CSV format:
- **Header row:** `Name`, `Quantity`, `Unit cost` (rupees, e.g. `1,450.50`), optional `Serial or tag number`. Any other column is kept as an extra column (see `public/samples/stock-valid.csv`).
- **Row numbers** in `rowErrors` count data rows, so row 1 is the first line after the header.

Example 422:
```json
{ "error": { "code": "VALIDATION_FAILED", "message": "2 problems need fixing. Nothing was saved.", "action": "Fix the rows listed and upload the file again.",
  "rowErrors": [ { "row": 2, "column": "name", "message": "Name is missing." }, { "row": 3, "column": "serialOrTag", "message": "Serial or tag SC-9 is already used by another item." } ], "requestId": "…" } }
```

## 7. Shipments and receiving (§9.5–9.6)
| Method & path | Role | Request | Response | Specific errors | PRD |
|---|---|---|---|---|---|
| `POST /shipments` | CM only | `CreateShipmentRequest { toLabId, lines: { allocationId, expectedVersion, quantity }[] }` | `201 Shipment` (IN_TRANSIT; CM stays responsible) | 404 lab, 409 LAB_NOT_ACTIVE, 409 TRANSITION_NOT_ALLOWED (no LA, or not With Central Manager), 409 ITEM_CHANGED, 422 quantity | FR-08 |
| `GET /shipments` | CM (all); LA (own lab only) | `ListQuery & { kind?, state?, labId?, direction? }` | `ShipmentSummaryView[]` + page | 404 another lab | FR-08, FR-19 |
| `GET /shipments/:id` | CM; LA of either lab | — | `ShipmentView` (lines with item name and serial) | 404 | FR-08 |
| `POST /shipments/:id/receive` | **Hand-back: CM.** Shipment or transfer: receiving LA (screens in M3) | `ReceiveShipmentRequest { expectedVersion, lines: { shipmentLineId, quantityAccepted, quantityFlagged, flagReason?, flagNote?, flagPhotoId? }[] }` | `{ shipmentId, accepted, flagged, shipmentCompleted, lab }` (lab may become DEACTIVATED) | 403 wrong receiver (e.g. the CM on a shipment to a lab), 404, 409 ITEM_CHANGED / already received, 409 TRANSITION_NOT_ALLOWED (not shipped yet), 422 NOTE_REQUIRED, 422 totals don't add up | FR-09, FR-03, FR-11 |

Example: `POST /shipments` `{ "toLabId": "…", "lines": [ { "allocationId": "…", "expectedVersion": 1, "quantity": 30 } ] }` → `201 { "data": { "kind": "CENTRAL_TO_LAB", "state": "IN_TRANSIT", "lines": [ { "quantitySent": 30, "receivedAt": null, … } ], … } }`

## 8. Transfers (§9.7)
| Method & path | Role | Request | Response | Specific errors | PRD |
|---|---|---|---|---|---|
| `GET /transfer-requests` | CM (all); LA (own lab) | `ListQuery & { state?, labId? }` | `TransferRequestView[]` + page (oldest first) | — | FR-10, FR-19 |
| `GET /transfer-requests/:id` | CM; LA of the lab | — | `TransferRequestView` | 404 | FR-10 |
| `POST /transfer-requests/:id/decline` | CM only | `{ expectedVersion, note }` | `TransferRequest` (DECLINED) | 422 NOTE_REQUIRED, 409 already decided | FR-11 |
| `POST /transfers` | CM only | `StartTransferRequest { fromLabId, toLabId, transferRequestId?, transferRequestVersion?, lines[] }` | `201 Shipment` (LAB_TO_LAB, RESERVED) | **409 ITEM_WITH_STUDENT**, 409 LAB_NOT_ACTIVE, 409 ITEM_CHANGED, 422 same lab, 422 request from another lab | FR-11 |

Not exposed yet (Lab Associate milestone; the services exist): `POST /transfer-requests`, `POST /transfers/:id/ship`, `POST /labs/:id/handbacks`.

## 9. Audits, checklist, day-end (§9.9)
| Method & path | Role | Request | Response | Specific errors | PRD |
|---|---|---|---|---|---|
| `GET /audits` | CM (all); LA (own lab) | `ListQuery & { labId?, date?, from?, to? }` | `AuditSummary[]` + page (submitted only) | 422 bad date | FR-16, FR-19 |
| `GET /audits/:id` | CM; LA of the lab | — | `AuditDetail` (lines with group, student, mark; `photoUrl` null; photo via §10) | 404 | FR-16 |
| `GET /checklist` | CM, LA | `day?` (YYYY-MM-DD, default today IST) | `ChecklistVersion` in force that day | 404 none yet | FR-18 |
| `PUT /checklist` | CM only | `UpdateChecklistRequest { items: { id?, label }[] }` (order = array order) | `ChecklistVersion` effective **tomorrow (IST)** | 422 empty list, unknown id, blank label | FR-18 |
| `GET /day-end` | CM only | `day` (required), `labId?` | `{ lab, closed, record? }[]` | 422 | FR-17, FR-19 |

## 10. Photos (§9.11)
| Method & path | Role | Request | Response | Specific errors | PRD |
|---|---|---|---|---|---|
| `POST /photos` | CM, LA | multipart `file`, `step` (FLAG, HAND_OVER, RETURN, AUDIT) | `201 { photoId }` | 413 too large, **415** not really JPEG/PNG/WebP (checked from the bytes, not the declared type), 422 step | §8, FR-09 |
| `GET /photos/:id` | CM (all); others only photos attached to their labs' records, or photos they uploaded | — | image bytes, `Cache-Control: private`, `nosniff`, `CSP default-src 'none'` | 404 | §8, FR-16, FR-21 |

Storage is write-once (D-017):
- **Development:** the `local` driver.
- **Production:** the driver is **TD-03**, decided before first deployment. Until then, photo upload in production answers `500` "Photo storage is not set up yet".

## 11. Test evidence
`tests/integration/api/*.test.ts` call the real route files against PGlite (27 tests):
- **Authentication (11):** sign-in and cookie flags; hashed token storage; generic failures; throttling; session, sign-out and 401; idle and absolute expiry; deactivation ending sessions; CSRF; temporary password flow and gate; reset; replay without the password; operator bootstrap; page guard.
- **Authorization (4):** 30 CM operations × (signed out, Lab Associate, Instructor, student) → 401/403 with nothing changed; forged role, user or lab in body, header or query has no effect; lab staff scoped to their lab (404 elsewhere); the CM can't accept a lab's shipment.
- **Endpoints (12):** labs, staff, home, CSV import and preview, row errors, Excel 415, oversized 413, items, correction and history (flat and grouped), shipments with a concurrent double submit (one effect, one replay), stale version 409, too many units, transfers and decline note, checklist and day-end, photo upload, sniffing, size and scope, forced database failure → generic 500 with no internals, logged.
