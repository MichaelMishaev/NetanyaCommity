import type { Metadata } from 'next';
import Link from 'next/link';
import { day } from '@/components/admin/day';
import { LinkButton } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { errorMessage } from '@/components/protocols/error-message';
import { getDb } from '@/db/client';
import { admin } from '@/locales/he/admin';
import { protocols } from '@/locales/he/protocols';
import { requireAdmin } from '@/server/admin/guard';
import { listProtocols, type ProtocolItem } from '@/server/admin/protocols/service';
import { resolveMunicipality } from '@/server/municipality';

const t = protocols.admin;

export const metadata: Metadata = { title: t.metaTitle, robots: { index: false, follow: false } };

/** A protocol's marks, in words: whether the public sees it, and whether it has a file. */
function marks({ archived, visible, hasFile }: ProtocolItem): string {
  return [archived ? t.archived : visible ? t.visible : t.hidden, hasFile ? t.hasFile : null]
    .filter((mark) => mark !== null)
    .join(' · ');
}

/**
 * The protocols (D-052), newest day first, each with its state. An upload that could not be saved lands here with
 * `?error=`.
 */
export default async function AdminProtocolsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  await requireAdmin();
  const error = errorMessage((await searchParams).error);
  const db = getDb();
  const municipality = await resolveMunicipality(db);
  const list = await listProtocols(db, municipality.id);

  return (
    <PageShell back={{ href: '/admin', label: admin.home.title }}>
      <div className="grid w-full max-w-tablet gap-5.5 self-center">
        <h1 className="text-large-title font-bold">{t.title}</h1>
        {error && (
          <p role="alert" className="rounded-tile bg-bad-bg px-4 py-3 text-subhead font-semibold text-bad">
            {t.notSaved} {error}
          </p>
        )}
        <LinkButton href="/admin/protocols/new" variant="primary">
          {t.newProtocol}
        </LinkButton>
        {list.length > 0 ? (
          <Card>
            <ul className="list-none divide-y divide-separator">
              {list.map((entry) => (
                <li key={entry.id} className="px-4 py-2">
                  <Link
                    href={`/admin/protocols/${entry.id}`}
                    className="press flex min-h-11 max-w-full min-w-11 items-center text-body font-semibold wrap-anywhere text-tint-ink"
                  >
                    {entry.title}
                  </Link>
                  <p className="text-subhead wrap-anywhere text-label-3">
                    <time dateTime={entry.date}>{day(entry.date)}</time>
                  </p>
                  <p className="text-subhead font-semibold">{marks(entry)}</p>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <Card className="grid justify-items-start gap-2 p-4">
            <p>{t.empty}</p>
            <p className="text-subhead text-label-2">{t.emptyHint}</p>
          </Card>
        )}
      </div>
    </PageShell>
  );
}
