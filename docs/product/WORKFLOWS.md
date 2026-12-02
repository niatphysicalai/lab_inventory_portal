# Workflows W1–W10

Source: §6 (pp. 11–13). "The person named at the start of a step is the only person who can do it" (p.11).
Per step: actor · action · status or lifecycle effect (IDs from `STATE_TRANSITIONS.md`) · responsibility · evidence · alert (§9) · category (CM / SF / LR) · gaps.

## W1 — Set up a lab (p.11) · CM (+ LR for student linking)
| # | Actor | Action | Effect | Responsibility | Alert | Cat | Gaps |
|---|---|---|---|---|---|---|---|
| 1 | CM | Create the campus lab: name, college, location (FR-02) | Lab → Active (L-00) | — | — | CM | Q-20 college key |
| 2 | CM | Create the LA and Instructor accounts and assign them (FR-04) | — | — | — | CM | Q-17 credentials, Q-28, Q-44 |
| 2b | System | Students of the college sign in through SSO; accounts are created and linked automatically (FR-05) | — | — | — | LR | Q-11 |
| 3 | CM | Upload stock (FR-06) | T-00 → With Central Manager | CM | — | CM | Q-22, Q-23, Q-47 |
Prerequisite not covered: the first CM account (Q-18).

## W2 — Add stock and send it to a lab (p.11) · CM + LR
| # | Actor | Action | Effect | Responsibility | Alert | Cat |
|---|---|---|---|---|---|---|
| 1 | CM | Upload the stock file | T-00 → With Central Manager | CM | — | CM |
| 2 | CM | Pick items and a lab; send | T-01 → In transit | CM (stays) | Receiving LA | CM |
| 3 | LA | Accept each item, or flag it missing or damaged (note; photo optional) | T-02 → In lab / T-05 → Flagged | — | CM (on flag) | LR |
| 4 | — | Accepted items are In lab; flagged items stay with the CM; students can now see accepted items | — | Accepted: LA. Flagged: CM | — | — |
Gaps: Q-04 (quantity split), Q-02 (what happens next to Flagged), Q-27 (target-lab conditions), Q-35 (cancel).

## W3 — Student borrows an item (p.11) · LR
| # | Actor | Action | Effect | Responsibility | Evidence | Alert |
|---|---|---|---|---|---|---|
| 1 | Student | Pick an item; request with a reason | R-01 Waiting; no inventory change | LA | Reason | Instructor |
| 2 | Instructor | Approve → T-06 Reserved for student / R-04; or reject with a note → R-03 (workflow ends) | | LA | Note on reject | Student and LA / Student |
| 3 | LA | Add a photo; hand over | T-09 → Handed over; R-05 | LA (stays) | **Photo** | Student |
| 4 | Student | Accept | T-10 → With student | **Student** | — | — |
Gaps: Q-36, Q-38, Q-39.

## W4 — Student returns an item (p.11) · LR
| # | Actor | Action | Effect | Responsibility | Evidence | Alert |
|---|---|---|---|---|---|---|
| 1 | Student | Choose Return | T-11 → Returned | Student (stays) | — | LA |
| 2 | LA | Check the item; add a photo; accept the return | T-12 → In lab | **LA** | **Photo** | — |
| 3 | — | Item is In lab; LA responsible | | | | |
Missing or damaged return: note and photo → Problems; status undefined (Q-03).

## W5 — Move items between labs (pp. 11–12) · CM + LR
| # | Actor | Action | Effect | Responsibility | Alert | Cat |
|---|---|---|---|---|---|---|
| 1 | LA *(optional)* | Ask for items (FR-10) | Transfer request; no inventory change | — | CM | LR |
| 1b | CM | Review; decline with a note, or go ahead | Request decided (Q-40) | — | — | CM |
| 2 | CM | Open the supplying lab's stock → Move → pick the receiving lab → send | T-07 → Reserved for transfer | Source LA | Source LA | CM |
| 3 | Source LA | Pack and ship | T-13 → In transit | Source LA (stays) | Receiving LA | LR |
| 4 | Receiving LA | Accept or flag each item | T-03 → In lab (receiving lab) / T-05 → Flagged | — | CM (on flag) | LR |
| 5 | — | Accepted items join the receiving lab | — | **Receiving LA** | — | — |
Constraints: only items In lab can be moved (p.4). Never accepted → stays In transit and shows as open to the CM (§10). Gaps: Q-04, Q-08, Q-35, Q-40.

## W6 — Audit on a selected day (p.12) · LR + CM view
| # | Actor | Action | Effect | Evidence |
|---|---|---|---|---|
| 1 | LA | Choose a date; start the audit | Audit created | — |
| 2 | System | List In lab items and With student items (with the student's name) | — | — |
| 3 | LA | Mark each item Present or Missing | — | **Photo for Present when cost > ₹5,000** (both groups) |
| 4 | LA | Submit (every line marked) | Audit saved with lab, date and name; Missing → Problems | Alert to the CM if any line is Missing |
Gaps: Q-03, Q-05, Q-32, Q-46.

## W7 — Day-end checklist (p.12) · CM + LR
| # | Actor | Action | Effect |
|---|---|---|---|
| 1 | CM | Keep checklist items up to date (FR-18) | New version from the next day |
| 2 | LA | Tick every item; close the day (FR-17) | Day-end record (one per lab per day) |
| 3 | CM | See which labs closed the day | CM Home and Labs |
Gaps: Q-09, Q-10, Q-33.

## W8 — Deactivate a lab (p.12) · CM + LR
| # | Actor | Action | Effect | Responsibility | Alert | Cat |
|---|---|---|---|---|---|---|
| 1 | CM | Choose Deactivate | L-01 → Closing | — | Lab's LA | CM |
| 2 | Students | Return items they hold (W4). Deactivation can't continue until none are With student | T-11, T-12 | → LA | LA | LR |
| 3 | LA | Ship every item back to the CM | T-08 → In transit | LA (sender) | CM | LR |
| 4 | CM | Check and accept each item; flag missing or damaged | T-04 → With Central Manager / T-05 → Flagged | Accepted: CM. Flagged: LA | — | CM |
| 5 | System | When every item is accepted → Deactivated; history stays viewable | L-02 | — | — | CM |
Gaps: Q-06 (pending reservations, requests, transfers, inbound shipments), Q-16 + Q-02 (flagged hand-backs keep the lab Closing), Q-19 (FR-03 "finish" vs W8 "continue"), Q-37 (cancel).

## W9 — Reactivate a lab (p.12) · CM
| # | Actor | Action | Effect |
|---|---|---|---|
| 1 | CM | Choose Reactivate on a Deactivated lab | L-03 → Active; its students can see it |
| 2 | CM | Ship stock to the lab (W2) | T-01 … |

## W10 — Replace a Lab Associate or Instructor (pp. 12–13) · CM
| # | Actor | Action | Effect |
|---|---|---|---|
| 1 | CM | Create the new account; assign it to the lab | Lab's LA or Instructor changes |
| 2 | CM | Deactivate the old account | Old person can't sign in; history keeps their name |
| 3 | CM | Reassign the old LA's items and open tasks to the new person | Responsibility changes (history: Q-12) |
Gaps: Q-12 (scope of items and tasks), Q-29 (deactivating before reassigning), Q-44 (Instructor).
