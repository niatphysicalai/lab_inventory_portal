# Mock Data Contract

The mock exists so the Central Manager UI can be built and reviewed before the backend. **It is not production logic and nothing is persisted.**

## 1. Where it lives and how it is isolated
| Path | Purpose |
|---|---|
| `src/data-access/types.ts` | The typed interface screens depend on: `CentralManagerReads` + `CentralManagerCommands` (mirrors API_CONTRACTS §9) |
| `src/data-access/views.ts` | Frontend view types, i.e. contract **extensions** (§4) |
| `src/data-access/server.ts` | `getDataSource()`: selects the implementation; refuses mock in production; session guard |
| `src/data-access/actions.ts`, `client.ts` | Command transport (server actions now, `/api/v1` at integration) |
| `src/mocks/db.ts` | In-memory tables shaped like `src/contracts/domain/entities.ts`; process-wide singleton |
| `src/mocks/fixtures.ts` | Deterministic fictional data generator (seeded PRNG; identical on every start) |
| `src/mocks/mock-source.ts` | Implementation of the interface over the tables |
| `src/mocks/csv.ts` | Minimal CSV reader for the upload screen (mock only) |
| `public/samples/*.csv` | Fictional sample files: `stock-valid.csv`, `stock-with-errors.csv` |

ESLint forbids importing `@/mocks/**` from `src/app/**` and `src/components/**`. Every screen shows the **"Mock data"** banner while the mock is active. Mock data resets whenever the server restarts.

## 2. What the fixtures contain (all names, colleges and emails are fictional; emails use `example.org`)
| Data | Content |
|---|---|
| Labs | **40** campus labs. 37 Active, 1 Closing (Pune Lab), 2 Deactivated (Mysuru, Raipur). 2 Active labs have no Lab Associate (Guntur; Hubballi also has no Instructor). One lab per college (unique `collegeKey`). |
| People | 1 Central Manager. 40 Lab Associates: 37 assigned, 2 unassigned and available for replacement, 1 deactivated (left Mysuru). 9 Instructors covering 4–5 labs each. 108 students (3 per staffed lab) with SSO fields. |
| Totals (fresh start) | 145 items · 380 allocations · 1,035 history lines · 46 audits · 5 problems |
| Items | 12 bulk catalogue items (no serial) and serialised high-value units (Raspberry Pi 5, Jetson Orin Nano, LiDAR, robotic arm, depth camera, soldering station). Costs are in paise; several are above ₹5,000. |
| Allocations | Central store stock (With Central Manager); 6 bulk lines + 3 serialised units per staffed active lab (In lab). **All nine statuses are present.** |
| Shipments | (1) Central → Delhi, waiting. (2) Central → Chennai, **partially received**: 18 accepted, 2 flagged, one line still in transit. (3) **Pune hand-back** waiting for the CM. (4) Chennai → Hyderabad transfer, Reserved for transfer, from a request. (5) Jaipur → Lucknow transfer, In transit for 6 days (never accepted, §10). (6) Completed Mumbai → Bengaluru transfer with 1 unit flagged. |
| Transfer requests | 3 Waiting, 1 Declined (with note), 1 Went ahead |
| Problems | Flagged on receipt (2), returned missing or damaged (1, with photo), missing in an audit (Lucknow, Kolkata) |
| Audits | About 1–2 per active staffed lab in the last 11 days. Both groups. Photo on Present lines above ₹5,000. Some Missing lines. |
| Checklist | Version effective 30 days ago (5 items) and 10 days ago (6 items) |
| Day-end | 8 days per staffed lab. Today about 75 % closed. |
| History | A causally consistent chain per allocation: created → sent → accepted → (approved → handed over (photo) → student accepted → returned → return accepted (photo)) / transfer / hand-back / flag. Some items have a full completed borrowing cycle. |
| Alerts | 6 Central Manager alerts from §9 events |

