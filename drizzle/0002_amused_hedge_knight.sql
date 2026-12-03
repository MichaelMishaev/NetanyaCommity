CREATE TABLE "school" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"municipality_id" uuid NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_name_key" UNIQUE("municipality_id","name_key"),
	CONSTRAINT "school_id_municipality" UNIQUE("id","municipality_id"),
	CONSTRAINT "school_status" CHECK ("school"."status" IN ('active', 'archived')),
	CONSTRAINT "school_name_length" CHECK (char_length("school"."name") <= 80)
);
--> statement-breakpoint
ALTER TABLE "school" ADD CONSTRAINT "school_municipality_id_municipality_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."municipality"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "committee" ADD CONSTRAINT "committee_school_fk" FOREIGN KEY ("school_id","municipality_id") REFERENCES "public"."school"("id","municipality_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "committee_one_per_school_year" ON "committee" USING btree ("school_id","academic_year_id") WHERE school_id IS NOT NULL;--> statement-breakpoint
CREATE INDEX "membership_person_id_idx" ON "membership" USING btree ("person_id");