CREATE TYPE "public"."central_request_state" AS ENUM('WAITING', 'ACTIONED');--> statement-breakpoint
CREATE TYPE "public"."photo_position" AS ENUM('FRONT', 'BACK', 'LEFT', 'RIGHT');--> statement-breakpoint
ALTER TYPE "public"."history_event_type" ADD VALUE 'PREPARED_FOR_CENTRAL';--> statement-breakpoint
ALTER TYPE "public"."history_event_type" ADD VALUE 'SHIPPED_TO_CENTRAL';--> statement-breakpoint
ALTER TYPE "public"."shipment_kind" ADD VALUE 'LAB_TO_CENTRAL';--> statement-breakpoint
CREATE TABLE "central_request_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"central_request_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "central_request_lines_quantity_positive" CHECK ("central_request_lines"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "central_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lab_id" uuid NOT NULL,
	"requested_by_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"instructions" text,
	"state" "central_request_state" DEFAULT 'WAITING' NOT NULL,
	"shortfall_note" text,
	"actioned_by_id" uuid,
	"actioned_at" timestamp with time zone,
	"resulting_shipment_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "central_requests_reason_present" CHECK (length(trim("central_requests"."reason")) > 0),
	CONSTRAINT "central_requests_reason_length" CHECK (length("central_requests"."reason") <= 500),
	CONSTRAINT "central_requests_instructions_length" CHECK ("central_requests"."instructions" is null or length("central_requests"."instructions") <= 500),
	CONSTRAINT "central_requests_actioned_fields" CHECK (("central_requests"."state" = 'ACTIONED') = ("central_requests"."actioned_by_id" is not null and "central_requests"."actioned_at" is not null and "central_requests"."resulting_shipment_id" is not null)),
	CONSTRAINT "central_requests_version_positive" CHECK ("central_requests"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "handover_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_request_id" uuid NOT NULL,
	"photo_id" uuid NOT NULL,
	"position" "photo_position" NOT NULL,
	"attached_by_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "allocations" DROP CONSTRAINT "allocations_reserved_for_transfer_shape";--> statement-breakpoint
ALTER TABLE "shipments" DROP CONSTRAINT "shipments_reserved_only_for_transfers";--> statement-breakpoint
ALTER TABLE "shipments" ADD COLUMN "central_request_id" uuid;--> statement-breakpoint
ALTER TABLE "central_request_lines" ADD CONSTRAINT "central_request_lines_central_request_id_central_requests_id_fk" FOREIGN KEY ("central_request_id") REFERENCES "public"."central_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "central_request_lines" ADD CONSTRAINT "central_request_lines_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "central_requests" ADD CONSTRAINT "central_requests_lab_id_labs_id_fk" FOREIGN KEY ("lab_id") REFERENCES "public"."labs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "central_requests" ADD CONSTRAINT "central_requests_requested_by_id_users_id_fk" FOREIGN KEY ("requested_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "central_requests" ADD CONSTRAINT "central_requests_actioned_by_id_users_id_fk" FOREIGN KEY ("actioned_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "central_requests" ADD CONSTRAINT "central_requests_resulting_shipment_id_shipments_id_fk" FOREIGN KEY ("resulting_shipment_id") REFERENCES "public"."shipments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handover_photos" ADD CONSTRAINT "handover_photos_student_request_id_student_requests_id_fk" FOREIGN KEY ("student_request_id") REFERENCES "public"."student_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handover_photos" ADD CONSTRAINT "handover_photos_photo_id_photos_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."photos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handover_photos" ADD CONSTRAINT "handover_photos_attached_by_id_users_id_fk" FOREIGN KEY ("attached_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "central_request_lines_item_unique" ON "central_request_lines" USING btree ("central_request_id","item_id");--> statement-breakpoint
CREATE INDEX "central_requests_lab_state_idx" ON "central_requests" USING btree ("lab_id","state");--> statement-breakpoint
CREATE UNIQUE INDEX "handover_photos_request_position_unique" ON "handover_photos" USING btree ("student_request_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "handover_photos_photo_unique" ON "handover_photos" USING btree ("photo_id");--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_reserved_for_transfer_shape" CHECK ("allocations"."status" <> 'RESERVED_FOR_TRANSFER' or ("allocations"."lab_id" is not null and "allocations"."shipment_id" is not null));--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_lab_to_central_shape" CHECK ("shipments"."kind"::text <> 'LAB_TO_CENTRAL' or ("shipments"."from_lab_id" is not null and "shipments"."to_lab_id" is null and "shipments"."central_request_id" is not null));--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_reserved_only_for_transfers" CHECK ("shipments"."state" <> 'RESERVED' or "shipments"."kind"::text in ('LAB_TO_LAB', 'LAB_TO_CENTRAL'));--> statement-breakpoint
-- D-030: shipments ↔ central_requests reference each other; this side is DEFERRABLE (same pattern as transfers).
ALTER TABLE shipments
  ADD CONSTRAINT shipments_central_request_id_fk FOREIGN KEY (central_request_id)
  REFERENCES central_requests (id) DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
-- Handover evidence is append-only: never updated, deleted or truncated (same as history and photos).
CREATE TRIGGER handover_photos_append_only BEFORE UPDATE OR DELETE ON handover_photos
  FOR EACH ROW EXECUTE FUNCTION lip_forbid_change();--> statement-breakpoint
CREATE TRIGGER handover_photos_no_truncate BEFORE TRUNCATE ON handover_photos
  FOR EACH STATEMENT EXECUTE FUNCTION lip_forbid_change();--> statement-breakpoint
-- Requests and their lines are never deleted; lines never change after the request is created.
CREATE TRIGGER central_requests_no_delete BEFORE DELETE ON central_requests
  FOR EACH ROW EXECUTE FUNCTION lip_forbid_delete();--> statement-breakpoint
CREATE TRIGGER central_requests_no_truncate BEFORE TRUNCATE ON central_requests
  FOR EACH STATEMENT EXECUTE FUNCTION lip_forbid_delete();--> statement-breakpoint
CREATE TRIGGER central_request_lines_append_only BEFORE UPDATE OR DELETE ON central_request_lines
  FOR EACH ROW EXECUTE FUNCTION lip_forbid_change();--> statement-breakpoint
CREATE TRIGGER central_request_lines_no_truncate BEFORE TRUNCATE ON central_request_lines
  FOR EACH STATEMENT EXECUTE FUNCTION lip_forbid_change();--> statement-breakpoint
CREATE TRIGGER central_requests_version BEFORE UPDATE ON central_requests
  FOR EACH ROW EXECUTE FUNCTION lip_version_advances();
