import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Icon, type IconName } from '@/components/common/Icon';
import { HUES, type Hue } from '@/components/common/hues';
import { home } from '@/locales/he/home';

const t = home.head;

type Shortcut = { href: string; label: string; icon: IconName; hue: Hue };

// Topic shortcuts in page order, only for topics with data (D-018). Each is in one of the logo's colours
// (D-022): sky, sun and amber, so neighbours differ; green and lime are kept for small accents (D-023).
const SHORTCUTS: readonly Shortcut[] = [
  { href: '#leadership', label: t.shortcuts.leadership, icon: 'people', hue: HUES[0] },
  { href: '#bylaws', label: t.shortcuts.bylaws, icon: 'doc', hue: HUES[3] },
  { href: '/suppliers', label: t.shortcuts.suppliers, icon: 'bag', hue: HUES[4] },
];

function ShortcutLink({ shortcut }: { shortcut: Shortcut }) {
  // Three share a phone's width, so the icon sits above the word; from 768px, and when they stack for
  // large text, beside it.
  const className = cn(
    'press flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-chip px-2 py-2.5 text-center text-subhead font-semibold shadow-float ring-1 select-none ring-inset narrow:flex-row narrow:justify-start narrow:gap-2.5 narrow:px-3 narrow:text-body md:flex-row md:justify-start md:gap-2.5 md:px-3 md:text-body',
    shortcut.hue.soft,
    shortcut.hue.rim,
  );
  const content: ReactNode = (
    <>
      <span className={cn('grid size-9 shrink-0 place-items-center rounded-full bg-card', shortcut.hue.ink)}>
        <Icon name={shortcut.icon} className="size-5" />
      </span>
      {shortcut.label}
    </>
  );
  return shortcut.href.startsWith('#') ? (
    <a href={shortcut.href} className={className}>
      {content}
    </a>
  ) : (
    <Link href={shortcut.href} className={className}>
      {content}
    </Link>
  );
}

type PageHeadProps = {
  /** Left out when unknown (the database could not be read). */
  municipalityName: string | null;
  yearLabel: string | null;
};

/**
 * The masthead (design.md §7 "Page head", D-019, D-022), in the logo's colours: on a white surface, the
 * logo's five colours as arcs in the corner and as a ribbon; the organisation line with the organisation
 * in the action blue and the city in the logo's red; the large title in black (D-023); the lead.
 * The topic shortcuts are soft-coloured controls resting on its lower edge. On phones it runs edge to edge
 * under the top bar. The year is plain text: it is not a menu yet, so it does not look like a control.
 * Rendered in the page's HTML, so it reads the same without JavaScript; its entrance is CSS alone.
 */
export function PageHead({ municipalityName, yearLabel }: PageHeadProps) {
  const details = [
    municipalityName === null ? null : { text: municipalityName, tone: 'text-events' },
    yearLabel === null ? null : { text: t.year(yearLabel), tone: '' },
  ].filter((detail): detail is { text: string; tone: string } => detail !== null);
  return (
    // mb-7 makes room for the shortcuts, which hang 28px below the surface. --hero times the arcs' drift.
    <section aria-labelledby="page-title" className="hero-frame mb-7 [view-timeline-inset:0px] [view-timeline-name:--hero]">
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden rounded-[inherit] bg-card shadow-hero">
        {/* Both are centred on the corner, so only quarter arcs show; no text reaches them. One span per ring. */}
        <span className="hero-glow absolute -end-32 -top-32 size-64" />
        <span className="arcs arcs-motion absolute -end-21 -top-21 size-42 md:-end-35 md:-top-35 md:size-70">
          <span />
          <span />
          <span />
          <span />
          <span />
        </span>
      </div>
      <div className="relative">
        <span aria-hidden="true" className="ribbon enter" />
        <p className="enter mt-3 text-subhead font-semibold text-label-2 [--enter-i:1]">
          <span className="text-tint-ink">{t.organisation}</span>
          {details.map((detail) => (
            <span key={detail.text}>
              {t.organisationSeparator}
              <span className={cn('whitespace-nowrap', detail.tone)}>{detail.text}</span>
            </span>
          ))}
        </p>
        <h1 id="page-title" className="enter mt-1 text-large-title font-bold [--enter-i:2] md:text-display">
          {t.title}
        </h1>
        <p className="enter mt-2.5 max-w-[62ch] text-subhead leading-[1.55] text-label-2 [--enter-i:3]">{t.lead}</p>
      </div>
      <nav
        aria-label={t.shortcutsLabel}
        className="enter relative mt-5 -mb-7 grid grid-cols-3 gap-2 [--enter-i:4] narrow:grid-cols-1 md:max-w-[34rem] md:gap-2.5"
      >
        {SHORTCUTS.map((shortcut) => (
          <ShortcutLink key={shortcut.href} shortcut={shortcut} />
        ))}
      </nav>
    </section>
  );
}
