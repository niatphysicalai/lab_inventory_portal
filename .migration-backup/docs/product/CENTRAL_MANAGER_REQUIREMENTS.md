# Central Manager Requirements — Milestone 2

This is the first implementation milestone. Every requirement traces to the approved PRD (page and FR/W/§).
Full 15-field cards per FR are in `REQUIREMENTS_MATRIX.md`; this file breaks the CM's part into atomic, testable requirements (CM-xx).
**Category:** CM = CM-owned · SF = shared foundation (needed by all roles, built in the CM milestone) · LR = depends on a later role (CM module delivers only the domain contract and test fixtures).
**Blocked by:** an open question that must be answered before the requirement can be finished (see `OPEN_QUESTIONS.md`).

---

## A. Staff sign-in and access (FR-01 p.5; §3 p.3; §11 p.18; §12 p.19)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-A01 | Staff (CM, LA, Instructor) sign in with email and password. | SF | FR-01 p.5; §2 p.1 | Q-17, Q-42 |
| CM-A02 | A deactivated account can't sign in. | SF | FR-01 p.5 | — |
| CM-A03 | After sign-in the person lands on their role's Home screen. | SF | FR-01 p.5 | — |
| CM-A04 | Role and lab come from the authenticated account, never from user input. | SF | §3 p.3; §13 p.19 | — |
| CM-A05 | Every request is checked server-side against role and lab scope. Hiding a menu isn't enough. | SF | §3 p.3; §11 p.18 | — |
| CM-A06 | A direct link to another role's screen is refused. | SF | §12 p.19 | — |
| CM-A07 | Each role has a short menu with only its own screens. CM menu: Home, Labs, People, Stock, Upload stock, Send to lab, Incoming, Transfer requests, Checklist settings, Problems (plus Item page and audit viewing). | SF | §7 pp.13–14 | Q-14 |
| CM-A08 | Creating the first Central Manager account. | SF | §3 p.2 | **Q-18** |
- **Failures:** wrong password; deactivated account; an LA, Instructor or Student calling a CM endpoint directly → refused.
- **Acceptance:** a Student can't open CM screens; a deactivated person can't sign in; direct links to another role's screen are refused (FR-01 p.5, §12 p.19).

## B. Central Manager Home (FR-19 p.10; §9 pp.15–16)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-B01 | Home shows a short pending-work list: **transfer requests to decide, flagged items, labs closing, labs that haven't closed the day**. | CM | FR-19 p.10 | Q-09 |
| CM-B02 | Each line opens the screen where the work is done. | CM | FR-19 p.10; §7 p.14 | — |
| CM-B03 | CM alerts on Home after the next page load: items flagged on receipt; an LA asks for a transfer; an LA ships items back from a closing lab; an audit is submitted with Missing items. | CM | §9 pp.15–16 | Q-30 |
| CM-B04 | No live updates; data refreshes when the page loads. | CM | §2 p.2 | — |
| CM-B05 | The CM can find any item and its holder in ≤ 3 clicks from Home. | CM | FR-19 p.10 | — |
- **Dependencies:** the content of the alerts and pending work comes from LA actions (transfer requests, flags, ship-backs, audits). Until the LA module exists, verify with test fixtures (LR).

## C. Campus lab creation and editing (FR-02 p.5; W1.1 p.11; §8 p.14)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-C01 | Create a lab with name, college and location. | CM | FR-02 p.5 | Q-20 |
| CM-C02 | One lab per college. A second lab for the same college is refused. | CM | FR-02 p.5; §8 p.15 | Q-20 |
| CM-C03 | A lab can be saved before its LA and Instructor are assigned. | CM | FR-02 p.5 | — |
| CM-C04 | Any lab detail or assigned person can be edited at any time. | CM | FR-02 p.5 | Q-21 |
| CM-C05 | The college field links the lab to students through the SSO college ID or name, with no manual step. | SF / LR | FR-02 p.5; FR-05 p.6; §13 p.19 | Q-11, Q-20 |
| CM-C06 | Labs are never deleted. No delete action exists. | CM | FR-02 p.5; FR-03 p.5 | — |
| CM-C07 | The Labs list shows every lab, Active or Deactivated (and Closing), with its LA, Instructor, item count and latest audit date. Opening a lab shows each item's holder and status. | CM | FR-19 p.10; FR-03 p.5 | — |

