CREATE TABLE "student_issues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"lab_id" uuid,
	"category" text NOT NULL,
	"subject" text NOT NULL,
	"description" text NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"verified_by_id" uuid,
	"verified_at" timestamp with time zone,
	"verification_note" text,
	CONSTRAINT "student_issues_category_valid" CHECK ("student_issues"."category" in ('LAB_MANAGER', 'INSTRUCTOR', 'LAB_FACILITIES')),
	CONSTRAINT "student_issues_status_valid" CHECK ("student_issues"."status" in ('OPEN', 'VERIFIED', 'RESOLVED')),
	CONSTRAINT "student_issues_subject_present" CHECK (length(trim("student_issues"."subject")) > 0),
	CONSTRAINT "student_issues_description_present" CHECK (length(trim("student_issues"."description")) > 0)
);
--> statement-breakpoint
ALTER TABLE "student_issues" ADD CONSTRAINT "student_issues_student_id_users_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_issues" ADD CONSTRAINT "student_issues_lab_id_labs_id_fk" FOREIGN KEY ("lab_id") REFERENCES "public"."labs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_issues" ADD CONSTRAINT "student_issues_verified_by_id_users_id_fk" FOREIGN KEY ("verified_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "student_issues_student_idx" ON "student_issues" USING btree ("student_id","created_at");--> statement-breakpoint
CREATE INDEX "student_issues_status_idx" ON "student_issues" USING btree ("status","created_at");