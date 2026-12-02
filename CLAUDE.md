# CLAUDE.md — NxtWave Robotics Lab Inventory Portal

Permanent engineering rules for every Claude Code session and every subagent on this project.
If this file and a conversation disagree, this file wins unless the product owner explicitly overrides it (record any override in `docs/DECISIONS.md`).

## 1. What this is
A production web portal for ~40 NxtWave campus robotics labs. It shows where every lab item is, its status and who is responsible for it.
This is an organisation-facing enterprise application, not a demo.

## 2. Source of truth
- **Approved PRD:** `Lab Inventory Portal — PRD.pdf` (repo root, dated 1 Dec 2026). The PDF is authoritative.
- A text copy for sessions without PDF tools: `docs/reference/PRD_extracted.txt`. Its table layouts are garbled; see the reconstructions in `docs/PROJECT_CONTEXT.md`.
- **Never invent requirements.** If the PRD doesn't cover something, or contradicts itself or these rules, add it to `docs/OPEN_QUESTIONS.md` and ask the product owner. Don't decide it in code.
- Prototypes and visual references never override the PRD.

## 3. Before starting any task (mandatory)
1. Read this file.
2. Read the relevant PRD sections.
3. Run `git status` and inspect the repository.
4. Read `docs/PHASE_STATUS.md`, `docs/HANDOFF.md` and the previous phase's documentation.
5. Understand the existing implementation and its dependencies.
6. Confirm the task belongs to the **currently assigned phase**. If it doesn't, stop and ask.

## 4. Mandatory technology
| Area | Decision |
|---|---|
| AI dev environment | Claude Code only. No other AI coding platforms or agents. |
| Editor | VS Code |
| Frontend | Next.js (TypeScript preferred) |
| Styling | Tailwind CSS |
| VCS / remote | Git / GitHub (canonical remote) |
| Hosting | Replit, by importing the GitHub repo |
| Platform | Desktop web browser only. No mobile app and no phone layouts. |

Architecture decisions (accepted 2026-12-01, D-006 – D-021): modular monolith in Next.js 16 App Router; PostgreSQL + Drizzle ORM; custom Argon2id + DB-session staff auth; Zod contracts; Vitest, PGlite and Playwright. The production photo-storage driver is **not yet chosen** (TD-03; must be decided before the first deployment). **Local disk is never used for production photos.** Keep the codebase importable and runnable on Replit at all times.

## 5. Role order
Roles: **Central Manager** (the PRD also says Central Lab Manager), **Lab Associate**, **Instructor**, **Student**. Use these exact names. Don't use substitutes such as "Lab Operator".
- The Central Manager module comes first and nothing else is built until it's done: UI/UX, frontend, DB, backend logic, API, authN, authZ, integration, functional tests, security tests and deployment readiness.
- Don't build the full Lab Associate, Instructor or Student modules until the product owner has reviewed and approved the CM module.
- Shared architecture (schema, status engine, access layer, auth) must support all four roles from day one.
- When a CM workflow needs another role to act, implement the **shared domain contract** and verify it with automated test fixtures or isolated development setups.
- **Never** ship fake role-switching, simulated approvals or production bypasses.
- Keep two lists apart: what is *verified CM implementation* and what is *awaiting real cross-role integration*.

## 6. Business invariants (must never be broken)
- Every inventory item or tracked quantity allocation has **exactly one current status and one responsible person**.
- The **sender stays responsible until the receiver accepts**.
- Items move only through the approved status transitions (`docs/PROJECT_CONTEXT.md` §4). No step can be skipped, and only the named actor can make each change.
- Every status change writes **exactly one permanent history line**.
- **History and photos can never be edited or deleted**, by anyone, including admins and the DB application role.
- Staff, students and labs are **deactivated, never deleted**.
- Role and lab permissions come **only from the authenticated account**, never from request input. They're enforced server-side on every request. Hiding a menu is not access control.
- Students sign in through **NxtWave SSO**. Staff sign in with **email + password**. Deactivated accounts can't sign in.
- Students can access **only their own college's lab**. Student profile data is **read-only**.
- An item whose cost is **more than ₹5,000** needs a photo to be marked **Present** in an audit (both the In lab and With student groups).
- **Hand-over and return need a photo.**
- Quantities must never go negative, be duplicated or become inconsistent. On concurrent actions the **first action wins** and the second actor is told the item has changed.
- A lab **can't finish deactivation** while any stock or borrowing obligation is unresolved.
- Serial or tag numbers are unique.