## D. Lab Associate and Instructor account management (FR-04 p.6; §8 p.14)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-D01 | Add a staff person with name, email and role (Lab Associate or Instructor). | CM | FR-04 p.6 | Q-17 |
| CM-D02 | Each email is used once; duplicates are refused. | CM | FR-04 p.6 | — |
| CM-D03 | Edit a staff person. | CM | FR-04 p.6 | Q-28 (role change) |
| CM-D04 | Deactivate a staff person. Never delete. History keeps the name. | CM | FR-04 p.6; §8 p.15 | Q-29 |
| CM-D05 | Only the CM creates staff accounts. | SF | §3 p.3 | — |
| CM-D06 | A deactivated person's history is still visible. | CM | FR-04 p.6 | — |

## E. Staff assignment and replacement (FR-02 p.5; FR-04 p.6; W10 pp.12–13; §10 p.17)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-E01 | Assign exactly one LA to a lab. | CM | FR-02 p.5 | Q-28 |
| CM-E02 | Assign an Instructor to one or more labs. | CM | FR-02 p.5; §3 p.3 | Q-44 |
| CM-E03 | Replace: create the new account and assign it to the lab (W10.1). | CM | W10 p.12 | — |
| CM-E04 | Deactivate the old account (W10.2). | CM | W10 p.12 | Q-29 |
| CM-E05 | Reassign the old LA's items and open tasks to the new person (W10.3). | CM | FR-04 p.6; W10 p.13; §10 p.17 | **Q-12** |
| CM-E06 | Responsibility changes from reassignment are recorded in history ("every change of hands"). | SF | §2 p.2; FR-20 p.10 | Q-12 |

## F. Lab deactivation and reactivation (FR-03 pp.5–6; W8, W9 p.12; §9 p.16; §10 p.17)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-F01 | The CM chooses Deactivate on an Active lab → the lab shows **Closing** (L-01). | CM | FR-03 p.5; W8.1 p.12 | — |
| CM-F02 | Alert the lab's LA that deactivation has started. | CM → LR | §9 p.16 | — |
| CM-F03 | Deactivation can't finish while any item is With student. | CM | FR-03 p.5; §10 p.17 | Q-19 |
| CM-F04 | The LA ships every In lab item back (T-08 → In transit, LA responsible). | LR (contract) | FR-03 p.5; W8.3 p.12 | Q-19 |
| CM-F05 | The CM checks and accepts each handed-back item (T-04 → With Central Manager, CM responsible), or flags it missing or damaged (T-05 → Flagged, stays with the LA). | CM | FR-03 p.5; FR-09 p.7; W8.4 p.12 | — |
| CM-F06 | The CM's acceptance of the **last** item makes the lab **Deactivated** (L-02). | CM | FR-03 p.6 Check | Q-06, Q-16 |
| CM-F07 | A lab with flagged hand-back items stays Closing until resolved. | CM | §10 p.17 | **Q-02, Q-16** |
| CM-F08 | A Deactivated lab has no stock and no open requests; its history stays viewable; its students see "lab not active". | CM / LR | FR-03 pp.5–6; §10 p.17 | Q-06 |
| CM-F09 | Reactivate a Deactivated lab at any time → Active (L-03). Stock is then shipped normally (FR-08). | CM | FR-03 p.6; W9 p.12 | — |
| CM-F10 | Handling of pending requests, reservations, Handed over, Returned, Reserved for transfer and inbound In transit items when a lab closes. | CM | — | **Q-06** |
| CM-F11 | Cancelling a deactivation (Closing → Active). | CM | — | Q-37 |
- **Acceptance:** a lab can't become Deactivated while it still holds items or has items with students; the CM's acceptance of the last item is what deactivates it (p.6); it can be reactivated; no lab can be deleted (§12 C-11).

