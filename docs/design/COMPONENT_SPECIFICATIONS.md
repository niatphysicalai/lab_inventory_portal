# Component Specifications

Status: **Proposed — awaiting approval.** Tokens are from `DESIGN_TOKENS.md`. Accessibility details are expanded in `ACCESSIBILITY.md`.
Implementation target (frontend-engineer): `src/components/ui/**` (generic) and `src/components/domain/**` (status-aware). Each spec gives **anatomy · variants · spacing · typography · behaviour · accessibility**.

---

## 1. Sidebar
- **Anatomy:** product name row (52 px, aligned with the header) · nav groups (12 px uppercase-free group label `--text-xs` 500, tertiary colour) · nav items (icon 16 + label + optional count) · user row at the bottom.
- **Variants:** expanded 232 px · collapsed 56 px (icons with tooltips; automatic below 1180 px wide, manual toggle remembered per browser).
- **Spacing:** item height 32 px, padding 0 8 px, icon–label gap 10 px, 2 px between items, 16 px between groups, 8 px side inset.
- **Typography:** items `--text-sm` 500 secondary; active item primary text on `--color-surface-selected` with a 2 px accent bar on the left edge.
- **Behaviour:** the current route marks one item active (including child routes, e.g. `/cm/items/…` → Stock). Counts are neutral badges, max "99+". No nested expanding menus.
- **Accessibility:** `<nav aria-label="Main">`; the active link has `aria-current="page"`; group headings are `<h2 class="sr-only-visual">`-style labels associated by `aria-labelledby`; counts are read as "Incoming, 2 waiting". Collapsed mode keeps accessible names.

## 2. Header
- **Anatomy:** breadcrumbs (left) · global **Find an item** search (centre-left, 360 px) · user menu (right).
- **Spacing:** height 52 px, padding 0 24 px, bottom border.
- **Behaviour:** the search opens a results popover after 2 characters (debounced 250 ms, on Enter or after the pause), searching item name and serial/tag. Each result shows name, serial (mono), StatusBadge, responsible person and lab. Enter opens the highlighted item. "See all results in Stock" is the last row. Keyboard shortcut `/` focuses the search.
- **Accessibility:** search is `role="combobox"` with a listbox popover, arrow-key navigation, `aria-activedescendant`, and an Esc to close.

## 3. Breadcrumbs
- **Anatomy:** links separated by `/` (tertiary); the last crumb is plain text.
- **Typography:** `--text-sm`; links secondary, hover underline.
- **Behaviour:** long names truncate in the middle with a tooltip; maximum 4 levels.
- **Accessibility:** `<nav aria-label="Breadcrumb"><ol>`; the last item has `aria-current="page"`.

## 4. PageHeader
- **Anatomy:** title (`--text-xl` 600) · optional status badge after the title (e.g. lab lifecycle) · one-line description (`--text-sm` secondary) · actions (right: at most one primary + up to two secondary + an overflow menu) · optional tabs row below.
- **Spacing:** 20 px top, 16 px bottom (or tabs flush), 8 px between actions.
- **Accessibility:** the title is the page's single `<h1>`; `document.title` = "Title · Lab Portal".

## 5. Button
| Variant | Use | Style |
|---|---|---|
| `primary` | The one main action | Accent fill, white text |
| `secondary` | Other actions | White fill, `--color-border-strong` border, primary text |
| `ghost` | Toolbar and inline actions | No border; subtle background on hover |
| `danger` | Destructive or irreversible actions (Deactivate lab, Deactivate person) | `danger-solid` fill. Used **only inside the confirmation dialog**; the trigger button elsewhere is `secondary` with danger text. |
| `link` | Inline navigation | Accent text, underline on hover |
- **Sizes:** `md` 34 px (padding 0 14 px), `sm` 28 px (0 10 px). Icon 16 px, gap 6 px. Radius 4 px. Label `--text-md` 500.
- **States:** hover (darker fill or subtle background) · focus-visible (2 px accent ring, 2 px offset) · disabled (disabled colours, `aria-disabled`, with a tooltip explaining why) · **pending** (spinner replaces the icon, label changes to the present participle, e.g. "Sending…", width locked, `aria-busy="true"`, clicks ignored).
- **Accessibility:** `<button>` for actions, `<a>` for navigation. Icon-only buttons need an `aria-label` and a tooltip. Hit target ≥ 28 × 28 px (WCAG 2.5.8).

