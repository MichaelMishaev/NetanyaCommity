import { suppliers as t } from '@/locales/he/suppliers';
import type { SupplierCategory, SupplierListItem } from '@/server/contracts';
import { categoryStyle } from './category-style';
import type { TypeEntry } from './TypeTiles';

/**
 * The types that have vendors, in the order of `categories`, then "עוד ספקים" (id `other`) for the vendors
 * without one. The vendors page and the home's card both count with this.
 */
export function typeEntries(suppliers: SupplierListItem[], categories: SupplierCategory[]): TypeEntry[] {
  const known = new Set(categories.map((type) => type.id));
  const entries: TypeEntry[] = categories
    .map((type) => ({
      id: type.id,
      name: type.name,
      ...categoryStyle(type),
      count: suppliers.filter((vendor) => vendor.categoryIds.includes(type.id)).length,
    }))
    .filter((entry) => entry.count > 0);
  const untyped = suppliers.filter((vendor) => !vendor.categoryIds.some((id) => known.has(id))).length;
  if (untyped > 0) {
    entries.push({ id: 'other', name: t.browse.other, ...categoryStyle({ icon: 'bag', hue: 'amber' }), count: untyped });
  }
  return entries;
}
