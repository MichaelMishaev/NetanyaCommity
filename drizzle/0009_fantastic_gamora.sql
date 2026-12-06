ALTER TABLE "protocol" ALTER COLUMN "event_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "protocol" ADD COLUMN "title" text;--> statement-breakpoint
ALTER TABLE "protocol" ADD COLUMN "held_on" date;--> statement-breakpoint
ALTER TABLE "protocol_revision" ADD COLUMN "title" text;--> statement-breakpoint
ALTER TABLE "protocol_revision" ADD COLUMN "held_on" date;--> statement-breakpoint
-- D-052: a protocol stands on its own. The ones that belonged to an event keep that event's title and day (in Israel).
UPDATE "protocol" p SET "title" = e."title", "held_on" = (e."starts_at" AT TIME ZONE 'Asia/Jerusalem')::date FROM "event" e WHERE e."id" = p."event_id";--> statement-breakpoint
UPDATE "protocol_revision" r SET "title" = p."title", "held_on" = p."held_on" FROM "protocol" p WHERE p."id" = r."protocol_id";--> statement-breakpoint
ALTER TABLE "protocol" ALTER COLUMN "title" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "protocol" ALTER COLUMN "held_on" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "protocol_revision" ALTER COLUMN "title" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "protocol_revision" ALTER COLUMN "held_on" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "protocol" ADD CONSTRAINT "protocol_title_length" CHECK (char_length("protocol"."title") BETWEEN 1 AND 120);
