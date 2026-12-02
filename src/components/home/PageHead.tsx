import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Icon, type IconName } from '@/components/common/Icon';
import { home } from '@/locales/he/home';

const t = home.head;

type Shortcut = { href: string; label: string; icon: IconName; tone: string };

// Topic circles in page order, only for topics with data (D-018). The leadership circle takes the
// people icon and the colours the mock gave it.
const SHORTCUTS: readonly Shortcut[] = [
  { href: '#leadership', label: t.shortcuts.leadership, icon: 'people', tone: 'bg-purchases-soft text-purchases-ink' },
  { href: '/suppliers', label: t.shortcuts.suppliers, icon: 'bag', tone: 'bg-suppliers-soft text-suppliers-ink' },
];

function ShortcutLink({ shortcut }: { shortcut: Shortcut }) {
  const className =
    'press flex min-h-11 flex-col items-center gap-1.5 text-center text-caption leading-[1.25] font-medium select-none';
  const content: ReactNode = (
    <>
      <span className={cn('grid size-13 place-items-center rounded-full', shortcut.tone)}>
        <Icon name={shortcut.icon} className="size-6.5" />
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
 * Large title, organisation line (organisation · city · school year), lead and topic shortcuts
 * (design.md §7 "Page head"). The year is plain text: it is not a menu yet, so it does not look like a
 * control. Rendered in the page's HTML, so it reads the same without JavaScript.
 */
export function PageHead({ municipalityName, yearLabel }: PageHeadProps) {
  const details = [municipalityName, yearLabel === null ? null : t.year(yearLabel)].filter(
    (detail): detail is string => detail !== null,
  );
  return (
    <section aria-labelledby="page-title">
      <h1 id="page-title" className="text-large-title font-bold">
        {t.title}
      </h1>
      <p className="mt-0.5 text-subhead font-semibold text-label-2">
        {t.organisation}
        {details.map((detail) => (
          <span key={detail}>
            {t.organisationSeparator}
            <span className="whitespace-nowrap">{detail}</span>
          </span>
        ))}
      </p>
      <p className="mt-3 max-w-[62ch] text-subhead leading-[1.55] text-label-2">{t.lead}</p>
      <nav
        aria-label={t.shortcutsLabel}
        className="mt-4.5 grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-x-1 gap-y-3 lg:max-w-phone"
      >
        {SHORTCUTS.map((shortcut) => (
          <ShortcutLink key={shortcut.href} shortcut={shortcut} />
        ))}
      </nav>
    </section>
  );
}
