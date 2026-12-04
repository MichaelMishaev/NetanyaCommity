import type { Metadata } from 'next';
import Link from 'next/link';
import { Button, LinkButton } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { Icon, type IconName } from '@/components/common/Icon';
import { PageShell } from '@/components/common/PageShell';
import { Section } from '@/components/common/Section';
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
        className="flex min-h-18 items-center gap-3.5 px-4 py-3 active:bg-fill"
      >
        <span aria-hidden="true" className={cn('grid size-11 shrink-0 place-items-center rounded-tile text-white', colour)}>
          <Icon name={icon} className="size-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span id={`${id}-name`} className="block text-headline font-bold text-balance">
            {title}
          </span>
          <span id={`${id}-about`} className="block text-subhead leading-[1.35] text-balance text-label-3">
            {about}
          </span>
        </span>
        <Icon name="chevron" className="size-4 text-gray" />
      </Link>
    </li>
  );
}

function Destinations({ id, title, items }: { id: string; title: string; items: readonly Destination[] }) {
  return (
    <Section id={id} title={title}>
      <Card className="overflow-hidden">
        <ul className="list-none">
          {items.map((item) => (
            <DestinationRow key={item.id} {...item} />
          ))}
        </ul>
      </Card>
    </Section>
  );
}

/** The admin area: where to go to edit each part of the site (D-029, D-032), and signing out. */
export default async function AdminPage() {
  await requireAdmin();
  return (
    <PageShell back={{ href: '/', label: t.back }}>
      <div className="grid w-full max-w-phone gap-5.5 self-center">
        <div className="grid gap-1">
          <h1 className="text-large-title font-bold">{t.home.title}</h1>
          <p className="text-body text-label-2">{t.home.lead}</p>
        </div>
        <Destinations id="admin-people" title={t.home.people} items={PEOPLE} />
        <Destinations id="admin-content" title={t.home.content} items={CONTENT} />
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
    </PageShell>
  );
}
