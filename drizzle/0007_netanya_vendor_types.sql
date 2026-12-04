-- Production runs migrations only, so Netanya's vendor types (D-042) arrive here. A city with no row yet gets
-- them from the seed. `name_key` is nameKey(name). Safe to run again.
INSERT INTO "supplier_category" ("municipality_id", "name", "name_key", "icon", "hue", "sort_order")
SELECT "municipality"."id", t."name", t."name_key", t."icon", t."hue", t."sort_order"
FROM "municipality"
CROSS JOIN (VALUES
  ('מתנ״סים ואולמות', 'מתנ"סים ואולמות', 'building', 'sky', 1),
  ('צלמים ומגנטים', 'צלמים ומגנטים', 'camera', 'coral', 2),
  ('הגברה', 'הגברה', 'speaker', 'amber', 3),
  ('תאורה', 'תאורה', 'bulb', 'sun', 4),
  ('ספר מחזור', 'ספר מחזור', 'book', 'sky', 5),
  ('הפנינג ומתנפחים', 'הפנינג ומתנפחים', 'balloon', 'lime', 6),
  ('אוכל וקייטרינג', 'אוכל וקייטרינג', 'utensils', 'amber', 7),
  ('סופגניות', 'סופגניות', 'donut', 'sun', 8),
  ('ספקי תל״ן', 'ספקי תל"ן', 'star', 'coral', 9)
) AS t("name", "name_key", "icon", "hue", "sort_order")
WHERE "municipality"."slug" = 'netanya'
ON CONFLICT ("municipality_id", "name_key") DO NOTHING;