## 6. Form controls (TextField, NumberField, MoneyField, Select, Combobox, Textarea, Checkbox, RadioGroup, DateField)
- **Anatomy:** label (`--text-sm` 500 primary) · optional "Optional" suffix (tertiary) · control · help text (`--text-sm` tertiary) · error text (danger text with a ▲ icon), which replaces the help text.
- **Control:** height 34 px, padding 0 10 px, 1 px `--color-border-strong`, radius 4, `--text-md`. Focus: accent border + 2 px ring. Error: danger border.
- **Specifics:**
  - **MoneyField:** "₹" prefix, digits only, formatted on blur with Indian grouping, stored as paise.
  - **NumberField** (quantities): integer, tabular figures, min/max shown in the help text ("1–12 available").
  - **Combobox** (labs, people): type-to-filter list. Each option shows secondary info (lab: college, lifecycle; person: role, current lab).
  - **DateField:** native date input with an IST note.
- **Validation:** on blur and on submit. Never on every keystroke, except for clearing an existing error. On submit the page scrolls to and focuses the first error; with more than 2 errors, an ErrorSummary appears at the top of the form.
- **Required vs optional:** required is the default; only optional fields are marked "Optional".
- **Accessibility:** the `<label for>` is always visible (no placeholder-only labels); `aria-describedby` links the help and error text; `aria-invalid` on error; the ErrorSummary uses `role="alert"` with links to the fields.

## 7. Table (DataTable)
- **Anatomy:** optional toolbar above (§8) · header row (sticky, `--color-surface-subtle`, `--text-xs` 500 secondary, sortable columns with an arrow) · body rows · optional selection column (checkbox) · optional row-actions column (right, ghost icon button → menu) · footer with Pagination.
- **Density:** default row 44 px; compact 36 px (Stock and audit lines offer a toggle, remembered per browser). Cell padding 0 12 px. Body `--text-sm`.
- **Alignment:** text left; numbers, quantities and money right with tabular figures; dates left; badges left; actions right.
- **Behaviour:**
  - The whole row is clickable when it has one obvious destination (open item or lab). Hover shows the subtle background, and the primary cell is a real link, so middle-click and open-in-new-tab work.
  - Inner interactive elements stop row navigation.
  - Selection: the header checkbox selects the current page; a selection bar appears above the table ("3 selected · Send to lab · Clear").
  - Long text truncates with an ellipsis and a tooltip with the full text.
  - Empty, loading and error states replace the body (§19–21).
- **Accessibility:** a real `<table>` with `<th scope="col">` and `aria-sort` on sorted columns; selection checkboxes are labelled "Select {item name}"; the row link is the first focusable element per row.

## 8. Filters and toolbar
- **Anatomy:** search input (left, 280 px) · filter buttons (Select-style dropdowns showing the current value, e.g. "Lab: All", "Status: In lab +1") · "Clear filters" link when any filter is active · result count (right, "1,284 items").
- **Behaviour:** filters apply immediately and are written to the URL query string, so they're shareable and survive back navigation. Multi-select status filter with checkboxes and the StatusBadge preview. No saved views (not in the PRD).
- **Accessibility:** each filter is a labelled button with `aria-haspopup="listbox"`; the current value is part of the accessible name.

## 9. Search (inline list search)
- **Anatomy:** magnifier icon, input, clear (×) button. Searches across the fields documented per screen (Stock: name, serial/tag; Labs: name, college; People: name, email).
- **Behaviour:** debounced 300 ms; URL `q=` parameter; minimum 1 character; matches are highlighted in results (bold, not colour).
- **Accessibility:** `type="search"`, `aria-label="Search stock"`; the result count is announced politely ("24 items found").

## 10. Pagination
- **Anatomy:** "Showing 26–50 of 1,284" (left) · page size select 25/50/100 (right) · Previous / page numbers (max 7 with ellipsis) / Next.
- **Behaviour:** page-based per API_CONTRACTS §5; URL `page=` and `pageSize=`; scrolls to the table top on change.
- **Accessibility:** `<nav aria-label="Pagination">`; the current page has `aria-current="page"`.

