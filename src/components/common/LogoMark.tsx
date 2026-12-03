import type { CSSProperties } from 'react';
import { preload } from 'react-dom';

/** One file, six frames side by side: the figures in the logo's order (sky to amber), then the waves. */
const SPRITE = '/logo-mark-layers.webp';
const LAYERS = [0, 1, 2, 3, 4, 5] as const;

/**
 * The logo's mark (design.md §7 "Top bar", D-025): the figures and waves without the name, which is unreadable
 * this small. Each is its own layer so it can move on its own (D-026). Decorative: the link around it is named.
 */
export function LogoMark() {
  // A background image is otherwise found only once the CSS applies, leaving the circle empty for a moment.
  preload(SPRITE, { as: 'image' });
  return (
    <span aria-hidden="true" className="logo-mark size-13">
      {LAYERS.map((layer) => (
        <span key={layer} style={{ '--layer': layer } as CSSProperties} />
      ))}
    </span>
  );
}
