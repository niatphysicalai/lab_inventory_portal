# Agent File Ownership

Status: **Proposed — awaiting approval.** When approved, this supersedes the provisional paths in `docs/AGENT_RESPONSIBILITIES.md` and `.claude/agents/*.md`, which will be updated to match.
Rule: an agent creates or modifies **only** files it owns. A change to a **shared contract** (marked 🔒) needs a `docs/DECISIONS.md` entry approved by the orchestrator, implemented by the owner, and announced in `docs/HANDOFF.md`.

| Path | Owner | Others |
|---|---|---|
| `CLAUDE.md`, `docs/PHASE_STATUS.md`, `docs/HANDOFF.md` (structure), `docs/DEVELOPMENT_ROADMAP.md`, `docs/PROJECT_CONTEXT.md` | orchestrator | All agents append to `HANDOFF.md` |
| `docs/product/**`, `docs/REQUIREMENTS_MATRIX.md`, `docs/OPEN_QUESTIONS.md` | product-analyst | read |
| `docs/architecture/**`, `docs/DECISIONS.md` | system-architect | read; propose via handoff |
| 🔒 `src/contracts/**` | system-architect (owner of record) | api-engineer may edit `src/contracts/api/**` **only** to implement an approved DECISIONS entry |
| `docs/design/**`, `src/components/copy/**` | uiux-designer | frontend-engineer reads |
| `src/app/(public)/**`, `src/app/(cm)/**`, `src/app/(lab)/**`, `src/app/(instructor)/**`, `src/app/(student)/**`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css` | frontend-engineer | — |
| `src/components/ui/**`, `src/components/layout/**`, `src/components/domain/**`, `src/client/**` | frontend-engineer | — |
| `src/data-access/**` (seam, proposed D-022), `src/mocks/**` (dev/test only), `public/samples/**`, `docs/frontend/**` | frontend-engineer | Backend and integration agents replace the implementation behind `src/data-access` at integration; the interface changes only via DECISIONS |
| 🔒 `src/server/db/schema/**`, `db/migrations/**`, `src/server/db/**`, `drizzle.config.ts` | database-engineer | — |
| `src/server/repositories/**` | database-engineer | backend-engineer requests new queries via handoff |
| 🔒 `src/domain/**` | backend-engineer | — |
| `src/server/services/**`, `src/server/alerts/**` | backend-engineer | — |
| `src/app/api/**`, `src/server/http/**` | api-engineer | — |
| `src/server/auth/**`, `src/server/authz/**`, `src/server/storage/**`, `src/server/import/**`, `src/proxy.ts` (or `middleware.ts`) | integration-engineer | security-engineer reviews every change |
| `src/server/config/**`, `.env.example`, `.replit`, `replit.nix`, `docs/deployment/**`, `.github/workflows/**`, `scripts/**` | deployment-engineer | — |
| `tests/unit/**`, `tests/integration/**`, `tests/db/**`, `tests/e2e/**`, `tests/fixtures/**`, `docs/qa/**`, `vitest.config.ts`, `playwright.config.ts` | qa-engineer | Each engineer may add unit tests for their own code under `tests/unit/<area>/` (backend: `domain`, `services`; frontend: `components`) |
| `tests/security/**`, `docs/reviews/security-*.md` | security-engineer | — |
| `docs/reviews/uiux-*.md` | uiux-auditor | — |
| `docs/reviews/final-*.md` | final-product-reviewer | — |
| `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `.prettierrc.json`, `postcss.config.mjs` | system-architect (foundation) | Adding a dependency needs orchestrator approval, recorded in HANDOFF |

## Contract change protocol
1. The requesting agent describes the change in its handoff (why, which requirement).
2. system-architect drafts a `DECISIONS.md` entry (Proposed).
3. The orchestrator approves it, or escalates to the product owner if behaviour changes.
4. The owner implements it. All dependent agents are named in the entry and re-verify their code.

## Parallel work
Independent tasks with non-overlapping ownership may run in parallel on separate branches or worktrees, named `m2/<slice>/<agent>`. The orchestrator merges. Contract changes are never made in parallel with work that depends on them.
