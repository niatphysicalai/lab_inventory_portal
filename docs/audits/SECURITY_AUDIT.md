# Security Audit — Central Manager module

Date: 2026-12-02 · Scope: the authorized local development environment only. No external NxtWave systems were tested.
**Release readiness: NOT release-ready.** One High finding remains open (S2, backups not set up or tested), and the production photo store (TD-03) is undecided. Everything else found is fixed and verified.

## 0. Method and independence
- **Independent static review:** the project's `security-engineer` agent (a separate subagent run) read the authentication, authorization, HTTP, services, repositories, storage, import and configuration code. It was briefed with code locations only, not with my conclusions. Its findings are marked **[R]**.
- **Dynamic testing by this session**, which built the code and so is not independent:
  - live requests to the running dev server (headers, cookies), read-only except one sign-in/sign-out;
  - attack tests through the real route files on throwaway in-process databases (`tests/security/*.test.ts`, 26 tests);
  - real-PostgreSQL tests (`tests/db/*`), including database-role tampering on a scratch database and a test database;
  - `npm audit`; a secret scan of every committable file;
  - an Edge check that pages still run under the new Content-Security-Policy.
- **Isolated test identities:** a Central Manager, two Lab Associates, an Instructor and students in throwaway databases. A student session is created the way SSO will create it, because no SSO provider exists yet.
- **Not covered:** penetration of the hosting platform, TLS configuration (no deployment exists), real SSO, load testing, and a manual screen-reader review.

## 1. Findings

| ID | Severity | Finding | Component | Status |
|---|---|---|---|---|
| S1 | **High** | History and evidence are not protected from the app's own database login | Database roles, configuration | **Fixed, verified** |
| S2 | **High** | Backups (PRD §11, TD-04) are not set up or tested | Deployment | **Open: release blocker** |
| S3 | Medium | Sign-in throttling can be bypassed, has a race, and allows lockout of the Central Manager **[R]** | `auth/sign-in.ts`, `http/endpoints.ts` | Fixed, verified |
| S4 | Medium | Request bodies are fully buffered before the size check; uploads are parsed before the permission check **[R]** | `http/handler.ts`, `endpoints.ts` | Fixed, verified |
| S5 | Medium | No security headers on pages (CSP, framing, Referrer-Policy, HSTS) **[R, live]** | `next.config.ts` | Fixed, verified |
| S6 | Low | A malformed session cookie causes a 500 **[R, live]** | `http/handler.ts` | Fixed, verified |
| S7 | Low | Error logs can include query parameters (emails, names, password hashes) **[R, verified in driver source]** | `http/handler.ts`, `services/shared/command.ts` | Fixed, verified |
| S8 | Low | Photos stay in the browser cache for 1 hour after sign-out **[R]** | `http/endpoints.ts` | Fixed, verified |
| S9 | Low (Medium once Lab Associate screens ship) | A photo isn't bound to its uploader and can be re-used as evidence **[R]** | `movement/shared.ts` | Fixed, verified |
| S10 | Low | Dev seed guard depends only on `NODE_ENV`; unlimited current-password guesses; bootstrap race allows two Central Managers; unused server-side sign-in path without IP throttle **[R]** | seed CLI, `sign-in.ts`, schema, `service-source.ts` | Fixed, verified |
| S11 | Low (dev-only) | 4 moderate advisories in development tooling (`drizzle-kit` → old `esbuild`; the advisory concerns esbuild's dev server, which this project doesn't run) | devDependencies | Open, accepted. Production dependencies: 0 advisories |
| S12 | Info | CSP still allows `'unsafe-inline'` scripts (needed for Next.js inline bootstrap without nonces) | `next.config.ts` | Follow-up: nonce-based CSP via `proxy.ts` |
| S13 | Info | CSV formula injection is not applicable (no CSV or Excel export); values starting with `= + - @` are stored as given | `import/stock-csv.ts` | Escape them if an export is ever added |
| S14 | Info | A wrong role is redirected to `/sign-in?reason=role` instead of the 403 page described in AUTHENTICATION.md §4 **[R]** | `data-access/server.ts` | Doc mismatch; access is refused either way |

