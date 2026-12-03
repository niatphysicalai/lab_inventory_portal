# Open Questions — Product Analysis

This is the authoritative, detailed list. `docs/OPEN_QUESTIONS.md` is the summary and uses the same IDs.
Rule: **nothing here is decided.** Where an option is listed, it's there to help the product owner decide and has **not** been adopted.

**Blocking levels**
- **B0 — Blocks Phase 00 architecture.** Changes the domain model or schema.
- **B1 — Blocks a CM slice.** The named slice can't be completed (M2.1 access and labs, M2.2 stock and shipments, M2.3 transfers, M2.4 audit and day-end, M2.5 overview and Problems).
- **B2 — Blocks a later role module** (LA, Instructor, Student).
- **NB — Non-blocking.** The product owner should still confirm.

## Summary
| ID | Topic | Blocking | Slice |
|---|---|---|---|
| Q-01 | Build order: PRD §14 vs role-first brief | B0 | Roadmap |
| Q-02 | **Flagged item resolution** | B0 / B1 | M2.2, M2.5, M2.1 (closure) |
| Q-03 | Status after a missing/damaged return or an audit Missing | B0 | M2.5 |
| Q-04 | **Quantity splitting / tracked allocations** | B0 | All |
| Q-05 | ₹5,000 rule: unit or line cost; strict > | NB (B2 LA) | — |
| Q-06 | **Closure handling of pending reservations, requests, transfers, in-transit items** | B0 / B1 | M2.1 |
| Q-07 | Scope of stock correction | B1 | M2.2 |
| Q-08 | Transfer request content | B1 / B2 | M2.3 |
| Q-09 | Day cutoff and timezone for "not closed the day" | B1 | M2.5 |
| Q-10 | Day boundary for "checklist change applies from next day" | B1 | M2.4 |
| Q-11 | **NxtWave SSO integration** | B2 (Student); B0 for the account model | M5 |
| Q-12 | Staff replacement: what counts as "items and tasks" | B1 | M2.1 |
| Q-13 | Backups: owner, frequency, retention | NB (deployment) | M2.6 |
| Q-14 | Check the reconstructed PRD tables | B0 | All |
| Q-15 | Resolution path for an item kept by a student indefinitely | NB | — |
| Q-16 | Resolving flagged hand-backs so a Closing lab can finish | B1 (needs Q-02) | M2.1 |
| Q-17 | Staff first password and password reset | B1 | M2.1 |
| Q-18 | **Initial Central Manager account creation** | B1 | M2.1 |
| Q-19 | Deactivation ordering: hand-back while items are still With student? | B1 | M2.1 |
| Q-20 | Lab ↔ college matching key (ID, name, or both) | B0 | M2.1 |
| Q-21 | Effect of editing a lab's college | B1 | M2.1 |
| Q-22 | History on item creation; upload with destination as one step or two | B0 | M2.2 |
| Q-23 | Spreadsheet format and columns | B1 | M2.2 |
| Q-24 | Serial/tag vs quantity; scope of uniqueness | B0 | M2.2 |
| Q-25 | Unit-cost and quantity validation limits | B1 | M2.2 |
| Q-27 | Shipment target constraints (Closing/Deactivated lab, no LA assigned) | B1 | M2.2 |
| Q-28 | Staff role and lab cardinality | B0 | M2.1 |
| Q-29 | Deactivating staff who hold items or tasks; lab without LA or Instructor | B1 | M2.1 |
| Q-30 | Alerts vs pending work; read/dismiss lifespan | B1 | M2.5 |
| Q-31 | Whether a Problems line ever closes | B1 (needs Q-02) | M2.5 |
| Q-32 | Audit scope and date rules | B2 (LA); NB for CM viewing | M2.4 |
| Q-33 | Day-end edge rules (past days, reopen, empty list, closing labs) | B1 | M2.4 |
| Q-34 | Stock list fields and search keys | NB | M2.2 |
| Q-35 | Cancel or recall a shipment or transfer | B1 | M2.2, M2.3 |
| Q-36 | Student never accepts a Handed over item | B2 | — |
| Q-37 | Cancel a lab deactivation (Closing → Active) | B1 | M2.1 |
| Q-38 | Trigger for request status "Closed" | B2 | — |
| Q-39 | Status of a competing request when stock is gone | B2 | — |
| Q-40 | Transfer request status names and partial fulfilment | B1 | M2.3 |
| Q-41 | Photo format, size and quality enforcement | NB | Phase 00 |
| Q-42 | Staff password, lockout and session policy | NB (engineering may propose) | M2.1 |
| Q-43 | Student details visible to LA, Instructor and CM | NB | M2.5 |
| Q-44 | Exactly one Instructor per lab? | B0 | M2.1 |
| Q-46 | Can the CM see unsubmitted (in-progress) audits? | NB | M2.4 |
| Q-47 | Go-live migration of stock already physically in labs | B1 | M2.2 |

