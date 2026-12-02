CREATE TYPE "public"."account_status" AS ENUM('ACTIVE', 'DEACTIVATED');--> statement-breakpoint
CREATE TYPE "public"."audit_group" AS ENUM('IN_LAB', 'WITH_STUDENT');--> statement-breakpoint
CREATE TYPE "public"."audit_mark" AS ENUM('PRESENT', 'MISSING');--> statement-breakpoint
CREATE TYPE "public"."flag_reason" AS ENUM('MISSING', 'DAMAGED');--> statement-breakpoint
CREATE TYPE "public"."history_event_type" AS ENUM('STOCK_CREATED', 'SHIPMENT_SENT', 'ACCEPTED', 'FLAGGED', 'TRANSFER_STARTED', 'TRANSFER_SHIPPED', 'HANDBACK_SHIPPED', 'REQUEST_APPROVED_RESERVED', 'HANDED_OVER', 'STUDENT_ACCEPTED', 'RETURN_STARTED', 'RETURN_ACCEPTED', 'RETURN_PROBLEM_RECORDED', 'AUDIT_RESULT', 'STOCK_CORRECTED', 'RESPONSIBILITY_REASSIGNED');--> statement-breakpoint
CREATE TYPE "public"."inventory_status" AS ENUM('WITH_CENTRAL_MANAGER', 'IN_TRANSIT', 'IN_LAB', 'RESERVED_FOR_STUDENT', 'HANDED_OVER', 'WITH_STUDENT', 'RETURNED', 'RESERVED_FOR_TRANSFER', 'FLAGGED');--> statement-breakpoint
CREATE TYPE "public"."lab_lifecycle" AS ENUM('ACTIVE', 'CLOSING', 'DEACTIVATED');--> statement-breakpoint
CREATE TYPE "public"."photo_content_type" AS ENUM('image/jpeg', 'image/png', 'image/webp');--> statement-breakpoint
CREATE TYPE "public"."photo_step" AS ENUM('HAND_OVER', 'RETURN', 'AUDIT', 'FLAG');--> statement-breakpoint
CREATE TYPE "public"."problem_source" AS ENUM('FLAGGED_ON_RECEIPT', 'AUDIT_MISSING', 'RETURN_MISSING_OR_DAMAGED');--> statement-breakpoint
CREATE TYPE "public"."request_status" AS ENUM('WAITING', 'APPROVED', 'REJECTED', 'CANCELLED', 'HANDED_OVER', 'CLOSED');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('CENTRAL_MANAGER', 'LAB_ASSOCIATE', 'INSTRUCTOR', 'STUDENT');--> statement-breakpoint
CREATE TYPE "public"."shipment_kind" AS ENUM('CENTRAL_TO_LAB', 'LAB_TO_LAB', 'LAB_HANDBACK');--> statement-breakpoint
CREATE TYPE "public"."shipment_state" AS ENUM('RESERVED', 'IN_TRANSIT', 'COMPLETED');--> statement-breakpoint
CREATE TYPE "public"."transfer_request_state" AS ENUM('WAITING', 'DECLINED', 'ACTIONED');--> statement-breakpoint
CREATE TABLE "auth_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email_key" text NOT NULL,
	"ip_hash" text NOT NULL,
	"succeeded" boolean NOT NULL,
	"attempted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "labs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"location" text NOT NULL,
	"college_key" text NOT NULL,
	"college_name" text NOT NULL,
	"lifecycle" "lab_lifecycle" DEFAULT 'ACTIVE' NOT NULL,
	"lab_associate_id" uuid,
	"instructor_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closing_started_at" timestamp with time zone,
	"deactivated_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "labs_name_present" CHECK (length(trim("labs"."name")) > 0),
	CONSTRAINT "labs_college_key_present" CHECK (length(trim("labs"."college_key")) > 0),
	CONSTRAINT "labs_deactivated_at_matches" CHECK (("labs"."lifecycle" = 'DEACTIVATED') = ("labs"."deactivated_at" is not null)),
	CONSTRAINT "labs_closing_started_when_not_active" CHECK ("labs"."lifecycle" = 'ACTIVE' or "labs"."closing_started_at" is not null),
	CONSTRAINT "labs_version_positive" CHECK ("labs"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_agent_hash" text,
	CONSTRAINT "sessions_id_is_sha256" CHECK ("sessions"."id" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role" "role" NOT NULL,
	"name" text NOT NULL,
	"email" text,
	"status" "account_status" DEFAULT 'ACTIVE' NOT NULL,
	"password_hash" text,
	"must_change_password" boolean DEFAULT false NOT NULL,
	"sso_subject" text,
	"student_id" text,
	"college_id" text,
	"college_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deactivated_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "users_name_present" CHECK (length(trim("users"."name")) > 0),
	CONSTRAINT "users_staff_have_email" CHECK ("users"."role" = 'STUDENT' or "users"."email" is not null),
	CONSTRAINT "users_students_have_no_password" CHECK ("users"."role" <> 'STUDENT' or "users"."password_hash" is null),
	CONSTRAINT "users_students_have_sso_subject" CHECK ("users"."role" <> 'STUDENT' or "users"."sso_subject" is not null),
	CONSTRAINT "users_staff_have_no_sso_subject" CHECK ("users"."role" = 'STUDENT' or "users"."sso_subject" is null),
	CONSTRAINT "users_deactivated_at_matches_status" CHECK (("users"."status" = 'DEACTIVATED') = ("users"."deactivated_at" is not null)),
	CONSTRAINT "users_version_positive" CHECK ("users"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"status" "inventory_status" NOT NULL,
	"responsible_user_id" uuid NOT NULL,
	"lab_id" uuid,
	"destination_lab_id" uuid,
	"shipment_id" uuid,
	"student_request_id" uuid,
	"student_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "allocations_quantity_positive" CHECK ("allocations"."quantity" > 0),
	CONSTRAINT "allocations_version_positive" CHECK ("allocations"."version" >= 1),
	CONSTRAINT "allocations_with_cm_shape" CHECK ("allocations"."status" <> 'WITH_CENTRAL_MANAGER' or ("allocations"."lab_id" is null and "allocations"."destination_lab_id" is null and "allocations"."student_id" is null)),
	CONSTRAINT "allocations_in_lab_shape" CHECK ("allocations"."status" <> 'IN_LAB' or ("allocations"."lab_id" is not null and "allocations"."destination_lab_id" is null and "allocations"."student_id" is null)),
	CONSTRAINT "allocations_reserved_for_student_shape" CHECK ("allocations"."status" <> 'RESERVED_FOR_STUDENT' or "allocations"."lab_id" is not null),
	CONSTRAINT "allocations_student_held_shape" CHECK ("allocations"."status" not in ('HANDED_OVER', 'WITH_STUDENT', 'RETURNED') or ("allocations"."lab_id" is not null and "allocations"."student_id" is not null)),
	CONSTRAINT "allocations_student_responsible" CHECK ("allocations"."status" not in ('WITH_STUDENT', 'RETURNED') or "allocations"."responsible_user_id" = "allocations"."student_id"),
	CONSTRAINT "allocations_handed_over_lab_responsible" CHECK ("allocations"."status" <> 'HANDED_OVER' or "allocations"."responsible_user_id" <> "allocations"."student_id"),
	CONSTRAINT "allocations_reserved_for_transfer_shape" CHECK ("allocations"."status" <> 'RESERVED_FOR_TRANSFER' or ("allocations"."lab_id" is not null and "allocations"."destination_lab_id" is not null)),
	CONSTRAINT "allocations_in_transit_shape" CHECK ("allocations"."status" <> 'IN_TRANSIT' or (("allocations"."lab_id" is not null or "allocations"."destination_lab_id" is not null) and "allocations"."lab_id" is distinct from "allocations"."destination_lab_id"))
);
--> statement-breakpoint
CREATE TABLE "history_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"event_type" "history_event_type" NOT NULL,
	"actor_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"allocation_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"from_status" "inventory_status",
	"to_status" "inventory_status",
	"from_responsible_id" uuid,
	"to_responsible_id" uuid,
	"from_lab_id" uuid,
	"to_lab_id" uuid,
	"note" text,
	"photo_id" uuid,
	"shipment_id" uuid,
	"student_request_id" uuid,
	"audit_id" uuid,
	"correlation_id" uuid NOT NULL,
	CONSTRAINT "history_quantity_positive" CHECK ("history_lines"."quantity" > 0),
	CONSTRAINT "history_has_a_status" CHECK ("history_lines"."from_status" is not null or "history_lines"."to_status" is not null)
);
--> statement-breakpoint
CREATE TABLE "items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"unit_cost_paise" bigint NOT NULL,
	"serial_or_tag" text,
	"extra" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"total_quantity" integer NOT NULL,
	"created_by_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "items_name_present" CHECK (length(trim("items"."name")) > 0),
	CONSTRAINT "items_unit_cost_non_negative" CHECK ("items"."unit_cost_paise" >= 0),
	CONSTRAINT "items_total_quantity_positive" CHECK ("items"."total_quantity" > 0),
	CONSTRAINT "items_serial_is_single_unit" CHECK ("items"."serial_or_tag" is null or "items"."total_quantity" = 1),
	CONSTRAINT "items_serial_not_blank" CHECK ("items"."serial_or_tag" is null or length(trim("items"."serial_or_tag")) > 0),
	CONSTRAINT "items_extra_is_object" CHECK (jsonb_typeof("items"."extra") = 'object'),
	CONSTRAINT "items_version_positive" CHECK ("items"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"storage_key" text NOT NULL,
	"sha256" text NOT NULL,
	"content_type" "photo_content_type" NOT NULL,
	"size_bytes" integer NOT NULL,
	"step" "photo_step" NOT NULL,
	"uploaded_by_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "photos_sha256_format" CHECK ("photos"."sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "photos_size_positive" CHECK ("photos"."size_bytes" > 0),
	CONSTRAINT "photos_storage_key_relative" CHECK ("photos"."storage_key" !~ '^(/|[a-zA-Z]:|[a-zA-Z][a-zA-Z0-9+.-]*://)' and "photos"."storage_key" !~ '(^|/)\.\.(/|$)' and length("photos"."storage_key") between 1 and 512)
);
--> statement-breakpoint
CREATE TABLE "shipment_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shipment_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"allocation_id" uuid NOT NULL,
	"quantity_sent" integer NOT NULL,
	"quantity_accepted" integer DEFAULT 0 NOT NULL,
	"quantity_flagged" integer DEFAULT 0 NOT NULL,
	"received_by_id" uuid,
	"received_at" timestamp with time zone,
	"flag_reason" "flag_reason",
	"flag_note" text,
	"flag_photo_id" uuid,
	CONSTRAINT "shipment_lines_sent_positive" CHECK ("shipment_lines"."quantity_sent" > 0),
	CONSTRAINT "shipment_lines_counts_non_negative" CHECK ("shipment_lines"."quantity_accepted" >= 0 and "shipment_lines"."quantity_flagged" >= 0),
	CONSTRAINT "shipment_lines_not_over_received" CHECK ("shipment_lines"."quantity_accepted" + "shipment_lines"."quantity_flagged" <= "shipment_lines"."quantity_sent"),
	CONSTRAINT "shipment_lines_received_complete" CHECK (("shipment_lines"."received_at" is null and "shipment_lines"."quantity_accepted" = 0 and "shipment_lines"."quantity_flagged" = 0 and "shipment_lines"."received_by_id" is null)
          or ("shipment_lines"."received_at" is not null and "shipment_lines"."received_by_id" is not null and "shipment_lines"."quantity_accepted" + "shipment_lines"."quantity_flagged" = "shipment_lines"."quantity_sent")),
	CONSTRAINT "shipment_lines_flag_explained" CHECK ("shipment_lines"."quantity_flagged" = 0 or ("shipment_lines"."flag_reason" is not null and length(trim(coalesce("shipment_lines"."flag_note", ''))) > 0))
);
--> statement-breakpoint
CREATE TABLE "shipments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "shipment_kind" NOT NULL,
	"state" "shipment_state" NOT NULL,
	"from_lab_id" uuid,
	"to_lab_id" uuid,
	"created_by_id" uuid NOT NULL,
	"sender_id" uuid NOT NULL,
	"transfer_request_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"shipped_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "shipments_central_to_lab_shape" CHECK ("shipments"."kind" <> 'CENTRAL_TO_LAB' or ("shipments"."from_lab_id" is null and "shipments"."to_lab_id" is not null)),
	CONSTRAINT "shipments_lab_to_lab_shape" CHECK ("shipments"."kind" <> 'LAB_TO_LAB' or ("shipments"."from_lab_id" is not null and "shipments"."to_lab_id" is not null and "shipments"."from_lab_id" <> "shipments"."to_lab_id")),
	CONSTRAINT "shipments_handback_shape" CHECK ("shipments"."kind" <> 'LAB_HANDBACK' or ("shipments"."from_lab_id" is not null and "shipments"."to_lab_id" is null)),
	CONSTRAINT "shipments_reserved_only_for_transfers" CHECK ("shipments"."state" <> 'RESERVED' or "shipments"."kind" = 'LAB_TO_LAB'),
	CONSTRAINT "shipments_shipped_when_moving" CHECK ("shipments"."state" = 'RESERVED' or "shipments"."shipped_at" is not null),
	CONSTRAINT "shipments_completed_at_matches" CHECK (("shipments"."state" = 'COMPLETED') = ("shipments"."completed_at" is not null)),
	CONSTRAINT "shipments_version_positive" CHECK ("shipments"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "transfer_request_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transfer_request_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"description" text NOT NULL,
	"item_id" uuid,
	"quantity" integer NOT NULL,
	CONSTRAINT "transfer_request_lines_quantity_positive" CHECK ("transfer_request_lines"."quantity" > 0),
	CONSTRAINT "transfer_request_lines_description_present" CHECK (length(trim("transfer_request_lines"."description")) > 0)
);
--> statement-breakpoint
CREATE TABLE "transfer_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lab_id" uuid NOT NULL,
	"requested_by_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"state" "transfer_request_state" DEFAULT 'WAITING' NOT NULL,
	"decision_note" text,
	"decided_by_id" uuid,
	"decided_at" timestamp with time zone,
	"resulting_shipment_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "transfer_requests_reason_present" CHECK (length(trim("transfer_requests"."reason")) > 0),
	CONSTRAINT "transfer_requests_decided_fields" CHECK (("transfer_requests"."state" = 'WAITING') = ("transfer_requests"."decided_at" is null and "transfer_requests"."decided_by_id" is null)),
	CONSTRAINT "transfer_requests_decline_has_note" CHECK ("transfer_requests"."state" <> 'DECLINED' or length(trim(coalesce("transfer_requests"."decision_note", ''))) > 0),
	CONSTRAINT "transfer_requests_version_positive" CHECK ("transfer_requests"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "student_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"lab_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"reason" text NOT NULL,
	"status" "request_status" DEFAULT 'WAITING' NOT NULL,
	"instructor_id" uuid,
	"decision_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "student_requests_quantity_positive" CHECK ("student_requests"."quantity" > 0),
	CONSTRAINT "student_requests_reason_present" CHECK (length(trim("student_requests"."reason")) > 0),
	CONSTRAINT "student_requests_reject_has_note" CHECK ("student_requests"."status" <> 'REJECTED' or length(trim(coalesce("student_requests"."decision_note", ''))) > 0),
	CONSTRAINT "student_requests_decided_at" CHECK ("student_requests"."status" in ('WAITING', 'CANCELLED') or "student_requests"."decided_at" is not null),
	CONSTRAINT "student_requests_version_positive" CHECK ("student_requests"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "audit_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"audit_id" uuid NOT NULL,
	"allocation_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"group" "audit_group" NOT NULL,
	"student_id" uuid,
	"mark" "audit_mark",
	"photo_id" uuid,
	CONSTRAINT "audit_lines_quantity_positive" CHECK ("audit_lines"."quantity" > 0),
	CONSTRAINT "audit_lines_student_group" CHECK (("audit_lines"."group" = 'WITH_STUDENT') = ("audit_lines"."student_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "audits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lab_id" uuid NOT NULL,
	"audit_date" date NOT NULL,
	"started_by_id" uuid NOT NULL,
	"submitted_by_id" uuid,
	"submitted_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "audits_submitted_fields" CHECK (("audits"."submitted_at" is null) = ("audits"."submitted_by_id" is null)),
	CONSTRAINT "audits_version_positive" CHECK ("audits"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "checklist_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"label" text NOT NULL,
	CONSTRAINT "checklist_items_position_positive" CHECK ("checklist_items"."position" >= 1),
	CONSTRAINT "checklist_items_label_present" CHECK (length(trim("checklist_items"."label")) between 1 and 200)
);
--> statement-breakpoint
CREATE TABLE "checklist_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"effective_from" date NOT NULL,
	"created_by_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "day_end_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lab_id" uuid NOT NULL,
	"day" date NOT NULL,
	"checklist_version_id" uuid NOT NULL,
	"ticked_item_ids" uuid[] NOT NULL,
	"closed_by_id" uuid NOT NULL,
	"closed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "day_end_has_ticks" CHECK (cardinality("day_end_records"."ticked_item_ids") >= 1)
);
--> statement-breakpoint
CREATE TABLE "alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipient_id" uuid NOT NULL,
	"type" text NOT NULL,
	"subject_type" text NOT NULL,
	"subject_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "idempotency_keys" (
	"user_id" uuid NOT NULL,
	"key" text NOT NULL,
	"request_hash" text NOT NULL,
	"response_status" integer,
	"response_body" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "idempotency_keys_user_id_key_pk" PRIMARY KEY("user_id","key"),
	CONSTRAINT "idempotency_key_length" CHECK (length("idempotency_keys"."key") between 8 and 200)
);
--> statement-breakpoint
CREATE TABLE "problems" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" "problem_source" NOT NULL,
	"lab_id" uuid,
	"item_id" uuid NOT NULL,
	"allocation_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"reported_by_id" uuid NOT NULL,
	"reported_at" timestamp with time zone DEFAULT now() NOT NULL,
	"note" text,
	"photo_id" uuid,
	"history_line_id" uuid NOT NULL,
	CONSTRAINT "problems_quantity_positive" CHECK ("problems"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "labs" ADD CONSTRAINT "labs_lab_associate_id_users_id_fk" FOREIGN KEY ("lab_associate_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "labs" ADD CONSTRAINT "labs_instructor_id_users_id_fk" FOREIGN KEY ("instructor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_responsible_user_id_users_id_fk" FOREIGN KEY ("responsible_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_lab_id_labs_id_fk" FOREIGN KEY ("lab_id") REFERENCES "public"."labs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_destination_lab_id_labs_id_fk" FOREIGN KEY ("destination_lab_id") REFERENCES "public"."labs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_shipment_id_shipments_id_fk" FOREIGN KEY ("shipment_id") REFERENCES "public"."shipments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_student_request_id_student_requests_id_fk" FOREIGN KEY ("student_request_id") REFERENCES "public"."student_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_student_id_users_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "history_lines" ADD CONSTRAINT "history_lines_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "history_lines" ADD CONSTRAINT "history_lines_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "history_lines" ADD CONSTRAINT "history_lines_allocation_id_allocations_id_fk" FOREIGN KEY ("allocation_id") REFERENCES "public"."allocations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "history_lines" ADD CONSTRAINT "history_lines_from_responsible_id_users_id_fk" FOREIGN KEY ("from_responsible_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "history_lines" ADD CONSTRAINT "history_lines_to_responsible_id_users_id_fk" FOREIGN KEY ("to_responsible_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "history_lines" ADD CONSTRAINT "history_lines_from_lab_id_labs_id_fk" FOREIGN KEY ("from_lab_id") REFERENCES "public"."labs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "history_lines" ADD CONSTRAINT "history_lines_to_lab_id_labs_id_fk" FOREIGN KEY ("to_lab_id") REFERENCES "public"."labs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "history_lines" ADD CONSTRAINT "history_lines_photo_id_photos_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."photos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "history_lines" ADD CONSTRAINT "history_lines_shipment_id_shipments_id_fk" FOREIGN KEY ("shipment_id") REFERENCES "public"."shipments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "history_lines" ADD CONSTRAINT "history_lines_student_request_id_student_requests_id_fk" FOREIGN KEY ("student_request_id") REFERENCES "public"."student_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "history_lines" ADD CONSTRAINT "history_lines_audit_id_audits_id_fk" FOREIGN KEY ("audit_id") REFERENCES "public"."audits"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_uploaded_by_id_users_id_fk" FOREIGN KEY ("uploaded_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipment_lines" ADD CONSTRAINT "shipment_lines_shipment_id_shipments_id_fk" FOREIGN KEY ("shipment_id") REFERENCES "public"."shipments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipment_lines" ADD CONSTRAINT "shipment_lines_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipment_lines" ADD CONSTRAINT "shipment_lines_allocation_id_allocations_id_fk" FOREIGN KEY ("allocation_id") REFERENCES "public"."allocations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipment_lines" ADD CONSTRAINT "shipment_lines_received_by_id_users_id_fk" FOREIGN KEY ("received_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipment_lines" ADD CONSTRAINT "shipment_lines_flag_photo_id_photos_id_fk" FOREIGN KEY ("flag_photo_id") REFERENCES "public"."photos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_from_lab_id_labs_id_fk" FOREIGN KEY ("from_lab_id") REFERENCES "public"."labs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_to_lab_id_labs_id_fk" FOREIGN KEY ("to_lab_id") REFERENCES "public"."labs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_request_lines" ADD CONSTRAINT "transfer_request_lines_transfer_request_id_transfer_requests_id_fk" FOREIGN KEY ("transfer_request_id") REFERENCES "public"."transfer_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_request_lines" ADD CONSTRAINT "transfer_request_lines_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_requests" ADD CONSTRAINT "transfer_requests_lab_id_labs_id_fk" FOREIGN KEY ("lab_id") REFERENCES "public"."labs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_requests" ADD CONSTRAINT "transfer_requests_requested_by_id_users_id_fk" FOREIGN KEY ("requested_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_requests" ADD CONSTRAINT "transfer_requests_decided_by_id_users_id_fk" FOREIGN KEY ("decided_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_requests" ADD CONSTRAINT "transfer_requests_resulting_shipment_id_shipments_id_fk" FOREIGN KEY ("resulting_shipment_id") REFERENCES "public"."shipments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_requests" ADD CONSTRAINT "student_requests_student_id_users_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_requests" ADD CONSTRAINT "student_requests_lab_id_labs_id_fk" FOREIGN KEY ("lab_id") REFERENCES "public"."labs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_requests" ADD CONSTRAINT "student_requests_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_requests" ADD CONSTRAINT "student_requests_instructor_id_users_id_fk" FOREIGN KEY ("instructor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_lines" ADD CONSTRAINT "audit_lines_audit_id_audits_id_fk" FOREIGN KEY ("audit_id") REFERENCES "public"."audits"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_lines" ADD CONSTRAINT "audit_lines_allocation_id_allocations_id_fk" FOREIGN KEY ("allocation_id") REFERENCES "public"."allocations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_lines" ADD CONSTRAINT "audit_lines_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_lines" ADD CONSTRAINT "audit_lines_student_id_users_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_lines" ADD CONSTRAINT "audit_lines_photo_id_photos_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."photos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audits" ADD CONSTRAINT "audits_lab_id_labs_id_fk" FOREIGN KEY ("lab_id") REFERENCES "public"."labs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audits" ADD CONSTRAINT "audits_started_by_id_users_id_fk" FOREIGN KEY ("started_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audits" ADD CONSTRAINT "audits_submitted_by_id_users_id_fk" FOREIGN KEY ("submitted_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checklist_items" ADD CONSTRAINT "checklist_items_version_id_checklist_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."checklist_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checklist_versions" ADD CONSTRAINT "checklist_versions_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "day_end_records" ADD CONSTRAINT "day_end_records_lab_id_labs_id_fk" FOREIGN KEY ("lab_id") REFERENCES "public"."labs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "day_end_records" ADD CONSTRAINT "day_end_records_checklist_version_id_checklist_versions_id_fk" FOREIGN KEY ("checklist_version_id") REFERENCES "public"."checklist_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "day_end_records" ADD CONSTRAINT "day_end_records_closed_by_id_users_id_fk" FOREIGN KEY ("closed_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_recipient_id_users_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "problems" ADD CONSTRAINT "problems_lab_id_labs_id_fk" FOREIGN KEY ("lab_id") REFERENCES "public"."labs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "problems" ADD CONSTRAINT "problems_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "problems" ADD CONSTRAINT "problems_allocation_id_allocations_id_fk" FOREIGN KEY ("allocation_id") REFERENCES "public"."allocations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "problems" ADD CONSTRAINT "problems_reported_by_id_users_id_fk" FOREIGN KEY ("reported_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "problems" ADD CONSTRAINT "problems_photo_id_photos_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."photos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "problems" ADD CONSTRAINT "problems_history_line_id_history_lines_id_fk" FOREIGN KEY ("history_line_id") REFERENCES "public"."history_lines"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auth_attempts_email_idx" ON "auth_attempts" USING btree ("email_key","attempted_at");--> statement-breakpoint
CREATE INDEX "auth_attempts_ip_idx" ON "auth_attempts" USING btree ("ip_hash","attempted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "labs_college_key_unique" ON "labs" USING btree (lower("college_key"));--> statement-breakpoint
CREATE UNIQUE INDEX "labs_lab_associate_unique" ON "labs" USING btree ("lab_associate_id") WHERE "labs"."lab_associate_id" is not null;--> statement-breakpoint
CREATE INDEX "labs_instructor_idx" ON "labs" USING btree ("instructor_id");--> statement-breakpoint
CREATE INDEX "labs_lifecycle_idx" ON "labs" USING btree ("lifecycle");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_unique" ON "users" USING btree (lower("email")) WHERE "users"."email" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "users_sso_subject_unique" ON "users" USING btree ("sso_subject") WHERE "users"."sso_subject" is not null;--> statement-breakpoint
CREATE INDEX "users_role_status_idx" ON "users" USING btree ("role","status");--> statement-breakpoint
CREATE INDEX "allocations_lab_status_idx" ON "allocations" USING btree ("lab_id","status");--> statement-breakpoint
CREATE INDEX "allocations_destination_idx" ON "allocations" USING btree ("destination_lab_id");--> statement-breakpoint
CREATE INDEX "allocations_item_idx" ON "allocations" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "allocations_responsible_idx" ON "allocations" USING btree ("responsible_user_id");--> statement-breakpoint
CREATE INDEX "allocations_status_idx" ON "allocations" USING btree ("status");--> statement-breakpoint
CREATE INDEX "allocations_shipment_idx" ON "allocations" USING btree ("shipment_id");--> statement-breakpoint
CREATE INDEX "history_item_time_idx" ON "history_lines" USING btree ("item_id","occurred_at");--> statement-breakpoint
CREATE INDEX "history_allocation_idx" ON "history_lines" USING btree ("allocation_id");--> statement-breakpoint
CREATE INDEX "history_request_idx" ON "history_lines" USING btree ("student_request_id");--> statement-breakpoint
CREATE INDEX "history_from_lab_idx" ON "history_lines" USING btree ("from_lab_id");--> statement-breakpoint
CREATE INDEX "history_to_lab_idx" ON "history_lines" USING btree ("to_lab_id");--> statement-breakpoint
CREATE INDEX "history_correlation_idx" ON "history_lines" USING btree ("correlation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "items_serial_or_tag_unique" ON "items" USING btree (lower("serial_or_tag")) WHERE "items"."serial_or_tag" is not null;--> statement-breakpoint
CREATE INDEX "items_name_idx" ON "items" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "photos_storage_key_unique" ON "photos" USING btree ("storage_key");--> statement-breakpoint
CREATE INDEX "shipment_lines_shipment_idx" ON "shipment_lines" USING btree ("shipment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "shipment_lines_allocation_unique" ON "shipment_lines" USING btree ("shipment_id","allocation_id");--> statement-breakpoint
CREATE INDEX "shipments_kind_state_idx" ON "shipments" USING btree ("kind","state");--> statement-breakpoint
CREATE INDEX "shipments_from_lab_idx" ON "shipments" USING btree ("from_lab_id");--> statement-breakpoint
CREATE INDEX "shipments_to_lab_idx" ON "shipments" USING btree ("to_lab_id");--> statement-breakpoint
CREATE UNIQUE INDEX "transfer_request_lines_position_unique" ON "transfer_request_lines" USING btree ("transfer_request_id","position");--> statement-breakpoint
CREATE INDEX "transfer_requests_state_idx" ON "transfer_requests" USING btree ("state","created_at");--> statement-breakpoint
CREATE INDEX "transfer_requests_lab_idx" ON "transfer_requests" USING btree ("lab_id");--> statement-breakpoint
CREATE INDEX "student_requests_lab_status_idx" ON "student_requests" USING btree ("lab_id","status");--> statement-breakpoint
CREATE INDEX "student_requests_student_idx" ON "student_requests" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "audit_lines_allocation_unique" ON "audit_lines" USING btree ("audit_id","allocation_id");--> statement-breakpoint
CREATE INDEX "audits_lab_date_idx" ON "audits" USING btree ("lab_id","audit_date");--> statement-breakpoint
CREATE UNIQUE INDEX "checklist_items_position_unique" ON "checklist_items" USING btree ("version_id","position");--> statement-breakpoint
CREATE INDEX "checklist_versions_effective_idx" ON "checklist_versions" USING btree ("effective_from","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "day_end_lab_day_unique" ON "day_end_records" USING btree ("lab_id","day");--> statement-breakpoint
CREATE INDEX "alerts_recipient_idx" ON "alerts" USING btree ("recipient_id","created_at");--> statement-breakpoint
CREATE INDEX "idempotency_created_idx" ON "idempotency_keys" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "problems_reported_idx" ON "problems" USING btree ("reported_at");--> statement-breakpoint
CREATE INDEX "problems_lab_source_idx" ON "problems" USING btree ("lab_id","source");