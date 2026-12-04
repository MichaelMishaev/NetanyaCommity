CREATE TABLE "supplier_category" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"municipality_id" uuid NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"icon" text DEFAULT 'bag' NOT NULL,
	"hue" text DEFAULT 'amber' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supplier_category_name_key" UNIQUE("municipality_id","name_key"),
	CONSTRAINT "supplier_category_id_municipality" UNIQUE("id","municipality_id"),
	CONSTRAINT "supplier_category_status" CHECK ("supplier_category"."status" IN ('active', 'archived')),
	CONSTRAINT "supplier_category_hue" CHECK ("supplier_category"."hue" IN ('sky', 'leaf', 'lime', 'sun', 'amber', 'coral')),
	CONSTRAINT "supplier_category_name_length" CHECK (char_length("supplier_category"."name") <= 40)
);--> statement-breakpoint
CREATE TABLE "supplier_category_link" (
	"supplier_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"municipality_id" uuid NOT NULL,
	CONSTRAINT "supplier_category_link_pk" PRIMARY KEY("supplier_id","category_id")
);--> statement-breakpoint
ALTER TABLE "supplier" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "supplier_revision" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "supplier_revision" ADD COLUMN "category_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "supplier_category" ADD CONSTRAINT "supplier_category_municipality_id_municipality_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."municipality"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier" ADD CONSTRAINT "supplier_id_municipality" UNIQUE("id","municipality_id");--> statement-breakpoint
ALTER TABLE "supplier_category_link" ADD CONSTRAINT "supplier_category_link_supplier_fk" FOREIGN KEY ("supplier_id","municipality_id") REFERENCES "public"."supplier"("id","municipality_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_category_link" ADD CONSTRAINT "supplier_category_link_category_fk" FOREIGN KEY ("category_id","municipality_id") REFERENCES "public"."supplier_category"("id","municipality_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "supplier_category_link_category_idx" ON "supplier_category_link" USING btree ("category_id");--> statement-breakpoint
ALTER TABLE "supplier" ADD CONSTRAINT "supplier_note_length" CHECK (char_length("supplier"."note") <= 140);--> statement-breakpoint
ALTER TABLE "supplier_revision" ADD CONSTRAINT "supplier_revision_note_length" CHECK (char_length("supplier_revision"."note") <= 140);