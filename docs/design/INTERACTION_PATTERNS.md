# Interaction Patterns — Central Manager

Status: **Proposed — awaiting approval.** Error codes are from `API_CONTRACTS.md` §4; screens from `SCREEN_SPECIFICATIONS.md`.

## 1. Universal patterns
| Pattern | Rule |
|---|---|
| **Confirm before change** | Every action that changes status, responsibility, lifecycle, accounts or the checklist ends in **one** ConfirmDialog with a ChangeSummary (PRD §7). Read-only actions and form drafts never ask. |
| **One key per intent** | The Idempotency-Key is created when the confirm dialog (or single-step form) opens and is reused on retry. Double-clicks can't double-apply. |
| **Pending** | The confirm button shows a spinner and a "…ing" label and locks. The dialog can't be dismissed while pending. Other inputs are disabled. After 10 s the text "Still working…" appears. Never optimistic: the UI changes only after the server confirms. |
| **Success** | Simple: the dialog closes, a toast shows, and data reloads in place. Multi-step: a success panel with next actions. Focus moves to the toast's region or the panel heading. |
| **Validation failure (422)** | Field errors show inline; the dialog or form stays open and the first invalid field is focused. Row errors (import) appear in the RowErrorTable. |
| **Conflict (409 ITEM_CHANGED)** | The dialog stays open with the conflict banner "This item has changed since you opened this page. Someone else acted on it first." and the primary action **Reload**. Nothing was changed. |
| **Rule refusal (409 TRANSITION_NOT_ALLOWED / LAB_NOT_ACTIVE / ITEM_WITH_STUDENT / DEACTIVATION_BLOCKED)** | A danger banner with the plain reason from the server, plus a link to what's blocking (e.g. "2 items are still with students · View items"). |
| **Session expired (401)** | A dialog "Your session has ended. Sign in again to continue." → sign-in → return to the same URL. Unsaved form data is kept in session storage for the same tab only. |
| **Forbidden or not found (403/404)** | Full-page message without technical codes, with a link to Home. |
| **Network or server error (500)** | Banner "Something went wrong and nothing was changed. Try again." + the requestId in tertiary text. The same key is reused on retry. |
| **Unsaved changes** | Leaving a dirty form or drawer asks: "Discard changes?" with **Keep editing** (default) and Discard. |
| **URL is state** | Filters, search, sort, page, tabs and the open drawer item are in the URL. Back and forward restore them. |
| **Fresh data** | Data loads on page load and after every successful action. No polling or live updates (PRD §2). Counts in the sidebar refresh on navigation. |
| **Keyboard** | `/` focuses item search · `Esc` closes overlays · `Enter` submits forms. No other custom shortcuts. |

## 2. Action specifications
Columns: **Entry** · **Inputs** · **Validation** · **Confirmation** · **Pending** · **Success** · **Failure** · **Then**.

### 2.1 Sign in (FR-01)
Entry: `/sign-in`. Inputs: email, password. Validation: both present, email format. Confirmation: none. Pending: "Signing in…". Success: → Home. Failure: generic incorrect-or-inactive message; 429 wait message. Then: Home.

### 2.2 Create lab (FR-02)
Entry: Labs › Create lab (drawer). Inputs: name, college key, college name, location, optional LA and Instructor. Validation: required fields; duplicate college (409). Confirmation: not needed (creates a new record; no status or responsibility change). Pending: "Creating…". Success: toast "Lab created." Failure: inline field errors; duplicate message on the College field. Then: Lab detail.

### 2.3 Edit lab or assign staff (FR-02)
Entry: Lab detail › Edit, or the Staff tab › Change. Inputs: changed fields; LA and Instructor. Validation: required; an LA already assigned elsewhere is disabled. Confirmation: only when **staff assignment** changes: ChangeSummary "Lab Associate: Ravi Kumar → Meena Iyer". The note "Items stay with Ravi Kumar until reassigned" depends on Q-12. Pending/success/failure: standard; conflict on a stale version. Then: Lab detail.

### 2.4 Deactivate lab (FR-03, W8)
Entry: Lab detail › ⋯ › Deactivate lab (secondary danger-text item). Inputs: none (expectedVersion). Validation: lab is Active. Confirmation (alertdialog, danger): "Deactivate Pune Lab?" ChangeSummary:
- Lab: Active → Closing
- Ravi Kumar (Lab Associate) is alerted to ship every item back
- Students must return items they hold (currently 2)
- The lab becomes Deactivated when you have accepted every item.
- Pending decision Q-06: effect on requests and reservations.

Primary "Deactivate lab" (danger). Pending: "Deactivating…". Success: the page reloads in the Closing state with the DeactivationBlockers panel. Failure: banner. Then: stays on Lab detail.

### 2.5 Finish deactivation (FR-03): no button
There's deliberately **no "Finish" button**. The lab becomes Deactivated automatically when the CM accepts the last handed-back item (S-07). The blockers panel explains this.

