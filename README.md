# NxtWave Robotics Lab Portal

Web portal for managing campus robotics labs, equipment inventory, stock transfers, student borrowing with 4-photo handovers/returns, monthly physical audits, day-end checklists, and confidential student issue reports across **Central Manager**, **Lab Manager**, **Instructor**, and **Student** roles.

## Tech Stack

- **Framework:** Next.js 16 (App Router, React 19, TypeScript)
- **Styling:** Tailwind CSS 4
- **Database:** PostgreSQL 16+ with Drizzle ORM (`db/migrations`)
- **Auth:** Argon2id password hashing, DB-backed opaque sessions, email/SMS OTP password recovery
- **Validation & Testing:** Zod, Vitest + PGlite (unit & API integration), PostgreSQL concurrency tests, Playwright

---

## Quick Start

### 1. Prerequisites

- Node.js `>= 20.9.0`
- PostgreSQL 16+ (local or Docker)

### 2. Install & Configure

```bash
npm ci
cp .env.example .env.local
```

Update `DATABASE_URL`, `MIGRATION_DATABASE_URL`, and `APP_ORIGIN` in `.env.local`.

### 3. Migrate & Create the Central Manager Account

```bash
npm run db:migrate
npm run db:setup-cm
```

`db:setup-cm` creates the single initial **Central Manager** account on an empty database (no mock users, labs, or sample transactions are seeded):

- **NIAT ID:** `0`
- **Password:** `admin`

_(For production deployments with a generated random password, use `npm run bootstrap:cm -- --niat-id 0 --name "Central Manager"` instead.)_

### 4. Start the App

```bash
npm run dev
```

Open `APP_ORIGIN` (default **http://localhost:3000/sign-in**) and sign in as the Central Manager (`0` / `admin`) to create campus labs, add Lab Managers, Instructors, and Students, and upload stock.

### 5. Attach Part Images (Optional)

The repository ships with **216 robotics component images** in `public/component-images/` mapped via `src/contracts/component-images.json`. After uploading/importing stock items, match thumbnails automatically with:

```bash
npm run db:attach:item-images
```

---

## Project Structure

```text
├── db/
│   ├── migrations/          # Ordered PostgreSQL SQL migrations + integrity triggers
│   └── roles/               # Restricted runtime DB role grants (restricted-app-role.sql)
├── public/
│   ├── component-images/    # 216 robotics component thumbnails
│   ├── images/              # Brand logos
│   └── samples/             # Downloadable CSV templates for stock upload
├── src/
│   ├── app/
│   │   ├── (public)/        # /sign-in, /forgot-password
│   │   ├── (cm)/cm/         # Central Manager workspace (labs, people, stock, transfers, problems, audits, day-end, student issues)
│   │   ├── (lm)/lm/         # Lab Manager workspace (handover, returns, incoming, to-ship, requests, audits, day-end, closing)
│   │   ├── (instructor)/    # Instructor workspace (requests, stock, student records)
│   │   ├── (student)/       # Student workspace (home, stock catalog, borrow requests, my items, confidential issues, profile)
│   │   └── api/v1/          # Versioned REST API route handlers (thin wrappers over src/server/http)
│   ├── client/              # Browser helpers (formatters, search params, useCommand hook)
│   ├── components/
│   │   ├── ui/              # Reusable primitives (Button, Modal, Table, Field, Banner, Tabs, Toast, etc.)
│   │   ├── layout/          # Shared shell (Sidebar, Header, Account security modal, SignOutButton)
│   │   ├── domain/          # Domain widgets (StatusBadge, FourSidePhotos, HistoryTimeline, PhoneRequiredModal)
│   │   └── {lm,instructor,student,flow,brand,copy}/
│   ├── contracts/           # Shared Zod schemas, domain enums, API contracts, component-images.json
│   ├── data-access/         # Server queries (`require*` page guards + read models) & browser API clients
│   ├── domain/              # Pure domain logic (inventory state machine, movement receipt rules, stock categories)
│   └── server/
│       ├── auth/            # Password hashing, DB sessions, page-guard, OTP recovery & phone checks
│       ├── config/          # Startup env validation
│       ├── db/              # Drizzle schema, client, migrations runner, and setup/image CLI scripts
│       ├── http/            # Request handler wrapper (CSRF, auth, idempotency, error mapping) & endpoint bindings
│       ├── import/          # CSV and Excel workbook stock importers
│       ├── repositories/    # Database query & write modules (Drizzle)
│       ├── services/        # Transactional business services (borrowing, movement, stock, audit, labs, people, overview, photos)
│       └── storage/         # Photo storage drivers (local disk for dev, Replit App Storage for prod)
└── tests/
    ├── unit/                # Domain, service, frontend, and config unit tests (PGlite)
    ├── integration/         # End-to-end API route & DB integration tests
    ├── security/            # Auth, CSRF, and access-control hardening tests
    ├── db/                  # Real PostgreSQL concurrency & restricted-role tests
    └── e2e/                 # Playwright end-to-end scripts
```

---

## Key Architecture Rules

- **Authentication & Contact:** Users sign in with NIAT ID + password (`0` / `admin` for the initial Central Manager; newly created staff/students start with `nxtwave` and can change their password anytime in **Account security**). A **phone number is mandatory** before raising any equipment request (email is optional).
- **Append-Only Audit Trail:** History lines, evidence photos, problems, day-end records, and student issues are protected by PostgreSQL triggers (`db/migrations/0001_integrity.sql`, `0010_accountability.sql`) and restricted runtime role grants (`db/roles/restricted-app-role.sql`).
- **Role & Campus Scoping:** Every page and `/api/v1` endpoint derives role and lab scope strictly from the database session (`src/server/auth/page-guard.ts` and `src/server/http/handler.ts`).

---

## Commands

| Command                         | Purpose                                                            |
| ------------------------------- | ------------------------------------------------------------------ |
| `npm run dev`                   | Start development server (Next.js Turbopack)                       |
| `npm run build`                 | Build production bundle                                            |
| `npm run start`                 | Start production server (`0.0.0.0`)                                |
| `npm run db:migrate`            | Run PostgreSQL migrations and apply runtime role grants            |
| `npm run db:setup-cm`           | Create initial Central Manager (`0` / `admin`) on an empty DB      |
| `npm run db:attach:item-images` | Match and attach thumbnails from `public/component-images`         |
| `npm run import:inventory`      | Import real inventory from an external Excel workbook              |
| `npm run typecheck`             | Run `next typegen` and `tsc --noEmit`                              |
| `npm run lint`                  | Run ESLint                                                         |
| `npm run format:check`          | Check Prettier formatting                                          |
| `npm test`                      | Run unit, integration, and security test suites (PGlite)           |
| `npm run test:db`               | Run real-PostgreSQL concurrency & role tests (`TEST_DATABASE_URL`) |
| `npm run verify`                | Run format check, lint, typecheck, tests, and production build     |
