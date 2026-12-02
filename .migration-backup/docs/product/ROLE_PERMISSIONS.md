# Role Permissions

Source: §3 (pp. 2–3), §5 FR-01–FR-22 (pp. 5–11), §7 (pp. 13–14), §9 (pp. 15–16), §13 "Must not be broken" (p.19).
Rules that apply to everything below (§3 p.3; §11 p.18):
- A person sees and changes only what their role and lab allow. **This is checked on every request.** Hiding a menu isn't enough.
- Role and lab come from the account, never from anything the person types.
- Each person has exactly one role (§3 p.2).
- Deactivated accounts can do nothing (they can't sign in, FR-01).

## 1. Data scope
| Role | Labs | Stock | History | Requests | People |
|---|---|---|---|---|---|
| Central Manager | All, Active and Deactivated (FR-03, FR-19) | All labs, all statuses (FR-07) | All (FR-20) | Transfer requests: all. Student requests: **not stated** as a CM view | All staff (FR-04) |
| Lab Associate | Own lab only (§3) | Own lab (FR-07) | Own lab (FR-20) | Approved requests for hand-over; returns (FR-14/15) | Students of own lab via the student log (FR-21) |
| Instructor | Assigned labs only (§3) | Assigned labs (FR-07) | Assigned labs (FR-20) | Student requests of assigned labs (FR-13) | Students of assigned labs via the student log (FR-21) |
| Student | Own college's lab, only if Active (FR-05, FR-03) | **In lab items only** (FR-07) | **Own history only** (FR-20) | Own requests (§3) | Own profile, read-only (FR-05) |

## 2. Action permissions (✔ allowed · ✘ refused at the server · — not applicable)
| # | Action | CM | LA | Instr | Student | PRD |
|---|---|---|---|---|---|---|
| 1 | Sign in with email and password | ✔ | ✔ | ✔ | ✘ (SSO) | FR-01 p.5 |
| 2 | Sign in through NxtWave SSO | ✘ | ✘ | ✘ | ✔ | FR-01 p.5 |
| 3 | Create or edit a lab | ✔ | ✘ | ✘ | ✘ | FR-02 p.5 |
| 4 | Delete a lab | ✘ (nobody) | ✘ | ✘ | ✘ | FR-02/03 p.5 |
| 5 | Deactivate or reactivate a lab | ✔ | ✘ | ✘ | ✘ | FR-03 p.5 |
| 6 | Create, edit or deactivate staff; assign to labs | ✔ | ✘ | ✘ | ✘ | FR-04 p.6; §3 p.3 |
| 7 | Delete any person | ✘ (nobody) | ✘ | ✘ | ✘ | FR-04 p.6 |
| 8 | Create a student account | ✘ (system, via SSO) | ✘ | ✘ | ✘ | FR-05 p.6 |
| 9 | Edit student profile details | ✘ (nobody) | ✘ | ✘ | ✘ | FR-05 p.6 |
| 10 | Upload stock or add an item | ✔ | ✘ | ✘ | ✘ | FR-06 p.6 |
| 11 | View stock | ✔ all | ✔ own lab | ✔ assigned labs | ✔ own lab, In lab only | FR-07 p.7 |
| 12 | Filter stock by lab | ✔ | — | — | — | FR-07 p.7 |
| 13 | Correct an item | ✔ | ✘ | ✘ | ✘ | FR-07 p.7 |
| 14 | Send stock to a lab (T-01) | ✔ | ✘ | ✘ | ✘ | FR-08 p.7 |
| 15 | Accept or flag an incoming shipment or transfer (T-02/T-03/T-05) | ✘ | ✔ receiving lab only | ✘ | ✘ | FR-09 p.7 |
| 16 | Accept or flag hand-back items from a closing lab (T-04/T-05) | ✔ | ✘ | ✘ | ✘ | FR-09 p.7; FR-03 p.5 |
| 17 | Ask for a transfer | ✘ | ✔ | ✘ | ✘ (explicitly) | FR-10 p.7 |
| 18 | Decline a transfer request; start a transfer (T-07) | ✔ | ✘ | ✘ | ✘ | FR-11 pp.7–8 |
| 19 | Ship a transfer (T-13) | ✘ | ✔ source lab only | ✘ | ✘ | FR-11 p.8 |
| 20 | Ship items back from a closing lab (T-08) | ✘ | ✔ own Closing lab | ✘ | ✘ | FR-03 p.5 |
| 21 | Request an item (reason required) | ✘ | ✘ | ✘ | ✔ own lab | FR-12 p.8 |
| 22 | Cancel own request (before approval) | ✘ | ✘ | ✘ | ✔ | FR-12 p.8 |
| 23 | Approve or reject a student request (T-06) | ✘ | ✘ | ✔ assigned labs only | ✘ | FR-13 p.8 |
| 24 | Hand over an item with a photo (T-09) | ✘ | ✔ | ✘ | ✘ | FR-14 p.8 |
| 25 | Accept a handed-over item (T-10) | ✘ | ✘ | ✘ | ✔ own request only | FR-14 p.8 |
| 26 | Return an item (T-11) | ✘ | ✘ | ✘ | ✔ own held item | FR-15 p.9 |
| 27 | Accept a return with a photo (T-12); record a missing or damaged return | ✘ | ✔ | ✘ | ✘ | FR-15 p.9 |
| 28 | Run and submit an audit | ✘ | ✔ own lab | ✘ | ✘ | FR-16 p.9 |
| 29 | View audits | ✔ all labs, by date | ✔ own (implied) | not stated | ✘ | FR-16 p.9 |
| 30 | Tick and close the day-end checklist | ✘ | ✔ own lab | ✘ | ✘ | FR-17 p.9 |
| 31 | See which labs closed their day | ✔ | — | — | — | FR-17 p.9 |
| 32 | Edit checklist items (open checklist settings) | ✔ | ✘ (explicit) | ✘ | ✘ | FR-18 p.10 |
| 33 | View Problems | ✔ | ✘ (not stated) | ✘ | ✘ | FR-22 p.10; §7 p.14 |
| 34 | Decide what to do with a Flagged item | ✔ (actions undefined, Q-02) | ✘ | ✘ | ✘ | §4 p.4; FR-22 p.11 |
| 35 | View item history | ✔ all | ✔ own lab | ✔ assigned labs | ✔ own only | FR-20 p.10 |
| 36 | Edit or delete history or photos | ✘ (nobody) | ✘ | ✘ | ✘ | FR-20 p.10 |
| 37 | View a student log | ✔ | ✔ own students | ✔ own students | ✔ own only | FR-21 p.10 |
| 38 | View My profile | — | — | — | ✔ read-only | FR-05 p.6 |
| 39 | Reassign an old LA's items and tasks | ✔ | ✘ | ✘ | ✘ | FR-04 p.6; W10 p.13 |

Not stated in the PRD (not to be assumed): whether the LA or Instructor can see their own lab's audits or Problems; whether the CM sees student borrowing requests. These are logged under Q-43 and Q-46. Raise anything further with the product owner.

## 3. Screens per role (§7 pp. 13–14) — reconstructed, check under Q-14
| Screen | CM | LA | Instructor | Student |
|---|---|---|---|---|
| Sign in | ✔ | ✔ | ✔ | ✔ |
| Home | ✔ | ✔ | ✔ | ✔ |
| My profile | | | | ✔ |
| Labs | ✔ | | | |
| People | ✔ | | | |
| Stock | ✔ (all) | ✔ (own lab) | ✔ (own labs) | ✔ (own lab) |
| Upload stock | ✔ | | | |
| Item page | ✔ | ✔ | ✔ | ✔ (within access) |
| Send to lab | ✔ | | | |
| Incoming | ✔ (hand-backs) | ✔ | | |
| Ask for transfer | | ✔ | | |
| Transfer requests | ✔ | | | |
| To ship | | ✔ | | |
| Request | | | | ✔ |
| Requests to approve | | | ✔ | |
| Hand over | | ✔ | | |
| Returns | | ✔ | | |
| My items | | read (own students) | read (own students) | ✔ |
| Audit | results | ✔ | | |
| Day-end checklist | | ✔ | | |
| Checklist settings | ✔ | | | |
| Problems | ✔ | | | |

Student menu, exactly as stated: Home, Stock, Request, My items, My profile (§7 p.14).

## 4. Alerts (§9 pp. 15–16) — shown on Home after the next page load; never emailed or messaged
| Event | Alerted |
|---|---|
| CM sends items to a lab | Receiving LA |
| Items flagged on receipt | CM |
| Student sends a request | Instructor |
| Instructor approves | Student and LA |
| Instructor rejects | Student |
| LA hands over an item | Student |
| Student returns an item | LA |
| LA asks for a transfer | CM |
| CM starts a transfer | Source LA; receiving LA once shipped |
| CM starts to deactivate a lab | That lab's LA |
| LA ships items back from a closing lab | CM |
| Audit submitted with Missing items | CM |
