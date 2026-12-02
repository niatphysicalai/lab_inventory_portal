# API Contracts — `/api/v1`

Status: **Accepted 2026-12-01** (D-008, D-012, D-013, D-014).
**Implementation (2026-12-02):** the as-built endpoint reference, with request and response schemas, errors and examples, is `docs/api/ENDPOINTS.md` (D-025). HOLD items unblocked by product decisions: `POST /staff/:id/reset-password` (Q-17), `POST /staff/:id/reassign` (Q-12), `PATCH /items/:id` (Q-07 descriptive fields).
At initialization these become Zod schemas in `src/contracts/api/**` (request and response) and `src/contracts/auth/**` (roles, permissions, AuthContext). The frontend, API, backend and QA agents **must import them, never redeclare them.** Types use the entities in `DATA_MODEL.md`.

## 1. Conventions
- JSON over HTTPS. `Content-Type: application/json`, except `multipart/form-data` for file and photo uploads.
- Base path `/api/v1`. Resources are plural nouns. State-changing *commands* are `POST /resource/:id/<verb>` (e.g. `/labs/:id/deactivate`), because they're transitions, not field updates.
- Auth: the session cookie `lip_session` (see `AUTHENTICATION.md`). No bearer tokens.
- Every mutating request (POST, PUT, PATCH) **must** send `Idempotency-Key: <uuid>` (§6).
- Commands that change a versioned row send `expectedVersion` (§7).
- Time: ISO-8601 UTC strings. Day values are `YYYY-MM-DD` in `Asia/Kolkata` (TD-09).
- Money: `unitCostPaise` integer. The UI formats it as ₹.
- Status values are code enums (`IN_LAB`). The UI shows `INVENTORY_STATUS_LABEL`. The API never sends display text for statuses.

## 2. Authentication context (`src/contracts/auth/context.ts`)
```ts
export interface AuthContext {
  userId: UUID; role: Role; name: string;
  sessionId: string;
  /** Lab scope resolved from the DB at request time — never from input. */
  labScope:
    | { kind: 'ALL' }                                  // Central Manager
    | { kind: 'LABS'; labIds: UUID[] }                 // Lab Associate (0..1), Instructor (0..n)
    | { kind: 'STUDENT_LAB'; labId: UUID | null; labActive: boolean };  // Student
  permissions: ReadonlySet<Permission>;
  requestId: string;
}
```

## 3. Roles and permissions (`src/contracts/auth/permissions.ts`)
```ts
export const PERMISSIONS = [
  // access & labs
  'lab.read', 'lab.create', 'lab.update', 'lab.assignStaff', 'lab.deactivate', 'lab.reactivate',
  'staff.read', 'staff.create', 'staff.update', 'staff.deactivate', 'staff.resetPassword', 'staff.reassign',
  'profile.readOwn',
  // stock
  'stock.read', 'stock.readAll', 'stock.import', 'stock.create', 'stock.correct',
  'item.history.read',
  // movement
  'shipment.create', 'shipment.read', 'shipment.receive', 'handback.receive', 'handback.ship',
  'transferRequest.create', 'transferRequest.read', 'transferRequest.decide',
  'transfer.start', 'transfer.ship',
  // borrowing
  'studentRequest.create', 'studentRequest.cancelOwn', 'studentRequest.decide',
  'handover.perform', 'handover.accept', 'return.start', 'return.accept',
  // audit & day-end
  'audit.run', 'audit.read', 'checklist.edit', 'checklist.read', 'dayEnd.close', 'dayEnd.read',
  // overview
  'home.read', 'problems.read', 'studentLog.read', 'photo.upload', 'photo.read',
] as const;
export type Permission = typeof PERMISSIONS[number];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  CENTRAL_MANAGER: ['lab.read','lab.create','lab.update','lab.assignStaff','lab.deactivate','lab.reactivate',
    'staff.read','staff.create','staff.update','staff.deactivate','staff.resetPassword','staff.reassign',
    'stock.read','stock.readAll','stock.import','stock.create','stock.correct','item.history.read',
    'shipment.create','shipment.read','handback.receive','transferRequest.read','transferRequest.decide',
    'transfer.start','audit.read','checklist.edit','checklist.read','dayEnd.read',
    'home.read','problems.read','studentLog.read','photo.upload','photo.read'],
  LAB_ASSOCIATE: ['stock.read','item.history.read','shipment.read','shipment.receive','handback.ship',
    'transferRequest.create','transferRequest.read','transfer.ship','handover.perform','return.accept',
    'audit.run','audit.read','checklist.read','dayEnd.close','home.read','studentLog.read','photo.upload','photo.read'],
  INSTRUCTOR: ['stock.read','item.history.read','studentRequest.decide','home.read','studentLog.read','photo.read'],
  STUDENT: ['profile.readOwn','stock.read','item.history.read','studentRequest.create','studentRequest.cancelOwn',
    'handover.accept','return.start','home.read','studentLog.read','photo.read'],
};
```
Source: `docs/product/ROLE_PERMISSIONS.md` §2. LA `audit.read` is limited to their own lab; whether it's shown is pending Q-46/Q-43. Each permission is also **scope-checked** in the service (§2 `labScope`, own-record rules for students).

