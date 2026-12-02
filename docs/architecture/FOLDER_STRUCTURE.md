# Folder Structure

Status: **Proposed — awaiting approval.** Created at initialization. The `[init]` marker means the directory or file is created (with placeholders or contracts) during initialization; everything else is created by the owning agent in later phases.

```
/
├── CLAUDE.md                         rules (orchestrator)
├── Lab Inventory Portal — PRD.pdf    source of truth (read-only)
├── package.json, package-lock.json   [init] deps, scripts, engines
├── tsconfig.json                     [init] strict; path alias "@/*" → "src/*"
├── next.config.ts                    [init]
├── eslint.config.mjs                 [init] includes layer-boundary import rules
├── .prettierrc.json, .prettierignore [init]
├── postcss.config.mjs                [init] Tailwind 4
├── drizzle.config.ts                 [init]
├── vitest.config.ts                  [init] projects: unit, db
├── playwright.config.ts              [init]
├── .env.example                      [init] no values for secrets
├── .replit, replit.nix               deployment-engineer
├── .github/workflows/ci.yml          [init] lint, typecheck, test, build
├── db/
│   └── migrations/                   SQL migrations (generated + hand-edited triggers)
├── scripts/                          operator scripts (bootstrap-cm.ts: HOLD Q-18; seed-dev.ts)
├── docs/                             project, product, architecture, design, reviews, qa, deployment docs
├── public/                           static assets
├── src/
│   ├── app/                          ROUTING ONLY: thin pages and route handlers
│   │   ├── layout.tsx, globals.css   [init] root layout, Tailwind import
│   │   ├── page.tsx                  [init] redirects to the role home or /sign-in
│   │   ├── (public)/sign-in/page.tsx
│   │   ├── (cm)/cm/…                 Central Manager pages: home, labs, people, stock, upload, send, incoming,
│   │   │                             transfer-requests, audits, checklist, problems, items/[id], students/[id]
│   │   ├── (lab)/lab/…               Lab Associate pages (M3)
│   │   ├── (instructor)/instructor/… Instructor pages (M4)
│   │   ├── (student)/student/…       Student pages (M5)
│   │   └── api/v1/**/route.ts        API handlers; each file ≤ ~30 lines, delegating to services
│   ├── components/
│   │   ├── ui/                       generic primitives (Button, Dialog, Table, Field, ConfirmDialog, PhotoCapture)
│   │   ├── layout/                   app shell, role menus
│   │   ├── domain/                   StatusBadge, ItemHistoryList, LabLifecycleBadge, …
│   │   └── copy/                     plain-language UI strings
│   ├── client/                       "use client" helpers: apiClient (fetch + envelope + idempotency), hooks
│   ├── contracts/                    [init] SHARED CONTRACTS (isomorphic, no server imports)
│   │   ├── domain/enums.ts           roles, statuses, lifecycles, labels
│   │   ├── domain/entities.ts        entity interfaces
│   │   ├── auth/permissions.ts       permissions + role map
│   │   ├── auth/context.ts           AuthContext type
│   │   └── api/                      Zod request/response schemas per module + common.ts (envelope, errors, list)
│   ├── domain/                       PURE business logic (no I/O)
│   │   ├── inventory/transitions.ts  transition table + applyTransition
│   │   ├── inventory/quantities.ts   split/accept/flag arithmetic
│   │   ├── labs/lifecycle.ts         lab lifecycle + canFinishDeactivation
│   │   ├── borrowing/requests.ts     request lifecycle
│   │   ├── audit/rules.ts            ₹5,000 photo rule, submit completeness
│   │   ├── checklist/versioning.ts   effective-date selection
│   │   └── errors.ts                 DomainError
│   └── server/                       server-only (`import 'server-only'`)
│       ├── config/env.ts             [init] Zod-validated env
│       ├── db/client.ts              [init] pg Pool + drizzle instance
│       ├── db/schema/*.ts            Drizzle table definitions (one file per module)
│       ├── db/migrate.ts             [init] migration runner
│       ├── repositories/<module>/    data access only
│       ├── services/<module>/        application services (use cases, tx boundaries)
│       ├── auth/                     password.ts, session.ts, context.ts, sso/ (interface)
│       ├── authz/                    authorize.ts, scope.ts
│       ├── storage/                  PhotoStorage interface + replit/local/s3 adapters
│       ├── import/                   StockFileParser (xlsx, csv)
│       ├── http/                     handler wrapper, errors.ts, idempotency.ts, csrf.ts
│       └── alerts/                   alert writer (called by services in-tx)
└── tests/
    ├── unit/                         domain tests (mirror src/domain)
    ├── integration/                  services + repositories (PGlite)
    ├── db/                           concurrency/locking tests (real Postgres)
    ├── security/                     authz, session, immutability tests
    ├── e2e/                          Playwright
    └── fixtures/                     seeded users, actors.ts (cross-role service calls), fake SSO (M5)
```

Modules (used under `db/schema`, `repositories`, `services`, `api/v1`, `contracts/api`): `access`, `inventory`, `movement`, `borrowing`, `audit`, `overview`, `media`.

Import rules (ESLint-enforced): see `SYSTEM_ARCHITECTURE.md` §2. In short: `components`/`client` ↛ `server`, `domain`; `domain` ↛ anything except `contracts`; `app/api` ↛ `repositories`; `tests/**` may import anything; nothing imports from `tests/**`.
