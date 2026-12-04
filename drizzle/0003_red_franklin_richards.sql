CREATE TABLE "event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"municipality_id" uuid NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"type_id" uuid NOT NULL,
	"school_id" uuid,
	"title" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"place" text,
	"description" text,
	"contact" text,
	"representative" text DEFAULT 'missing' NOT NULL,
	"status" text DEFAULT 'scheduled' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_ends_after_start" CHECK ("event"."ends_at" > "event"."starts_at"),
	CONSTRAINT "event_representative" CHECK ("event"."representative" IN ('missing', 'assigned', 'confirmed')),
	CONSTRAINT "event_status" CHECK ("event"."status" IN ('scheduled', 'changed', 'cancelled')),
	CONSTRAINT "event_title_length" CHECK (char_length("event"."title") <= 120),
	CONSTRAINT "event_place_length" CHECK (char_length("event"."place") <= 120),
	CONSTRAINT "event_description_length" CHECK (char_length("event"."description") <= 1000),
	CONSTRAINT "event_contact_length" CHECK (char_length("event"."contact") <= 120)
);
--> statement-breakpoint
CREATE TABLE "event_type" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"municipality_id" uuid NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_type_name_key" UNIQUE("municipality_id","name_key"),
	CONSTRAINT "event_type_id_municipality" UNIQUE("id","municipality_id"),
	CONSTRAINT "event_type_status" CHECK ("event_type"."status" IN ('active', 'archived')),
	CONSTRAINT "event_type_name_length" CHECK (char_length("event_type"."name") <= 60)
);
--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_municipality_id_municipality_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."municipality"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_type_fk" FOREIGN KEY ("type_id","municipality_id") REFERENCES "public"."event_type"("id","municipality_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_academic_year_fk" FOREIGN KEY ("academic_year_id","municipality_id") REFERENCES "public"."academic_year"("id","municipality_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_school_fk" FOREIGN KEY ("school_id","municipality_id") REFERENCES "public"."school"("id","municipality_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_type" ADD CONSTRAINT "event_type_municipality_id_municipality_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."municipality"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_year_starts_idx" ON "event" USING btree ("municipality_id","academic_year_id","starts_at");