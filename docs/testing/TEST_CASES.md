# Test Cases — Central Manager module

Each case is traced to the PRD and to the automated test that executes it. Results are in `TEST_RESULTS.md`.

**Type:** **CM** = a completed Central Manager workflow. **FX** = a cross-role step verified **only through fixtures** (real services called with another role's test identity). The Lab Associate, Instructor and Student screens don't exist yet.

**Common preconditions:**
- *API/PGlite cases:* a fresh throwaway database with the fixture set from `tests/integration/api/api-helpers.ts`: 1 CM, Lab A and Lab B each with a Lab Associate, 1 Instructor, 1 student. Every password is synthetic.
- *Browser cases:* the QA database `lab_portal_qa` with the development seed; signed in as the fictional CM `anjali.menon@example.org`.

**Automation keys:**
- **AUTH:** `tests/integration/api/auth.test.ts`
- **AZ:** `tests/integration/api/authorization.test.ts`
- **EP:** `tests/integration/api/endpoints.test.ts`
- **XR:** `tests/integration/api/cross-role.test.ts`
- **QA:** `tests/integration/qa/requirement-gaps.test.ts`
- **AO:** `tests/integration/db/append-only.test.ts`
- **CS:** `tests/integration/db/constraints.test.ts`
- **QT:** `tests/integration/db/quantity-and-transactions.test.ts`
- **SD:** `tests/integration/db/seed-and-checklist.test.ts`
- **AT:** `tests/security/attacks.test.ts`
- **HD:** `tests/security/hardening.test.ts`
- **SV-\*:** `tests/unit/services/*.test.ts`
- **DOM:** `tests/unit/domain/*.test.ts`
- **CON:** `tests/db/qa-concurrency.test.ts`
- **PGC:** `tests/db/{concurrency,services-concurrency}.test.ts`
- **RR:** `tests/db/restricted-role.test.ts`
- **E2E-\*:** `tests/e2e/*.mjs`
- **PERF:** `tests/perf/measure.mjs`

## 1. Authentication (FR-01)
| ID | PRD | Type | Steps | Expected | Automation |
|---|---|---|---|---|---|
| AUTH-01 | FR-01 | CM | Sign in with a correct email and password | 200; HttpOnly, SameSite cookie; only the token hash is stored | AUTH |
| AUTH-02 | FR-01, §6 | CM | Wrong password, unknown email, deactivated account | Same "email or password is wrong" message each time; no session | AUTH |
| AUTH-03 | FR-01 | CM | Sign out, then call the API | Session ended; 401 | AUTH |
| AUTH-04 | FR-01 | CM | Idle past 12 h; age past 7 days | Session expired | AUTH |
| AUTH-05 | FR-01, §6 | CM | Deactivate a person who is signed in | Their next request is 401 | AUTH |
| AUTH-06 | §11 | CM | Repeated wrong passwords; rotate X-Forwarded-For | Growing delay (429), capped at 60 s; rotating headers doesn't help | AUTH, HD, AT |
| AUTH-07 | §11 | CM | State-changing request with no or a foreign Origin | 403 | AUTH |
| AUTH-08 | FR-04 | CM | A new person signs in with the one-time password | Must change it before anything else; the old one can't be reused | AUTH |
| AUTH-09 | FR-01 | CM | Browser: sign in, reload, sign out, Back button | Lands on CM Home; after sign-out protected pages go to sign-in | E2E-persistence, E2E-integration |
| AUTH-10 | FR-01, FR-05 | — | Student sign-in through NxtWave SSO | **Blocked:** SSO not integrated (Q-11) | — |

## 2. Authorization (§6 "permissions come only from the account")
| ID | PRD | Type | Steps | Expected | Automation |
|---|---|---|---|---|---|
| AZ-01 | FR-01 | CM | Call 30 CM operations with no session, and as LA, Instructor and student | 401/403; database unchanged | AZ |
| AZ-02 | §6 | CM | Forge role, user or lab in the body, query or headers | Ignored; identity from the session only | AZ, AT |
| AZ-03 | §6 | FX | LA reads another lab's shipment or history | 404 / no lines | AZ, SV-read-scope, AT |
| AZ-04 | FR-09 | CM | CM tries to accept a shipment addressed to a lab | 403: only that lab's LA can | AZ |
| AZ-05 | FR-20 | CM | Look for PUT, PATCH or DELETE on history, photos or problems | No route exports them | AT |

## 3. Lab management (FR-02, FR-03, W1, W8, W9)
| ID | PRD | Type | Steps | Expected | Automation |
|---|---|---|---|---|---|
| LAB-01 | FR-02 | CM | Create a lab | Active lab, listed | EP, SV-labs, E2E-integration |
| LAB-02 | FR-02 | CM | Create a second lab for the same college (any letter case) | 409 "already has a lab" | EP, CS |
| LAB-03 | FR-02 | CM | Edit name and location; stale edit from a second tab | Saved; the stale edit gets 409 and keeps its input | EP, E2E-workflows |
| LAB-04 | FR-02, W1 | CM | Assign an LA and an Instructor; LA already on another lab | Assigned; the duplicate is refused | SV-labs, CS, E2E-workflows |
| LAB-05 | FR-03 | CM | Deactivate an empty lab | Deactivated at once | SV-labs, E2E-workflows |
| LAB-06 | FR-03, W8 | FX | Deactivate a lab holding stock → LA ships it back → CM accepts the last item | Closing → Deactivated | XR, SV-labs |
| LAB-07 | FR-03, §10 | FX | Student-held stock while the lab is Closing | Stays Closing; blocker listed | XR, SV-labs |
| LAB-08 | W9 | CM | Reactivate a Deactivated lab | Active again | SV-labs, E2E-workflows |
| LAB-09 | §6 | CM | Delete a lab (database) | Refused; labs are deactivated only | AO |
| LAB-10 | FR-03, FR-20 | FX | After deactivation, read the lab and its items' history | All history still readable | QA |

## 4. People (FR-04, W10)
| ID | PRD | Type | Steps | Expected | Automation |
|---|---|---|---|---|---|
| PPL-01 | FR-04 | CM | Create an LA or Instructor; duplicate email (any case) | Created with a one-time password; duplicate 409 | EP, CS, SV-people |
| PPL-02 | FR-04 | CM | Try to create a CM or change someone's role | Refused | AT, CS |
| PPL-03 | FR-04, §6 | CM | Deactivate a person holding items | Deactivated, never deleted; sessions ended; holdings warned | SV-people |
| PPL-04 | W10 | CM | Replace an LA on their lab | Everything they hold moves, with one history line each | SV-labs, SV-people, E2E-workflows |
| PPL-05 | W10 | CM | Reassign to a student, a wrong role, themselves, or an unknown id | Refused; nothing changed | AT |
| PPL-06 | W10 | FX | Replace an LA while a shipment is on its way to the lab | New LA can receive it; old LA can't | QA |
| PPL-07 | FR-20 | CM | A deactivated person on old history | Name still shown | AO, AT |

## 5. Stock (FR-06, FR-07)
| ID | PRD | Type | Steps | Expected | Automation |
|---|---|---|---|---|---|
| STK-01 | FR-06 | CM | Add one item | With Central Manager; one creation history line | SV-stock, EP, E2E-workflows |
| STK-02 | FR-06 | CM | Upload a valid CSV; preview first | All rows created at once; preview saves nothing | SV-stock, EP, E2E-integration |
| STK-03 | FR-06 | CM | Upload a file with one bad row, a duplicate serial, Excel, or an oversized file | Whole file refused with row errors / 415 / 413; nothing saved | SV-stock, EP |
| STK-04 | FR-06 | CM | Upload with a destination lab | Created and shipped; one expandable history entry | SV-stock |
| STK-05 | FR-07 | CM | Search and filter by lab and status; page through | Correct rows with the current holder | SV-stock, AT (injection), PERF |
| STK-06 | FR-07 | CM | Correct an item's name or cost; try quantity, status or holder | Saved with a history line; the others are refused | SV-stock, AT |
| STK-07 | §6 | CM | Duplicate serial or tag | Refused | CS, EP |

## 6. Shipments (FR-08, FR-09, W2)
| ID | PRD | Type | Steps | Expected | Automation |
|---|---|---|---|---|---|
| SHP-01 | FR-08 | CM | Ship part of the stock to an Active lab | In transit; CM stays responsible | SV-shipments, EP, E2E-integration |
| SHP-02 | FR-08 | CM | Ship to a Closing or Deactivated lab, or a lab without an LA | Refused | SV-shipments, EP |
| SHP-03 | FR-08 | CM | Ship more than available, zero, negative or fractional | 422; nothing changed | SV-shipments, AT |
| SHP-04 | FR-09 | FX | LA accepts 25 and flags 5 of 30 | 70 / 25 In lab (LA) / 5 Flagged; history matches | SV-shipments, QT, XR |
| SHP-05 | FR-09 | FX | Receipt that doesn't add up, or a flag without a note | Refused; nothing changed | SV-shipments |
| SHP-06 | §6 | CM | Double-click Send (same key) | Applied once, replayed | EP, E2E-workflows, PGC |

## 7. Transfers (FR-10, FR-11)
| ID | PRD | Type | Steps | Expected | Automation |
|---|---|---|---|---|---|
| TRF-01 | FR-10 | FX | LA requests a transfer | Waiting; nothing moves | SV-transfers |
| TRF-02 | FR-11 | CM | CM declines without a note, then with one | Note required; first decision wins | SV-transfers, EP, AT |
| TRF-03 | FR-11 | CM+FX | CM starts → supplying LA ships → receiving LA accepts | Reserved for transfer → In transit → In lab; responsibility moves only on acceptance | SV-transfers, XR |
| TRF-04 | FR-11 | CM | Transfer student-held or student-reserved stock | Refused | SV-transfers, EP |
| TRF-05 | FR-11 | FX | Receive a transfer before it's shipped | Refused | SV-transfers |
| TRF-06 | §6 | CM | Two transfers reserve the same stock at once | One wins; other ITEM_CHANGED | SV-transfers, AT, CON-03 |
| TRF-07 | FR-11, FR-20 | CM+FX | Full transfer; read history | One line per change with the right from/to holder | QA |

## 8. Audit and day-end (FR-16, FR-17, FR-18)
| ID | PRD | Type | Steps | Expected | Automation |
|---|---|---|---|---|---|
| AUD-01 | FR-16 | FX | Audit results for a lab | CM sees submitted audits only, with Missing counts | SV-monitoring, XR, EP |
| AUD-02 | FR-16, §6 | FX | Mark an item over ₹5,000 Present without a photo | Refused | **Blocked:** no audit-submission command exists yet (LA milestone); rule detail open (Q-05). Hand-over and return photo rule: DOM (transitions) |
| AUD-03 | FR-16, FR-22 | FX | Audit marks an item Missing | Problem listed for the CM, linked to the item | QA |
| AUD-04 | FR-16 | FX | Edit a submitted audit | Refused (frozen) | AO |
| DAY-01 | FR-17 | FX | Close the day with an item unticked | Refused | CS |
| DAY-02 | FR-17 | FX | Close the same lab twice in a day | Refused | CS |
| DAY-03 | FR-19 | FX | CM day-end view | Lists labs that have / haven't closed | XR, EP |
| CHK-01 | FR-18 | CM | Edit the checklist | New version from tomorrow; today and closed days keep theirs | SV-monitoring, SD, EP |
| CHK-02 | FR-18 | FX | LA tries to save the checklist | 403 | AZ |

## 9. Problems and history (FR-20, FR-22)
| ID | PRD | Type | Steps | Expected | Automation |
|---|---|---|---|---|---|
| PRB-01 | FR-22 | FX | Flag on receipt | Problem listed with lab, item and reporter | EP, XR, E2E-integration |
| PRB-02 | FR-22 | FX | Audit Missing and bad return | Both listed; filter by source | QA |
| PRB-03 | FR-22 | CM | Open a problem | Goes to the item's history entry | QA, E2E-integration |
| HIS-01 | FR-20 | CM | Update, delete or truncate history, photos or problems, at the application and app-database-role levels | Refused | AO, RR, AT |
| HIS-02 | FR-20 | CM | Item history scoped by role | CM all; LA own lab; student own lines | SV-read-scope |
| HIS-03 | §6 | CM+FX | Create, ship, partial receive and flag, plus a refused action | History lines equal the committed changes; the refused action writes none | QA |
| HIS-04 | Q-22 | CM | Grouped history | One line, expandable to the steps | SV-stock, EP, E2E-integration |

## 10. Concurrency (§6 "first action wins"), real PostgreSQL
| ID | Steps | Expected | Automation |
|---|---|---|---|
| CON-01 | 8 sessions ship the same stock (same version) at once | 1 succeeds, 7 ITEM_CHANGED; 7 / 3 split; 1 shipment; 1 SHIPMENT_SENT line | CON |
| CON-02 | 8 sessions ship 3 units each, retrying with fresh data, from 10 | Exactly 3 succeed; 1 left; never negative; history = 3 shipments | CON |
| CON-03 | 4 transfers reserve the same lab stock at once | 1 succeeds; 2 In lab / 4 Reserved for transfer | CON |
| CON-04 | 8 receipts of one shipment at once (different keys) | Accepted once; 1 ACCEPTED line | CON |
| CON-05 | Two sessions on one row (real row locks) | Second waits, then ITEM_CHANGED | PGC |
| CON-06 | Double-clicked acceptance, same key, two sessions | Applied once, replayed once | PGC |
| CON-07 | Any code path that loses or creates units | Commit refused (QUANTITY_NOT_CONSERVED) | QT, SV-monitoring |

## 11. Persistence, negative and regression
| ID | Steps | Expected | Automation |
|---|---|---|---|
| PER-01 | Browser: make changes, reload, sign out and in | Every change still shown | E2E-persistence |
| NEG-01 | Bad JSON, unknown statuses, bad UUIDs, missing idempotency key | 4xx with a plain message; no 500 | EP, SV-monitoring |
| NEG-02 | Unexpected database failure | Generic 500; nothing leaked; logged | EP, HD |
| REG-01 | Full suite after any fix | All green | `npm run verify`, `npm run test:db` |
| UI-01 | Browser: every CM screen loads without errors; layout at 1440 × 900 | No page errors, no 5xx | E2E-ui-audit |

## 12. Performance (no PRD numeric target)
| ID | Measure | Automation |
|---|---|---|
| PERF-01 | Home, Labs list, inventory search, filtering, pagination, shipment creation, spreadsheet processing, item history: API and full page load, at seed scale (40 labs) and scaled | PERF |