**Invariants checked by `tests/unit/frontend/mock-fixtures.test.ts`:**
- UUID-shaped unique ids
- only the nine approved statuses, all present
- every allocation has a positive quantity and an existing responsible person
- **allocations sum to each item's total quantity**
- unique serials
- every problem links to a history line
- every allocation has history
- high-value Present audit lines have photos

## 3. Mock behaviour (commands)
All inputs are validated with the contract Zod schemas (`VALIDATION_FAILED` with `fieldErrors` or `rowErrors`). Every command takes an idempotency key: the same key and body **replays** the result, and the same key with a different body returns `IDEMPOTENCY_KEY_REUSED`. Versioned rows return `ITEM_CHANGED` when stale.

| Command | Mock rule (open-question choices follow the approved design proposals) |
|---|---|
| createLab / updateLab | Duplicate college → `DUPLICATE`. College key isn't editable (Q-21). |
| assignLabStaff | An LA already assigned elsewhere → `DUPLICATE`. Items are **not** moved (Q-12). |
| deactivateLab / reactivateLab | Active → Closing (+ alert to LA); Deactivated → Active |
| createStaff / updateStaff / deactivateStaff | Unique email. No temporary password (Q-17). Deactivation ends sessions and keeps assignments (Q-29). |
| previewStockImport / importStock | CSV only (`.xlsx` → `UNSUPPORTED_MEDIA_TYPE` with an honest message). All-or-nothing. Row errors by spreadsheet row. Duplicate serial within the file and against existing items. Creation writes `STOCK_CREATED` (Q-22). Destination = create, then ship (two history lines). |
| createItem / correctItem | Same row rules. Correction changes descriptive fields only, with a `STOCK_CORRECTED` history line (Q-07). |
| createShipment | Only With Central Manager; quantity ≤ available (splits the allocation); target must be Active with an LA (Q-27) |
| receiveShipment | CM receives **hand-backs only**. accepted + flagged = sent. Flagged part → Flagged, sender stays responsible, problem + history. Accepted part → With Central Manager, CM responsible. **Last item accepted and nothing left at the lab → Deactivated.** |
| declineTransferRequest | Waiting only; note required |
| startTransfer | Only In lab items (`ITEM_WITH_STUDENT` otherwise). Reserved for transfer at the source; request → Went ahead. |
| updateChecklist | New version effective tomorrow (replaces an existing future version). Empty list refused (Q-33). |
| uploadPhoto | Type and size checked; stores metadata only (no image bytes) |
| signIn | Only the mock CM has a password: `anjali.menon@example.org` / `mock-password-123` |

## 4. Proposed contract additions (CA-xx), for the system-architect to accept or reject
Declared in `src/data-access/views.ts` and `types.ts`; **the approved contracts were not edited.**
| ID | Addition | Needed by |
|---|---|---|
| CA-01 | `LabOption` list for pickers | Send to lab, transfers, assignment |
| CA-02 | `detail` text on pending-work lines | Home |
| CA-03 | `message` and `labName` on alerts | Home |
| CA-04 | Item name and serial on shipment lines | Incoming receipt |
| CA-05 | `itemsSummary`, `units`, `unitsReceived` on shipment summaries | Open shipments, transfers in progress |
| CA-06 | Lab and people names on transfer requests | Transfer requests |
| CA-07 | Day-end row shape (`lab {id,name,lifecycle}`, closer name, checklist date) | Day-end monitoring |
| CA-08 | Student header on the student log | Student log |
| CA-09 | "Central store" stock filter (`labId` is a UUID only) | Stock |
| CA-10 | Dry-run of a stock import (preview before saving) | Upload stock |
| CA-11 | Stock-correction request shape (endpoint HOLD, Q-07) | Item page |
| CA-12 | Receive result with the lab lifecycle outcome | Incoming |
| CA-13 | Person detail with responsible units | People |
| CA-14 | Deactivation-blocker summary on lab detail (currently derived client-side) | Lab detail |
| CA-15 | Lab history read (`GET /labs/:id/history`) | Lab detail, History tab |
