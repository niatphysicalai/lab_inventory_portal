# Authentication and Authorization

Status: **Accepted 2026-12-01** (D-014, D-015, D-016).
PRD: FR-01 p.5, FR-04/05 p.6, §3 p.3, §11 p.18, §13 p.19.

## 1. Principles
1. Staff **and students** sign in with **email + password** (D-031, product-owner override 2026-12-07; students start with the initial password `nxtwave` and must change it). NxtWave SSO (§5) is parked.
2. **Role and lab come from the account**, loaded server-side on every request. They're never read from bodies, query strings, headers or client storage.
3. A **deactivated account loses access immediately**: its sessions are deleted in the deactivation transaction, and every request re-checks `users.status`.
4. Authorization is enforced in **application services**, so pages and APIs share the same checks. Hiding UI is cosmetic only.

## 2. Staff password authentication
- **Hashing:** Argon2id via `@node-rs/argon2` (memory 19 MiB, iterations 2, parallelism 1, the OWASP minimum). Parameters are stored in the hash string, so they can be raised later with rehash-on-login.
- **Sign-in** (`POST /api/v1/auth/sign-in`):
  1. Normalise the email (trim, lowercase). Look up an active staff user.
  2. Verify the password. If the user doesn't exist, run a dummy hash so response timing doesn't reveal it.
  3. If the account is missing, the password is wrong or the account is deactivated, return the same generic message: "Email or password is incorrect, or the account is not active." (Wording to be confirmed in UI copy.)
  4. Rotate: create a new session and set the cookie.
- **Throttling:** 5 failed attempts per email per 15 min, and 20 per IP per 15 min → 429. Stored in Postgres (`auth_attempts` table) because Replit autoscale instances share no memory. Final policy Q-42.
- **Password rules:** minimum 12 characters, no composition rules, rejected if equal to the email (NIST SP 800-63B style). Final policy Q-42.
- **First password and reset:** pending **Q-17**. The proposal is that the CM sees a one-time temporary password exactly once on create or reset, and the user must change it at first sign-in (`must_change_password`). No email is ever sent (out of scope). Until Q-17 is approved, the reset endpoint is on HOLD.
- **First Central Manager account:** pending **Q-18 / TD-07**. The proposal is an operator-only CLI `npm run bootstrap:cm -- --email … --name …`. It refuses to run if any active CM exists, prints a temporary password once, and isn't reachable over HTTP. Nothing is built until it's approved.

## 3. Sessions
| Aspect | Design |
|---|---|
| Token | 32 random bytes (`crypto.getRandomValues`), base64url, sent only in the cookie |
| Storage | `sessions.id = SHA-256(token)`; columns `user_id, created_at, expires_at, last_seen_at, user_agent_hash`. A leaked DB doesn't expose usable tokens. |
| Cookie | `lip_session`; `HttpOnly; Secure; SameSite=Lax; Path=/`; no `Domain` |
| Lifetime | Idle timeout 12 h (sliding, refreshed at most every 15 min); absolute max 7 days. Final values Q-42. |
| Invalidation | Sign-out deletes the row. Deactivating the user deletes all their rows. Changing the password deletes all other sessions. |
| Validation per request | Look up the session by hash → join the user → reject if expired or user not ACTIVE → build `AuthContext` (role + lab scope from `labs`). One indexed query, cached per request with React `cache()`. |
| CSRF | SameSite=Lax, plus a strict `Origin`/`Host` check on all non-GET `/api` requests (`APP_ORIGIN` env). GET endpoints are side-effect free. |

## 4. Authorization
- `AuthContext` (see `API_CONTRACTS.md` §2) is built only by `src/server/auth/context.ts#getAuthContext()`.
- `src/server/authz/authorize.ts`: `authorize(ctx, permission, target?)`, where `target` may be `{ labId }`, `{ studentId }` or `{ ownerId }`.
  - Missing permission → `FORBIDDEN` (403).
  - Out-of-scope target → `NOT_FOUND` (404), so nothing leaks.
- **Scope resolution:**

| Role | Scope |
|---|---|
| CENTRAL_MANAGER | All labs |
| LAB_ASSOCIATE | `labs WHERE lab_associate_id = user.id` (0 or 1 lab). No lab means no stock access. |
| INSTRUCTOR | `labs WHERE instructor_id = user.id` |
| STUDENT | `labs WHERE college_key = user.college_key_match` (Q-20) and `lifecycle = 'ACTIVE'` → own lab. Own records only for requests, history and log. Stock is filtered to `IN_LAB`. |

- Repository queries for scoped lists **always** take the resolved `labIds` from `AuthContext`, never from request params alone. A `labId` filter param is intersected with the scope.
- **Page protection:** each role's route group layout (`src/app/(cm)/layout.tsx`, etc.) calls `requireRole('CENTRAL_MANAGER')`. Unauthenticated users are redirected to `/sign-in`. A wrong role gets a "not available" page with a 403 status (§12 C-13: a direct link to another role's screen is refused). The Next.js middleware (`proxy`) only does a cheap cookie-presence redirect and **isn't** relied on for security.

## 5. Future NxtWave SSO (interface only — TD-01, Q-11)
```ts
// src/server/auth/sso/types.ts
export interface SsoIdentity {
  subject: string;              // stable unique id from NxtWave
  name: string;
  email: string | null;         // FR-05: "email or ID"
  studentId: string | null;     // §8
  collegeId: string | null; collegeName: string | null;
}
export interface SsoProvider {
  /** Begin sign-in; returns the redirect URL. */
  start(params: { returnTo: string }): Promise<{ redirectUrl: string; stateCookie: string }>;
  /** Complete sign-in from the callback request; verifies signatures/state. */
  complete(request: Request, stateCookie: string): Promise<SsoIdentity>;
}
```
On `complete()`: upsert the student by `subject` (create on first sign-in, FR-05), and **overwrite** the SSO fields from the claims on each sign-in (students can't edit them). Then create a normal DB session (same cookie and mechanism as staff), so authorization is identical.
**Not decided:** protocol (OIDC / SAML / signed token), library, endpoints, claim names, college matching rule. Without a verified spec there's **no stub provider in production builds**. A test-only fake provider lives under `tests/fixtures/` for M5 development.

## 6. Security tests required (owned by security-engineer)
- Each CM endpoint called as LA, Instructor and Student → 403. Unauthenticated → 401.
- An LA requesting another lab's stock or item → 404.
- A forged `labId` or `role` in the body or query has no effect.
- Deactivating a user ends their open sessions on the next request.
- History and photo `UPDATE`/`DELETE` attempts are rejected at the DB.
- Session cookie flags are set; the token isn't stored in plain text.
- A cross-origin POST is rejected.
