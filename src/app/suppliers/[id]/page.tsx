import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { LinkButton } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { loadCategories, loadSupplier } from '@/components/suppliers/data';
import { SaveNotice } from '@/components/suppliers/SaveNotice';
import { SupplierLoadError } from '@/components/suppliers/SupplierLoadError';
import { telHref } from '@/lib/phone';
import { suppliers as t } from '@/locales/he/suppliers';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string | string[]; unchanged?: string | string[] }>;
};

/** "הספק לא נמצא · …" for an unknown vendor (UX-P2); the same read as the page, once per request. */
export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  await connection();
  const { id } = await params;
  const state = await loadSupplier(id);
  return { title: state.kind === 'not_found' ? t.meta.notFound : t.meta.detail };
}

function saveNotice(query: Awaited<Props['searchParams']>, version: number): string | null {
  if (query.saved !== undefined) return version === 1 ? t.detail.added : t.detail.saved;
  if (query.unchanged !== undefined) return t.detail.unchanged;
  return null;
}

/** Public details for the current vendor. */
export default async function SupplierPage({ params, searchParams }: Props) {
  await connection();
  const { id } = await params;
  const query = await searchParams;
  const state = await loadSupplier(id);
  if (state.kind === 'not_found') notFound();
  if (state.kind === 'error') return <SupplierLoadError />;

  const supplier = state.data;
  const notice = saveNotice(query, supplier.version);
  // A failed read of the type names leaves the types out; the vendor's details still show.
  const types = supplier.categoryIds.length > 0 ? await loadCategories() : null;
  const named = types?.kind === 'ok' ? types.data.filter((type) => supplier.categoryIds.includes(type.id)) : [];

  return (
    <PageShell back={{ href: '/suppliers', label: t.back }}>
      <h1 className="text-large-title font-bold">{supplier.name}</h1>
      {notice && <SaveNotice text={notice} />}
      <Card className="grid gap-3 p-4">
        <dl className="grid gap-3">
          {supplier.note && (
            <div className="grid gap-0.5">
              <dt className="text-footnote font-semibold text-label-3">{t.detail.noteLabel}</dt>
              <dd className="text-body wrap-break-word">{supplier.note}</dd>
            </div>
          )}
          {named.length > 0 && (
            <div className="grid gap-0.5">
              <dt className="text-footnote font-semibold text-label-3">{t.detail.typesLabel}</dt>
              <dd className="flex flex-wrap gap-x-3">
                {named.map((type) => (
                  <Link
                    key={type.id}
                    href={`/suppliers/types/${type.id}`}
                    className="inline-flex min-h-11 items-center font-semibold text-tint-ink underline"
                  >
                    {type.name}
                  </Link>
                ))}
              </dd>
            </div>
          )}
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
    </PageShell>
  );
}