### Approved inventory statuses (exact spelling and capitalisation)
`With Central Manager` · `In transit` · `In lab` · `Reserved for student` · `Handed over` · `With student` · `Returned` · `Reserved for transfer` · `Flagged`

Don't add, rename or merge statuses. **The lab lifecycle** (Active / Closing / Deactivated), the **request lifecycles** and the **inventory lifecycle** are modelled separately.

## 7. Out of scope (never build)
Procurement, vendors, purchasing or prices beyond unit cost · issue ticketing · fines or penalties · charts, analytics or reports beyond the home screens · live screen updates (pages refresh on load) · email, SMS or WhatsApp notifications · QR or barcode scanning · mobile apps or phone layouts · extra approval layers (the Instructor is the only approver) · student profile editing · student-initiated transfer requests · any status, role, screen or rule the PRD doesn't describe.

## 8. Collaboration protocol
- Agents and their file ownership are defined in `docs/AGENT_RESPONSIBILITIES.md` and `.claude/agents/`. Stay inside the files you own. Don't overwrite another agent's work unnecessarily.
- Shared API contracts, DB schema and architecture decisions change **only** through an entry in `docs/DECISIONS.md` that the orchestrator approves.
- Run tasks in parallel only when they're independent, have agreed contracts and own different files. Use git branches or worktrees for concurrent work.
- Every agent ends with a handoff report (template in `docs/HANDOFF.md`).
- Never claim a model or agent was invoked unless it actually ran.

## 9. Phase execution
- Execute **only** the phase the product owner has assigned. **Stop at the end of the phase.** Never start the next phase on your own.
- End-of-phase report: (1) summary, (2) files created, (3) files modified, (4) architectural decisions, (5) tests run, (6) actual test results, (7) unresolved issues, (8) dependencies for the next phase, (9) manual verification steps, (10) completion status.
- Keep `docs/PHASE_STATUS.md` and `docs/HANDOFF.md` up to date. Don't rely on conversation history for continuity.
- Report test results as they actually came out, failures included.

## 10. Git, secrets, deployment
- Never commit credentials, private keys, DB passwords, auth secrets, `.env` files or real student records. Seed and fixture data must be synthetic.
- **Don't push, merge into `main` or deploy without explicit product-owner authorization.** Work on feature branches.
- Commit only when asked.

## 11. Architecture and commands
- Architecture is in `docs/architecture/` (accepted 2026-12-01). Shared contracts are in `src/contracts/` (🔒). File ownership is in `docs/architecture/AGENT_FILE_OWNERSHIP.md`.
- Layer boundaries are enforced by ESLint (`eslint.config.mjs`). Use the `@/` import alias; `../` imports across folders are rejected.
- Run `npm run verify` (format check, lint, typecheck, unit tests, build) before every handoff and report the real output.
- Never encode a product rule marked HOLD or pending in `docs/product/OPEN_QUESTIONS.md`.

## 12. UI rules (PRD §7, §11)
Plain everyday language using the exact status names, with no codes or jargon. On Lab Associate screens: one main job and one main button per screen, today's tasks first on Home, one confirmation that shows what will change before any hand-over, acceptance or submit, and errors that say what's wrong and what to do next. Every photo step accepts the computer's camera **or** a chosen image file, and explains on screen if neither works.