## G. Central stock management, spreadsheet upload and manual add (FR-06 pp.6–7; W1.3, W2.1 p.11; §8 p.15; §10 p.17)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-G01 | Upload a spreadsheet of stock. | CM | FR-06 p.6 | Q-23 |
| CM-G02 | Add one item at a time. | CM | FR-06 p.6 | — |
| CM-G03 | Required: name, quantity, unit cost (₹). Optional: serial or tag number and other columns. | CM | FR-06 p.6; §8 p.15 | Q-23, Q-25 |
| CM-G04 | Every row is validated and problems are listed **row by row**. | CM | FR-06 p.6; §10 p.17 | — |
| CM-G05 | **Nothing is saved until every row is valid** (all-or-nothing). | CM | FR-06 p.6; §10 p.17 | — |
| CM-G06 | A repeated serial or tag number is refused (inside the file and against existing items). | CM | FR-06 p.6; §8 p.15; §10 p.17 | Q-24 |
| CM-G07 | With no destination lab, new items are **With Central Manager**, CM responsible (T-00). | CM | FR-06 p.6; W1.3 p.11 | Q-22 (history) |
| CM-G08 | Optional destination lab sends the items straight to shipment (FR-08). | CM | FR-06 p.6 | **Q-22**, Q-27 |
| CM-G09 | Cost is held in rupees and drives the ₹5,000 audit rule. | SF | §8 p.15 | Q-05 |
| CM-G10 | Handling of stock already physically in labs at go-live. | CM | W1 p.11 | Q-47 |
- **Acceptance:** a file with a missing name saves nothing and shows the row; a valid file creates the items (p.7); uploading creates items With Central Manager (§12 C-03).

## H. Stock view and correction (FR-07 p.7)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-H01 | The CM's stock list shows name, quantity, lab, status and holder for **all labs**. | CM | FR-07 p.7 | Q-34 |
| CM-H02 | The list can be searched; the CM can filter by lab. | CM | FR-07 p.7 | Q-34 |
| CM-H03 | The CM can correct an item. | CM | FR-07 p.7 | **Q-07** |
| CM-H04 | Every correction writes a history line. | SF | FR-07 p.7; FR-20 p.10 | — |
| CM-H05 | Stock visibility is scoped per role (students see In lab only) — shared query rules. | SF | FR-07 p.7 | — |

## I. Item history (FR-20 p.10; §8 p.15; §11 p.18)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-I01 | The Item page shows details, holder, status and history. | SF | §7 p.13 | — |
| CM-I02 | A history line records date and time, who, from whom, to whom, the status change, and any note or photo. | SF | FR-20 p.10; §8 p.15 | — |
| CM-I03 | Events: shipment, acceptance, flag, hand-over, return, transfer, audit result, stock correction. | SF | FR-20 p.10 | Q-22 (creation), Q-12 (reassignment) |
| CM-I04 | Nobody can edit or delete history or photos; they're kept with no end date. | SF | FR-20 p.10; §8 p.15; §11 p.18 | — |
| CM-I05 | The CM sees all history; other roles are scoped. | SF | FR-20 p.10 | — |
| CM-I06 | Hand-over and return photos are shown together in history. | SF | FR-15 p.9 | — |

## J. Stock shipments (FR-08 p.7; W2 p.11; §9 p.16)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-J01 | Pick items and quantity that are With Central Manager, pick a lab, send → In transit (T-01). | CM | FR-08 p.7 | Q-04, Q-27 |
| CM-J02 | The CM stays responsible while In transit. | CM | FR-08 p.7; §4 p.3 | — |
| CM-J03 | Only the destination lab's LA sees the shipment (Incoming); other labs don't. | SF | FR-08 p.7 | — |
| CM-J04 | Alert the receiving LA. | CM → LR | §9 p.16 | — |
| CM-J05 | A shipment record holds items, quantity, from, to, who sent, who accepted, dates. | SF | §8 p.15 | — |
| CM-J06 | LA acceptance or flag completes the shipment (T-02 / T-05). | LR (contract) | FR-09 p.7 | — |
| CM-J07 | An unaccepted shipment stays In transit with the sender responsible and shows as open. | CM | §10 p.17 | Q-35 |
- **Acceptance:** after sending, the CM is still shown as responsible; other labs don't see the shipment (p.7); §12 C-04.

