ALTER TABLE "users" ADD COLUMN "phone" text;
--> statement-breakpoint
CREATE UNIQUE INDEX "users_phone_unique" ON "users" USING btree ("phone") WHERE "users"."phone" is not null;
--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_phone_nonempty" CHECK ("users"."phone" is null or length(trim("users"."phone")) > 0);
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "otp_verified_at" timestamp with time zone;
--> statement-breakpoint
CREATE TABLE "password_reset_otps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"channel" text NOT NULL,
	"destination" text NOT NULL,
	"code_hash" text NOT NULL,
	"salt" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "password_reset_otps_channel_valid" CHECK ("password_reset_otps"."channel" in ('EMAIL', 'PHONE')),
	CONSTRAINT "password_reset_otps_code_hash_sha256" CHECK ("password_reset_otps"."code_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "password_reset_otps_attempts_nonnegative" CHECK ("password_reset_otps"."attempts" >= 0)
);
--> statement-breakpoint
ALTER TABLE "password_reset_otps" ADD CONSTRAINT "password_reset_otps_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "password_reset_otps_user_created_idx" ON "password_reset_otps" USING btree ("user_id","created_at");
--> statement-breakpoint
CREATE INDEX "password_reset_otps_expires_idx" ON "password_reset_otps" USING btree ("expires_at");
