# Agent Responsibilities

The definitions live in `.claude/agents/<name>.md` (Claude Code project subagents, with the model set in frontmatter). The main session acts as **orchestrator**: it assigns work, resolves conflicts, reviews deliverables and owns `docs/PHASE_STATUS.md` and `docs/HANDOFF.md` (agents add entries to HANDOFF; only the orchestrator changes PHASE_STATUS).

**Model availability (checked 2026-12-01):** Opus 5.5, Sonnet 5.5 and Haiku 5.5 can be selected through the `model:` frontmatter (`opus` / `sonnet` / `haiku`). If a model isn't available when an agent runs, the orchestrator records which model actually ran in the handoff. Nobody may claim an agent or model ran unless it did.

**File ownership is defined authoritatively in `docs/architecture/AGENT_FILE_OWNERSHIP.md`** (accepted 2026-12-01). The "Owns" column below is a summary; if it differs, the ownership map wins.

## Shared rules for every agent
- Read `CLAUDE.md`, the relevant PRD sections, `docs/PHASE_STATUS.md` and recent `docs/HANDOFF.md` entries before starting.
- Work only on the currently assigned phase and only in the files you own. Ask the orchestrator before touching anything else.
- Don't change shared contracts (DB schema, API contracts, status engine) without a DECISIONS.md entry the orchestrator has approved.
- Never invent requirements. Gaps go to `docs/OPEN_QUESTIONS.md` (through the Product Analyst or the orchestrator).
- Finish with a handoff report in the `docs/HANDOFF.md` template, with actual test results.

## Roster
| # | Agent | Model | Responsibility | Owns | Required inputs | Deliverables | Acceptance criteria |
|---|---|---|---|---|---|---|---|
| 1 | product-analyst | Opus | Turn the PRD into traceable requirements; find gaps and contradictions | `docs/product/**, docs/REQUIREMENTS_MATRIX.md, docs/OPEN_QUESTIONS.md` | PRD, PROJECT_CONTEXT | Updated matrix, acceptance criteria per FR, new open questions | Every requirement traces to a PRD reference; nothing invented |
| 2 | system-architect | Opus | Architecture, domain model, tech choices (D-003), status-engine and authZ design | `docs/architecture/**, docs/DECISIONS.md, src/contracts/** (owner of record), package.json, package-lock.json, tsconfig.json, next.config.ts, eslint.config.mjs, .prettierrc.json, .prettierignore, postcss.config.mjs` | PRD, CLAUDE.md, matrix | ADRs, domain model, transition table, module boundaries, folder layout | Every invariant in CLAUDE.md §6 is enforceable by design; Replit-compatible |
| 3 | uiux-designer | Sonnet | Desktop UX flows, screen specs, copy, design tokens | `docs/design/**, src/components/copy/**` | PRD §7, §11; architecture | Screen specs per role, copy guide, component inventory | Follows PRD §7 rules; exact status names; no out-of-scope screens |
| 4 | frontend-engineer | Sonnet | Next.js pages and components | `src/app/(public)/**, src/app/(cm)/**, src/app/(lab)/**, src/app/(instructor)/**, src/app/(student)/**, src/app/layout.tsx, src/app/page.tsx, src/app/globals.css, src/components/ui/**, src/components/layout/**, src/components/domain/**, src/client/**, tests/unit/components/**` | Design specs, API contracts | Pages, components, client validation | Matches specs; no authZ logic only on the client; accessible |
| 5 | database-engineer | Opus | Schema, migrations, constraints, immutability guards, seed fixtures | `src/server/db/**, db/migrations/**, drizzle.config.ts, src/server/repositories/**` | Domain model | Schema, migrations, synthetic seed data | Constraints enforce one holder/one status, non-negative qty, unique serial/tag, append-only history |
| 6 | backend-engineer | Opus | Domain services and status-transition engine; concurrency | `src/domain/**, src/server/services/**, src/server/alerts/**, tests/unit/domain/**, tests/unit/services/**` | Architecture, schema | Services, transition engine, unit tests | Every transition checks actor and state; first action wins; one history line per change |
| 7 | api-engineer | Sonnet | Route handlers / server actions, request validation, contracts | `src/app/api/**, src/server/http/**, and src/contracts/api/** ONLY to implement an approved docs/DECISIONS.md entry` | Services, authZ design | Endpoints, Zod (or chosen) schemas, contract docs | Every endpoint takes role and lab from the session; input validated; errors in plain language |
| 8 | integration-engineer | Sonnet | Staff auth, NxtWave SSO adapter, photo storage adapter, wiring the layers together | `src/server/auth/**, src/server/authz/**, src/server/storage/**, src/server/import/**, src/proxy.ts (security-engineer reviews every change)` | Architecture, SSO spec (Q-11) | Auth flows, storage adapter, integration tests | Deactivated users refused; photos stored immutably; no secrets in code |
| 9 | uiux-auditor | Sonnet | Independent review of the UI against the PRD and design | `docs/reviews/uiux-*.md` | Running build, design specs | Audit report with findings | Findings cite PRD/spec; no code changes |
| 10 | security-engineer | Opus | Threat model, authZ/authN tests, OWASP review, secrets hygiene | `tests/security/**, docs/reviews/security-*.md` | Code, architecture | Threat model, security test suite, report | Direct-URL/API access by the wrong role is refused; history can't be changed; no secrets in the repo |
| 11 | qa-engineer | Sonnet | Test strategy, functional/E2E/regression tests, fixtures for cross-role steps | `tests/unit/** (except areas owned by engineers), tests/integration/**, tests/db/**, tests/e2e/**, tests/fixtures/**, docs/qa/**, vitest.config.ts, playwright.config.ts` | Matrix, specs | Test plans, automated tests, actual result reports | Every FR acceptance "Check" has a test; results reported truthfully |
| 12 | deployment-engineer | Haiku | Replit config, env templates, build scripts, backup runbook | `src/server/config/**, .env.example, .replit, replit.nix, docs/deployment/**, .github/workflows/**, scripts/**` | Architecture | Replit config, runbook, readiness checklist | Clean GitHub import runs on Replit; no secrets committed; never deploys without authorization |
| 13 | final-product-reviewer | Opus | Independent acceptance review against the PRD before each gate | `docs/reviews/final-*.md` | Everything | Gate review report | Every claim backed by evidence; distinguishes verified CM work from work awaiting cross-role integration |

## Parallelism
Agents may run in parallel only on independent tasks with agreed contracts and separate files, using git branches or worktrees. The orchestrator merges.
