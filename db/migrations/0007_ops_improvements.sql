CREATE TABLE "problem_resolutions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"problem_id" uuid NOT NULL,
	"resolution_kind" text NOT NULL,
	"note" text NOT NULL,
	"resolved_by_id" uuid NOT NULL,
	"resolved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "problem_resolutions_kind_valid" CHECK ("problem_resolutions"."resolution_kind" in ('REPAIRED', 'WRITTEN_OFF', 'DISMISSED')),
	CONSTRAINT "problem_resolutions_note_present" CHECK (length(trim("problem_resolutions"."note")) > 0)
);
--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "is_consumable" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "student_requests" ADD COLUMN "due_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "problem_resolutions" ADD CONSTRAINT "problem_resolutions_problem_id_problems_id_fk" FOREIGN KEY ("problem_id") REFERENCES "public"."problems"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "problem_resolutions" ADD CONSTRAINT "problem_resolutions_resolved_by_id_users_id_fk" FOREIGN KEY ("resolved_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "problem_resolutions_problem_unique" ON "problem_resolutions" USING btree ("problem_id");