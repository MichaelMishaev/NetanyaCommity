import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { PageShell } from '@/components/common/PageShell';
import { loadCategories, loadSupplier } from '@/components/suppliers/data';
import { SupplierForm } from '@/components/suppliers/SupplierForm';
import { SupplierLoadError } from '@/components/suppliers/SupplierLoadError';
import { suppliers as t } from '@/locales/he/suppliers';
import { createSupplierRevisionProof } from '@/server/suppliers/revision-proof';

type Props = { params: Promise<{ id: string }> };

/** "הספק לא נמצא · …" for an unknown vendor (UX-P2); the same read as the page, once per request. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await connection();
  const { id } = await params;
  const state = await loadSupplier(id);
  return { title: state.kind === 'not_found' ? t.meta.notFound : t.meta.edit };
}

/**
 * Edit a vendor: the title "עריכת ספק" with the vendor's name under it (UX-P6). The form carries the id and the
 * version it was opened on, for the conflict check.
 */
export default async function EditSupplierPage({ params }: Props) {
  await connection();
  const { id } = await params;
  const state = await loadSupplier(id);
  if (state.kind === 'not_found') notFound();
  if (state.kind === 'error') return <SupplierLoadError />;

  const supplier = state.data;
  const types = await loadCategories();
  if (types.kind !== 'ok') return <SupplierLoadError />;
  return (
    <PageShell back={{ href: '/suppliers', label: t.back }}>
      <div className="grid gap-1">
        <h1 className="text-large-title font-bold">{t.form.editTitle}</h1>
        <p className="text-subhead leading-[1.55] font-semibold text-label-2">{supplier.name}</p>
      </div>
      <SupplierForm
        initial={{
          name: supplier.name, address: supplier.address ?? '', phone: supplier.phone ?? '',
          note: supplier.note ?? '', editorName: '', categoryIds: supplier.categoryIds,
          newCategory: '', confirmedNewCategory: '',
        }}
        categories={types.data}
        editing={{
          id: supplier.id,
          version: supplier.version,
          revisionProof: createSupplierRevisionProof(supplier.id, supplier.version),
        }}
        cancelHref={`/suppliers/${supplier.id}`}
      />
    </PageShell>
  );
}
