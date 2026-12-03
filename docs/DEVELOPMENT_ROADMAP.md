# Development Roadmap

No dates are set (PRD §14). Each phase starts **only** when the product owner assigns it, and ends with the 10-point report and a stop.

## Milestone 0 — Initialization ✅ (awaiting review)
Project rules, coordination docs, agent definitions, local git repo.

## Milestone 1 — Phase 00: Architecture and foundation
Owner: System Architect (lead), with the Product Analyst, Database Engineer, Security Engineer and Deployment Engineer.
- Resolve or park the open questions that block the architecture (Q-01, Q-02, Q-04, Q-06, Q-07, Q-17).
- Decide D-003 (DB, ORM, backend shape, staff auth library, SSO adapter approach, photo storage, backups) for Replit.
- Domain model: item/allocation, the three lifecycles, history ledger, photo evidence.
- Status-transition engine contract (actor × from-status × action → to-status) and concurrency strategy (first action wins).
- Authorization model (role + lab scope taken from the session) and route protection.
- Repo scaffold: Next.js + TS + Tailwind, lint/format/test tooling, CI, Replit config. Starts only after approval.
- UI/UX foundations: design tokens, desktop layout shell, role menus, plain-language copy guide.

## Milestone 2 — Central Manager module
Delivered in slices that follow PRD §14, CM parts only:
1. **Access and labs**: staff sign-in, session, access guard, Labs (FR-02, FR-03 CM side), People (FR-04), deactivated sign-in refusal (FR-01).
2. **Stock and shipments**: Upload stock with row-level validation (FR-06), Stock view and correction (FR-07), Send to lab (FR-08), Incoming for hand-backs (FR-09 CM), Item page and history (FR-20).
3. **Transfers (CM side)**: Transfer requests list and decline, start transfer (FR-10 read, FR-11).
4. **Audit and day-end (CM side)**: view audits by lab and date (FR-16), closed-day visibility (FR-17), Checklist settings with versioning (FR-18).
5. **Overview**: CM Home pending work, Labs overview, Problems (FR-19, FR-22), CM alerts (§9), student log read (FR-21).
6. **Hardening**: security tests, UI/UX audit, QA regression, deployment readiness on Replit, final review.

Cross-role steps (LA accept, LA ship, Instructor approve, student actions) are covered by shared domain services and **test fixtures only**. Every such item is tracked in REQUIREMENTS_MATRIX as "awaiting cross-role integration".

**Gate:** product owner reviews and approves the CM module.

## Milestone 3 — Lab Associate module (after the gate)
Incoming, To ship, Hand over, Returns, Audit, Day-end checklist, Ask for transfer, LA Home, walk-through.

## Milestone 4 — Instructor module
Requests to approve, Instructor Home, student log read.

## Milestone 5 — Student module (needs NxtWave SSO spec, Q-11)
SSO sign-in and auto-provisioning, My profile (read-only), Stock (In lab only), Request, My items, Student Home.

## Milestone 6 — Full integration and release
End-to-end tests across real roles, PRD §12 completion checklist, deployment to Replit (only with explicit authorization).
