import { createCn } from 'cn/config';

/**
 * The project's one class-merging helper (shadcn's `cn` package), told about the design tokens in
 * src/app/globals.css. The default reads unknown `text-*` classes as colours, so
 * `cn('text-body text-label-2')` would drop the font size. Add a token group here when globals.css
 * gains one.
 */
export const cn = createCn({
  extend: {
    theme: {
      text: ['large-title', 'section', 'headline', 'body', 'subhead', 'footnote', 'caption'],
      radius: ['card', 'tabbar', 'menu', 'sheet', 'tile', 'square'],
      shadow: ['glass', 'primary', 'pill', 'outline'],
      container: ['phone', 'tablet', 'desktop'],
    },
  },
});
