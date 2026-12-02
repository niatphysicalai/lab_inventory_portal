# State Transitions

Source: PRD §4 (pp. 3–4), FR-03 (pp. 5–6), FR-08–FR-16 (pp. 7–9), §6 W2–W8 (pp. 11–13), §8 (pp. 14–15), §10 (pp. 16–17).
Phase: Product analysis. No assumptions have been added. Anything the PRD doesn't define is marked **UNDEFINED** and linked to an open question in `OPEN_QUESTIONS.md`.

There are **three separate lifecycles**, plus two record lifecycles. Don't mix them:

| Lifecycle | Values | Applies to | PRD |
|---|---|---|---|
| **Inventory status** | With Central Manager · In transit · In lab · Reserved for student · Handed over · With student · Returned · Reserved for transfer · Flagged | An item, or a tracked quantity of an item | §4 p.3–4 |
| **Lab lifecycle** | Active · Closing · Deactivated | A lab | FR-03 p.5–6 |
| **Student request lifecycle** | Waiting (for approval) · Approved · Rejected · Cancelled · Handed over · Closed | A borrowing request | §8 p.15, FR-12/13 p.8 |
| Transfer request record | Not named. The PRD says only "decision and note" | A Lab Associate's request | §8 p.15, FR-10/11 p.7–8 |
| Shipment / transfer record | Not named | Shipments, transfers, hand-backs | §8 p.15 |

"Handed over" appears both as an **inventory status** and as a **request status** (§8 p.15). They are different fields and must be stored and labelled separately.

---

## 1. Inventory status — responsibility reference (PRD §4, p.3–4)

> The extracted table on pp. 3–4 is garbled. This version was rebuilt from the table text plus FR-03, FR-08–FR-15 and the W-sections. Product-owner check pending (Q-14).

| Status | Where | Responsible |
|---|---|---|
| With Central Manager | Central store | Central Manager |
| In transit | Moving between places | **The sender** (CM for shipments; source LA for transfers; LA for hand-backs) |
| In lab | On the lab shelf | Lab Associate |
| Reserved for student | In the lab, set aside for one student | Lab Associate |
| Handed over | With the student, not yet accepted | Lab Associate |
| With student | Student's hands | Student |
| Returned | Coming back, not yet accepted | Student |
| Reserved for transfer | In the source lab, chosen for another lab | Source Lab Associate |
| Flagged | Reported missing or damaged on receipt | The sender, until the Central Manager decides |

General rules (p.4): no step can be skipped; only the named actor can make the change; every change creates one history line; items that are Reserved for student, Handed over, With student or Returned cannot be moved to another lab. Concurrency (§10 p.17, §11 p.18): the first action wins, the second person sees that the item has changed, and two people can't complete the same step on the same item.

## 2. Transition matrix

Abbreviations: CM = Central Manager, LA = Lab Associate, rLA = receiving LA, sLA = source LA, Instr = Instructor.
"Invalid behaviour" is what the PRD requires when the action is attempted by the wrong actor, from the wrong status, or after someone else has already acted.

### 2.1 Defined transitions

