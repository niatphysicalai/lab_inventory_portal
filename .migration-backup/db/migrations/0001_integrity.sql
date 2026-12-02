-- 0001_integrity — cross-row integrity rules that table definitions cannot express (D-010, D-011, D-012).
-- Error codes: 23001 restrict_violation (append-only / no-delete), 23514 check_violation (rule broken).
-- Each statement is separated by a drizzle statement-breakpoint so every driver runs them one at a time.

-- ---------------------------------------------------------------------------------------------------
-- 1. Append-only tables: history, evidence and records are never updated, deleted or truncated (FR-20).
-- ---------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION lip_forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'APPEND_ONLY: % on % is not allowed; this table is append-only', TG_OP, TG_TABLE_NAME
    USING ERRCODE = '23001';
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION lip_forbid_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'NO_DELETE: % on % is not allowed; records are kept (deactivate instead)', TG_OP, TG_TABLE_NAME
    USING ERRCODE = '23001';
END;
$$;
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['history_lines', 'photos', 'problems', 'day_end_records', 'checklist_versions', 'checklist_items']
  LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION lip_forbid_change()', t || '_append_only', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION lip_forbid_change()', t || '_no_truncate', t);
  END LOOP;
  -- Deactivated, never deleted (people, labs) and never-deleted operational records.
  FOREACH t IN ARRAY ARRAY['users', 'labs', 'items', 'allocations', 'shipments', 'shipment_lines', 'transfer_requests',
                           'transfer_request_lines', 'student_requests', 'audits', 'audit_lines']
  LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION lip_forbid_delete()', t || '_no_delete', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION lip_forbid_delete()', t || '_no_truncate', t);
  END LOOP;
END;
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------------------------------------------
-- 2. People: a role never changes (Q-28 pending; contract does not accept role changes).
-- ---------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION lip_users_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.role <> OLD.role THEN
    RAISE EXCEPTION 'ROLE_IMMUTABLE: a person''s role cannot change' USING ERRCODE = '23514';
  END IF;
  IF NEW.version <= OLD.version THEN
    RAISE EXCEPTION 'VERSION_NOT_ADVANCED: users.version must increase on every update' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER users_guard BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION lip_users_guard();
--> statement-breakpoint

-- ---------------------------------------------------------------------------------------------------
-- 3. Labs: assigned staff must hold the right role (one LA per lab is a unique index; Instructors may cover many).
-- ---------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION lip_labs_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.lab_associate_id IS NOT NULL
     AND (SELECT role FROM users WHERE id = NEW.lab_associate_id) IS DISTINCT FROM 'LAB_ASSOCIATE' THEN
    RAISE EXCEPTION 'WRONG_ROLE: the lab associate of a lab must have the Lab Associate role' USING ERRCODE = '23514';
  END IF;
  IF NEW.instructor_id IS NOT NULL
     AND (SELECT role FROM users WHERE id = NEW.instructor_id) IS DISTINCT FROM 'INSTRUCTOR' THEN
    RAISE EXCEPTION 'WRONG_ROLE: the instructor of a lab must have the Instructor role' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.version <= OLD.version THEN
    RAISE EXCEPTION 'VERSION_NOT_ADVANCED: labs.version must increase on every update' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER labs_guard BEFORE INSERT OR UPDATE ON labs FOR EACH ROW EXECUTE FUNCTION lip_labs_guard();
--> statement-breakpoint

-- ---------------------------------------------------------------------------------------------------
-- 4. Allocations: the one responsible person must fit the status (PRD §4 "who is responsible").
--    Every update must advance the version (optimistic concurrency token, D-012). The item never changes.
-- ---------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION lip_allocations_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE holder_role role;
DECLARE student_role role;
BEGIN
  SELECT role INTO holder_role FROM users WHERE id = NEW.responsible_user_id;
  IF NEW.status = 'WITH_CENTRAL_MANAGER' AND holder_role <> 'CENTRAL_MANAGER' THEN
    RAISE EXCEPTION 'WRONG_HOLDER: With Central Manager stock must be held by the Central Manager' USING ERRCODE = '23514';
  ELSIF NEW.status IN ('IN_LAB', 'RESERVED_FOR_STUDENT', 'HANDED_OVER', 'RESERVED_FOR_TRANSFER') AND holder_role <> 'LAB_ASSOCIATE' THEN
    RAISE EXCEPTION 'WRONG_HOLDER: % stock must be held by a Lab Associate', NEW.status USING ERRCODE = '23514';
  ELSIF NEW.status IN ('WITH_STUDENT', 'RETURNED') AND holder_role <> 'STUDENT' THEN
    RAISE EXCEPTION 'WRONG_HOLDER: % stock must be held by the student', NEW.status USING ERRCODE = '23514';
  ELSIF NEW.status IN ('IN_TRANSIT', 'FLAGGED') AND holder_role NOT IN ('CENTRAL_MANAGER', 'LAB_ASSOCIATE') THEN
    RAISE EXCEPTION 'WRONG_HOLDER: % stock stays with the sender (Central Manager or Lab Associate)', NEW.status USING ERRCODE = '23514';
  END IF;
  IF NEW.student_id IS NOT NULL THEN
    SELECT role INTO student_role FROM users WHERE id = NEW.student_id;
    IF student_role <> 'STUDENT' THEN
      RAISE EXCEPTION 'WRONG_ROLE: allocations.student_id must reference a student' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.item_id <> OLD.item_id THEN
      RAISE EXCEPTION 'ITEM_IMMUTABLE: an allocation cannot move to another item' USING ERRCODE = '23514';
    END IF;
    IF NEW.version <= OLD.version THEN
      RAISE EXCEPTION 'VERSION_NOT_ADVANCED: allocations.version must increase on every update' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER allocations_guard BEFORE INSERT OR UPDATE ON allocations FOR EACH ROW EXECUTE FUNCTION lip_allocations_guard();
