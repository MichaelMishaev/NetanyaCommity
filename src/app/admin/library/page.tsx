import type { Metadata } from 'next';
import Link from 'next/link';
import { LinkButton } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { Section } from '@/components/common/Section';
import { fileKind, fileSize } from '@/components/library/format';
import { getDb } from '@/db/client';
import { admin } from '@/locales/he/admin';
import { libraryAdmin as t } from '@/locales/he/library';
import { requireAdmin } from '@/server/admin/guard';
import { listAdminLibrary, type AdminLibraryItem } from '@/server/admin/library/service';
import { resolveMunicipality } from '@/server/municipality';

export const metadata: Metadata = { title: t.metaTitle, robots: { index: false, follow: false } };

function ItemList({ items }: { items: readonly AdminLibraryItem[] }) {
  return (
    <Card>
      <ul className="list-none divide-y divide-separator">
        {items.map((item) => (
          <li key={item.id} className="px-4 py-2">
            <Link
              href={`/admin/library/${item.id}`}
              className="press flex min-h-11 max-w-full min-w-11 items-center text-body font-semibold wrap-anywhere text-tint-ink"
            >
              {item.title}
            </Link>
            <p className="text-subhead wrap-anywhere text-label-3">
              {item.categoryName}
              {' · '}
              <span dir="ltr">{fileKind(item.file.name)}</span>
              {' · '}
              <span dir="ltr">{fileSize(item.file.size)}</span>
            </p>
            <p className="text-subhead font-semibold">{item.visible ? t.visible : t.hidden}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Every file of the library, hidden ones included; the archived ones apart. */
export default async function AdminLibraryPage() {
  await requireAdmin();
  const db = getDb();
  const municipality = await resolveMunicipality(db);
  const items = await listAdminLibrary(db, municipality.id);
  const active = items.filter((item) => !item.archived);
  const archived = items.filter((item) => item.archived);

  return (
    <PageShell back={{ href: '/admin', label: admin.home.title }}>
      <div className="grid w-full max-w-tablet gap-5.5 self-center">
        <h1 className="text-large-title font-bold">{t.title}</h1>
        <div className="grid gap-3 md:grid-cols-2">
          <LinkButton href="/admin/library/new" variant="primary">
            {t.add}
          </LinkButton>
          <LinkButton href="/admin/library/categories" variant="gray" className="min-h-[50px]">
            {t.categories}
          </LinkButton>
        </div>

        {active.length > 0 ? (
          <ItemList items={active} />
        ) : (
          archived.length === 0 && (
            <Card className="p-4">
              <p>{t.empty}</p>
            </Card>
          )
        )}

        {archived.length > 0 && (
          <Section id="archived-files" title={t.archivedTitle}>
            <ItemList items={archived} />
          </Section>
        )}
      </div>
    </PageShell>
  );
}