(Q-26 and Q-45 were merged into Q-04 and Q-16.)

---

## Detail

### Q-01 — Build order (B0)
PRD §14 (p.19–20) orders the build by feature slice across all roles. The master brief orders it by role (CM first). Which one governs, and may CM-relevant parts of later slices (e.g. FR-22 Problems, slice 6) come before LA screens of earlier slices?

### Q-02 — Flagged item resolution (B0/B1)
§4 p.4: Flagged moves on when the "Central Manager decides what to do". FR-09 p.7 and FR-22 p.11 say the same: "The portal shows the problem and the Central Manager decides what to do." **No actions, target statuses or responsibility outcomes are defined.**
Questions: (a) Does the portal record the CM's decision, or only display the problem? (b) If it records it, what are the allowed outcomes and their next statuses (e.g. found and accepted after all → receiver's status; written off; sent back)? (c) Who becomes responsible? (d) Is the decision a history line?
Impact: without an answer, Flagged is a terminal status in the build. A Closing lab with flagged hand-backs could then never become Deactivated (§10 p.17), which conflicts with FR-03.

### Q-03 — Status after a missing/damaged return or an audit Missing (B0)
FR-15 p.9 and §10 p.17: the LA records a missing or damaged return with note and photo; it shows in Problems. FR-16 p.9: Missing audit items appear in Problems. The PRD doesn't say whether the item's **status** changes (Flagged applies only to "missing or damaged **on receipt**", p.4), or who is then responsible. A damaged return could also complete "Accept return" (→ In lab) while being recorded as a problem.

### Q-04 — Quantity splitting (B0)
Items carry a **quantity** (§8 p.15). Quantities split in: partial acceptance (FR-09 p.7), shipping part of the stock (FR-08 "picks items and quantity"), requests "any quantity up to what is In lab" (FR-12 p.8), audit, and transfers. The invariant "every item always has one status and one holder" (§8 p.15) then needs a unit of tracking.
Questions: (a) Is a split quantity a separate tracked record with its own status, holder and history? (b) How are identical items in the same status and place shown in Stock: merged or separate? (c) Can a serialised item have quantity > 1? (Q-24)

### Q-05 — ₹5,000 rule (NB, B2 for LA)
FR-16 p.9 / §8 p.15: "An item costing more than 5,000". Unit cost or unit cost × quantity? Strictly greater than (₹5,000.00 itself needs no photo)?

### Q-06 — Closure with pending obligations (B0/B1)
FR-03 p.5–6 covers only In lab (shipped back) and With student (must be returned). When the CM chooses Deactivate, what happens to:
- requests **Waiting** for approval, and requests **Approved** (items Reserved for student)?
- items **Handed over** but not yet accepted by the student?
- items **Returned** but not yet accepted by the LA?
- items **Reserved for transfer** out of the lab, and **In transit** into the lab (shipment or transfer)?
- items **Flagged** where the closing lab's LA is the sender?
- Can students raise new requests, and can the CM ship to a Closing lab?

FR-03 p.6 says a Deactivated lab has "no open requests", but it doesn't say how they get closed.

### Q-07 — Stock correction scope (B1)
FR-07 p.7: "The Central Manager can correct an item. Every correction is written to history." Which fields: name, quantity, unit cost, serial/tag, optional columns? Can a correction change **status**, **holder** or **lab**? Can quantity be corrected while part of it is out (Reserved, With student, In transit)?

### Q-08 — Transfer request content (B1/B2)
FR-10 p.7: the LA enters "the items, how many, and why". Does the LA pick items from a catalogue or from other labs' stock, or type free text? Does the CM see which labs hold those items?

### Q-09 — "Labs that have not closed the day" (B1)
FR-19 p.10. Timezone (IST?) and cutoff time. Should Closing or Deactivated labs be listed? What about days before today?

