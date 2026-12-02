CREATE TABLE "academic_year" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"municipality_id" uuid NOT NULL,
	"label" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"is_current" boolean DEFAULT false NOT NULL,
	CONSTRAINT "academic_year_label" UNIQUE("municipality_id","label"),
	CONSTRAINT "academic_year_id_municipality" UNIQUE("id","municipality_id")
);
--> statement-breakpoint
CREATE TABLE "committee" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"municipality_id" uuid NOT NULL,
	"academic_year_id" uuid NOT NULL,
	"school_id" uuid,
	"scope" text NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "committee_scope" CHECK ("committee"."scope" IN ('citywide', 'school'))
);
--> statement-breakpoint
CREATE TABLE "membership" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"committee_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"position_title" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"effective_from" date,
	"effective_to" date,
	"status" text DEFAULT 'active' NOT NULL,
	CONSTRAINT "membership_status" CHECK ("membership"."status" IN ('active', 'former'))
);
--> statement-breakpoint
CREATE TABLE "municipality" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "municipality_slug" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "person" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"municipality_id" uuid NOT NULL,
	"full_name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "supplier" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"municipality_id" uuid NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"address" text,
	"phone" text,
	"status" text DEFAULT 'active' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supplier_name_key" UNIQUE("municipality_id","name_key"),
	CONSTRAINT "supplier_status" CHECK ("supplier"."status" IN ('active', 'archived')),
	CONSTRAINT "supplier_phone_format" CHECK ("supplier"."phone" IS NULL OR "supplier"."phone" ~ '^(0[23489]-[0-9]{7}|0[57][0-9]-[0-9]{7}|1-(599|700|800|801)-[0-9]{3}-[0-9]{3}|\*[0-9]{4})$'),
	CONSTRAINT "supplier_name_length" CHECK (char_length("supplier"."name") <= 120),
	CONSTRAINT "supplier_address_length" CHECK (char_length("supplier"."address") <= 200),
	CONSTRAINT "supplier_phone_length" CHECK (char_length("supplier"."phone") <= 30)
);
--> statement-breakpoint
CREATE TABLE "supplier_revision" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"supplier_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"action" text NOT NULL,
	"name" text NOT NULL,
	"address" text,
	"phone" text,
	"editor_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supplier_revision_number" UNIQUE("supplier_id","revision"),
	CONSTRAINT "supplier_revision_action" CHECK ("supplier_revision"."action" IN ('create', 'update')),
	CONSTRAINT "supplier_revision_phone_format" CHECK ("supplier_revision"."phone" IS NULL OR "supplier_revision"."phone" ~ '^(0[23489]-[0-9]{7}|0[57][0-9]-[0-9]{7}|1-(599|700|800|801)-[0-9]{3}-[0-9]{3}|\*[0-9]{4})$'),
	CONSTRAINT "supplier_revision_name_length" CHECK (char_length("supplier_revision"."name") <= 120),
	CONSTRAINT "supplier_revision_address_length" CHECK (char_length("supplier_revision"."address") <= 200),
	CONSTRAINT "supplier_revision_phone_length" CHECK (char_length("supplier_revision"."phone") <= 30),
	CONSTRAINT "supplier_revision_editor_name_length" CHECK (char_length("supplier_revision"."editor_name") <= 60)
);
--> statement-breakpoint
ALTER TABLE "academic_year" ADD CONSTRAINT "academic_year_municipality_id_municipality_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."municipality"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "committee" ADD CONSTRAINT "committee_municipality_id_municipality_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."municipality"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "committee" ADD CONSTRAINT "committee_academic_year_fk" FOREIGN KEY ("academic_year_id","municipality_id") REFERENCES "public"."academic_year"("id","municipality_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership" ADD CONSTRAINT "membership_committee_id_committee_id_fk" FOREIGN KEY ("committee_id") REFERENCES "public"."committee"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership" ADD CONSTRAINT "membership_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person" ADD CONSTRAINT "person_municipality_id_municipality_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."municipality"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier" ADD CONSTRAINT "supplier_municipality_id_municipality_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."municipality"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_revision" ADD CONSTRAINT "supplier_revision_supplier_id_supplier_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."supplier"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "academic_year_one_current" ON "academic_year" USING btree ("municipality_id") WHERE is_current;--> statement-breakpoint
CREATE UNIQUE INDEX "committee_one_citywide" ON "committee" USING btree ("municipality_id","academic_year_id") WHERE scope = 'citywide';--> statement-breakpoint
CREATE INDEX "committee_academic_year_id_idx" ON "committee" USING btree ("academic_year_id");--> statement-breakpoint
CREATE INDEX "membership_committee_id_idx" ON "membership" USING btree ("committee_id");--> statement-breakpoint
CREATE INDEX "supplier_revision_supplier_id_idx" ON "supplier_revision" USING btree ("supplier_id");