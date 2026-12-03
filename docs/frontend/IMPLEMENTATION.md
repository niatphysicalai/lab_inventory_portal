# Central Manager Frontend — Implementation

Status: **Complete for review** (2026-12-02). Mock data only; no real backend is integrated.
Built against: `docs/design/*` (treated as approved when this phase was assigned), `docs/architecture/*`, `src/contracts/**`.

## 1. How to run
```bash
npm install
npm run dev            # http://localhost:3000 → /sign-in
# Mock sign-in: anjali.menon@example.org / mock-password-123   (shown on the sign-in page in mock mode)
npm run verify         # format, lint, typecheck, unit tests, production build
node tests/e2e/cm-walkthrough.mjs <dir>   # browser walkthrough against a running dev server (Edge)
```
`DATA_SOURCE` defaults to `mock`. The mock is **refused when `NODE_ENV=production`**, so `next start` won't serve mock data. Any other `DATA_SOURCE` value fails loudly until integration.

## 2. Architecture of the frontend
```
page.tsx (Server Component) ──getDataSource()──► CentralManagerDataSource (src/data-access/types.ts)
   │                                                 └─ today: createMockDataSource()   (src/mocks/**)
   └─ renders client components ──commands──► src/data-access/client.ts ──► server actions (actions.ts) ──► same data source
```
- **Reads:** pages are Server Components and call the data source with typed queries parsed from the URL using the contract Zod schemas (`parseQuery`). Filters, search, tabs and pagination live in the URL.
- **Commands:** client components import **only** from `@/data-access/client`. Every command takes an idempotency key (`useCommand`), shows a pending state, and surfaces the server's plain-language error. Nothing is optimistic.
- **Server actions as a temporary transport** (proposed D-022): while only the mock exists, commands travel as server actions, and each one re-checks the Central Manager session. At integration, `client.ts` is re-implemented against `/api/v1` with the same signatures (D-008), and `getDataSource()` returns the real implementation. **No visual component changes.**
- **Boundaries enforced by ESLint:** components and client code can't import `@/mocks/**`, `@/data-access/server` or server code. App files can't import mocks or the DB.
- **Client components** are used only where interaction needs them: forms, drawers, dialogs, the selection table, wizards, the checklist editor, search, filters and toasts. Lists and detail pages render on the server.

## 3. Routes (all under the `(cm)` route group, guarded by `requireCentralManager()` in the layout)
| Route | Screen (design ref) | Interactive parts |
|---|---|---|
| `/sign-in` | S-00 | Validation, wrong-password message, pending |
| `/cm` | S-01 Home | Pending-work links, alerts, item search |
| `/cm/labs` | S-02 | Search, status filter, sort, pagination, Create lab drawer |
| `/cm/labs/[labId]` (tabs: items, staff, audits, day-end, history) | S-02b | Edit drawer, Deactivate / Reactivate confirm, staff assignment drawer + confirm, status filter, Move items link, deactivation blockers |
| `/cm/people` | S-03 | Search, role and status filters, Add person drawer, Deactivate confirm, Replace… |
| `/cm/people/[userId]` | S-03 detail | Edit, Replace…, Deactivate |
| `/cm/people/[userId]/replace` | W10 wizard | Steps 1–2 and review built; step 3 shown as awaiting a product decision |
| `/cm/stock` | S-04 | Search, lab and status filters, pagination, select central-store rows → Send to lab |
| `/cm/items/[itemId]` | S-04a | "Where it is", permanent history with photos, Correct details (drawer + review) |
| `/cm/stock/upload` (tabs: file, one) | S-05 | Drop or choose file, check, row errors (nothing saved), preview, confirm, success; add one item |
| `/cm/send` (tabs: new, open) | S-06 | Items with quantities (client search keeps choices) → lab → review → confirm → success; open shipments |
| `/cm/incoming`, `/cm/incoming/[shipmentId]` | S-07 | Accepted quantity per line, auto-flagged remainder, reason + note required, optional photo (camera or file), confirm, outcome |
| `/cm/transfers` (tabs: waiting, decided, progress) | S-08 | Decline with required note, Go ahead |
| `/cm/transfers/new` | S-08 start | Supplying lab (reloads In lab items), receiving lab, quantities, confirm |
| `/cm/problems` | S-09 | Source and lab filters; each line opens the item history at that entry. No actions, by design. |
| `/cm/audits` (tabs: audits, day-end) and `/cm/audits/[auditId]` | S-10 | Lab, date-range and "has missing" filters; day picker and status filter; photo viewer |
| `/cm/settings/checklist` | S-11 | Rename, add, remove, Move up/down and drag reorder; diff confirmation; applies from tomorrow |
| `/cm/students/[studentId]` | S-12 | Read-only log |

Also present: `loading.tsx` (skeleton), `error.tsx` (retry), `not-found.tsx`, `src/app/icon.svg`.

