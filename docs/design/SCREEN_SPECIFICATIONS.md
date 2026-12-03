# Screen Specifications — Central Manager

Status: **Proposed — awaiting approval.** Each screen lists PRD trace · purpose · layout · content · actions · states · items **pending a product decision** (shown in specs only; the UI never displays question codes).
Components are from `COMPONENT_SPECIFICATIONS.md`; action flows are in `INTERACTION_PATTERNS.md`; API from `docs/architecture/API_CONTRACTS.md`.
The prototype (`docs/design/prototype/central-manager.html`) shows the screens marked ▶.

---

## S-00 Sign in ▶ (FR-01 p.5)
- **Layout:** a centred 400 px panel on the canvas. Product name "NxtWave Lab Portal", then "Sign in", Email, Password, primary "Sign in", and the line "Students sign in through the NxtWave learning portal."
- **States:** pending ("Signing in…"); error banner "Email or password is incorrect, or the account is not active." (one message for all cases, per AUTHENTICATION.md); throttled "Too many attempts. Wait 15 minutes and try again."
- **Pending decision:** first-sign-in password change screen (Q-17).

## S-01 Home ▶ (FR-19 p.10; §9 pp.15–16)
- **Purpose:** show only the work waiting for the CM; every line opens the screen where it's done.
- **Layout:** PageHeader "Home" + today's date (IST). Then:
  1. **Waiting for you** (PendingWorkList, full width; four rows in this order):
     | Row | Example text | Destination |
     |---|---|---|
     | Transfer requests to decide | "3 transfer requests to decide · oldest 2 days ago" | Transfer requests › Waiting |
     | Flagged items | "5 flagged items in 3 labs" | Problems (Flagged on receipt) |
     | Labs closing | "1 lab closing · Pune Lab: 12 items still to be shipped back" | Labs (Closing), or the lab directly if only one |
     | Labs that have not closed the day | "7 of 38 active labs have not closed today" | Audits and day-end › Day-end (today, Not closed) |
     A zero-count row stays visible in a muted style with "None", so the CM can trust the list is complete.
  2. **Two columns below** (60/40):
     - **Alerts since your last visit:** a list of §9 CM alerts (flagged on receipt, a transfer asked for, items shipped back, an audit with Missing items). Each shows lab, sentence, time and a link. Read or dismiss behaviour is pending Q-30; until then it shows the latest 10 alerts.
     - **Find an item:** a search box (same behaviour as the header search) with the hint "Search by item name or serial number".
- **Not included:** charts, totals, KPIs, welcome text.
- **States:** skeleton rows; load error banner with retry.

## S-02 Labs ▶ (FR-02, FR-03, FR-19 pp.5–6, 10)
- **PageHeader:** "Labs" · "All campus labs, their staff and stock." · primary **Create lab**.
- **Toolbar:** search (lab name, college) · filter Status (Active / Closing / Deactivated; default **All**, because the PRD says the CM sees both kinds) · count "40 labs".
- **Table columns:**
  | Lab | Status | Lab Associate | Instructor | Items | Latest audit | Today |
  |---|---|---|---|---|---|---|
  | Name (primary link) + college and location (secondary line) | LabStatusBadge | Name, or "Not assigned" (warning text) | Name, or "Not assigned" | right-aligned count of item units in the lab | date, or "No audit yet" | "Day closed" ✓ or "Not closed" (Active labs only) |
- **Row click** opens Lab detail. Sort by Lab (default), Items, Latest audit.
- **Empty:** "No labs yet. Create the first campus lab to start." + Create lab.

### S-02a Create or edit lab (drawer, form 560 px)
- **Fields:**
  - Lab name
  - College (the key used to match NxtWave SSO students; label "College ID or name as NxtWave provides it". Final wording pending Q-20)
  - College display name
  - Location
  - Lab Associate (Combobox, optional, "Assign later")
  - Instructor (Combobox, optional)
- **Edit:** same drawer. The College key field is **read-only** with the help text "The college can't be changed here." (pending Q-21).
- **Validation:** required fields. "A lab already exists for this college. Each college has one lab." (409 DUPLICATE). The LA combobox lists only Lab Associates who aren't assigned to another lab (Q-28); those already assigned are shown disabled with their lab name.
- **Submit:** "Create lab" / "Save changes" → toast "Lab created." → Lab detail.