### S1 — High — History and evidence not protected from the app's database login (fixed)
- **Vulnerability:** CLAUDE.md §6 says history and photos can't be edited or deleted "by anyone, including admins and the DB application role". The append-only triggers block ordinary `UPDATE`/`DELETE`/`TRUNCATE`, but a table's **owner** can disable or drop them.
  - The app logged in with the same account that ran migrations (in development, the `postgres` superuser).
  - The optional hardening script `db/roles/restricted-app-role.sql` failed with a syntax error: psql variables aren't substituted inside a `DO $$` block. So the restricted role could never be created as documented.
- **Reproduction (scratch database, rolled back):** as `postgres`, `ALTER TABLE history_lines DISABLE TRIGGER history_lines_append_only; UPDATE history_lines SET note='tampered-by-owner' …` changed one row. Running the old script gave `ERROR: syntax error at or near ":"`.
- **Impact:** any future SQL injection, a leaked application password or remote code execution could rewrite or erase history and evidence.
- **Correction:**
  - `restricted-app-role.sql` is now plain SQL that can be re-run. It revokes everything, then grants `SELECT, INSERT, UPDATE` on ordinary tables, only `SELECT, INSERT` on append-only tables, and `DELETE` only on sessions, auth attempts and idempotency keys. The role owns nothing.
  - The role itself is created by the operator with a password from a secret manager.
  - `npm run db:migrate` runs as the owner (`MIGRATION_DATABASE_URL`) and re-applies the grants after every migration.
  - The local development app now logs in as `lab_portal_app`.
- **Verification:**
  - Real PostgreSQL (`tests/db/restricted-role.test.ts`): real Central Manager work runs as the role (create, ship, partial receipt with flag, correction, session create, resolve and delete). Every tamper attempt is refused: `UPDATE`/`DELETE`/`TRUNCATE` history, edit photos, delete problems, users or allocations, `DISABLE TRIGGER`, `DROP TRIGGER`, `ALTER OWNER`. A self-`GRANT` is a no-op.
  - Live: the dev server connects only as `lab_portal_app`, sign-in, Home, pages and sign-out work, and `DELETE FROM history_lines` as the role → permission denied.
- **Limits (stated honestly):**
  - The database **owner and superusers can still alter history.** That's inherent to PostgreSQL, so infrastructure administrators must be trusted and audited.
  - Whether Replit's managed PostgreSQL allows a separate login role is **unconfirmed (TD-05)**. If it doesn't, production would fall back to the owner login and S1 would reopen there.

### S2 — High — Backups not set up or tested (open, release blocker)
PRD §11 requires that "data and photos are backed up so a failure does not lose history". Nothing is configured or tested: TD-04 and Q-13 are open, and the production photo store (TD-03) is undecided. This is a deployment task.

**Recommended before release:**
- managed PostgreSQL point-in-time recovery, plus a scheduled logical dump;
- versioned, write-once photo storage;
- a documented restore drill: restore to a scratch instance, then compare history row counts and photo hashes.

### S3 — Medium — Sign-in throttling bypass, race and lockout (fixed)
- **Before:**
  - The per-IP limit read the client-supplied `X-Forwarded-For`, so rotating it defeated the limit.
  - The count → verify → record steps weren't atomic, so parallel requests could all pass the count.
  - Five failures locked a known email (including the single Central Manager) out for 15 minutes, and anyone could repeat that.
- **Correction:**
  - The client IP is taken only from entries appended by a configured number of trusted proxies (`TRUSTED_PROXY_HOPS`, default 0 = none).
  - Attempts for one email are serialized with `pg_advisory_xact_lock`, and failures are committed even though sign-in fails.
  - After 5 failures, each further attempt must wait 1, 2, 4 … up to 60 seconds. Refused attempts aren't counted, so the real person gets in after a short wait.
  - Wrong current passwords on change-password are limited to 5 per 15 minutes.
  - Values are engineering defaults pending **Q-42**.
- **Verified:** `tests/security/hardening.test.ts`:
  - delay table, then 429 "Wait 1 second", then success after 2 s;
  - never more than a minute after 12 failures;
  - X-Forwarded-For ignored with 0 hops and the right hop used with 1;
  - change-password 6th attempt → 429.
  - `attacks.test.ts`: rotating X-Forwarded-For still hits the limit.
  - **The race fix is code-verified only.** PGlite has one connection, so parallel sign-ins can't be shown there.

