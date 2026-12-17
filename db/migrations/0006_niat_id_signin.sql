ALTER TABLE "users" DROP CONSTRAINT "users_staff_have_email";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "niat_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "users_niat_id_unique" ON "users" USING btree (lower("niat_id")) WHERE "users"."niat_id" is not null;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_niat_id_nonempty" CHECK ("users"."niat_id" is null or length(trim("users"."niat_id")) > 0);