### 2.6 Reactivate lab (FR-03, W9)
Entry: Lab detail (Deactivated) › primary Reactivate lab. Confirmation: "Pune Lab: Deactivated → Active. Its students will see the lab again. Send stock to it from Send to lab." Success: toast, plus a link "Send stock to Pune Lab" (prefills Send to lab). Then: Lab detail.

### 2.7 Add or edit person (FR-04)
Entry: People › Add person (drawer). Inputs: name, email, role, optional lab. Validation: email format and unique (409 → field error naming the existing account). Confirmation: none for add (new record); for edit, only if the email changes ("They will sign in with the new email"). Success: toast (+ the credentials panel if Q-17 is approved). Then: People list.

### 2.8 Deactivate person (FR-04)
Entry: People row ⋯ or Person detail. Confirmation (danger): ChangeSummary "Account: Active → Deactivated. They're signed out immediately and can't sign in. Their name stays in history." The warning block lists assignments and responsibility (Q-29). Success: the row shows Deactivated. Failure: banner.

### 2.9 Replace Lab Associate (W10): partly pending Q-12
Entry: People ⋯ › Replace… Steps: New person → Assign → Old account → (Items and tasks: pending) → Review. Final confirmation lists every change. Each step validates before Continue; Back keeps entries.

### 2.10 Upload stock file (FR-06)
Entry: Upload stock › Upload a file. Inputs: file, optional destination. Validation: type and size client-side ("Choose an .xlsx or .csv file up to 5 MB"); every row server-side. **If any row fails: banner "Nothing was saved", the row error table, and no preview.** Confirmation: ChangeSummary (count, status, responsible, destination). Pending: "Saving 1,240 items…". Success: panel. Failure on save: "Nothing was saved" + the reason → back to the file step. Then: Stock (filtered to the new items) or upload another.

### 2.11 Add one item (FR-06)
Entry: Upload stock › Add one item. Inputs: name, quantity, unit cost, optional serial and details, optional destination. Validation: inline; duplicate serial (409) on the field. Confirmation: compact ChangeSummary. Success: toast + "Add another" (form reset, destination kept).

### 2.12 Correct item details (FR-07): pending Q-07
Entry: Item page › Correct details. Inputs: descriptive fields + optional reason. Confirmation: before → after table + "This correction will be added to the item's history." Success: the timeline shows the new "Details corrected" entry at the top.

### 2.13 Send to lab (FR-08)
Entry: Send to lab, or the Stock selection bar. Inputs: allocations + quantities, lab. Validation: quantity 1..available; lab eligible (Q-27). Confirmation: ChangeSummary (status → In transit, responsible stays CM). Pending: "Sending…". Success: panel. Failure: conflict (someone changed an allocation: the affected rows are highlighted with "Only 30 now available") → adjust and retry. Then: Open shipments.

### 2.14 Receive hand-back (FR-09, FR-03)
Entry: Incoming › shipment (or the Lab detail blockers link). Inputs: per line accepted qty; when flagged, reason + note + optional photo. Validation: accepted + flagged = sent; note required. The photo is uploaded first: PhotoInput shows "Uploading…", and confirm is disabled until done. Confirmation: grouped ChangeSummary. Success: received, with the lab state outcome message (Deactivated or still Closing). Failure: conflict / banner. Then: Incoming list.

### 2.15 Decline transfer request (FR-11)
Entry: Transfer requests › Waiting › Decline. Inputs: note (required). Confirmation: the dialog itself (note + "Decline request"). Success: toast; the row moves to Decided. Failure: conflict if already decided.

### 2.16 Start transfer (FR-11)
Entry: Go ahead (request), Lab detail Move, or Start a transfer. Inputs: from lab, In lab allocations + quantities, to lab. Validation: only In lab; to ≠ from; quantity ≤ available. Confirmation: ChangeSummary (In lab → Reserved for transfer; who ships; who stays responsible). Success: panel "Transfer started. Anita Rao has been asked to ship the items." Then: Transfer requests › Transfers in progress.

### 2.17 Edit checklist (FR-18)
Entry: Checklist settings. Inputs: add, rename, reorder (drag or Move up/down), remove. Validation: non-empty labels; ≤ 100 items. Confirmation: the diff list + the effective date. Success: toast "Checklist saved. It applies from tomorrow." Failure: banner; edits are kept.

### 2.18 Find an item's holder (FR-19 three-click rule)
Entry: the header search or Home "Find an item" (type) → result row shows the status and responsible person (0 clicks) → Enter or click opens the Item page (1 click). Alternatives: see INFORMATION_ARCHITECTURE §4.

### 2.19 View photo evidence (FR-14/15/16/20)
Entry: any thumbnail in a timeline, audit or problem. Opens the PhotoViewer dialog; arrows step through photos of the same entry. Failure to load: "This photo couldn't be loaded. Try again." (the record itself still shows).