## 4. Response envelope and errors (`src/contracts/api/common.ts`)
Success: `200`/`201` with `{ "data": <payload> }`, or `{ "data": [...], "page": {...} }` for lists.
Error, for every non-2xx:
```ts
export interface ApiError {
  error: {
    code: ErrorCode;
    message: string;          // plain language, PRD §7: what is wrong
    action?: string;          // what to do next
    fieldErrors?: { path: string; message: string }[];
    rowErrors?: { row: number; column?: string; message: string }[];   // stock import
    current?: { version: number; status?: InventoryStatus };          // on ITEM_CHANGED
    requestId: string;
  };
}
```
| HTTP | `code` | When |
|---|---|---|
| 400 | `BAD_REQUEST` | Malformed JSON or missing `Idempotency-Key` |
| 401 | `UNAUTHENTICATED` | No or expired session, or account deactivated |
| 403 | `FORBIDDEN` | Role lacks the permission (e.g. a Student calling a CM endpoint) |
| 403 | `CSRF_REJECTED` | Origin mismatch |
| 404 | `NOT_FOUND` | Missing **or out of scope** (another lab's data) |
| 409 | `ITEM_CHANGED` | Version mismatch: someone acted first (§10 p.17) |
| 409 | `TRANSITION_NOT_ALLOWED` | Status or actor doesn't allow the step |
| 409 | `DUPLICATE` | Duplicate email, college or serial/tag |
| 409 | `LAB_NOT_ACTIVE` / `LAB_NOT_CLOSING` / `ITEM_WITH_STUDENT` / `DEACTIVATION_BLOCKED` | Lifecycle guards |
| 413 | `PAYLOAD_TOO_LARGE` | File or photo over the limit |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Not an accepted image or spreadsheet type |
| 422 | `VALIDATION_FAILED` | Schema failure (`fieldErrors` / `rowErrors`) |
| 422 | `PHOTO_REQUIRED` / `NOTE_REQUIRED` | Evidence missing |
| 422 | `IDEMPOTENCY_KEY_REUSED` | Same key, different body |
| 429 | `RATE_LIMITED` | Sign-in throttling |
| 500 | `INTERNAL` | Unexpected (message generic, details only in logs) |

The plain-language `message` and `action` text is produced centrally (`src/server/http/errors.ts`) from the code. Agents don't hand-write error strings in handlers.

## 5. Pagination, search and filtering (`src/contracts/api/list.ts`)
```ts
export const ListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  q: z.string().trim().max(100).optional(),               // free-text search
  sort: z.string().optional(),                            // whitelisted per endpoint, e.g. 'name' | '-updatedAt'
});
export interface Page { page: number; pageSize: number; total: number; totalPages: number }
```
Page-based (not cursor) because the CM needs totals and the data is small (~40 labs). History (`/items/:id/history`) is ordered by `occurredAt` ascending and paginated the same way. Filters are endpoint-specific query params, validated by Zod, combined with AND. Unknown params are rejected (422).

## 6. Idempotency (D-013)
Every POST/PUT/PATCH needs an `Idempotency-Key` (UUID). The server stores `(userId, key) → requestHash, status, body` for 24 h.
- Same key + same body → **replays** the original response (no second effect).
- Same key + different body → `422 IDEMPOTENCY_KEY_REUSED`.
- Clients generate one key per user intent (per confirmation dialog), not per retry.

## 7. Concurrency (D-012)
Commands on versioned rows send `expectedVersion` (per allocation, lab, request or shipment line). The service locks rows `FOR UPDATE` (in ascending id order) and compares versions. On mismatch it returns `409 ITEM_CHANGED` with `current`, and the UI shows "This item has changed. Reload to see its latest status." Two people can never complete the same step (§11 p.18).

## 8. Transaction boundaries (D-012)
| Command | One transaction includes |
|---|---|
| Stock import | All items + allocations (+ shipment if destination) + history; **all-or-nothing** (FR-06) |
| Ship to lab | Shipment + lines + allocation splits/updates + history + alert to the LA |
| Receive (per shipment submission) | All line receipts + allocation splits (accepted/flagged) + history + problems + alerts + shipment completion + (hand-back) lab → Deactivated check |
| Start transfer | Shipment (RESERVED) + allocation splits → Reserved for transfer + history + alert |
| Lab deactivate / reactivate | Lab row + alert |
| Staff create / deactivate | User + (deactivate) delete sessions |
| Checklist edit | New `checklist_versions` row |
| Photo upload | **Outside** any domain tx: object put → then insert the `photos` row |

## 9. Endpoint catalogue
Legend for the **Build** column: **M2** = built in the Central Manager milestone · **M3/M4/M5** = schema defined now, route built in that role's milestone · **HOLD** = blocked by an open question; the route isn't built.

### 9.1 Auth (`src/contracts/api/auth.ts`)
| Method | Path | Permission | Request | Response | Build |
|---|---|---|---|---|---|
| POST | `/auth/sign-in` | public | `{ email: string; password: string }` | `{ user: SessionUser }` + Set-Cookie | M2 |
| POST | `/auth/sign-out` | session | — | `204` | M2 |
| GET | `/auth/session` | session | — | `{ user: SessionUser; labScope }` | M2 |
| POST | `/auth/change-password` | session (staff) | `{ currentPassword; newPassword }` | `204` | M2 (policy Q-17/Q-42) |
| GET | `/auth/sso/start`, `/auth/sso/callback` | public | per protocol | redirect | M5 (TD-01) |

`SessionUser = { id; name; role; email | null }`.

### 9.2 Labs (`labs.ts`)
| Method | Path | Permission | Request | Response | Build |
|---|---|---|---|---|---|
| GET | `/labs` | lab.read | `ListQuery & { lifecycle?: LabLifecycle }` | `LabSummary[]` + page | M2 |
| POST | `/labs` | lab.create | `{ name; collegeKey; collegeName; location }` | `Lab` (201) | M2 (collegeKey semantics Q-20) |
| GET | `/labs/:id` | lab.read | — | `LabDetail` | M2 |
| PATCH | `/labs/:id` | lab.update | `{ expectedVersion; name?; collegeKey?; collegeName?; location? }` | `Lab` | M2 (college change Q-21 → HOLD for collegeKey edits) |
| PUT | `/labs/:id/staff` | lab.assignStaff | `{ expectedVersion; labAssociateId: UUID\|null; instructorId: UUID\|null }` | `Lab` | M2 |
| POST | `/labs/:id/deactivate` | lab.deactivate | `{ expectedVersion }` | `Lab` (CLOSING) | M2 (Q-06 guards) |
| POST | `/labs/:id/reactivate` | lab.reactivate | `{ expectedVersion }` | `Lab` (ACTIVE) | M2 |

`LabSummary = { id; name; collegeName; location; lifecycle; labAssociate: {id;name}|null; instructor: {id;name}|null; itemCount: number; latestAuditDate: ISODate|null; dayClosedToday: boolean }` (FR-19).
`LabDetail = LabSummary & { version; allocations: StockRow[] }`.

### 9.3 Staff (`staff.ts`)
| Method | Path | Permission | Request | Response | Build |
|---|---|---|---|---|---|
| GET | `/staff` | staff.read | `ListQuery & { role?: 'LAB_ASSOCIATE'\|'INSTRUCTOR'; status?: AccountStatus }` | `StaffSummary[]` + page | M2 |
| POST | `/staff` | staff.create | `{ name; email; role: 'LAB_ASSOCIATE'\|'INSTRUCTOR' }` | `{ staff: StaffSummary; temporaryPassword?: string }` (201) | M2 (credential delivery Q-17) |
| PATCH | `/staff/:id` | staff.update | `{ expectedVersion; name?; email? }` | `StaffSummary` | M2 (role change Q-28 → not accepted) |
| POST | `/staff/:id/deactivate` | staff.deactivate | `{ expectedVersion }` | `StaffSummary` | M2 (Q-29) |
| POST | `/staff/:id/reset-password` | staff.resetPassword | `{}` | `{ temporaryPassword }` | HOLD (Q-17) |
| POST | `/staff/:id/reassign` | staff.reassign | `{ toUserId; expectedVersion }` | `{ reassignedAllocations: number }` | HOLD (Q-12) |

### 9.4 Stock and items (`stock.ts`)
| Method | Path | Permission | Request | Response | Build |
|---|---|---|---|---|---|
| GET | `/stock` | stock.read | `ListQuery & { labId?; status?: InventoryStatus[]; holderId? }` | `StockRow[]` + page | M2 (role scoping; students IN_LAB only) |
| POST | `/stock/imports` | stock.import | multipart `file` + `destinationLabId?` | 201 `{ createdItems: number; shipmentId?: UUID }` or 422 `rowErrors` | M2 (format Q-23; destination Q-22) |
| POST | `/items` | stock.create | `{ name; quantity; unitCostPaise; serialOrTag?; extra?; destinationLabId? }` | `Item` (201) | M2 |
| GET | `/items/:id` | stock.read | — | `ItemDetail` | M2 |
| PATCH | `/items/:id` | stock.correct | `{ expectedVersion; name?; unitCostPaise?; serialOrTag?; extra? }` | `ItemDetail` | HOLD (Q-07 field scope) |
| GET | `/items/:id/history` | item.history.read | `ListQuery` | `HistoryLineView[]` + page | M2 |

`StockRow = { allocationId; itemId; name; serialOrTag|null; quantity; status; lab: {id;name}|null; responsible: {id;name;role}; version }` (FR-07: name, quantity, lab, status, holder).
`ItemDetail = Item & { allocations: StockRow[] }`.
`HistoryLineView = HistoryLine & { actor:{id;name}; fromResponsible?:{id;name}; toResponsible?:{id;name}; photoUrl?: string }`.
`ImportRow` (Zod, shared with the single-item form): `{ name: string(1..200); quantity: int ≥ 1; unitCostPaise: int ≥ 0; serialOrTag?: string(1..100); extra?: Record<string,string> }`. Numeric limits are pending Q-25.

### 9.5 Shipments and receiving (`shipments.ts`)
| Method | Path | Permission | Request | Response | Build |
|---|---|---|---|---|---|
| POST | `/shipments` | shipment.create | `{ toLabId; lines: { allocationId; expectedVersion; quantity }[] }` (allocations With Central Manager) | `Shipment` (201) | M2 (target rules Q-27) |
| GET | `/shipments` | shipment.read | `ListQuery & { kind?; state?; labId?; direction?: 'INCOMING'\|'OUTGOING' }` | `ShipmentSummary[]` + page | M2 |
| GET | `/shipments/:id` | shipment.read | — | `Shipment` | M2 |
| POST | `/shipments/:id/receive` | shipment.receive (LA, CENTRAL_TO_LAB/LAB_TO_LAB) **or** handback.receive (CM, LAB_HANDBACK) | `{ expectedVersion; lines: ReceiptLine[] }` | `Shipment` | M2 for CM hand-backs; M3 route for LA (service built in M2) |

`ReceiptLine = { shipmentLineId; quantityAccepted: int ≥ 0; quantityFlagged: int ≥ 0; flagReason?: 'MISSING'|'DAMAGED'; flagNote?: string; flagPhotoId?: UUID }`. Rules: `accepted + flagged = sent` for each line; note required when flagged > 0; photo optional (FR-09). Partial submission of lines is allowed; the shipment completes when every line is received.

### 9.6 Lab hand-back (`handbacks.ts`)
| Method | Path | Permission | Request | Response | Build |
|---|---|---|---|---|---|
| POST | `/labs/:id/handbacks` | handback.ship (LA of a CLOSING lab) | `{ lines: { allocationId; expectedVersion; quantity }[] }` | `Shipment` (kind LAB_HANDBACK) | Service M2 (fixtures), route M3 |

### 9.7 Transfers (`transfers.ts`)
| Method | Path | Permission | Request | Response | Build |
|---|---|---|---|---|---|
| GET | `/transfer-requests` | transferRequest.read | `ListQuery & { state?; labId? }` | `TransferRequest[]` + page | M2 |
| POST | `/transfer-requests` | transferRequest.create | `{ lines: { description; itemId?; quantity }[]; reason }` | `TransferRequest` | Service M2, route M3 (Q-08) |
| POST | `/transfer-requests/:id/decline` | transferRequest.decide | `{ expectedVersion; note: string(1..500) }` | `TransferRequest` | M2 |
| POST | `/transfers` | transfer.start | `{ fromLabId; toLabId; transferRequestId?; lines: { allocationId; expectedVersion; quantity }[] }` | `Shipment` (LAB_TO_LAB, RESERVED) | M2 |
| POST | `/transfers/:id/ship` | transfer.ship (source LA) | `{ expectedVersion }` | `Shipment` (IN_TRANSIT) | Service M2, route M3 |

### 9.8 Borrowing (`borrowing.ts`): schemas defined, routes in M4/M5
`POST /student-requests` · `POST /student-requests/:id/cancel` · `POST /student-requests/:id/approve` · `POST /student-requests/:id/reject {note}` · `POST /student-requests/:id/hand-over {photoId}` · `POST /student-requests/:id/accept` · `POST /student-requests/:id/return` · `POST /student-requests/:id/accept-return {photoId}` · `POST /student-requests/:id/return-problem {photoId; note}` (HOLD, Q-03). All take `expectedVersion`.

### 9.9 Audits, checklist, day-end (`audit.ts`)
| Method | Path | Permission | Request | Response | Build |
|---|---|---|---|---|---|
| GET | `/audits` | audit.read | `ListQuery & { labId?; date?; from?; to? }` | `AuditSummary[]` + page | M2 |
| GET | `/audits/:id` | audit.read | — | `AuditDetail` (lines with group, student name, mark, photo) | M2 |
| POST | `/audits`, `PUT /audits/:id/lines/:lineId`, `POST /audits/:id/submit` | audit.run | — | — | M3 |
| GET | `/checklist` | checklist.read | `{ day?: ISODate }` | `ChecklistVersion` effective that day | M2 |
| PUT | `/checklist` | checklist.edit | `{ items: { id?: UUID; label: string(1..200) }[] }` (order = array order) | `ChecklistVersion` (effectiveFrom = next day, TD-09) | M2 (Q-10, Q-33) |
| GET | `/day-end` | dayEnd.read | `{ day: ISODate; labId? }` | `{ lab; closed: boolean; record?: DayEndRecord }[]` | M2 |
| POST | `/day-end` | dayEnd.close | `{ tickedItemIds }` | `DayEndRecord` | M3 |

### 9.10 Overview (`overview.ts`)
| Method | Path | Permission | Response | Build |
|---|---|---|---|---|
| GET | `/home` | home.read | `{ pending: PendingWorkLine[]; alerts: AlertView[] }`, contents by role (FR-19) | M2 (CM) |
| GET | `/problems` | problems.read | `ProblemView[]` + page (filters `labId?`, `source?`) | M2 |
| GET | `/students/:id/log` | studentLog.read | `{ holding: StockRow[]; history: HistoryLineView[] }` | M2 (CM read; Q-43) |

`PendingWorkLine = { kind: 'TRANSFER_REQUESTS_TO_DECIDE'|'FLAGGED_ITEMS'|'LABS_CLOSING'|'LABS_NOT_CLOSED_DAY'|…; count: number; href: string }`.

### 9.11 Photos (`photos.ts`)
| Method | Path | Permission | Request | Response | Build |
|---|---|---|---|---|---|
| POST | `/photos` | photo.upload | multipart `file` (jpeg/png/webp, ≤ 10 MB, TD/Q-41) + `step: PhotoStep` | `{ photoId }` (201) | M2 (needed for CM flags) |
| GET | `/photos/:id` | photo.read + scope (the photo is referenced by a history line the caller may read) | — | image stream, `Cache-Control: private` | M2 |
