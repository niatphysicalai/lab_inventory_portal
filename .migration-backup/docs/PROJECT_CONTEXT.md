# Project Context — NxtWave Robotics Lab Inventory Portal

Source: `Lab Inventory Portal — PRD.pdf` (approved, 1 Dec 2026). This file summarises the PRD and is not a substitute for it. Section numbers (§) refer to the PRD.

## 1. Purpose
About 40 robotics labs, one per college. Items move between the Central Manager, labs and students. The portal is the single record of **where every item is and who is responsible for it** (§1). It works like a library: every item has one holder and one status, it moves only when the receiver accepts it, and every hand-over leaves a permanent record, with a photo where required.

Main goal: the Central Manager opens the portal and sees what each lab has, who holds each item and what's missing.

## 2. Organisation
- **Central Lab**: one Central Manager.
- **Campus labs**: one per college. Each has one Lab Associate and one Instructor (an Instructor covers 4 to 5 labs). The college's students use that lab.
- Setup order (W1): (1) campus labs → (2) lab staff → (3) central stock.

## 3. Roles and access (§3)
| Role | Count | Does | Sees |
|---|---|---|---|
| Central Manager | 1 | Creates labs and staff accounts, uploads and ships stock, decides transfers, deactivates and reactivates labs, edits the day-end checklist, monitors all labs | All labs, stock and history |
| Lab Associate | 1 per lab | Accepts shipments, hands over and takes back items (with photos), ships and accepts transfers, runs audits, closes the day-end checklist, hands all items back when the lab is deactivated. Not a technical person. | Own lab only |
| Instructor | 1 per 4–5 labs | Approves or rejects student requests for assigned labs | Assigned labs only |
| Student | many per lab | Browses the lab's stock, requests items with a reason, accepts and returns items, views own SSO details and history | Own college's lab, own requests, own items |

Access rules: the server checks role and lab on every request. Role and lab come from the account. Only the CM creates staff and assigns them to labs. Students arrive through the NxtWave learning portal (SSO) and are linked to a lab by college ID or name.

Sign-in: staff use email + password. Students use NxtWave SSO, and their account is created automatically on first sign-in. Deactivated accounts can't sign in.

## 4. Inventory lifecycle (§4) — reconstructed, verify against PDF p.3–4 (Q-14)
| Status | Where the item is | Responsible | What moves it on (actor → next status) |
|---|---|---|---|
| With Central Manager | Central store | Central Manager | CM sends it to a lab → **In transit** |
| In transit | Moving between places | The sender | Receiver accepts → **In lab** (or **With Central Manager** on hand-back); receiver flags → **Flagged** |
| In lab | On the lab shelf | Lab Associate | Instructor approves request → **Reserved for student**; CM starts transfer → **Reserved for transfer**; LA hands back from a closing lab → **In transit** |
| Reserved for student | In the lab, set aside for one student | Lab Associate | LA hands it over (photo) → **Handed over** |
| Handed over | With the student, not yet accepted | Lab Associate | Student accepts → **With student** |
| With student | In the student's hands | Student | Student chooses Return → **Returned** |
| Returned | Coming back, not yet accepted | Student | LA accepts return (photo) → **In lab** |
| Reserved for transfer | In the source lab, chosen for another lab | Source Lab Associate | Source LA ships it → **In transit** |
| Flagged | Reported missing or damaged on receipt | The sender, until the CM decides | CM decides what to do (outcomes undefined, see Q-02) |

Paths:
- Normal: With Central Manager → In transit → In lab → Reserved for student → Handed over → With student → Returned → In lab
- Transfer: In lab → Reserved for transfer → In transit → In lab (other lab)
- Lab deactivation: In lab → In transit → With Central Manager

Rules: no skipped steps; only the named actor can make each change; each change writes one history line; items that are Reserved for student, Handed over, With student or Returned can't be moved to another lab.

## 5. Other lifecycles (modelled separately)
- **Lab**: Active → (CM: Deactivate) → Closing → (CM accepts the last handed-back item) → Deactivated → (CM: Reactivate) → Active. Never deleted.
- **Student request** (§8): Waiting for approval → Approved | Rejected | Cancelled (by the student, before approval) → Handed over → Closed. The first approved request reserves the item. A request reserves nothing before approval and is never auto-approved.
- **Transfer request** (FR-10): raised by an LA, then declined with a note or acted on by the CM. Moves nothing by itself.
- **Shipment / transfer record** (§8): items, quantity, from, to, sender, accepter, dates. Covers CM→lab shipments, lab→lab transfers and closing-lab hand-backs.
- **Audit** (FR-16): any date, any number per lab. Two groups (In lab, With student). Every line must be marked Present or Missing before submit. Missing lines go to Problems.
- **Day-end record** (FR-17): one per lab per day. Every checklist item must be ticked before closing. Each closed day keeps the checklist version it used.

## 6. Data stored (§8)
Person, Lab, Item (name, quantity, unit cost in ₹, lab, status, holder, optional serial/tag and other columns), Shipment/transfer, Student request, Transfer request, Photo (one per step: hand-over, return, audit, flag), Audit, Checklist, Day-end record, History line (date-time, who, item, from, to, status change, note, photo; never editable).

## 7. Screens (§7) — reconstructed, verify against PDF p.13–14 (Q-14)
| Screen | Purpose | Who |
|---|---|---|
| Sign in | Enter the portal | Everyone |
| Home | Pending work for the role | Everyone |
| My profile | SSO details, display only | Student |
| Labs | All labs; create, edit, deactivate, reactivate | CM |
| People | Staff accounts | CM |
| Stock | Search and view items; correct an item | Everyone for their lab; CM for all |
| Upload stock | Upload a file or add one item | CM |
| Item page | Details, holder, status, history | Everyone within their access |
| Send to lab | Pick items and a lab | CM |
| Incoming | Accept or flag arriving items | LA; CM when a lab hands items back |
| Ask for transfer | Request items for a lab | LA |
| Transfer requests | Review and start transfers | CM |
| To ship | Items reserved for transfer or to hand back | LA |
| Request | Request an item | Student |
| Requests to approve | Approve or reject student requests | Instructor |
| Hand over | Approved requests, with photo | LA |
| Returns | Accept returned items, with photo | LA |
| My items | What a student holds and has borrowed | Student; read by LA and Instructor for their students |
| Audit | Choose a date, mark items Present or Missing | LA; results seen by CM |
| Day-end checklist | Tick and close the day | LA |
| Checklist settings | Edit checklist items | CM |
| Problems | Flagged and missing items | CM |

Student menu: Home, Stock, Request, My items, My profile.

## 8. Central Manager scope (the first module)
FR-01 (staff sign-in, access control), FR-02, FR-03 (CM side), FR-04, FR-06, FR-07, FR-08, FR-09 (CM receiving hand-backs), FR-11 (CM decide/start), FR-13 (no CM action, but CM monitoring), FR-16 (CM views audits), FR-17 (CM sees closed days), FR-18, FR-19 (CM home and Labs overview), FR-20, FR-21 (CM read), FR-22, §9 alerts addressed to the CM.
Cross-role steps (LA acceptance, LA shipping, Instructor approval, student actions) are implemented as shared domain contracts and checked with test fixtures until the other role modules exist.

## 9. Glossary
- **Holder / responsible person**: the one person accountable for an item right now.
- **Hand-back**: a closing lab returning items to the CM.
- **Problems**: CM list of items flagged on receipt, marked Missing in an audit, or returned missing or damaged.
- **Alerts**: entries on the Home screen, visible on the next page load. No messages are sent.
