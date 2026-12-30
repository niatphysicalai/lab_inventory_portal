-- Restricted runtime role for the application (security audit S1, TD-05, D-011).
--
-- WHY: the append-only triggers (0001_integrity) stop UPDATE/DELETE/TRUNCATE on history and evidence, but the
-- OWNER of a table can disable or drop its triggers. If the application logs in as the owner (or a superuser),
-- a single SQL-injection or credential leak could rewrite history. The application therefore logs in as
-- `lab_portal_app`, which owns nothing and has no UPDATE/DELETE/TRUNCATE on append-only tables.
-- Migrations keep running as the owner (MIGRATION_DATABASE_URL).
--
-- SETUP (once per database, as the owner):
--   1. CREATE ROLE lab_portal_app LOGIN PASSWORD '<from a secret manager>';     -- never commit the password
--   2. Run this file. `npm run db:migrate` also re-applies it after every migration when the role exists,
--      so new tables are never left without grants.
--   3. Point the application's DATABASE_URL at lab_portal_app; keep MIGRATION_DATABASE_URL as the owner.
--
-- Plain SQL, safe to run repeatedly. Does nothing if the role does not exist.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lab_portal_app') THEN
    RAISE NOTICE 'Role lab_portal_app does not exist; no grants applied.';
    RETURN;
  END IF;

  -- Start from nothing on every table, then grant exactly what the application needs.
  EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM lab_portal_app';
  EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM lab_portal_app';
  EXECUTE 'GRANT USAGE ON SCHEMA public TO lab_portal_app';
  EXECUTE 'GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO lab_portal_app';
  EXECUTE 'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO lab_portal_app';

  -- Append-only tables: read and insert only (history and evidence are never edited or deleted).
  EXECUTE 'REVOKE UPDATE ON history_lines, photos, problems, problem_resolutions, day_end_records, checklist_versions, checklist_items,
           handover_photos, central_request_lines
           FROM lab_portal_app';

  EXECUTE 'REVOKE UPDATE ON return_photos, student_issues FROM lab_portal_app';
  EXECUTE 'GRANT UPDATE(status,verified_at,verified_by_id,verification_note) ON student_issues TO lab_portal_app';
  EXECUTE 'REVOKE INSERT, UPDATE ON issue_events FROM lab_portal_app';

  -- Deletable bookkeeping only: sessions (sign-out), throttling records, OTPs and idempotency keys (purge).
  EXECUTE 'GRANT DELETE ON sessions, auth_attempts, idempotency_keys, password_reset_otps TO lab_portal_app';

  -- No TRUNCATE, REFERENCES or TRIGGER anywhere (REVOKE ALL above), and the role owns no table, so it cannot
  -- ALTER, DROP or DISABLE TRIGGER on anything.
END
$$;
