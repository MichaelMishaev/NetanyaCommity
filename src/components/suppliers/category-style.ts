import { HUES, type Hue } from '@/components/common/hues';
import type { IconName } from '@/components/common/Icon';
import type { CategoryHue, SupplierCategory } from '@/server/contracts';

const ICONS: readonly IconName[] = [
  'bag', 'building', 'camera', 'speaker', 'bulb', 'book', 'balloon', 'utensils', 'donut', 'star',
];
/** `HUES` is in this order (design.md §2). */
const HUE_ORDER: readonly CategoryHue[] = ['sky', 'leaf', 'lime', 'sun', 'amber', 'coral'];

/** A stored type's icon and colour; an icon the app does not know shows the vendors bag. */
export function categoryStyle(category: Pick<SupplierCategory, 'icon' | 'hue'>): { icon: IconName; hue: Hue } {
  return {
    icon: ICONS.find((name) => name === category.icon) ?? 'bag',
    hue: HUES[HUE_ORDER.indexOf(category.hue)] ?? HUES[0],
  };
}