## K. Receipt of stock from closing labs (FR-09 p.7; FR-03 p.5; W8.4 p.12; §7 p.13)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-K01 | The CM's Incoming screen lists items handed back from Closing labs. | CM | §7 p.13; FR-09 p.7 | — |
| CM-K02 | Per item: Accept (→ With Central Manager; CM responsible) or Flag missing or damaged with a **note**, photo optional (→ Flagged; LA stays responsible). | CM | FR-09 p.7; FR-03 p.5 | — |
| CM-K03 | For quantities: enter how many were accepted; the rest are flagged. Accepted + flagged = sent. | CM | FR-09 p.7 | Q-04 |
| CM-K04 | One confirmation that shows what will change before accepting. | CM | §7 p.13 (LA rule; consistency) | — |
| CM-K05 | Accepting the last item deactivates the lab (CM-F06). | CM | FR-03 p.6 | — |

## L. Inter-lab transfer requests (FR-10 p.7; W5.1 p.12; §9 p.16)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-L01 | The Transfer requests screen lists LA requests (items, quantity, reason). | CM | FR-10 p.7; §7 p.13 | Q-08, Q-40 |
| CM-L02 | Decline with a note. | CM | FR-11 p.7; W5.1 p.12 | Q-40 |
| CM-L03 | Go ahead → start a transfer from the request (CM-M01). | CM | FR-11 p.7 | Q-40 |
| CM-L04 | A request changes no item status. Students can't raise one. | SF | FR-10 p.7 | — |
| CM-L05 | Creating the request is an LA action. | LR (contract) | FR-10 p.7 | Q-08 |

## M. CM-initiated transfers (FR-11 pp.7–8; W5.2–5 p.12; §9 p.16; §10 p.17)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-M01 | Open the supplying lab's stock, choose Move, pick the receiving lab, send → **Reserved for transfer** (T-07). | CM | FR-11 p.8; W5.2 p.12 | Q-04 |
| CM-M02 | Only the CM can start a transfer, on their own or from a request. | CM | FR-11 p.7–8 | — |
| CM-M03 | Items Reserved for student, Handed over, With student or Returned can't be moved. | SF | §4 p.4; FR-11 p.8 | — |
| CM-M04 | Alert the source LA; then the receiving LA once shipped. | CM → LR | §9 p.16 | — |
| CM-M05 | The source LA ships (T-13), then the receiving LA accepts or flags (T-03/T-05). | LR (contract) | FR-11 p.8 | — |
| CM-M06 | The source LA stays responsible until the receiver accepts. An unaccepted transfer stays In transit and the CM sees it as open. | CM | FR-11 p.8; §10 p.17 | Q-35 |

## N. Flagged and missing inventory — Problems (FR-22 pp.10–11; FR-09 p.7; FR-15, FR-16 p.9; §10 pp.16–17)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-N01 | Problems lists items flagged on receipt, marked Missing in an audit, or returned missing or damaged. | CM | FR-22 p.11 | Q-03 |
| CM-N02 | Each line shows lab, item, who reported it and when; it opens the item's history. | CM | FR-22 p.11 | — |
| CM-N03 | The portal shows the problem and the CM decides what to do. | CM | FR-22 p.11; §4 p.4 | **Q-02**, Q-31 |
| CM-N04 | Flagged items stay with the sender until the CM decides. | SF | §4 p.4; FR-09 p.7 | Q-02 |
| CM-N05 | No fines or penalties anywhere. | CM | §2 p.2; FR-15 p.9 | — |
| CM-N06 | CM Home shows flagged items as pending work. | CM | FR-19 p.10 | — |