## 4. Shared UI (src/components)
- **ui/:** `Button`/`LinkButton`/`IconButton` (variants, pending), `Badge`, `Banner`, `Field` + `TextInput`/`Select`/`Textarea`/`QuantityInput`, `Table`/`Th`/`Td`/`Tr`/`Sub`, `Pagination`, `Tabs`, `PageHeader` (+ breadcrumbs), `Modal` (native `<dialog>`; dialog and drawer variants), `ConfirmDialog`, `ChangeSummary`/`Change`, `CommandErrorBanner`, `EmptyState`, `Toast`, `ListToolbar` (`SearchField`, `FilterSelect`, `DateFilter`, `CheckboxFilter`), `Stepper`.
- **domain/:** `StatusBadge` (nine PRD statuses, six tones, shape markers), `LabStatusBadge`, `AccountBadge`, `MarkBadge`, `Responsible`, `HistoryTimeline`, `PhotoThumb` (+ viewer), `PhotoInput` (camera or file), `DeactivationBlockers`.
- **layout/:** `Sidebar` (five groups, counts), `Header`, `GlobalSearch` (combobox), `MockDataBanner`.
- **copy/labels.ts:** plain-language labels. Status labels come only from `src/contracts`.
- **Tokens:** `src/app/globals.css` `@theme` maps every DESIGN_TOKENS colour, type size, radius and shadow. The default Tailwind palette is cleared (`--color-*: initial`), so pages can't use off-system colours. Fonts are Inter and JetBrains Mono via `next/font`. Icons are `lucide-react` 1.80.0 (pinned).

## 5. Deviations from the design (and why)
| Design | Implemented | Reason |
|---|---|---|
| Breadcrumbs in the header | Breadcrumbs at the top of each page's header area | Layout can't know page crumbs without a client store; keeps pages self-contained |
| Whole table row clickable | Primary cell is the link | Avoids nested-interactive problems; real links keep open-in-new-tab |
| Stock row opens a preview drawer | Row link opens the Item page; the table already shows status and responsible | Holder is visible in the list itself (0 extra clicks); avoids a second read path |
| Sidebar collapse below 1180 px | Fixed 232 px sidebar | Not needed at the 1280 px minimum. Verified: no horizontal page scroll at 1280×720 |
| Upload preview before saving | Implemented via a dry-run read (CA-10) | The approved contract saves in one call; a dry-run is proposed |
| Alerts "since your last visit" | "Alerts", latest 10 | Read state is pending Q-30 |

## 6. Product rules still open (shown as "awaiting a product decision", never invented)
Correct details fields (Q-07; follows the design proposal: descriptive fields only) · first password (Q-17; no password created) · replace step 3, reassignment (Q-12; not built) · flagged-item resolution (Q-02/Q-16; Problems is read-only) · closure of reserved, handed-over or returned items (Q-06; shown as "Other items" in the blockers) · whether deactivating staff must wait (Q-29; warning only) · which labs can receive (Q-27; design proposal: Active with a Lab Associate) · alert read state (Q-30) · empty checklist (Q-33; refused) · creation recorded as one or two steps (Q-22; note in the confirmation) · partial fulfilment of transfer requests (Q-40; one supplying lab).

## 7. Verification performed (2026-12-02)
- `npm run verify`: Prettier ✔ · ESLint ✔ (0 problems) · `tsc` ✔ · Vitest **49/49** ✔ · `next build` ✔ (23 routes).
- **Browser walkthrough** (Playwright driving the installed Microsoft Edge, 1440×900 and 1280×720, against the running dev server): **58 checks passed** in the final run, 3 skipped. Skips were one-off mock data already used by earlier runs against the same server: the hand-back receipt and decline / go-ahead. All three **passed in earlier runs** of the same script. No console errors, page errors or HTTP 5xx in the final run.
- **Covered:**
  - sign-in validation, wrong password and success; route guard and sign-out
  - every listed route renders one `<h1>`; lab tabs
  - closing-lab blockers; deactivated banner and Reactivate
  - Home's four pending-work links; header search shows holder, one click to the item
  - stock filter and selection → prefilled Send wizard → shipment → Open shipments
  - invalid upload saves nothing (no preview); valid upload saves and is searchable; add-one-item validation
  - incoming partial accept, flag needs reason and note, outcome "stays Closing", flag appears in Problems, Problems → item history
  - decline needs a note; go ahead → start transfer
  - create lab validation, duplicate college, create, deactivate
  - add person, duplicate email, deactivate; replace wizard opens
  - checklist reorder, add, confirm, save
  - audit detail groups; photo viewer
  - day-end filter
  - skip link; "/" shortcut
  - no horizontal scroll at 1280 px.
- **Visual review** of screenshots (home, lab closing, stock, item, upload errors, incoming confirm, checklist confirm) found and fixed: stretched filter selects, unclear "still to be shipped back" wording, favicon 404.

## 8. Not verified / limitations
- Screen-reader pass (NVDA), 200 % zoom, and an automated axe scan were **not run**.
- The real camera wasn't exercised: Playwright has no camera here. The file-picker path and the "camera blocked" message logic are implemented but not observed in a browser.
- `.xlsx` parsing isn't implemented in mock mode (it says so on screen). Real parsing is server-side (D-018) at integration.
- The walkthrough ran against a dev server that was **already running on port 3000 and not started by this session**. Its in-memory mock data now contains test records (e.g. "Test Lab …"); restarting it resets the data.
- Firefox and Chrome weren't tested; only Edge (Chromium).
