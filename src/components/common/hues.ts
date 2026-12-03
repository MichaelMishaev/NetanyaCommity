/**
 * The logo's colours as class sets (design.md §2, D-022): a soft fill, the ink of the same hue for text
 * and icons on it, and a rim in the bright colour. In the order of the logo's figures, then its red
 * waves. The class names are written out in full so Tailwind finds them.
 */
export const HUES = [
  { soft: 'bg-sky-soft', ink: 'text-sky-ink', rim: 'ring-sky/45' },
  { soft: 'bg-leaf-soft', ink: 'text-leaf-ink', rim: 'ring-leaf/45' },
  { soft: 'bg-lime-soft', ink: 'text-lime-ink', rim: 'ring-lime/70' },
  { soft: 'bg-sun-soft', ink: 'text-sun-ink', rim: 'ring-sun/80' },
  { soft: 'bg-amber-soft', ink: 'text-amber-ink', rim: 'ring-amber/45' },
  { soft: 'bg-coral-soft', ink: 'text-coral-ink', rim: 'ring-coral/35' },
] as const;

export type Hue = (typeof HUES)[number];

/** The hue for a position in a list; it wraps round, so any number of items is coloured. */
export function hueAt(index: number): Hue {
  const count = HUES.length;
  return HUES[((index % count) + count) % count] ?? HUES[0];
}
