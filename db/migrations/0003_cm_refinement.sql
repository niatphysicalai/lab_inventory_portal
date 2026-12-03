ALTER TABLE "labs" DROP CONSTRAINT "labs_college_key_present";--> statement-breakpoint
ALTER TABLE "labs" ALTER COLUMN "college_key" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "shipments" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "labs" ADD CONSTRAINT "labs_college_key_present" CHECK ("labs"."college_key" is null or length(trim("labs"."college_key")) > 0);--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_note_length" CHECK ("shipments"."note" is null or length("shipments"."note") <= 500);--> statement-breakpoint
-- D-029: the shipment note is part of the movement record and cannot be changed after the shipment is created.
CREATE OR REPLACE FUNCTION shipments_note_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.note IS DISTINCT FROM OLD.note THEN
    RAISE EXCEPTION 'The shipment note cannot be changed.' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER shipments_note_immutable BEFORE UPDATE ON shipments
  FOR EACH ROW EXECUTE FUNCTION shipments_note_immutable();