## 11. StatusBadge (inventory status) · LabStatusBadge · Badge
- **Anatomy:** marker (6 px glyph: ● → ← ◆ ▲, per DESIGN_TOKENS §1) · label (PRD text) · optional quantity prefix ("12 ×").
- **Style:** height 20 px, padding 0 6 px, radius 4, `--text-xs` 500, tone text/bg/border.
- **LabStatusBadge:** same but with a ■ marker; values Active, Closing, Deactivated.
- **Neutral Badge:** counts, record states ("Waiting", "Declined"), roles.
- **Accessibility:** the marker is `aria-hidden`; the label text carries meaning; never colour alone.

## 12. Tabs
- **Anatomy:** horizontal tab list under the PageHeader. The active tab has primary text and a 2 px accent underline; inactive tabs are secondary. Optional count after the label.
- **Behaviour:** the tabs are **route-based** (each tab has a URL). They don't hide unsaved form data; forms live on one tab.
- **Accessibility:** route tabs are a `<nav>` of links with `aria-current`. In-page tabs use `role="tablist"` with arrow-key navigation.

## 13. Dialog (ConfirmDialog, FormDialog)
- **Anatomy:** title (`--text-lg` 600) · body · **ChangeSummary** (§14) · optional required note field · footer (Cancel = secondary, left of the primary; confirm = primary or danger, labelled with the outcome).
- **Sizes:** sm 420 px, md 560 px; max height 80vh with a scrolling body; radius 6; overlay shadow; scrim `rgba(22,25,29,.4)`.
- **Behaviour:**
  - Opens with focus on the first field or on Cancel for destructive dialogs. Esc and Cancel close it (blocked while pending).
  - Confirm shows the pending state.
  - On failure the dialog **stays open** with an inline error banner. On success it closes and a toast or inline success shows.
  - One Idempotency-Key is generated when the dialog opens.
- **Accessibility:** `role="dialog"` or `alertdialog` for destructive confirmations, `aria-modal`, `aria-labelledby`/`describedby`, focus trap, and focus returns to the trigger.

## 14. ChangeSummary (inside confirmations)
- **Anatomy:** a two-column definition list. Rows: "Items" (count and names, first 5 then "+7 more"), "Status" (StatusBadge → StatusBadge), "Responsible" (Name → Name, or "stays with Name"), "From" / "To" (lab names), and any note or photo thumbnail.
- **Purpose:** implements PRD §7 "the screen shows what will change and asks for one confirmation".
- **Accessibility:** a `<dl>`; arrows have the text alternative "changes to".

## 15. Drawer
- **Anatomy:** header (title + close ×) · scrollable body · optional sticky footer with actions.
- **Variants:** `preview` 480 px (item quick view from tables), `form` 560 px (create or edit lab, add person).
- **Behaviour:** slides from the right (160 ms, or none with reduced motion); the page behind stays visible but inert. Esc closes, with an "unsaved changes" confirm if the form is dirty. Preview drawers have "Open full page".
- **Accessibility:** same as Dialog (modal, focus trap, return focus).

## 16. HistoryTimeline
- **Anatomy:** a vertical list, newest first, grouped by day (sticky day label). Each entry has:
  - a time (mono, IST)
  - an event sentence in plain words ("**Ravi Kumar (Lab Associate)** accepted 8 items")
  - a status change (StatusBadge → StatusBadge)
  - a responsibility change ("Responsible: Anita Rao → Ravi Kumar")
  - from and to labs
  - the note (quoted, secondary)
  - a photo thumbnail (64 × 64, opens the PhotoViewer).
- **Behaviour:** read-only. No edit, delete or hide controls. Paginated "Show older entries". Hand-over and return photos from the same borrowing are shown side by side in the return entry (FR-15).
- **Accessibility:** an `<ol>` with `<li>`; the time is in a `<time datetime>`; photo buttons are labelled "View hand-over photo, 3 Dec 2026 10:12".

## 17. PhotoPreview / PhotoViewer
- **Preview:** a 64 or 96 px square thumbnail, 1 px border, radius 4, with a step label below ("Hand-over", "Return", "Audit", "Flag").
- **Viewer:** a dialog showing the image at fit-to-screen, with metadata (step, who, when, item), a zoom toggle (fit or 100 %), and previous/next within the same entry group. **No download-and-delete, edit or replace.** The image is served through the authorised photo route.
- **Accessibility:** alt text = "{Step} photo of {item}, taken by {name} on {date}"; keyboard arrows for previous/next.