### S-02b Lab detail ▶ (FR-19, FR-03)
- **PageHeader:** lab name + LabStatusBadge · college · location · actions: **Edit**, overflow menu (Deactivate lab, or Reactivate lab when Deactivated).
- **Summary strip:** a single bordered row, not cards. Lab Associate · Instructor · Items (units) · Latest audit · Today's day-end.
- **Tabs:**
  - **Items** (default): StockTable scoped to this lab (Item, Qty, Status, Responsible, Updated). Selecting In lab rows enables **Move to another lab** (FR-11 "open the supplying lab's stock, choose Move") → Start transfer, prefilled.
  - **Staff:** the assigned LA and Instructor with links to People, plus **Change** (opens the assignment drawer).
  - **Audits:** this lab's audits (S-10 table filtered).
  - **Day-end:** the last 30 days, Closed / Not closed.
  - **History:** all history lines for items in this lab (read-only timeline).
- **Closing state:** a **DeactivationBlockers** panel appears above the tabs (warning border):
  > **Pune Lab is closing.** It becomes Deactivated when you have accepted every item handed back.
  | Condition | Count | State | Link |
  |---|---|---|---|
  | Items with students: students must return them first | 2 | ✕ Blocking | View items |
  | Items still in the lab: the Lab Associate ships these back | 12 | ✕ Blocking | View items |
  | Items handed back, waiting for your acceptance | 6 | ✕ Blocking | **Open in Incoming** |
  | Items you flagged on hand-back: the lab stays Closing until these are resolved | 1 | ✕ Blocking | Open in Problems |
  | Everything accepted | — | ✓ when all the above are 0 | — |
  - Rows show ✓ "Done" when their count reaches 0.
  - *Pending product decision (Q-06):* rows for items Reserved for student, Handed over, Returned or Reserved for transfer, and for open requests. *Pending (Q-02/Q-16):* how a flagged hand-back is "resolved". Until decided, the flagged row has no action beyond viewing.
- **Deactivated state:** an info banner "This lab is deactivated. It holds no stock. Its history stays available." Items tab is empty; History available; primary action **Reactivate lab**.

## S-03 People ▶ (FR-04 p.6; W10 pp.12–13)
- **PageHeader:** "People" · "Lab Associate and Instructor accounts." · primary **Add person**.
- **Toolbar:** search (name, email) · Role (All / Lab Associate / Instructor) · Status (Active default / Deactivated / All).
- **Table:** Name (link) · Email · Role (neutral badge) · Labs (names; "Not assigned") · Status (Active / Deactivated badge) · row menu (Edit, Replace…, Deactivate…).
- **Add or edit person (drawer):** Name, Email, Role (radio: Lab Associate / Instructor; role is read-only on edit, Q-28), Assign to lab (optional Combobox). Duplicate email error: "This email is already used by {name}. Each email can be used once."
  - *Pending (Q-17):* how first sign-in credentials are given. The proposed design is a one-time panel after create: "Temporary password: ••••••• [Show] [Copy]. It will not be shown again. Ask {name} to change it at first sign-in." Built only if approved.
- **Person detail:** profile, labs, status, "Items this person is responsible for" (table with count), recent history involving them.
- **Deactivate (dialog, danger):** ChangeSummary: "{Name} will not be able to sign in. Their name stays in history." If they're assigned to a lab or responsible for items, a warning lists them: "Responsible for 46 items in Pune Lab · assigned to Pune Lab." (Q-29: whether this blocks deactivation is pending; the design shows the warning and allows confirming only if the product owner confirms that's allowed.)
- **Replace… (W10; 3-step page `/cm/people/[id]/replace`):**
  1. **New person:** pick an existing unassigned person or "Add a new person" (inline form).
  2. **Assign:** shows the lab(s) the old person is assigned to → they'll be assigned to the new person.
  3. **Old account:** deactivate {old name}.
  4. **Items and tasks** — *pending product decision (Q-12)*. The step layout is reserved: a summary of the items to reassign (count by status) and the open tasks. **Not built until Q-12 is answered.**
  - Review → confirm → success.

