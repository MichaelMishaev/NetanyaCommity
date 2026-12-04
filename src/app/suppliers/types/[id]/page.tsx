import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { PageShell } from '@/components/common/PageShell';
import { RefreshOnRetry } from '@/components/common/RefreshOnRetry';
import { loadDirectory } from '@/components/suppliers/data';
import { VendorBrowser } from '@/components/suppliers/VendorBrowser';
import { suppliers as t } from '@/locales/he/suppliers';

export const metadata: Metadata = { title: t.meta.list };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string | string[] }>;
};

/** One type's vendors; `other` holds those without a type. */
export default async function SupplierTypePage({ params, searchParams }: Props) {
  await connection();
  const { id } = await params;
  const { q } = await searchParams;
  const state = await loadDirectory();
  const type = state.kind === 'ok' ? state.data.categories.find((category) => category.id === id) : undefined;
  if (state.kind === 'ok' && id !== 'other' && !type) notFound();

  return (
    <PageShell back={{ href: '/suppliers', label: t.back }}>
      <h1 className="text-large-title font-bold">{id === 'other' ? t.browse.other : (type?.name ?? t.list.title)}</h1>
      <RefreshOnRetry>
        <VendorBrowser key={id} state={state} typeId={id} initialQuery={typeof q === 'string' ? q : ''} />
      </RefreshOnRetry>
    </PageShell>
  );
}
