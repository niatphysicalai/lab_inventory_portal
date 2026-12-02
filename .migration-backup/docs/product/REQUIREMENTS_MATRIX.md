# Requirements Matrix — FR-01 to FR-22

Each card covers the 15 analysis fields. Page numbers refer to `Lab Inventory Portal — PRD.pdf`. "Undefined" items link to `OPEN_QUESTIONS.md` and are **not** filled in by assumption. Transition IDs (T-xx, L-xx, R-xx) refer to `STATE_TRANSITIONS.md`.

**Category key**
- **CM** — Central Manager-owned: the CM performs it and the CM module delivers it.
- **SF** — Shared foundation: a cross-cutting capability every role relies on (auth, access guard, status engine, history, photos).
- **LR** — Later-role dependent: performed by the LA, Instructor or Student. The CM module provides only the domain contract and test fixtures, or nothing.

## Index
| FR | Title | Page | Category | CM involvement |
|---|---|---|---|---|
| FR-01 | Sign in | 5 | SF (+ LR for student SSO) | Staff sign-in, access guard |
| FR-02 | Create and edit labs | 5 | CM | Core |
| FR-03 | Deactivate and reactivate a lab | 5–6 | CM (+ LR for LA hand-back) | Core |
| FR-04 | Staff accounts | 6 | CM | Core |
| FR-05 | Student accounts and profile | 6 | LR (Student) + SF (account model) | None |
| FR-06 | Upload stock | 6–7 | CM | Core |
| FR-07 | View and correct stock | 7 | CM (view all, correct) + LR (other roles' views) | Core |
| FR-08 | Ship stock to a lab | 7 | CM | Core |
| FR-09 | Receive items | 7 | CM (hand-back receipt) + LR (LA receipt) | Core / contract |
| FR-10 | Ask for a transfer | 7 | LR (LA), with CM read | CM pending list |
| FR-11 | Decide and send a transfer | 7–8 | CM (decide/start) + LR (LA ship/accept) | Core / contract |
| FR-12 | Request an item | 8 | LR (Student) | None |
| FR-13 | Approve or reject a request | 8 | LR (Instructor) | None |
| FR-14 | Hand over an item | 8 | LR (LA, Student) + SF (photo) | None |
| FR-15 | Take back an item | 9 | LR (Student, LA) + SF (photo) | Problems source |
| FR-16 | Audit on any selected day | 9 | LR (LA) + CM (view) | Monitor |
| FR-17 | Day-end checklist | 9 | LR (LA) + CM (view closed days) | Monitor |
| FR-18 | Edit the checklist | 9–10 | CM | Core |
| FR-19 | Home screens and lab overview | 10 | CM (CM home, Labs) + LR (others) | Core |
| FR-20 | Item history | 10 | SF | Core (CM sees all) |
| FR-21 | Student log | 10 | LR (Student) + CM (read) | Monitor |
| FR-22 | Problems list | 10–11 | CM | Core |

---

## FR-01 — Sign in (p.5; §3 p.3; §11 p.18; §12 p.19) · SF
- **Objective:** Only authorised people get in, and each sees only what their role and lab allow.
- **Actor:** Everyone. Staff use email and password; students use NxtWave SSO.
- **Preconditions:** The account exists and is active. Staff accounts are created by the CM (FR-04); student accounts are created on first SSO sign-in (FR-05). The first CM account is undefined (Q-18).
- **Trigger:** The person opens the portal (Sign in screen).
- **Inputs:** Staff: email, password. Student: the SSO handoff (Q-11).
- **Validation:** Credentials are correct; the account isn't deactivated.
- **Business rules:** Role and lab come from the account, never from anything the person types (p.3). The system checks access on every request; hiding a menu isn't enough (p.3, §11 p.18). A direct link to another role's screen is refused (§12 p.19).
- **Output:** Lands on the role's Home screen (FR-19) with a role-specific menu (§7 p.14).
- **Status changes:** None.
- **Responsibility changes:** None.
- **Screens:** Sign in, Home.
- **Role dependencies:** Student SSO depends on Q-11.
- **Failures:** Wrong credentials; deactivated account (refused); a staff member opening another lab's stock (refused); a student opening CM screens (refused); a forged lab or role in the request (ignored or refused). Password reset is undefined (Q-17). Lockout policy is undefined (Q-42).
- **Acceptance:** An LA can't open another lab's stock. A Student can't open CM screens. A deactivated person can't sign in (p.5). Each role sees only its own screens and data, and a direct link to another role's screen is refused (§12 p.19).

## FR-02 — Create and edit labs (p.5; W1 p.11; §8 p.14) · CM
- **Objective:** Register each campus lab and link it to its college's students.
- **Actor:** CM.
- **Preconditions:** CM signed in.
- **Trigger:** Labs → create or edit.
- **Inputs:** Lab name, college, location. Later: the assigned LA and Instructor.
- **Validation:** Required fields (name, college, location; the PRD lists all three as entered). **One lab per college** (p.5, §8 p.15). Which college key is entered and matched is undefined (Q-20).
- **Business rules:** A lab can be saved before its LA and Instructor are assigned. Any detail or assigned person can be changed at any time. One LA per lab; one Instructor may look after several labs (p.5). Students are linked automatically through the SSO college ID or name. Never deleted (p.5).
- **Output:** The lab appears in the Labs list (Active). Students of that college see its stock with no manual step.
- **Status changes:** Lab lifecycle: → Active (L-00). Inventory: none.
- **Responsibility changes:** Assigning an LA makes them the responsible LA for the lab's In lab items going forward. Effect on existing items: Q-12.
- **Screens:** Labs, People.
- **Role dependencies:** The student link depends on SSO (Q-11, Q-20).
- **Failures:** Second lab for the same college → refused. Editing the college with students linked (Q-21). Assigning an LA who's already assigned elsewhere (Q-28).
- **Acceptance:** A lab can be created first and its LA and Instructor assigned afterwards. Students of that college see the lab's stock with no manual step (p.5). §12 C-01 (p.18).

## FR-03 — Deactivate and reactivate a lab (pp. 5–6; W8, W9 p.12; §10 p.17) · CM + LR
- **Objective:** Close a lab without losing track of any item; reopen it later.
- **Actors:** CM (deactivate, accept hand-backs, reactivate); LA (ships every In lab item back); Students (return held items).
- **Preconditions:** Deactivate: lab Active. Reactivate: lab Deactivated.
- **Trigger:** CM chooses Deactivate or Reactivate on Labs.
- **Inputs:** Lab selection; confirmation. Per hand-back item: Accept, or Flag with a note (FR-09).
- **Validation:** Deactivation can't finish while any item is With student or the lab still holds items (Check p.6).
- **Business rules:** The lab shows as Closing. With student items must be returned first. The LA ships every In lab item to the CM (In transit). The CM accepts each one; missing or damaged items are flagged and stay with the LA. The CM's acceptance of the last item deactivates the lab. A Deactivated lab has no stock and no open requests, and students see "lab not active". History stays viewable. Reactivate at any time; then stock is shipped in the normal way (FR-08). Labs are never deleted. Both kinds are visible in the Labs list.
- **Output:** The lab moves Closing → Deactivated → (later) Active.
- **Status changes:** Inventory T-08 (In lab → In transit), T-04 (In transit → With Central Manager), T-05 (→ Flagged). Lab L-01, L-02, L-03.
- **Responsibility changes:** LA → CM on each accepted hand-back. Flagged items stay with the LA.
- **Screens:** Labs, Incoming (CM), To ship (LA), Home (CM "labs closing"; LA "items to hand back").
- **Role dependencies:** LA shipping (LR); Students returning (LR).
- **Failures:** Items still With student → refused. Flagged hand-backs → the lab stays Closing (resolution undefined, Q-16/Q-02). Pending reservations, requests and transfers are undefined (Q-06). Ordering with students undefined (Q-19). Cancelling a deactivation is undefined (Q-37).
- **Alerts:** The LA is told when deactivation starts; the CM is told when items are shipped back (§9 p.16).
- **Acceptance:** A lab can't become Deactivated while it still holds items or has items with students. The CM's acceptance of the last item is what deactivates it (p.6). It can be reactivated, and no lab can be deleted (§12 C-11 p.19).

## FR-04 — Staff accounts (p.6; W10 pp.12–13; §8 p.14) · CM
- **Objective:** The CM manages the Lab Associate and Instructor accounts without a developer (§11 p.18).
- **Actor:** CM.
- **Preconditions:** CM signed in.
- **Trigger:** People → add, edit, deactivate; Labs → assign.
- **Inputs:** Name, email, role (Lab Associate or Instructor).
- **Validation:** Each email is used once (duplicates refused). Role must be LA or Instructor.
- **Business rules:** Accounts are deactivated, never deleted, so history keeps the person's name. On replacement the CM assigns the new person and reassigns the old person's items and tasks. Only the CM creates staff and assigns them to labs (p.3).
- **Output:** The account exists and can sign in once credentials are issued (Q-17).
- **Status changes:** None to inventory.
- **Responsibility changes:** Reassignment moves responsibility from the old LA to the new LA (scope Q-12).
- **Screens:** People, Labs.
- **Role dependencies:** None.
- **Failures:** Duplicate email → refused. Deactivating a person who still holds items (Q-29). Role change (Q-28).
- **Acceptance:** A duplicate email is refused. A deactivated person's history is still visible (p.6). A deactivated person can't sign in (FR-01).

## FR-05 — Student accounts and profile (p.6; §8 p.14; §12 p.18) · LR (Student) + SF
- **Objective:** Students get access automatically through SSO, linked to their college's lab.
- **Actor:** System, Student.
- **Preconditions:** A successful NxtWave SSO sign-in.
- **Trigger:** First sign-in.
- **Inputs (from SSO):** Name, email or ID, college ID and name (p.6); student ID (§8 p.14).
- **Validation:** Per the SSO contract (Q-11).
- **Business rules:** The CM never adds students. The college links the student to the lab. My profile is display-only. A student sees only their own college's lab. No active lab → empty stock plus a short message.
- **Output:** Student account; My profile.
- **Status changes / Responsibility:** None.
- **Screens:** Sign in, My profile, Stock.
- **Role dependencies:** NxtWave SSO (external).
- **Failures:** College has no lab → message (§10 p.17). Lab Deactivated → "not active" message.
- **Acceptance:** No screen lets a student change their details. A student never sees another college's lab (p.6). §12 C-02.

## FR-06 — Upload stock (pp. 6–7; W1.3, W2.1 p.11; §10 p.17) · CM
- **Objective:** Record central stock accurately, with no partial or duplicate imports.
- **Actor:** CM.
- **Preconditions:** CM signed in.
- **Trigger:** Upload stock → upload a spreadsheet, or add one item.
- **Inputs:** Required: name, quantity, unit cost (₹). Optional: serial or tag number and other columns. Optional destination lab.
- **Validation:** Every row is checked and problems are listed row by row. Required fields must be present. A repeated serial or tag number is refused. **Nothing is saved until every row is valid.** Format, numeric rules and uniqueness scope are undefined (Q-23, Q-24, Q-25).
- **Business rules:** With no destination lab, items are **With Central Manager**. With a destination, they go straight to shipment (FR-08) — whether as one step or two is Q-22.
- **Output:** Items created, or a row-by-row error list with nothing saved.
- **Status changes:** T-00 (→ With Central Manager) or T-01a (→ In transit).
- **Responsibility changes:** CM.
- **Screens:** Upload stock, Stock.
- **Role dependencies:** None (the destination lab's LA accepts later, FR-09).
- **Failures:** Missing name, quantity or cost; duplicate serial or tag inside the file or against existing items; mixed valid and invalid rows → nothing saved.
- **Acceptance:** A file with a missing name saves nothing and shows the row. A valid file creates the items (p.7). Uploading stock creates items With Central Manager, and a file with errors saves nothing (§12 C-03).

## FR-07 — View and correct stock (p.7) · CM + LR
- **Objective:** Every role sees the right stock; the CM can fix errors with a full audit trail.
- **Actors:** CM (all labs; correct); LA, Instructor, Student (own lab).
- **Preconditions:** Signed in; lab scope from the account.
- **Trigger:** Stock screen; Item page → correct.
- **Inputs:** Search text; lab filter (CM only); correction fields (Q-07).
- **Validation:** Correction fields — undefined (Q-07).
- **Business rules:** The list shows name, quantity, lab, status and holder, and is searchable. The CM can filter by lab. **Students see only items In lab.** Every correction is written to history.
- **Output:** A filtered list; a corrected item plus a history line.
- **Status changes:** None defined (Q-07).
- **Responsibility changes:** None defined (Q-07).
- **Screens:** Stock, Item page.
- **Role dependencies:** Other roles' views are LR.
- **Failures:** A student trying to see an In transit item → not shown. An LA requesting another lab → refused.
- **Acceptance:** A Student doesn't see an item that is still In transit (p.7). §12 C-05.

## FR-08 — Ship stock to a lab (p.7; W2.2 p.11; §9 p.16) · CM
- **Objective:** Send central stock to a lab while keeping responsibility clear in transit.
- **Actor:** CM.
- **Preconditions:** Items are With Central Manager.
- **Trigger:** Send to lab.
- **Inputs:** Items, quantity per item, destination lab.
- **Validation:** Items With CM; quantity ≤ available. Destination constraints are undefined (Q-27).
- **Business rules:** Items become In transit; **the CM stays responsible**. Only that lab's LA sees them under Incoming. Other labs don't see the shipment.
- **Output:** A shipment record (§8 p.15); an alert to the receiving LA (§9 p.16).
- **Status changes:** T-01.
- **Responsibility changes:** None (CM stays).
- **Screens:** Send to lab, Stock, Item page; LA Incoming (LR).
- **Role dependencies:** LA acceptance (FR-09) completes the movement.
- **Failures:** Item not With CM; quantity too high; concurrent shipment of the same stock (first wins, §10 p.17); never accepted (stays In transit, §10 p.17).
- **Acceptance:** After sending, the CM is still shown as responsible. Other labs don't see the shipment (p.7). §12 C-04.

## FR-09 — Receive items (p.7; W2.3–4 p.11; W8.4 p.12; §10 p.16) · CM (hand-back) + LR (LA)
- **Objective:** Responsibility transfers only for what actually arrived.
- **Actors:** The receiving LA (shipments, transfers); the CM (hand-backs from a closing lab).
- **Preconditions:** Items In transit addressed to the receiver.
- **Trigger:** Incoming screen.
- **Inputs:** Per item: Accept, or Flag as missing or damaged with a **note** (photo optional). For quantities: the number accepted (the rest are flagged).
- **Validation:** Accepted + flagged = quantity sent. Note required on a flag. One confirmation that shows what will change (§7 p.13).
- **Business rules:** Accepted → In lab (or With Central Manager for a hand-back), and the receiver becomes responsible. Flagged items stay with the sender; the CM decides what to do and sees them in Problems.
- **Output:** Updated statuses; history lines; Problems entries; an alert to the CM on flags (§9 p.16).
- **Status changes:** T-02, T-03, T-04, T-05.
- **Responsibility changes:** Sender → receiver on acceptance; none on a flag.
- **Screens:** Incoming, Problems, Item page.
- **Role dependencies:** The LA performs most receipts (LR). The CM performs hand-back receipts (CM).
- **Failures:** Partial arrival; damage; concurrent accept (first wins); wrong receiver → refused.
- **Acceptance:** Accepted plus flagged equals the quantity sent. A student sees an item only after it is accepted (p.7). §12 C-04, C-05.

## FR-10 — Ask for a transfer (p.7; W5.1 p.12) · LR (LA), CM read
- **Objective:** Let labs ask for stock without moving anything.
- **Actor:** LA. (Students can't.)
- **Preconditions:** LA signed in.
- **Trigger:** Ask for transfer.
- **Inputs:** Items, how many, why (content form Q-08).
- **Validation:** Undefined beyond "items, how many, why" (Q-08).
- **Business rules:** A request moves nothing. Students can't raise transfer requests.
- **Output:** The request appears in the CM's pending list (Home and Transfer requests); an alert to the CM (§9 p.16).
- **Status changes:** None.
- **Responsibility changes:** None.
- **Screens:** Ask for transfer (LA); Transfer requests (CM).
- **Role dependencies:** LA module.
- **Failures:** A Student attempting it → no screen and refused at the server.
- **Acceptance:** The request appears in the CM's pending list and no item status changes (p.7). §12 C-08.

## FR-11 — Decide and send a transfer (pp. 7–8; W5 p.12; §10 p.17) · CM + LR
- **Objective:** The CM alone moves stock between labs, with a two-step hand-over.
- **Actors:** CM (decide or start); source LA (pack and ship); receiving LA (accept or flag).
- **Preconditions:** Source items In lab.
- **Trigger:** The CM acts on a request or starts a transfer independently.
- **Inputs:** Decline: a note. Start: source lab, items (and quantity, Q-04), receiving lab.
- **Validation:** Only the CM can start. Items Reserved for student, Handed over, With student or Returned can't be moved.
- **Business rules:** Items → Reserved for transfer; the source LA ships (→ In transit); the receiving LA accepts or flags (FR-09); the source LA stays responsible until acceptance.
- **Output:** Transfer record; alerts to the source LA, then to the receiving LA once shipped (§9 p.16).
- **Status changes:** T-07, T-13, T-03 / T-05.
- **Responsibility changes:** Source LA → receiving LA on acceptance.
- **Screens:** Transfer requests, Stock (Move); To ship (LA); Incoming (LA).
- **Role dependencies:** Both LAs (LR).
- **Failures:** The item is with a student → refused. Never accepted → stays In transit and is shown to the CM as open. Cancel is undefined (Q-35).
- **Acceptance:** Only the CM can start a transfer. Items that are with a student can't be moved (p.8). §12 C-08.

## FR-12 — Request an item (p.8; W3.1 p.11) · LR (Student)
- **Objective:** Students ask to borrow, giving a reason.
- **Actor:** Student. **Preconditions:** Own lab Active; item In lab. **Trigger:** Request screen.
- **Inputs:** Item, quantity, reason (**required**). **Validation:** Reason present; quantity ≤ In lab.
- **Rules:** Goes to the lab's Instructor as Waiting for approval. Can be cancelled until approved. No limit on items or requests. No fixed borrowing period. **Reserves nothing until approved.**
- **Output:** Request R-01; alert to the Instructor. **Status/Responsibility:** None.
- **Screens:** Request, My items, Home. **Dependencies:** Instructor (FR-13).
- **Failures:** No reason → can't submit. Cancel after approval → not allowed.
- **Acceptance:** A request without a reason can't be submitted. A request reserves nothing until approved (p.8). §12 C-06.

## FR-13 — Approve or reject a request (p.8; W3.2 p.11; §10 pp.16–17) · LR (Instructor)
- **Actor:** The Instructor of the student's lab. **Trigger:** Requests to approve.
- **Inputs:** Approve, or Reject with a **note**. **Validation:** Note required on reject; requested stock still available.
- **Rules:** Only the Instructor approves; no second approval; never auto-approved; if there's no response the request stays waiting. The first approved request reserves the stock; the other student is told it's no longer available (Q-39).
- **Output:** Approved → the LA sees it under Ready to hand over; alerts to the Student and LA (or the Student only on reject).
- **Status changes:** T-06 (In lab → Reserved for student); R-03 / R-04. **Responsibility:** Stays with the LA.
- **Screens:** Requests to approve, Home. **Dependencies:** Student, LA.
- **Failures:** Deciding another lab's request → refused. Concurrent approvals → the first wins.
- **Acceptance:** An Instructor can't see or decide requests from other labs. An approved item no longer shows as available to others (p.8). §12 C-06.

## FR-14 — Hand over an item (p.8; W3.3–4 p.11) · LR (LA, Student) + SF (photo)
- **Actors:** LA (hand over), Student (accept). **Trigger:** Hand over screen; the student's request.
- **Inputs:** **One photo** (camera or file); Hand over; the student's Accept.
- **Validation:** Photo required; one confirmation (§7 p.13).
- **Rules:** → Handed over (the LA stays responsible) → the student accepts → With student (the student is responsible).
- **Status changes:** T-09, T-10. **Responsibility:** LA → Student on acceptance.
- **Screens:** Hand over, My items, Item page. **Dependencies:** Student module.
- **Failures:** No photo → can't finish. Camera blocked → file picker; if neither works, the step is blocked with an explanation (§10 p.17). Student never accepts (Q-36).
- **Acceptance:** A hand-over can't finish without a photo. The photo is saved in the item's history (p.8). §12 C-07.

## FR-15 — Take back an item (p.9; W4 p.11; §10 p.17) · LR (Student, LA) + SF (photo)
- **Actors:** Student (Return), LA (Accept return). **Trigger:** My items; Returns screen.
- **Inputs:** Return; one **photo**; Accept return. For a missing or damaged item: a note and photo.
- **Validation:** Photo required to accept.
- **Rules:** → Returned (the student stays responsible) → the LA accepts → In lab. A missing or damaged return is recorded with a note and photo and appears in Problems. No fine.
- **Status changes:** T-11, T-12. The missing or damaged outcome is undefined (Q-03). **Responsibility:** Student → LA on acceptance.
- **Screens:** Returns, My items, Problems, Item page. **Dependencies:** Student, LA modules.
- **Failures:** No photo → can't accept.
- **Acceptance:** A return can't be accepted without a photo. History shows the hand-over and return photos together (p.9). §12 C-07.

## FR-16 — Audit on any selected day (p.9; W6 p.12; §10 p.17) · LR (LA) + CM (view)
- **Actor:** LA runs it; the CM sees all audits.
- **Trigger:** Audit → choose a date, start.
- **Inputs:** Date; for each line, Present or Missing; a photo when the item costs > ₹5,000 and is marked Present (Q-05).
- **Validation:** Can't submit with any line unmarked; photo rule as above in both groups.
- **Rules:** Two groups: In lab, and With student (showing the student's name). Present for a With student item means the LA has confirmed with the student. Saved with lab, date and name. Missing lines → Problems. Any number of audits per lab (§8 p.15). Scope beyond the two groups: Q-32.
- **Output:** Audit record; an alert to the CM if any line is Missing (§9 p.16).
- **Status changes:** None defined (Q-03). **Responsibility:** None defined.
- **Screens:** Audit (LA); CM view of audits by lab and date; Problems.
- **Dependencies:** LA module.
- **Failures:** Unmarked lines; a high-value Present line without a photo; camera failure.
- **Acceptance:** Both groups appear. An item above ₹5,000 can't be marked Present without a photo. The CM can open any lab's audits by date (p.9). §12 C-09.

## FR-17 — Day-end checklist (p.9; W7 p.12) · LR (LA) + CM (view)
- **Actor:** LA (ticks and closes); the CM sees which labs closed.
- **Inputs:** A tick per checklist item; Close day.
- **Validation:** Close is allowed only when every item is ticked. One checklist per lab per day.
- **Rules:** The LA can tick but can't change the list. One list is used for all labs.
- **Output:** A day-end record with lab, date, ticked items and closer (§8 p.15).
- **Status changes:** None.
- **Screens:** Day-end checklist (LA); CM Home ("labs that have not closed the day"), Labs.
- **Failures:** Unticked items → can't close; closing twice in a day → refused (one per lab per day). Edge rules: Q-33.
- **Acceptance:** A closed day is saved with the date and name. The CM can see which labs closed their day (p.9). §12 C-10.

## FR-18 — Edit the checklist (pp. 9–10; W7.1 p.12) · CM
- **Actor:** CM. **Trigger:** Checklist settings.
- **Inputs:** Add, rename, reorder or remove items.
- **Validation:** Undefined beyond the operations (empty list: Q-33).
- **Rules:** The change applies **from the next day** (day boundary Q-10). Closed days keep the list they used. LAs can't open checklist settings.
- **Output:** A new checklist version effective the next day.
- **Status/Responsibility:** None.
- **Screens:** Checklist settings.
- **Failures:** An LA opening settings → refused.
- **Acceptance:** A change made today doesn't alter a closed day. An LA can't open checklist settings (p.10). §12 C-10.

## FR-19 — Home screens and lab overview (p.10; §7 p.13; §9 pp.15–16) · CM + LR
- **Actor:** Everyone (CM Home and Labs overview are CM).
- **Trigger:** Sign-in; opening Home.
- **Rules:** A short pending-work list; each line opens the screen where the work is done. **CM Home:** transfer requests to decide, flagged items, labs closing, labs that haven't closed the day. LA: incoming, ready to hand over, returns to accept, transfers to ship, today's checklist, items to hand back. Instructor: waiting requests. Student: own requests and status, items held. **CM Labs screen:** every lab (Active or Deactivated) with LA, Instructor, item count and latest audit date; opening a lab shows each item's holder and status. Data refreshes on page load (no live updates). Alerts (§9) appear on Home (relationship to pending work: Q-30).
- **Output:** Pending-work lists; Labs overview.
- **Status/Responsibility:** None.
- **Screens:** Home, Labs.
- **Failures:** An item hidden by access scope → not shown.
- **Acceptance:** The CM can find any item and its holder in no more than three clicks from Home (p.10).

## FR-20 — Item history (p.10; §8 p.15; §9 p.16) · SF
- **Actor:** System writes it; everyone reads within their access.
- **Rules:** Every shipment, acceptance, flag, hand-over, return, transfer, audit result and stock correction creates a line with date and time, who, from whom, to whom, status change, and any photo or note. **No one can edit or delete history.** History and photos are kept with no end date. Students see only their own; LA and Instructor see their lab; the CM sees all. Creation event: Q-22. Reassignment event: Q-12.
- **Screens:** Item page.
- **Failures:** Any attempt to edit or delete → impossible (no UI, refused at the server, guarded in the database).
- **Acceptance:** Every status change appears in the item's history, and nobody can edit or delete a history line (§12 C-12 p.19).

## FR-21 — Student log (p.10) · LR (Student) + CM read
- **Actor:** Student (own); LA and Instructor (their students); CM (all).
- **Rules:** My items shows what the student holds now and what they borrowed before, with dates, status and photos. No scores or penalties. A student can't see another student's log.
- **Screens:** My items (Student); read access for staff (field visibility Q-43).
- **Acceptance:** A Student can't see another student's log (p.10).

## FR-22 — Problems list (pp. 10–11; §10 pp.16–17) · CM
- **Actor:** CM.
- **Rules:** Lists items flagged on receipt, marked Missing in an audit, or returned missing or damaged, each with lab, item, reporter and when. Each line opens the item's history. **The portal shows the problem and the CM decides what to do** (no defined actions: Q-02, Q-31).
- **Status/Responsibility:** None defined.
- **Screens:** Problems, Item page, CM Home ("flagged items").
- **Dependencies:** Lines are created by LA actions (FR-09, FR-15, FR-16) and by the CM's own hand-back flags.
- **Acceptance (derived only from the PRD text):** All three problem sources appear with lab, item, reporter and time, and each line opens the item's history.

---

## Workflows → requirements
See `WORKFLOWS.md` for step-level analysis.

| W | Title | Page | FRs | Category |
|---|---|---|---|---|
| W1 | Set up a lab | 11 | FR-02, FR-04, FR-05, FR-06 | CM (+ LR student linking) |
| W2 | Add stock and send it to a lab | 11 | FR-06, FR-08, FR-09 | CM + LR (LA accept) |
| W3 | Student borrows | 11 | FR-12, FR-13, FR-14 | LR |
| W4 | Student returns | 11 | FR-15 | LR |
| W5 | Move items between labs | 11–12 | FR-10, FR-11, FR-09 | CM + LR |
| W6 | Audit on a selected day | 12 | FR-16 | LR + CM view |
| W7 | Day-end checklist | 12 | FR-17, FR-18 | CM + LR |
| W8 | Deactivate a lab | 12 | FR-03, FR-09, FR-15 | CM + LR |
| W9 | Reactivate a lab | 12 | FR-03, FR-08 | CM |
| W10 | Replace a Lab Associate or Instructor | 12–13 | FR-04, FR-02 | CM |