## S-04 Stock ▶ (FR-07 p.7)
- **PageHeader:** "Stock" · "Every item, where it is and who is responsible." · primary **Add stock** (→ Upload stock) · secondary **Send to lab**.
- **Toolbar:** search (item name, serial or tag) · Lab (All / Central store / each lab) · Status (multi-select, nine PRD statuses) · Responsible (person combobox) · density toggle · count.
- **Table** (one row per tracked quantity, i.e. allocation; how identical rows are grouped is pending Q-04):
  | ☐ | Item | Qty | Status | Lab | Responsible | Updated |
  |---|---|---|---|---|---|---|
  | select (only With Central Manager rows can be selected, for Send to lab) | name (link) + serial/tag in mono, secondary | right-aligned | StatusBadge | lab name or "Central store" | ResponsibleCell ("Anita Rao · Central Manager"; "(sender)" while In transit or Flagged) | relative date ("2 days ago"; absolute in a tooltip) |
- **Row click** opens the **Item drawer** (preview): summary, all allocations, last 5 history entries, "Open full item page". This keeps the holder lookup within 1–2 clicks.
- **Selection bar:** "4 selected · 23 units · **Send to lab** · Clear".

### S-04a Item page ▶ (FR-07, FR-20, §8)
- **PageHeader:** item name · serial/tag (mono) · actions: **Correct details** (secondary; *pending Q-07*), overflow menu: "Open in Stock".
- **Summary section** (definition list, 2 columns): Unit cost (₹) · Total quantity · Added on · Added by · Optional columns (key: value).
- **Where it is** (table of allocations): Qty · Status · Lab · Responsible · Since. This answers "who holds it" at a glance.
- **History** (HistoryTimeline): permanent, newest first, with photos. Subtitle: "History can't be edited or deleted."
- **Correct details (drawer)** — *pending product decision Q-07*. Proposed fields are descriptive only: Name, Unit cost, Serial or tag, Optional columns, plus "Reason for correction (optional)". Status, quantity, lab and responsible person are **not editable** here. Confirm shows before → after values and "This correction will be added to the item's history."

## S-05 Upload stock ▶ (FR-06 pp.6–7; §10 p.17)
- **PageHeader:** "Upload stock" · "Add new items. Nothing is saved until every row is valid." Tabs: **Upload a file** · **Add one item**.
- **Upload a file**, a 4-state flow on one page with a right summary panel:
  1. **Choose file:** FileUpload + "Destination (optional): Keep at central store ▾ / {lab}" + note "Required columns: Name, Quantity, Unit cost. Optional: Serial or tag number and other columns." (Exact template pending Q-23. A "Download template" link is shown only if approved.)
  2. **Checking:** "Checking 1,240 rows…" (pending state; Cancel available).
  3a. **Problems found (invalid):** a danger banner: **"Nothing was saved. 3 rows have problems."** "Fix these rows in your file and upload it again." The RowErrorTable shows Row · Column · Problem · How to fix, e.g. Row 14 · Unit cost · "Unit cost is missing" · "Add a cost in rupees". Duplicates: "Serial number SN-0042 is already used (row 7 and row 31)" or "already used by an existing item: Arduino Uno (Pune Lab)". **No preview of "importable" rows is shown**, so nothing looks partly imported. Primary action: **Choose another file**.
  3b. **Ready (valid):** a success-tone banner "All 1,240 rows are valid. Nothing has been saved yet." Preview table (first 50 rows; "Showing 50 of 1,240") with Name · Serial · Qty · Unit cost · Optional columns. The summary panel shows the item count, total units, total value (₹) and destination. Primary **Save 1,240 items**.
  4. **Confirm** (dialog): ChangeSummary — "1,240 items will be created. Status: With Central Manager. Responsible: you." With a destination: "…then sent to Pune Lab. Status: In transit. You stay responsible until the Lab Associate accepts." (One step or two: pending Q-22.)
  5. **Saving** → **Success panel:** "1,240 items added to the central store." Actions: View in Stock · Upload another file. On failure (e.g. a duplicate created meanwhile): "Nothing was saved." + the reason, and you go back to step 3a.
