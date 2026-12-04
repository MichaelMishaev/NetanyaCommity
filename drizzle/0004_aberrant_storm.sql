CREATE TABLE "file_category" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"municipality_id" uuid NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "file_category_name_key" UNIQUE("municipality_id","name_key"),
	CONSTRAINT "file_category_id_municipality" UNIQUE("id","municipality_id"),
	CONSTRAINT "file_category_status" CHECK ("file_category"."status" IN ('active', 'archived')),
	CONSTRAINT "file_category_name_length" CHECK (char_length("file_category"."name") <= 60)
);--> statement-breakpoint
CREATE TABLE "library_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"municipality_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"academic_year_id" uuid,
	"title" text NOT NULL,
	"description" text,
	"visible" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "library_item_status" CHECK ("library_item"."status" IN ('active', 'archived')),
	CONSTRAINT "library_item_title_length" CHECK (char_length("library_item"."title") <= 120),
	CONSTRAINT "library_item_description_length" CHECK (char_length("library_item"."description") <= 500)
);--> statement-breakpoint
CREATE TABLE "library_version" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "library_version_number" UNIQUE("item_id","version")
);--> statement-breakpoint
CREATE TABLE "protocol" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"municipality_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"body" text,
	"file_id" uuid,
	"visible" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "protocol_event" UNIQUE("event_id"),
	CONSTRAINT "protocol_status" CHECK ("protocol"."status" IN ('active', 'archived')),
	CONSTRAINT "protocol_body_length" CHECK (char_length("protocol"."body") <= 50000),
	CONSTRAINT "protocol_content" CHECK ("protocol"."body" IS NOT NULL OR "protocol"."file_id" IS NOT NULL)
);--> statement-breakpoint
CREATE TABLE "protocol_revision" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"protocol_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"body" text,
	"file_id" uuid,
	"visible" boolean NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "protocol_revision_number" UNIQUE("protocol_id","revision"),
	CONSTRAINT "protocol_revision_status" CHECK ("protocol_revision"."status" IN ('active', 'archived')),
	CONSTRAINT "protocol_revision_body_length" CHECK (char_length("protocol_revision"."body") <= 50000)
);--> statement-breakpoint
CREATE TABLE "stored_file" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"municipality_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"original_name" text NOT NULL,
	"content_type" text NOT NULL,
	"size" integer NOT NULL,
	"sha256" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stored_file_storage_key" UNIQUE("storage_key"),
	CONSTRAINT "stored_file_id_municipality" UNIQUE("id","municipality_id"),
	CONSTRAINT "stored_file_original_name_length" CHECK (char_length("stored_file"."original_name") <= 200),
	CONSTRAINT "stored_file_size_positive" CHECK ("stored_file"."size" > 0)
);--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_id_municipality" UNIQUE("id","municipality_id");--> statement-breakpoint
ALTER TABLE "event_type" ADD COLUMN "requires_protocol" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "file_category" ADD CONSTRAINT "file_category_municipality_id_municipality_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."municipality"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_item" ADD CONSTRAINT "library_item_municipality_id_municipality_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."municipality"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_item" ADD CONSTRAINT "library_item_category_fk" FOREIGN KEY ("category_id","municipality_id") REFERENCES "public"."file_category"("id","municipality_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_item" ADD CONSTRAINT "library_item_academic_year_fk" FOREIGN KEY ("academic_year_id","municipality_id") REFERENCES "public"."academic_year"("id","municipality_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_version" ADD CONSTRAINT "library_version_item_id_library_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."library_item"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_version" ADD CONSTRAINT "library_version_file_id_stored_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."stored_file"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol" ADD CONSTRAINT "protocol_municipality_id_municipality_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."municipality"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol" ADD CONSTRAINT "protocol_event_fk" FOREIGN KEY ("event_id","municipality_id") REFERENCES "public"."event"("id","municipality_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol" ADD CONSTRAINT "protocol_file_fk" FOREIGN KEY ("file_id","municipality_id") REFERENCES "public"."stored_file"("id","municipality_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_revision" ADD CONSTRAINT "protocol_revision_protocol_id_protocol_id_fk" FOREIGN KEY ("protocol_id") REFERENCES "public"."protocol"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_revision" ADD CONSTRAINT "protocol_revision_file_id_stored_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."stored_file"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_municipality_id_municipality_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."municipality"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "library_item_category_idx" ON "library_item" USING btree ("municipality_id","category_id");--> statement-breakpoint
CREATE INDEX "library_version_file_id_idx" ON "library_version" USING btree ("file_id");--> statement-breakpoint
CREATE INDEX "protocol_municipality_id_idx" ON "protocol" USING btree ("municipality_id");--> statement-breakpoint
CREATE INDEX "protocol_file_id_idx" ON "protocol" USING btree ("file_id");