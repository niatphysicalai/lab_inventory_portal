# Design System — Central Manager

Status: **Proposed — awaiting product-owner approval.**
Inputs: PRD (§1, §3, §4, §7, §9, §11), `docs/product/*`, `docs/architecture/API_CONTRACTS.md`.
Companions: `DESIGN_TOKENS.md`, `INFORMATION_ARCHITECTURE.md`, `COMPONENT_SPECIFICATIONS.md`, `SCREEN_SPECIFICATIONS.md`, `INTERACTION_PATTERNS.md`, `ACCESSIBILITY.md`, prototype `docs/design/prototype/central-manager.html`.

## 1. Research basis (stated honestly)
- **No reference mockups or brand assets exist** in the workspace (checked 2026-12-01).
- **No external product was opened or inspected** during this phase. The patterns below come from general, widely documented conventions of internal operations tools (persistent grouped left navigation, dense sortable tables with a toolbar, side drawers for previews, confirmation dialogs that summarise the change, append-only activity timelines). Nothing is copied from a specific product's interface, layout, colours or copy.

## 2. Design principles
1. **Work first.** Every screen opens on the thing the CM has to act on or find. No hero areas, welcome banners or decorative charts (PRD §2 excludes analytics).
2. **One status, one holder, always visible.** Anywhere an item appears, its status badge and responsible person are shown together. This is the product's core promise (PRD §1).
3. **Plain words, PRD words.** Status names, screen names and button labels use the PRD's exact vocabulary. No codes, IDs or jargon in primary text (§7, §11).
4. **Show the change before it happens.** Every state-changing action ends in a confirmation that lists what will change: status from → to, responsible person from → to, quantities (§7).
5. **Nothing looks done until it is done.** Pending, failed and partial states are explicit. A failed upload never shows imported rows (FR-06).
6. **Density with calm.** Tables are compact but well aligned. Colour is reserved for status and danger. Neutral surfaces separated by borders, not cards.
7. **History is sacred.** Timelines are read-only. There's no edit, delete or "undo" affordance anywhere near history or photos (FR-20).
8. **Don't design around missing rules.** Where the PRD leaves something undefined (open questions), the design shows the screen without that capability, marked "Pending product decision" in the spec. The UI never invents it.

## 3. Visual language
| Aspect | Rule |
|---|---|
| Surfaces | Canvas `#F7F8FA` behind white content. The sidebar shares the canvas colour, separated by a 1 px border. |
| Containers | Prefer **sections with headings and dividers** over cards. A bordered panel is used only when content forms a unit (a summary, a form, a table). Never nest panels more than one level. |
| Borders over shadows | 1 px `--color-border`. Shadows only on overlays (dialogs, drawers, menus). |
| Corners | 4 px on controls, 6 px on panels and overlays. No pills. |
| Colour | Accent for the primary action, links and focus only. Semantic tones only for status and messages. No gradients. |
| Type | Inter 13 px tables, 14 px body, 20 px page titles. Mono for serial or tag numbers. Tabular figures for every number. |
| Icons | Lucide outline 16 px. Always paired with text in navigation and buttons. |
| Motion | Overlays only, 120–160 ms. None elsewhere. Respects reduced motion. |
| Imagery | Only evidence photos. No illustrations. Empty states use one 20 px icon and text. |

## 4. Status representation
Status is the most important information in the product, so it must never rely on colour alone.
- **StatusBadge** = marker shape + PRD label text + tone colour, e.g. `● In lab` (success), `→ In transit` (warning), `◆ Reserved for transfer` (reserved), `▲ Flagged` (danger).
- **Tone logic** (six tones, not nine colours, to avoid a rainbow):
  - **neutral:** at the central store (With Central Manager)
  - **success:** settled in a lab (In lab)
  - **info:** with a student (With student)
  - **warning (arrows):** waiting for someone to accept (In transit, Handed over, Returned). The arrow direction shows the movement.
  - **reserved (diamond):** set aside (Reserved for student, Reserved for transfer)
  - **danger (triangle):** Flagged
- **Responsible person** always appears next to or under the status as "Responsible: Name (Role)". While the status is In transit, the timeline and drawer add "Sender stays responsible until accepted."
- **Lab lifecycle** uses a separate `LabStatusBadge` (square marker ■) so it can't be confused with item status: Active (success), Closing (warning), Deactivated (neutral).
- **Request and record states** (transfer requests, shipments) use plain text with a neutral badge and are never coloured like inventory statuses.

## 5. Layout
```
┌────────────┬───────────────────────────────────────────────────────────────┐
│ Sidebar    │ Header: breadcrumbs · global item search · user menu           │
│ 232 px     ├───────────────────────────────────────────────────────────────┤
│ grouped    │ PageHeader: title · one-line description · primary action      │
│ nav with   │ Toolbar: search · filters · result count                       │
│ counts     │ Content: table / form / sections (full width; forms ≤ 640 px)  │
│            │ Pagination                                                     │
└────────────┴───────────────────────────────────────────────────────────────┘
                                                   Drawer (480–560 px) overlays from the right
```
- **Desktop-first:** designed at 1440 × 900 and checked at 1280 × 720. From 1024 px the sidebar collapses to icons. No phone layout (PRD §1).
- Tables use the full content width. Forms are a single column, max 640 px, with an optional right-hand summary panel on wide multi-step flows (Send to lab, Upload stock).
- **One primary button per page or step** (§7 requires it for LA screens; the CM follows the same rule for consistency), placed at the top right of the PageHeader, or at the bottom right in forms and dialogs.

## 6. Content and voice
- Sentence case everywhere ("Send to lab", not "Send To Lab").
- Buttons are verb-first and name the outcome: "Send 12 items", "Accept 8 · Flag 2", "Deactivate lab".
- Errors follow §7: **what is wrong** + **what to do next**, e.g. "Row 14: unit cost is missing. Add a cost in rupees and upload the file again."
- Money: `₹12,500` (Indian grouping `₹1,25,000` above a lakh), right-aligned, tabular.
- Dates: `1 Dec 2026` in tables; `1 Dec 2026, 14:05` in history; all times in IST, labelled "IST" once per screen.
- People: "Name (Role)". Counts include units: "3 items", "40 labs".
- Never show internal IDs or code values (`IN_LAB`) to users.

## 7. Prototype
`docs/design/prototype/central-manager.html` is a **self-contained, clickable HTML prototype** with **sample data only**. It isn't connected to any API, isn't part of the Next.js app (`src/` doesn't reference it) and has no business logic beyond toggling UI states for review. Open it directly in a desktop browser.