- **Add one item:** a form (Name, Quantity, Unit cost ₹, Serial or tag (optional), Other details (optional key–value rows, "Add detail"), Destination (optional)) → **Add item** → confirm → toast "Item added." + "Add another" keeps the destination.

## S-06 Send to lab ▶ (FR-08 p.7; W2 p.11)
- **PageHeader:** "Send to lab" · "Ship items from the central store. You stay responsible until the Lab Associate accepts them." Tabs: **New shipment** · **Open shipments**.
- **New shipment:** a stepper (1 Items → 2 Lab → 3 Review) with a right summary panel (selected lines, units, destination).
  1. **Items:** a table of allocations With Central Manager (search, filter). Each row has a checkbox and a **Quantity to send** NumberField (default = all; max = available, shown as "of 40"). Continue is disabled until ≥ 1 line has quantity ≥ 1.
  2. **Lab:** a Combobox of labs. Each option shows lifecycle and LA ("Pune Lab · Active · Ravi Kumar"). Labs that can't receive are shown disabled with a reason; which labs those are is *pending Q-27* (Closing, Deactivated, no Lab Associate).
  3. **Review:** ChangeSummary "12 items (40 units) → Pune Lab. Status: With Central Manager → In transit. Responsible: stays with you until Ravi Kumar (Lab Associate) accepts." Primary **Send 40 units**.
  - **Success panel:** "Sent to Pune Lab. Ravi Kumar will see them under Incoming." Actions: View shipment · Send more.
- **Open shipments:** a table of shipments not fully received (Sent on · To lab · Lines · Units · Accepted so far · Waiting since). Rows open shipment detail (read-only lines and receipts). There's no cancel action (Q-35).

## S-07 Incoming ▶ (FR-09 p.7; FR-03; W8.4)
- **PageHeader:** "Incoming" · "Items handed back from closing labs. Accept what arrived and flag anything missing or damaged."
- **List:** a table of hand-back shipments waiting for the CM: From lab (with Closing badge) · Sent by · Sent on · Lines · Units · Received so far. Empty: "Nothing is waiting for you."
- **Shipment receipt** (`/cm/incoming/[id]`): the ReceiptLineEditor table:
  | Item | Sent | Accepted | Flagged | Details |
  |---|---|---|---|---|
  | name + serial | 10 | NumberField (default 10) | auto = Sent − Accepted (read-only) | when Flagged > 0: Reason (Missing / Damaged, required) · Note (required) · Photo (optional, PhotoInput) |
  - Toolbar: "Accept all as sent" (resets every line).
  - **Validation:** Accepted ≤ Sent; the note and reason are required for flagged quantity. Inline message: "Accepted plus flagged must equal what was sent (10)."
  - **Footer** (sticky): "Accept 18 · Flag 2" primary.
  - **Confirm:** ChangeSummary per group: "18 units: In transit → With Central Manager · responsible: Ravi Kumar → you" and "2 units: In transit → Flagged · responsible stays with Ravi Kumar · shown in Problems".
  - **Success:** "Received. 18 accepted, 2 flagged." If that was the lab's last item and nothing blocks: **"Pune Lab is now Deactivated."** If flags keep it Closing: "Pune Lab stays Closing until flagged items are resolved."

## S-08 Transfer requests ▶ (FR-10, FR-11 pp.7–8; W5 pp.11–12)
- **PageHeader:** "Transfer requests" · "Requests from Lab Associates, and transfers between labs." Primary **Start a transfer**.
- **Tabs:** **Waiting** (count) · **Decided** · **Transfers in progress**.
  - **Waiting:** table of Requested (date) · Lab · Requested by · Items ("Servo motor × 10; Jumper wires × 200") · Reason (truncated, full text on expand) · actions **Decline** (secondary) and **Go ahead** (primary, sm).
  - **Decided:** the same columns plus Decision (Declined, with the note / Went ahead, with a link to the transfer) and the decision date.
  - **Transfers in progress:** From lab → To lab · Items/units · State in PRD words: "Waiting for {source LA} to ship" (items Reserved for transfer) / "On the way, waiting for {receiving LA} to accept" (In transit) · Since. These are shown as open (§10). No cancel action (Q-35).