### Q-10 — Checklist change effective date (B1)
FR-18 p.10: changes apply "from the next day". Is the boundary the IST calendar day? If the LA hasn't closed today, does today still use the old list?

### Q-11 — NxtWave SSO (B2; B0 for the account model)
FR-01, FR-05 p.5–6; §13 p.19. Need: protocol (OIDC, SAML, signed token from the learning portal), endpoints and test tenant, the claims provided (name, email **or** ID per FR-05, student ID per §8, college ID, college name), whether college values can change between sign-ins, and the sign-out behaviour. Also: what happens when a student's college has no lab (§10 says empty stock plus message; confirm the account is still created).

### Q-12 — Staff replacement (B1)
FR-04 p.6, W10 p.12–13. "Reassigns the old person's items and tasks": (a) which items (all where the old LA is responsible, including In transit they sent and Flagged where they're the sender)? (b) which "tasks" (incoming shipments, Ready to hand over, Returns, To ship, an unsubmitted audit, today's checklist)? (c) Is reassignment all-at-once or item by item? (d) Does each reassigned item get a history line (FR-20 says "permanent history of every change of hands", §2 p.2)? (e) For an Instructor: W10 step 3 mentions only the LA. Do Waiting requests simply follow the lab's new Instructor?

### Q-13 — Backups (NB)
§11 p.18: "Data and photos are backed up so a failure does not lose history." Who owns this, how often, how long kept, and the expected restore time?

### Q-14 — Reconstructed tables (B0)
The PDF text extraction garbled §4 (pp. 3–4) and §7 (pp. 13–14). Please confirm `STATE_TRANSITIONS.md` §1 and `ROLE_PERMISSIONS.md` §3 against the PDF.

### Q-15 — Item kept indefinitely (NB)
§10 p.17: "No automatic action." Confirm there's no manual CM action either (e.g. marking it lost).

### Q-16 — Flagged hand-backs during closure (B1, needs Q-02)
§10 p.17: flagged hand-back items "stay with the Lab Associate and the lab stays Closing until resolved". Resolved how and by whom? While the lab stays Closing, is the LA account still active?

### Q-17 — Staff onboarding credentials (B1)
FR-04 p.6 gives name, email and role. The portal sends no email (§2 p.2). How does a staff member get their first password? Can the CM reset it? Is there a self-service "forgot password"? (A self-service reset would need email, which is out of scope.)

### Q-18 — Initial Central Manager account (B1)
§3 p.2: Central Manager is "1 person". Only the CM creates staff accounts (p.3), and FR-04 creates only LA or Instructor accounts. **How is the first CM account created?** (Deployment-time seeding by an operator? A one-time setup?) Is there ever more than one CM, or a backup CM? How is the CM replaced or deactivated?

### Q-19 — Deactivation ordering (B1)
FR-03 p.5 says deactivation "cannot **finish** while any item is with a student". W8.2 p.12 says it "cannot **continue** until none are With student". May the LA start shipping In lab items back while some items are still With student, or must every student return first?

### Q-20 — Lab ↔ college matching key (B0)
FR-02 p.5: the lab is matched to "the college ID **or** name that NxtWave SSO provides". §13 p.19: "college ID and college name… are used". Which field does the CM enter on the lab (ID, name or both)? Which takes precedence when they disagree? Is matching exact?

### Q-21 — Editing a lab's college (B1)
FR-02 p.5: "Any detail… can be changed at any time." If the college changes, do students of the old college lose access immediately, and what happens to their open requests or held items?

### Q-22 — Creation history and upload-to-lab (B0)
FR-20 p.10 lists the events that create history. **Item creation isn't listed.** Should creation write a history line? FR-06 p.6: choosing a destination lab "sends the items straight to shipment (FR-08)". Is that two recorded steps (With Central Manager → In transit) or one? (p.4 says no step can be skipped.)

### Q-23 — Spreadsheet format (B1)
FR-06 p.6. Which file types (.xlsx, .csv)? Is there a template with fixed headers? Which optional columns are recognised ("serial or tag number… and other columns")? Are unknown columns kept? Is there a maximum number of rows?

### Q-24 — Serial/tag vs quantity (B0)
FR-06 p.6, §8 p.15. If a row has a serial or tag number, must quantity be 1? Is uniqueness checked against all items ever created, including those in Deactivated labs? Can many rows have no serial or tag?

### Q-25 — Field limits (B1)
Quantity: positive whole number only? Unit cost: can it be zero? Paise (decimals)? Maximum values?