--> statement-breakpoint

-- ---------------------------------------------------------------------------------------------------
-- 5. Quantity conservation, checked at COMMIT: for every touched item,
--    SUM(allocations.quantity) = items.total_quantity. Splits/moves must balance inside one transaction.
-- ---------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION lip_check_item_quantity(p_item uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE expected integer;
DECLARE actual integer;
BEGIN
  SELECT total_quantity INTO expected FROM items WHERE id = p_item;
  SELECT coalesce(sum(quantity), 0) INTO actual FROM allocations WHERE item_id = p_item;
  IF expected IS DISTINCT FROM actual THEN
    RAISE EXCEPTION 'QUANTITY_NOT_CONSERVED: item % has total % but its allocations add up to %', p_item, expected, actual
      USING ERRCODE = '23514';
  END IF;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION lip_allocations_conservation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM lip_check_item_quantity(NEW.item_id);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION lip_items_conservation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM lip_check_item_quantity(NEW.id);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER allocations_quantity_conserved
  AFTER INSERT OR UPDATE ON allocations
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION lip_allocations_conservation();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER items_quantity_conserved
  AFTER INSERT OR UPDATE ON items
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION lip_items_conservation();
--> statement-breakpoint

-- ---------------------------------------------------------------------------------------------------
-- 6. Items: version must advance on update.
-- ---------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION lip_version_advances() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.version <= OLD.version THEN
    RAISE EXCEPTION 'VERSION_NOT_ADVANCED: %.version must increase on every update', TG_TABLE_NAME USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['items', 'shipments', 'transfer_requests', 'student_requests', 'audits']
  LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION lip_version_advances()', t || '_version_advances', t);
  END LOOP;
END;
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------------------------------------------
-- 7. Shipment lines: identity never changes; once received a line is frozen (first receipt wins).
-- ---------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION lip_shipment_lines_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.received_at IS NOT NULL THEN
    RAISE EXCEPTION 'ALREADY_RECEIVED: shipment line % was already received', OLD.id USING ERRCODE = '23001';
  END IF;
  IF NEW.shipment_id <> OLD.shipment_id OR NEW.allocation_id <> OLD.allocation_id OR NEW.item_id <> OLD.item_id
     OR NEW.quantity_sent <> OLD.quantity_sent THEN
    RAISE EXCEPTION 'LINE_IMMUTABLE: what was sent cannot be changed' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER shipment_lines_guard BEFORE UPDATE ON shipment_lines FOR EACH ROW EXECUTE FUNCTION lip_shipment_lines_guard();
--> statement-breakpoint

-- ---------------------------------------------------------------------------------------------------
-- 8. Audits: once submitted, the audit and its lines are frozen.
-- ---------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION lip_audits_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.submitted_at IS NOT NULL THEN
    RAISE EXCEPTION 'AUDIT_SUBMITTED: a submitted audit cannot change' USING ERRCODE = '23001';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER audits_frozen BEFORE UPDATE ON audits FOR EACH ROW EXECUTE FUNCTION lip_audits_frozen();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION lip_audit_lines_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT submitted_at FROM audits WHERE id = coalesce(NEW.audit_id, OLD.audit_id)) IS NOT NULL THEN
    RAISE EXCEPTION 'AUDIT_SUBMITTED: lines of a submitted audit cannot change' USING ERRCODE = '23001';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER audit_lines_frozen BEFORE INSERT OR UPDATE ON audit_lines FOR EACH ROW EXECUTE FUNCTION lip_audit_lines_frozen();
--> statement-breakpoint

-- ---------------------------------------------------------------------------------------------------
-- 9. History lines describe the allocation they reference (same item).
-- ---------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION lip_history_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT item_id FROM allocations WHERE id = NEW.allocation_id) IS DISTINCT FROM NEW.item_id THEN
    RAISE EXCEPTION 'HISTORY_MISMATCH: history line item does not match its allocation' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER history_lines_guard BEFORE INSERT ON history_lines FOR EACH ROW EXECUTE FUNCTION lip_history_guard();
--> statement-breakpoint

-- ---------------------------------------------------------------------------------------------------
-- 10. Day-end: a day closes only when every item of the checklist version in use is ticked (FR-17).
-- ---------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION lip_day_end_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE missing integer;
DECLARE foreign_ids integer;
BEGIN
  SELECT count(*) INTO missing FROM checklist_items ci
   WHERE ci.version_id = NEW.checklist_version_id AND NOT (ci.id = ANY (NEW.ticked_item_ids));
  SELECT count(*) INTO foreign_ids FROM unnest(NEW.ticked_item_ids) AS x(id)
   WHERE NOT EXISTS (SELECT 1 FROM checklist_items ci WHERE ci.id = x.id AND ci.version_id = NEW.checklist_version_id);
  IF missing > 0 OR foreign_ids > 0 THEN
    RAISE EXCEPTION 'CHECKLIST_INCOMPLETE: every checklist item of the version in use must be ticked' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER day_end_records_guard BEFORE INSERT ON day_end_records FOR EACH ROW EXECUTE FUNCTION lip_day_end_guard();
--> statement-breakpoint

-- ---------------------------------------------------------------------------------------------------
-- 11. shipments ↔ transfer_requests reference each other: this side is DEFERRABLE.
-- ---------------------------------------------------------------------------------------------------
ALTER TABLE shipments
  ADD CONSTRAINT shipments_transfer_request_id_fk FOREIGN KEY (transfer_request_id)
  REFERENCES transfer_requests (id) DEFERRABLE INITIALLY DEFERRED;