| ID | Current status | Action | Authorized actor | Preconditions | Next status | Prev. responsible | New responsible | Evidence | History event | Invalid-transition behaviour | PRD |
|---|---|---|---|---|---|---|---|---|---|---|---|
| T-00 | *(none — item created)* | Upload stock / Add one item, no destination lab | CM | All rows valid; serial/tag unique | **With Central Manager** | — | CM | Name, quantity, unit cost | **UNDEFINED** whether creation writes a history line (FR-20 list doesn't include creation) — Q-22 | The whole file is refused if any row is invalid; nothing is saved | FR-06 p.6–7, W1.3 p.11, W2.1 p.11 |
| T-01 | With Central Manager | Send to lab | CM | Item is With CM; target lab chosen; quantity ≤ quantity With CM | **In transit** | CM | CM (sender stays responsible) | — | Shipment sent | Refused if not With CM or not CM. Target-lab conditions (Active? LA assigned?) are UNDEFINED — Q-27 | FR-08 p.7, W2.2 p.11 |
| T-01a | *(new item)* | Upload with destination lab chosen | CM | As T-00 | **In transit** ("sends the items straight to shipment") | — | CM | — | **UNDEFINED** whether this is two steps (create → With CM → In transit) or one — Q-22 | As T-00 | FR-06 p.6 |
| T-02 | In transit (CM → lab shipment) | Accept | Receiving LA of the target lab | Actor is LA of the destination lab; for quantities, accepted ≤ sent | **In lab** | CM | Receiving LA | — | Acceptance | Wrong lab or wrong role → refused. Already accepted or flagged → "item has changed" | FR-09 p.7, W2.3–4 p.11 |
| T-03 | In transit (lab → lab transfer) | Accept | Receiving LA | As T-02 | **In lab** (receiving lab) | sLA | rLA | — | Acceptance (transfer) | As T-02 | FR-11 p.8, W5.4–5 p.12 |
| T-04 | In transit (hand-back from a Closing lab) | Accept | CM | Lab is Closing; item shipped back by its LA | **With Central Manager** | LA of the closing lab | CM | — | Acceptance (hand-back) | Non-CM → refused | FR-03 p.5, FR-09 p.7, W8.4 p.12 |
| T-05 | In transit (any) | Flag as missing or damaged | The receiver (rLA, or CM for a hand-back) | Note entered. For quantity shipments: flagged = sent − accepted | **Flagged** | Sender | **Sender** (unchanged, "stays with the sender") | **Note required**, photo **optional** | Flag | Non-receiver → refused. accepted + flagged ≠ sent → refused | FR-09 p.7, §10 p.16, W8.4 p.12 |
| T-06 | In lab | Instructor approves a student request | Instructor of that lab | Request is Waiting; requested quantity still In lab; lab Active (Q-06) | **Reserved for student** | LA | LA | Instructor decision | Request approved / item reserved | First approval wins; a second approval for the same stock → "no longer available" (§10 p.16) | FR-13 p.8, §4 p.4 |
| T-07 | In lab | Start transfer ("Move") | CM | Item is In lab at the source lab; receiving lab chosen | **Reserved for transfer** | sLA | sLA | — | Transfer started | Non-CM → refused. Item not In lab (e.g. Reserved for student, Handed over, With student, Returned) → refused | FR-11 p.7–8, W5.2 p.12, §4 p.4 |
| T-08 | In lab | Ship back to CM (lab hand-back) | LA of the Closing lab | Lab is Closing. Whether it must wait until no item is With student is UNCLEAR — Q-19 | **In transit** | LA | LA (sender) | — | Hand-back shipped | Lab not Closing → refused | FR-03 p.5, W8.3 p.12, §4 p.4 |
| T-09 | Reserved for student | Hand over | LA | Approved request; **one photo** | **Handed over** | LA | LA (stays responsible) | **Photo required** | Hand-over (photo) | No photo → can't finish. Camera blocked → file picker; if neither works, the step can't complete and the screen explains why (§10 p.17) | FR-14 p.8, W3.3 p.11 |
| T-10 | Handed over | Accept | Student (the requester) | Item handed over to this student | **With student** | LA | Student | — | Student accepted | Another student → refused | FR-14 p.8, W3.4 p.11 |
| T-11 | With student | Return | Student holding it | — | **Returned** | Student | Student (stays responsible) | — | Return started | Not the holder → refused | FR-15 p.9, W4.1 p.11 |
| T-12 | Returned | Accept return | LA | Item checked; **one photo** | **In lab** | Student | LA | **Photo required** | Return accepted (photo) | No photo → can't finish | FR-15 p.9, W4.2–3 p.11 |
| T-13 | Reserved for transfer | Mark shipped | Source LA | — | **In transit** | sLA | sLA (stays responsible) | — | Transfer shipped | Non-source-LA → refused | FR-11 p.8, W5.3 p.12 |
| T-14 | Flagged | "Central Manager decides what to do" | CM | — | **UNDEFINED** | Sender | **UNDEFINED** | **UNDEFINED** | **UNDEFINED** | — | §4 p.4, FR-09 p.7, FR-22 p.11 — **Q-02** |

### 2.2 Situations where the PRD's status outcome is undefined
| ID | Situation | What the PRD says | What it leaves open | Q |
|---|---|---|---|---|
| U-01 | Item returned missing or damaged | "LA records it with a note and photo and it shows in Problems" (FR-15 p.9, §10 p.17) | Next status (Flagged? In lab?), responsible person, and whether "missing" means the item never came back | Q-03 |
| U-02 | Audit marks an item Missing | "Appears in Problems" (FR-16 p.9, §10 p.17) | Whether the status changes; who is responsible | Q-03 |
| U-03 | Transfer or shipment never accepted | "Items stay In transit. The source LA stays responsible and the CM sees it as open." (§10 p.17) | Any cancel or recall action. **None is defined, so none may be built.** | Q-35 |
| U-04 | Cancel a transfer after Reserved for transfer, before shipping | Not mentioned | Whether Reserved for transfer → In lab is allowed | Q-35 |
| U-05 | Student doesn't accept a Handed over item | Not mentioned | Any reversal | Q-36 |
| U-06 | Items in Reserved for student / Handed over / Returned / Reserved for transfer when a lab goes Closing | Only "With student must be returned first" | How each is resolved | Q-06 |
| U-07 | Stock correction (FR-07) | "Every correction is written to history" | Whether a correction can change status, holder or quantity | Q-07 |
| U-08 | Staff replacement reassigning items (FR-04, W10) | "Reassigns the old person's items and tasks" | Whether a responsibility change without a status change writes history (it should, under FR-20 "change of hands"), and the event name | Q-12 |

### 2.3 Paths (PRD p.4)
- **Normal:** With Central Manager →(T-01) In transit →(T-02) In lab →(T-06) Reserved for student →(T-09) Handed over →(T-10) With student →(T-11) Returned →(T-12) In lab.
- **Transfer:** In lab →(T-07) Reserved for transfer →(T-13) In transit →(T-03) In lab (other lab).
- **Lab deactivation:** In lab →(T-08) In transit →(T-04) With Central Manager.
- **Exception branch:** In transit →(T-05) Flagged →(T-14, undefined).

### 2.4 Forbidden transitions (explicit in the PRD)
- Any skip, e.g. With Central Manager → In lab, or Reserved for student → With student (p.4).
- Reserved for student / Handed over / With student / Returned → Reserved for transfer or any inter-lab move (p.4, FR-11 p.8).
- Any change by anyone other than the named actor (p.4).
- Any change to a student-request status that reserves stock **before** Instructor approval (FR-12 p.8).
- Auto-approval of any kind (§10 p.17).

---

## 3. Lab lifecycle (FR-03 p.5–6, W8–W9 p.12)

| ID | From | Action | Actor | Preconditions | To | History / alert | Invalid behaviour |
|---|---|---|---|---|---|---|---|
| L-00 | — | Create lab (name, college, location) | CM | One lab per college | **Active** (implied) | Alert: none | Duplicate college → refused (FR-02 p.5) |
| L-01 | Active | Deactivate | CM | — | **Closing** | Alert to the lab's LA (§9 p.16) | Non-CM → refused |
| L-02 | Closing | Last handed-back item accepted by CM | System, triggered by CM's acceptance (T-04) | No item With student; lab holds no items; flagged hand-backs resolved (§10 p.17) | **Deactivated** | History stays viewable | Refused while any item is With student or still held (FR-03 Check p.6) |
| L-03 | Deactivated | Reactivate | CM | — | **Active** | Students can see it again (W9 p.12) | Non-CM → refused |
| L-04 | Closing | Cancel deactivation | — | — | **UNDEFINED** | — | Q-37 |
| — | any | Delete | — | — | **Never allowed** | — | No delete action exists |

A Deactivated lab has no stock and no open requests, and its students see a "lab not active" message (FR-03 p.6, §10 p.17).

## 4. Student request lifecycle (§8 p.15, FR-12–FR-15 p.8–9)

| ID | From | Action | Actor | To | Notes |
|---|---|---|---|---|---|
| R-01 | — | Submit (item, quantity ≤ In lab, **reason required**) | Student | Waiting (for approval) | Reserves nothing (FR-12). Alert to the Instructor |
| R-02 | Waiting | Cancel | Student | Cancelled | Only before approval. Item unchanged (§10 p.16) |
| R-03 | Waiting | Reject (**note required**) | Instructor of the lab | Rejected | The student sees the note |
| R-04 | Waiting | Approve | Instructor of the lab | Approved | Triggers T-06 |
| R-05 | Approved | Hand over (photo) | LA | Handed over | Triggers T-09 |
| R-06 | Handed over | → Closed | **UNDEFINED** trigger (student accepts? return accepted?) | Closed | Q-38 |
| R-07 | Waiting | Another request is approved first for the same stock | System | **UNDEFINED** status. The student "is told it is no longer available" | Q-39 |

The Instructor not responding leaves the request Waiting forever (§10 p.17).

## 5. Transfer request record (FR-10, FR-11 p.7–8; §8 p.15)
LA submits (items, quantity, reason) → CM **declines with a note**, or CM **goes ahead** (starts a transfer, T-07). The status names aren't defined (Q-40). A transfer request never changes any inventory status by itself (FR-10 Check p.7).

## 6. Responsibility invariants
- Exactly one status and one responsible person per item or tracked quantity (p.3, §8 p.15).
- Responsibility moves **only** on the receiver's acceptance: T-02, T-03, T-04, T-10, T-12. Every other transition keeps the current responsible person.
- Flagged keeps the **sender** responsible (T-05).
- In transit is the sender's responsibility in all three paths.
