# Edge Cases

Source: §10 Unusual situations (pp. 16–17), plus rules elsewhere in the PRD.
Each case is marked **Defined** (the PRD states the behaviour), **Partly defined**, or **Undefined** (only an open question, no assumed behaviour).

| ID | Situation | PRD behaviour | Definition | PRD | Open Q | CM relevance |
|---|---|---|---|---|---|---|
| E-01 | **Partial shipment** — only part arrives | The receiver accepts what arrived. The rest is flagged and stays with the sender. For quantities: enter the accepted count; the rest are flagged; accepted + flagged = sent. | Defined (record split undefined) | §10 p.16; FR-09 p.7 | Q-04 | CM is the sender for shipments, and the receiver for hand-backs |
| E-02 | **Damaged on receipt** | The receiver flags it with a note; a photo is optional. Stays with the sender. Appears in Problems; the CM decides. | Defined up to Flagged; **resolution undefined** | §10 p.16; FR-09 p.7; FR-22 p.11 | Q-02 | Core |
| E-03 | **Missing on receipt** | As E-02 | Same | FR-09 p.7 | Q-02 | Core |
| E-04 | **Returned missing or damaged** | The LA records it with a note and photo; it appears in Problems; no fine. | Partly — status and holder undefined | §10 p.17; FR-15 p.9 | Q-03 | Problems |
| E-05 | **Missing in an audit** | Appears in Problems for the CM; the CM is alerted. | Partly — status change undefined | §10 p.17; FR-16 p.9; §9 p.16 | Q-03 | Problems, monitoring |
| E-06 | **Duplicate serial or tag number** | Refused. | Defined (uniqueness scope undefined) | §10 p.17; FR-06 p.6; §8 p.15 | Q-24 | Core |
| E-07 | **Invalid spreadsheet rows** | Nothing is saved. Errors are listed row by row. A file with a missing name saves nothing and shows the row. | Defined (format undefined) | §10 p.17; FR-06 pp.6–7 | Q-23, Q-25 | Core |
| E-08 | **Concurrent operations** on the same item | The first action wins; the second person sees the item has changed. Two people can't complete the same step on the same item. | Defined | §10 p.17; §11 p.18 | — | Shared foundation |
| E-09 | **Two students request the same item** | The first approved request reserves it; the other student is told it's no longer available. | Partly — the losing request's status is undefined | §10 p.16 | Q-39 | — (LR) |
| E-10 | **Staff replacement** (LA leaves) | The CM assigns a new person and reassigns items and tasks; the old account is deactivated; history keeps the name. | Partly — scope of "items and tasks" undefined | §10 p.17; FR-04 p.6; W10 pp.12–13 | Q-12, Q-29 | Core |
| E-11 | **Unaccepted shipment or transfer** (destination never accepts) | Items stay In transit; the sender stays responsible; the CM sees it as open. | Defined (no cancel defined) | §10 p.17 | Q-35 | Core |
| E-12 | **Students holding stock during lab closure** | The portal refuses to finish deactivation until those items are returned. | Defined (ordering ambiguity) | §10 p.17; FR-03 p.5; W8.2 p.12 | Q-19 | Core |
| E-13 | **Pending reservations, requests or transfers during closure** | Only "a Deactivated lab has no … open requests". | **Undefined** | FR-03 p.6 | **Q-06** | Core |
| E-14 | **Hand-back items missing or damaged** | The CM flags them; they stay with the LA; the lab stays Closing until resolved. | Partly — resolution undefined | §10 p.17; FR-03 p.5 | Q-02, Q-16 | Core |
| E-15 | **Checklist changes** | A change applies from the next day; closed days keep the list they used; the LA can't change the list. | Defined (day boundary undefined) | FR-18 p.10; FR-17 p.9 | Q-10, Q-33 | Core |
| E-16 | **Inactive (deactivated) staff account** | Can't sign in; never deleted; history keeps the name and stays visible. | Defined | FR-01 p.5; FR-04 p.6; W10 p.12 | Q-29 (still holding items) | Core |
| E-17 | **Student's college has no lab** | Empty stock plus a short message. | Defined | §10 p.17; FR-05 p.6 | Q-11 | — (LR) |
| E-18 | **Student's lab is Deactivated** | Message that the lab isn't active. | Defined | §10 p.17; FR-03 p.6 | — | Lab lifecycle (CM) |
| E-19 | **Student cancels before approval** | The request closes; the item is unchanged. | Defined | §10 p.16; FR-12 p.8 | Q-38 | — (LR) |
| E-20 | **Instructor doesn't respond** | The request stays waiting and is never auto-approved. | Defined | §10 p.17; FR-13 p.8 | — | — (LR) |
| E-21 | **Student keeps an item a long time** | No automatic action; it stays With student and shows in audits. | Defined | §10 p.17; FR-12 p.8 | Q-15 | Monitoring |
| E-22 | **Camera blocked or fails** | Choose an image file instead; if neither works, the photo step can't complete and the screen explains why. | Defined | §10 p.17; §5 p.5 | Q-41 | Shared (photo) |
| E-23 | **Same item entered twice** | Refused by serial or tag number. | Defined | §10 p.17 | Q-24 (items without a serial) | Core |
| E-24 | **Transfer of an item that's with a student** | Refused (Reserved for student, Handed over, With student and Returned can't be moved). | Defined | §4 p.4; FR-11 p.8 | — | Core |
| E-25 | **Duplicate staff email** | Refused. | Defined | FR-04 p.6 | — | Core |
| E-26 | **Second lab for the same college** | Refused ("one lab per college"). | Defined | FR-02 p.5; §8 p.15 | Q-20 | Core |
| E-27 | **Shipping to a Closing or Deactivated lab, or one with no LA** | — | **Undefined** | — | Q-27 | Core |
| E-28 | **Close a day twice, or close a past day** | One record per lab per day; nothing else stated. | Partly | FR-17 p.9 | Q-33 | Monitoring |
| E-29 | **Audit with unmarked lines, or a high-value Present line without a photo** | Can't submit. | Defined | FR-16 p.9 | Q-05 | Monitoring |
| E-30 | **Correcting stock that's out (reserved, with a student, in transit)** | — | **Undefined** | FR-07 p.7 | Q-07 | Core |
| E-31 | **First Central Manager account** | — | **Undefined** | §3 p.2 | **Q-18** | Core |
| E-32 | **Editing a lab's college while students are linked** | — | **Undefined** | FR-02 p.5 | Q-21 | Core |
| E-33 | **Handed over item never accepted by the student** | — | **Undefined** | FR-14 p.8 | Q-36 | — (LR) |
