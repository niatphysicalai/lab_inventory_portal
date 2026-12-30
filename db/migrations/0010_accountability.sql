CREATE TABLE "return_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_request_id" uuid NOT NULL,
	"photo_id" uuid NOT NULL,
	"position" "photo_position" NOT NULL,
	"attached_by_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "issue_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"issue_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"status" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "return_photos" ADD CONSTRAINT "return_photos_student_request_id_student_requests_id_fk" FOREIGN KEY ("student_request_id") REFERENCES "public"."student_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "return_photos" ADD CONSTRAINT "return_photos_photo_id_photos_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."photos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "return_photos" ADD CONSTRAINT "return_photos_attached_by_id_users_id_fk" FOREIGN KEY ("attached_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_events" ADD CONSTRAINT "issue_events_issue_id_student_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."student_issues"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_events" ADD CONSTRAINT "issue_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "return_photos_request_position_unique" ON "return_photos" USING btree ("student_request_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "return_photos_photo_unique" ON "return_photos" USING btree ("photo_id");
--> statement-breakpoint
CREATE TRIGGER return_photos_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON return_photos
 FOR EACH STATEMENT EXECUTE FUNCTION lip_forbid_change();
--> statement-breakpoint
-- Session hash is installed only inside an authenticated transaction. Never trust a caller-supplied role.
CREATE FUNCTION issue_actor(allowed text[]) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT u.id FROM public.sessions s JOIN public.users u ON u.id=s.user_id
 WHERE s.id=current_setting('portal.issue_session',true) AND s.expires_at>now()
 AND u.status='ACTIVE' AND u.role::text=ANY(allowed)
$$;
--> statement-breakpoint
ALTER TABLE student_issues ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE student_issues FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY submit_issue ON student_issues FOR INSERT WITH CHECK (
 student_id=issue_actor(ARRAY['STUDENT','LAB_ASSOCIATE','INSTRUCTOR']) AND status='OPEN'
 AND verified_by_id IS NULL AND verified_at IS NULL AND verification_note IS NULL);
--> statement-breakpoint
CREATE POLICY read_issue ON student_issues FOR SELECT USING (issue_actor(ARRAY['CENTRAL_MANAGER']) IS NOT NULL);
--> statement-breakpoint
CREATE POLICY review_issue ON student_issues FOR UPDATE USING (issue_actor(ARRAY['CENTRAL_MANAGER']) IS NOT NULL)
 WITH CHECK (verified_by_id=issue_actor(ARRAY['CENTRAL_MANAGER']) AND status IN ('VERIFIED','RESOLVED'));
--> statement-breakpoint
ALTER TABLE issue_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY read_issue_events ON issue_events FOR SELECT USING (issue_actor(ARRAY['CENTRAL_MANAGER']) IS NOT NULL);
--> statement-breakpoint
CREATE FUNCTION record_issue_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO public.issue_events(issue_id,actor_id,status,note)
 VALUES(NEW.id,coalesce(NEW.verified_by_id,NEW.student_id),NEW.status,NEW.verification_note);
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER issue_history AFTER INSERT OR UPDATE ON student_issues FOR EACH ROW EXECUTE FUNCTION record_issue_event();
--> statement-breakpoint
CREATE TRIGGER issue_events_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON issue_events
 FOR EACH STATEMENT EXECUTE FUNCTION lip_forbid_change();
