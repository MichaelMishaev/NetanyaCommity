import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { LinkButton } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { Section } from '@/components/common/Section';
import { loadSupplierWithHistory } from '@/components/suppliers/data';
import { SaveNotice } from '@/components/suppliers/SaveNotice';
import { SupplierHistory } from '@/components/suppliers/SupplierHistory';
import { SupplierLoadError } from '@/components/suppliers/SupplierLoadError';
import { formatDateTimeIL } from '@/lib/datetime';
import { telHref } from '@/lib/phone';
import { suppliers as t } from '@/locales/he/suppliers';
import type { SupplierRevision } from '@/server/contracts';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string | string[]; unchanged?: string | string[] }>;
};

/** "הספק לא נמצא · …" for an unknown vendor (UX-P2); the same read as the page, once per request. */
export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  await connection();
  const { id } = await params;
  const state = await loadSupplierWithHistory(id);
  return { title: state.kind === 'not_found' ? t.meta.notFound : t.meta.detail };
}

/**
 * The result of the last save, from the address the save redirected to. A save that added the vendor has
 * only the creation in the history, so it reads "הספק נוסף"; an edit reads "השינוי נשמר".
 */
function saveNotice(query: Awaited<Props['searchParams']>, latest: SupplierRevision | undefined): string | null {
  if (query.saved !== undefined) return latest?.action === 'create' ? t.detail.added : t.detail.saved;
  if (query.unchanged !== undefined) return t.detail.unchanged;
  return null;
}

/** One vendor: details, "עריכה", the result of the last save, when it last changed, and the change history. */
export default async function SupplierPage({ params, searchParams }: Props) {
  await connection();
  const { id } = await params;
  const query = await searchParams;
  const state = await loadSupplierWithHistory(id);
  if (state.kind === 'not_found') notFound();
  if (state.kind === 'error') return <SupplierLoadError />;

  const { supplier, revisions } = state.data;
  const latest = revisions[0];
  const notice = saveNotice(query, latest);

  return (
    <PageShell back={{ href: '/suppliers', label: t.back }}>
      <h1 className="text-large-title font-bold">{supplier.name}</h1>
      {notice && <SaveNotice text={notice} />}
      <div className="grid gap-1">
        <Card className="grid gap-3 p-4">
          <dl className="grid gap-3">
            <div className="grid gap-0.5">
              <dt className="text-footnote font-semibold text-label-3">{t.detail.addressLabel}</dt>
              <dd className="text-body">{supplier.address ?? t.list.noAddress}</dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-footnote font-semibold text-label-3">{t.detail.phoneLabel}</dt>
              <dd className="text-body">
                {supplier.phone === null ? (
                  t.list.noPhone
                ) : (
                  <a
                    href={telHref(supplier.phone)}
                    dir="ltr"
                    className="inline-flex min-h-11 items-center font-semibold text-tint-ink underline"
                  >
                    {supplier.phone}
                  </a>
                )}
              </dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-2">
            <LinkButton href={`/suppliers/${supplier.id}/edit`} variant="gray">
              {t.detail.edit}
            </LinkButton>
          </div>
        </Card>
        {/* The trust cue of an open list (UX-S7): when the details last changed, and by whom. */}
        {latest && (
          <a
            href="#history"
            className="inline-flex min-h-11 items-center justify-self-start px-1 text-subhead text-tint-ink underline-offset-2 hover:underline"
          >
            <span>
              {t.detail.lastUpdated}
              {formatDateTimeIL(latest.createdAt)}
              {t.history.metaSeparator}
              <bdi>{latest.editorName ?? t.history.anonymous}</bdi>
            </span>
          </a>
        )}
      </div>
      <Section id="history" title={t.history.title}>
        <Card>
          <SupplierHistory revisions={revisions} />
        </Card>
      </Section>
    </PageShell>
  );
}