## O. Audit result monitoring (FR-16 p.9; W6.4 p.12; FR-19 p.10)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-O01 | The CM can see all audits and open any lab's audits by date. | CM | FR-16 p.9 | Q-46 |
| CM-O02 | An audit shows lab, date, submitter, and each line (In lab or With student, with the student's name), Present or Missing, with photo where taken. | CM | FR-16 p.9; §8 p.15 | — |
| CM-O03 | Missing lines appear in Problems; the CM is alerted when an audit has Missing items. | CM | FR-16 p.9; §9 p.16 | — |
| CM-O04 | The Labs list shows each lab's latest audit date. | CM | FR-19 p.10 | — |
| CM-O05 | Running an audit is an LA action. | LR (contract) | FR-16 p.9 | Q-05, Q-32 |

## P. Day-end checklist configuration (FR-18 pp.9–10; W7.1 p.12)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-P01 | Checklist settings: add, rename, reorder and remove items. | CM | FR-18 p.10 | Q-33 (empty list) |
| CM-P02 | One list is used for all labs. | CM | FR-17 p.9; §8 p.15 | — |
| CM-P03 | A change applies from the next day; closed days keep the list they used. | CM | FR-18 p.10 | **Q-10** |
| CM-P04 | An LA can't open checklist settings. | SF | FR-18 p.10 | — |

## Q. Lab day-end completion monitoring (FR-17 p.9; FR-19 p.10; W7.3 p.12)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-Q01 | The CM sees which labs closed their day (date, name). | CM | FR-17 p.9 | — |
| CM-Q02 | CM Home lists labs that haven't closed the day. | CM | FR-19 p.10 | **Q-09** |
| CM-Q03 | Closing the day is an LA action. | LR (contract) | FR-17 p.9 | Q-33 |

## R. Organisation-wide inventory visibility (§1 p.1; §3 p.2; FR-07 p.7; FR-19, FR-20, FR-21 p.10)
| ID | Requirement | Cat | PRD | Blocked by |
|---|---|---|---|---|
| CM-R01 | The CM sees all labs, all stock and all history. | CM | §3 p.2; FR-20 p.10 | — |
| CM-R02 | Main goal: the CM sees what each lab has, who holds each item, and what's missing. | CM | §1 p.1 | — |
| CM-R03 | The CM can read any student's log (current and past items, dates, status, photos). | CM | FR-21 p.10 | Q-43 |
| CM-R04 | Lists open without noticeable waiting at ~40 labs. | SF | §11 p.18 | — |
| CM-R05 | No charts, analytics or reports beyond Home screens. | CM | §2 p.2 | — |

## S. Cross-cutting rules for CM screens (§7 p.13; §11 p.18)
| ID | Requirement | Cat | PRD |
|---|---|---|---|
| CM-S01 | Plain words, using the §4 status names; no codes or technical terms. | SF | §7 p.13; §11 p.18 |
| CM-S02 | Errors say what's wrong and what to do next. | SF | §7 p.13 |
| CM-S03 | First action wins on concurrent changes; the second person sees that the item has changed. | SF | §10 p.17; §11 p.18 |
| CM-S04 | Desktop browser only. | SF | §1 p.1; §11 p.18 |
| CM-S05 | The CM manages labs, staff and the checklist without a developer. | CM | §11 p.18 |

---

## What CM can verify alone vs what awaits cross-role integration
| Verifiable within the CM module | Needs a real other-role action (test fixtures until then) |
|---|---|
| Sign-in, access guard, deactivated refusal (staff) | Student SSO sign-in and lab linking (Q-11) |
| Labs CRUD-without-delete, staff accounts, assignment | LA acceptance of shipments (T-02) |
| Upload, validation, stock view, correction, history | LA hand-back shipping (T-08), transfer shipping (T-13), transfer acceptance (T-03) |
| Shipping (T-01), CM hand-back receipt (T-04/T-05) | LA transfer requests (FR-10) feeding the CM list |
| Starting transfers (T-07), declining requests | Audits (FR-16) and day-end closes (FR-17) feeding CM views |
| Checklist editing and versioning | Students returning items during closure (W8.2) |
| Problems list display (from fixtures) | Flags and bad returns raised by LAs feeding Problems |

## Undefined CM behaviour (must not be built until answered)
Flagged resolution actions (Q-02) · status after a bad return or audit Missing (Q-03) · closure of pending items and requests (Q-06) · correction scope (Q-07) · reassignment scope (Q-12) · first CM account (Q-18) · creation history and upload-to-lab (Q-22) · cancel or recall (Q-35) · cancel deactivation (Q-37).