### S4 — Medium — Unbounded request bodies (fixed)
- **Before:** the size check trusted `Content-Length`; a chunked body with no length was read fully into memory, even on public sign-in. Uploads were parsed before the permission check.
- **Correction:** bodies are read as a stream with a running byte count, and the request is aborted past the limit (413). A new `permission` option on routes is checked **before** any body is read (uploads, hand-back and receipt).
- **Verified:**
  - a 5 MB chunked body to public sign-in → 413;
  - a Lab Associate's 3 MB chunked upload to stock import → 403 before reading;
  - all upload and import tests still pass.

### S5 — Medium — Missing security headers (fixed)
- **Correction:** `next.config.ts` sends the following on every response:
  - `Content-Security-Policy`: `default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, same-origin connections; development adds `'unsafe-eval'` and websockets;
  - `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`;
  - `Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=()`;
  - HSTS when `APP_ORIGIN` is https.
- **Verified:**
  - live response headers;
  - a unit test on the configuration;
  - Edge loading 11 screens with a drawer and search: no policy violations or script errors.
- **Residual: S12.**

### S6 — S10 — Low items (fixed)
| ID | Correction | Verification |
|---|---|---|
| S6 | A cookie that can't be decoded counts as no session | Live and test: `lip_session=%E0` → 401, and sign-in with a malformed old cookie → 200 |
| S7 | `safeErrorDetail` logs only the error type, PostgreSQL code, constraint and our own tag (`QUANTITY_NOT_CONSERVED`…); never the message or parameters | Test with a driver-style error carrying an email and hash: neither appears |
| S8 | Photos are served with `Cache-Control: private, no-store` | Test |
| S9 | Attaching a photo requires `uploadedById = actor` and no existing reference | Test: a Lab Associate can't attach the Central Manager's photo; re-using an attached photo → 422 "already used" |
| S10 | (a) Dev seed and dev Central Manager need `ALLOW_DEV_SEED=1` and refuse an https `APP_ORIGIN` and `NODE_ENV=production`. (b) The change-password limit (S3). (c) Migration `0002`: a partial unique index allows **one active Central Manager**. (d) The unused server-side sign-in path is disabled | (a) The CLI refuses all three cases. (c) Inserting a second active Central Manager fails. Real-PostgreSQL suites pass on a fresh database |

## 2. Areas checked and found sound
- **Passwords:**
  - Argon2id (19 MiB, t=2, p=1);
  - a dummy verify keeps timing the same for unknown accounts;
  - one generic failure message (no enumeration);
  - 128-bit one-time temporary passwords, never replayed or logged, with a forced change.
- **Sessions:**
  - 32-byte random tokens, only their SHA-256 stored;
  - 12-hour sliding idle and 7-day absolute expiry;
  - status re-checked on every request;
  - deactivation deletes sessions;
  - rotation at sign-in, and sign-out deletes the row;
  - cookie `HttpOnly; SameSite=Lax; Path=/`, plus `Secure` on https.
- **CSRF:** exact `Origin` match on every non-GET request, including sign-in. GET routes have no side effects, and there are no server actions.
- **Injection:** no `sql.raw` in application code; every query is parameterized; `LIKE` patterns are escaped. Payload tests return only literal matches.
- **XSS:** no `dangerouslySetInnerHTML`; links are built from server ids; photos are served with the sniffed type, `nosniff` and `CSP default-src 'none'`; SVG and HTML disguised as images are refused.
- **Open redirects:** none (no `returnTo` or `next` parameter).
- **File uploads:**
  - the real type is detected from the bytes;
  - storage keys are generated on the server and checked three ways;
  - local storage is write-once (`wx`);
  - CSV must be strict UTF-8, ≤ 5 MB and ≤ 5,000 rows, with a linear-time parser.
- **Secrets:** no keys, tokens or real credentials in committable files; the actual development passwords appear only in the ignored `.env.local`. Production dependencies have 0 advisories.
- **Error disclosure:** unexpected errors return a generic message with a request id, with no stack trace, SQL or secrets (tested with a forced database failure).

## 3. Related documents
- `AUTHORIZATION_MATRIX.md`: every endpoint × role, with expected and tested results.
- `DATA_INTEGRITY_AUDIT.md`: inventory and history attack results.
- **Tests:**
  - `tests/security/attacks.test.ts` (13) and `hardening.test.ts` (13);
  - `tests/db/restricted-role.test.ts`;
  - plus the earlier API authorization matrix tests (`tests/integration/api/authorization.test.ts`).