- **Decline (dialog):** request summary + **Note to the Lab Associate** (required, 500 chars) → "Decline request". Toast "Request declined."
- **Start a transfer** (page `/cm/transfers/new`; from "Go ahead", Lab detail "Move", or the primary action):
  1. **From lab:** Combobox, prefilled when coming from a lab. Shows that lab's **In lab** items only, with selection + quantity. Items in other statuses don't appear, and a note says "Items with students or reserved can't be moved."
  2. **To lab:** Combobox (the requesting lab is prefilled when coming from a request; it must differ from the From lab).
  3. **Review:** ChangeSummary "In lab → Reserved for transfer at Hyderabad Lab. Anita Rao (Lab Associate) will pack and ship them; she stays responsible until Pune Lab accepts." **Start transfer**.
  - With a request, the request moves to Decided ("Went ahead"). Partial fulfilment is *pending Q-40*.

## S-09 Problems ▶ (FR-22 pp.10–11)
- **PageHeader:** "Problems" · "Items reported missing or damaged. Each line opens the item's history."
- **Toolbar:** Source (All · Flagged on receipt · Missing in an audit · Returned missing or damaged) · Lab · Reported between (date range) · count.
- **Table:** Reported (date, time) · Source (neutral badge with plain text) · Item (name + serial) · Qty · Lab · Reported by · Note (truncated) · 📷 thumbnail if any. The row opens **Item page › History**, scrolled to and highlighting that entry.
- **No actions.** No resolve, assign, comment or close: the PRD defines none (Q-02, Q-31). This is deliberately a read-only operational list.

## S-10 Audits and day-end ▶ (FR-16, FR-17 p.9; W6, W7 p.12)
- **PageHeader:** "Audits and day-end" · "Results submitted by Lab Associates." Tabs **Audits** · **Day-end**.
- **Audits tab:** toolbar Lab · Date (single date, or a range "From–To") · "Has missing items" checkbox. Table: Audit date · Lab · Submitted by · Submitted at · Items checked · Missing (danger count, or "None"). Row → audit detail.
- **Audit detail:**
  - Header: "{Lab} · audit for 1 Dec 2026"; "Submitted by Ravi Kumar on 1 Dec 2026, 17:40 IST".
  - Two sections, **Items in the lab** and **Items with students**. Each is a table: Item · Qty · (Student, in section 2, linked to the student log) · Result (Present ● success / Missing ▲ danger) · Photo (thumbnail; the column header notes "Required above ₹5,000"). Missing rows link to Problems.
  - *In-progress audits:* pending Q-46 (shown only if approved).
- **Day-end tab:** a Date picker (default today, IST) · Status filter (All / Closed / Not closed) · table: Lab · Day-end (Closed ✓ / Not closed) · Closed by · Closed at · Checklist used (version effective date). Default list is Active labs; Closing labs are shown with a badge (whether they must close the day is pending Q-33).

## S-11 Checklist settings ▶ (FR-18 pp.9–10)
- **PageHeader:** "Checklist settings" · "The day-end checklist that every lab completes."
- **Info banner** (always visible): **"Changes apply from tomorrow ({date}). Today's checklist and days already closed are not changed."**
- **Layout:** two sections.
  - **Checklist from tomorrow** (editable): an ordered list. Each row has a drag handle ⋮⋮, a position number, the label (inline TextField on Edit), **Move up / Move down** buttons (keyboard alternative to drag), and Remove (×). "Add item" adds a row at the end. Max 100 items; label 1–200 characters; an empty label is an error.
  - **In use today** (read-only, collapsed by default): today's list with "In use since {date}".
- **Save:** the primary **Save checklist** is enabled when dirty → confirm dialog with the change list: "Added: 'Lock the cabinet'. Renamed: 'Switch off soldering station' → 'Switch off all soldering stations'. Moved: 'Lights off' to position 5. Removed: 'Water plants'. Applies from 2 Dec 2026." → toast "Checklist saved. It applies from tomorrow."
- **Leaving with unsaved changes** asks for confirmation. Saving an empty list is *pending Q-33*.

## S-12 Student log (read) (FR-21 p.10)
- Read-only: student name and SSO details (fields pending Q-43), college and lab; **Holding now** table; **Borrowed before** with dates, status and photos. No scores, no penalties, no edit.