### Q-27 — Shipment targets (B1)
FR-08 p.7. Can the CM ship to a lab that is Closing or Deactivated, or that has no LA assigned (FR-02 allows creating a lab before its staff)? Who accepts if there's no LA?

### Q-28 — Role and lab cardinality (B0)
§3 p.2: "Each person has one role." Can a staff account's role change? Can one LA account be assigned to more than one lab? (§3 says "Own lab only", which suggests not.) Can the CM also hold LA duties?

### Q-29 — Deactivating staff with obligations (B1)
W10 p.12–13 deactivates the old account (step 2) **before** reassigning items (step 3), so for a while a deactivated person is responsible for items. Is that allowed, or must reassignment come first? If a lab's Instructor is deactivated with no replacement, where do Waiting requests go (§10: they stay waiting)?

### Q-30 — Alerts (B1)
§9 p.15–16 lists alert triggers shown "on the person's Home screen after the next page load". Are alerts separate from the FR-19 pending-work list? Do they disappear once read, once the work is done, or never?

### Q-31 — Problems lifecycle (B1, needs Q-02)
FR-22 p.10–11. Does a Problems line ever leave the list (resolved), or is it a permanent log? Can it be filtered?

### Q-32 — Audit scope (B2; NB for CM)
FR-16 p.9 lists only In lab and With student. Are items that are Reserved for student, Handed over, Returned, Reserved for transfer, In transit or Flagged deliberately left out? Can the audit date be in the future or the past? For quantity items, can part of a quantity be marked Missing? Can an audit be saved and finished later?

### Q-33 — Day-end edge rules (B1)
FR-17/18 p.9–10. Can a past day be closed? Can a closed day be reopened? What if the checklist has no items? Must Closing or Deactivated labs close their day?

### Q-34 — Stock list (NB)
FR-07 p.7 shows name, quantity, lab, status and holder. Search by which fields: name, serial or tag? For items In transit or Flagged, which lab is shown?

### Q-35 — Cancel or recall (B1)
The PRD defines no way to cancel a shipment (In transit), a transfer (Reserved for transfer or In transit), or a transfer the receiver never accepts (§10 p.17: stays In transit and shows as open to the CM). Confirm that no cancel action exists.

### Q-36 — Handed over but not accepted (B2)
FR-14 p.8. What if the student never accepts (absent, or refuses the item)? Is there any reversal?

### Q-37 — Cancel a deactivation (B1)
Can the CM take a Closing lab back to Active? (Reactivate is defined only for Deactivated labs, W9 p.12.)

### Q-38 — Request "Closed" (B2)
§8 p.15 lists the request statuses waiting, approved, rejected, cancelled, handed over and closed. When does a request become Closed: when the student accepts, or when the return is accepted? When is a Cancelled request "closed" (§10: "the request closes")?

### Q-39 — Competing requests (B2)
§10 p.16: "The other student is told it is no longer available." Does the other request change status automatically (to which one?), or stay Waiting until the Instructor rejects it?

### Q-40 — Transfer request records (B1)
FR-10/11 p.7–8, §8 p.15. What are the status names (e.g. waiting, declined, done)? Can the CM fulfil part of a request, or from several source labs? Can the LA withdraw a request?

### Q-41 — Photos (NB)
§11 p.18: "clear enough to show the item". Accepted formats and maximum size? Is "clear" checked by the system, or left to the person?

### Q-42 — Staff security policy (NB)
Password rules, lockout after failed attempts, session length. The PRD is silent. Can engineering propose these for product-owner sign-off?

### Q-43 — Student data visibility (NB)
FR-21 p.10: LA and Instructor read the student log "for their students". Which student fields may staff see (email, student ID)?

### Q-44 — Instructor per lab (B0)
§1 p.1: "each with a Lab Associate and an Instructor"; §3 p.3: "1 per 4 to 5 labs". Confirm every lab has exactly one Instructor (or none until assigned), never two.

### Q-46 — In-progress audits (NB)
FR-16 p.9: "The Central Manager can see all audits." Does that include audits started but not yet submitted?

### Q-47 — Go-live migration (B1)
W1 p.11 puts all stock through CM upload → ship → LA acceptance. At go-live, many items are presumably already physically in labs. Must they follow the full path (upload, ship, accept), or is a direct "In lab" import intended? The PRD allows only the full path; confirm that.
