# Information Architecture — Central Manager

Status: **Proposed — awaiting approval.** Source: PRD §7 (screens and menus, pp. 13–14), FR-19 (p.10), `docs/product/ROLE_PERMISSIONS.md` §3.

## 1. Sidebar (the CM's only menu; "Each role has a short menu showing only its own screens", §7)
Eleven PRD screens, grouped under five short headings. No entries beyond the PRD screens; Item page and Lab page are reached from lists, not the menu.

```
NxtWave Lab Portal            ← product name (no official logo supplied)
─────────────────────
  Home                         (house)
INVENTORY
  Stock                        (boxes)
  Upload stock                 (upload)
  Problems                     (triangle-alert)   no count: problems have no resolved state (Q-31)
MOVEMENT
  Send to lab                  (send)
  Incoming              [ 2]   (inbox)            count = hand-back shipments waiting for the CM
  Transfer requests     [ 3]   (arrow-left-right) count = requests waiting for a decision
LABS
  Labs                         (building-2)
  Audits and day-end           (clipboard-check)
ADMINISTRATION
  People                       (users)
  Checklist settings           (list-checks)
─────────────────────
  [user] Name · Central Manager   → menu: Change password, Sign out
```
- **Grouping:** by the CM's job, not the PRD's order. Inventory = what exists; Movement = what is moving; Labs = places and their routines; Administration = setup that changes rarely.
- **Counts** are neutral badges that refresh on page load (no live updates, §2). They appear only where a number means *work waiting for the CM*.
- **"Audits and day-end"** combines two CM monitoring views (FR-16 audit results, FR-17 closed days) into one entry with two tabs. Both are per-lab, per-date monitoring and have no other entry point in the PRD's CM screen list. The PRD names the screen "Audit (results seen by Central Manager)".
- **Upload stock** stays a separate entry (§7 lists it as its own screen); it is also the "Add stock" action on Stock.

## 2. Routes
| Screen | Route | Reached from |
|---|---|---|
| Home | `/cm` | Sign-in, logo, sidebar |
| Labs | `/cm/labs` | Sidebar, Home "Labs closing" / "Day not closed" |
| Lab detail | `/cm/labs/[labId]` (tabs: Items · Staff · Audits · Day-end · History) | Labs row |
| Create lab | drawer on `/cm/labs?new=1` | Labs primary action |
| People | `/cm/people` | Sidebar |
| Person detail | `/cm/people/[userId]` | People row, Lab detail staff links |
| Stock | `/cm/stock` | Sidebar |
| Item page | `/cm/items/[itemId]` | Stock row, any item link, Problems row, global search |
| Upload stock | `/cm/stock/upload` (tabs: Upload file · Add one item) | Sidebar, Stock "Add stock" |
| Send to lab | `/cm/send` (steps: Items → Lab → Review) | Sidebar, Stock bulk action "Send to lab" |
| Incoming | `/cm/incoming` and `/cm/incoming/[shipmentId]` | Sidebar, Home, Lab detail (closing) |
| Transfer requests | `/cm/transfers` (tabs: Waiting · Decided · Transfers in progress) | Sidebar, Home |
| Start transfer | `/cm/transfers/new?fromLab=…&request=…` | Transfer request "Go ahead", Lab detail Items "Move" |
| Problems | `/cm/problems` | Sidebar, Home "Flagged items" |
| Audits and day-end | `/cm/audits` (tabs: Audits · Day-end) and `/cm/audits/[auditId]` | Sidebar, Lab detail, Home "Day not closed" |
| Checklist settings | `/cm/settings/checklist` | Sidebar |
| Student log | `/cm/students/[studentId]` | Item history, audit lines, Lab detail |

Breadcrumbs mirror these routes, e.g. `Labs / Hyderabad Institute of Technology / Items`.

## 3. Home — pending work (FR-19, p.10)
Four PRD work lines, in this order (most consequential first). Each line is a link to the screen where the work is done:
| Line | Count source | Opens |
|---|---|---|
| Transfer requests to decide | requests in Waiting | `/cm/transfers?tab=waiting` |
| Flagged items | allocations whose status is **Flagged** (well defined; Problems has no resolved state, Q-31) | `/cm/problems?source=FLAGGED_ON_RECEIPT` |
| Labs closing | labs in Closing (+ what each still needs) | `/cm/labs?lifecycle=CLOSING` |
| Labs that have not closed the day | Active labs without today's day-end record (IST, TD-09/Q-09) | `/cm/audits?tab=day-end&day=today` |
Below: **Alerts** (§9 items addressed to the CM since the last visit; presentation pending Q-30) and a **Find an item** search.

## 4. The three-click rule (FR-19 check, p.10)
"The Central Manager can find any item and its holder in no more than three clicks from Home."
| Path | Clicks | Notes |
|---|---|---|
| Home → **Stock** (sidebar) → table shows **Status + Responsible** columns | **1** (+ typing in search) | Primary path; holder visible in the list itself |
| Home → **Labs** → lab row → Items tab shows holder per item | **2** | Browsing by lab |
| Home → header **Find an item** (type) → result → Item page | **1** | Results already show status + responsible |
| Home → Flagged items → problem row → item history | **2** | From work |
Every path ≤ 3 clicks. The prototype demonstrates paths 1–3.

## 5. Out of the CM IA (explicitly not designed)
LA, Instructor and Student screens; any analytics or charts; notification settings; QR or barcode; procurement; ticket handling. Problems has **no** resolve/assign/close flow (Q-02, Q-31).
