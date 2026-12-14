import type { Metadata } from 'next';
import Link from 'next/link';
import { Button, LinkButton } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { Icon, type IconName } from '@/components/common/Icon';
import { PageShell } from '@/components/common/PageShell';
import { cn } from '@/lib/utils';
import { admin as t } from '@/locales/he/admin';
import { suppliers } from '@/locales/he/suppliers';
import { signOutAction } from '@/server/admin/actions';
import { requireAdmin } from '@/server/admin/guard';

export const metadata: Metadata = { title: t.home.metaTitle, robots: { index: false, follow: false } };

type Destination = { id: string; href: string; icon: IconName; colour: string; title: string; about: string };

const PEOPLE: readonly Destination[] = [
  {
    id: 'leadership',
    href: '/admin/leadership',
    icon: 'people',
    colour: 'bg-schools',
    title: t.leadership.title,
    about: t.home.about.leadership,
  },
  {
    id: 'schools',
    href: '/admin/schools',
    icon: 'school',
    colour: 'bg-purchases',
    title: t.schools.title,
    about: t.home.about.schools,
  },
];

const CONTENT: readonly Destination[] = [
  {
    id: 'events',
    href: '/admin/events',
    icon: 'calendar',
    colour: 'bg-events',
    title: t.events.title,
    about: t.home.about.events,
  },
  {
    id: 'protocols',
    href: '/admin/protocols',
    icon: 'clipboard',
    colour: 'bg-label-2',
    title: t.protocolsLink,
    about: t.home.about.protocols,
  },
  {
    id: 'library',
    href: '/admin/library',
    icon: 'folder',
    colour: 'bg-documents',
    title: t.libraryLink,
    about: t.home.about.library,
  },
];

/**
 * One destination: a coloured icon, its name, what is edited there and a chevron, the whole row a link. The link is
 * named by the title alone and described by the line under it.
 */
function DestinationRow({ id, href, icon, colour, title, about }: Destination) {
  return (
    <li className="border-separator not-first:border-t-[0.5px]">
      <Link
        href={href}
        aria-labelledby={`${id}-name`}
        aria-describedby={`${id}-about`}
        className="flex min-h-15 items-center gap-2.5 px-3 py-2 active:bg-fill md:min-h-18 md:gap-3.5 md:px-4 md:py-3"
      >
        <span aria-hidden="true" className={cn('grid size-8 shrink-0 place-items-center rounded-lg text-white md:size-11 md:rounded-tile', colour)}>
          <Icon name={icon} className="size-4.5 md:size-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span id={`${id}-name`} className="block text-body font-semibold wrap-anywhere md:text-headline md:font-bold">
            {title}
          </span>
          <span id={`${id}-about`} className="sr-only text-subhead leading-[1.35] text-label-3 md:not-sr-only md:block">
            {about}
          </span>
        </span>
        <Icon name="chevron" className="size-3.5 shrink-0 text-gray md:size-4" />
      </Link>
    </li>
  );
}

function Destinations({ id, title, items }: { id: string; title: string; items: readonly Destination[] }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="grid min-w-0 gap-1.5 md:gap-2">
      <h2 id={`${id}-title`} className="px-1 text-subhead font-bold text-label-2 md:text-section md:text-label">
        {title}
      </h2>
      <Card className="overflow-hidden rounded-tile md:rounded-card">
        <ul className="list-none">
          {items.map((item) => (
            <DestinationRow key={item.id} {...item} />
          ))}
        </ul>
      </Card>
    </section>
  );
}

/** The admin area: where to go to edit each part of the site (D-029, D-032), and signing out. */
export default async function AdminPage() {
  await requireAdmin();
  return (
    <PageShell back={{ href: '/', label: t.back }}>
      <div className="grid w-full max-w-phone gap-3.5 self-center md:gap-5.5">
        <div className="grid gap-1">
          <h1 className="text-[1.75rem] leading-tight font-bold md:text-large-title">{t.home.title}</h1>
          <p className="sr-only text-body text-label-2 md:not-sr-only">{t.home.lead}</p>
        </div>
        <Destinations id="admin-people" title={t.home.people} items={PEOPLE} />
        <Destinations id="admin-content" title={t.home.content} items={CONTENT} />
        <div className="grid grid-cols-2 gap-2 md:grid-cols-1 md:gap-5.5">
          <LinkButton href="/admin/suppliers" variant="gray">
            {suppliers.admin.title}
          </LinkButton>
          <form action={signOutAction} className="grid">
            <Button type="submit" variant="gray">
              <Icon name="signOut" />
              {t.home.signOut}
            </Button>
          </form>
        </div>
      </div>
    </PageShell>
  );
}