## 18. FileUpload (stock spreadsheet) and PhotoInput (receipt flag photo)
- **FileUpload anatomy:** a dashed-border drop zone (120 px tall) with icon, "Drop a spreadsheet here or **choose a file**", and accepted types and size ("Excel .xlsx or .csv, up to 5 MB" — formats pending Q-23). After selection it becomes a file row (name, size, Remove).
- **FileUpload states:** idle · drag-over (accent border, subtle accent background) · selected · checking (progress text "Checking 1,240 rows…") · invalid (error table) · valid (preview).
- **PhotoInput:** "Take photo" (opens the camera capture dialog using `getUserMedia`) **or** "Choose image". Shows the thumbnail with Replace and Remove before submit. Explains when the camera is blocked: "Camera is not available. Choose an image file instead." (§10). Optional for receipt flags (FR-09).
- **Accessibility:** the drop zone is a labelled button that opens the file picker (drag-and-drop is never the only way); progress uses `aria-live`; the camera dialog has a "Capture" button and Esc.

## 19. Loading states
- **Page or table:** skeleton rows (6 rows at the current density, subtle shimmer-free grey bars; no animation when motion is reduced). The header and toolbar render immediately.
- **Inline:** button pending (§5); a small spinner next to the section title for refreshes.
- **Rule:** never a full-screen spinner. Show the previous data plus a busy indicator when re-filtering.
- **Accessibility:** a container with `aria-busy="true"`; a polite "Loading stock…" announcement after 1 s.

## 20. Empty states
- **Anatomy:** 20 px icon (tertiary) · one-line title · one sentence of explanation · optional single action.
- **Variants:**
  - **No data yet:** "No labs yet. Create the first campus lab to start." + Create lab
  - **No results:** "No items match 'servo'. Clear filters or try another name." + Clear filters
  - **Nothing to do:** "No transfer requests are waiting."
- **Rule:** no illustrations. Spacing 40 px vertical.

## 21. Error states
- **Inline field errors:** §6.
- **Banner** (in-page, above content): tone border-left 3 px + icon + title + message + action. Variants: danger, warning, info, success.
- **Conflict banner** (409 `ITEM_CHANGED`): "This item has changed since you opened this page. Someone else acted on it first. **Reload** to see its current status." The form is kept but disabled until reload.
- **Page error** (load failed): the table area shows "Couldn't load stock. Check your connection and try again." + Try again. Includes the `requestId` in small tertiary text for support.
- **403/404:** "This page isn't available to your account" or "We couldn't find this item", with a link to Home. No technical codes.
- **Accessibility:** banners use `role="alert"` for errors and `role="status"` for success; colour is never the only signal (there's always an icon and title).

## 22. Confirmation and success states
- **Toast** (bottom-right, 5 s, pausable on hover or focus; used only for simple successes that keep you on the same page): "Lab created." with an optional "View" link. At most 1 visible at a time.
- **Success panel** (after multi-step flows: upload, send, receive): replaces the flow with a summary ("12 items sent to Pune Lab. They are In transit and you stay responsible until the Lab Associate accepts them.") + next actions ("View shipment", "Send more").
- **Accessibility:** toasts use `role="status"`; success panels move focus to their heading.

## 23. Domain composites (built from the above)
| Component | Used on | Notes |
|---|---|---|
| `ResponsibleCell` | All item tables | Name + role (secondary); "(sender)" suffix when In transit or Flagged |
| `ItemSummaryPanel` | Item page, drawer | Name, serial (mono), unit cost, total quantity, allocations table |
| `DeactivationBlockers` | Lab detail (Closing) | Checklist of conditions with counts and links (SCREEN_SPECIFICATIONS §Labs) |
| `QuantityAllocator` | Send to lab, Incoming | Per-line quantity input + "Accept all"; validates against available or sent |
| `ReceiptLineEditor` | Incoming | Accepted / Flagged split, reason, note, optional photo |
| `PendingWorkList` | Home | Count + label + one-line context + chevron; whole row is a link |
| `RowErrorTable` | Upload stock | Row number, column, problem, fix |
