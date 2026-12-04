---
name: Replit preview origins
description: Why the portal derives its development CSRF origin from the active Replit preview
---

On Replit development previews, `REPLIT_DEV_DOMAIN` is the stable preview hostname and the current webview uses port `5000`. A previously configured `APP_ORIGIN` can retain a port from an earlier Run setup; strict origin equality then rejects state-changing requests such as sign-out. Derive the development origin from `REPLIT_DEV_DOMAIN` and the active preview port, but keep the explicit `APP_ORIGIN` in production.

**Why:** A port mismatch caused sign-out to return `403 CSRF_REJECTED`, leaving the database session active and redirecting the still-authenticated Lab Associate back to their page.

**How to apply:** When changing the Replit preview port, update the development-origin derivation and test a state-changing endpoint with the browser's exact Origin. Never weaken the production Origin comparison.
