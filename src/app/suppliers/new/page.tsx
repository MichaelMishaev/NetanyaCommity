import type { Metadata } from 'next';
import { connection } from 'next/server';
import { PageShell } from '@/components/common/PageShell';
import { loadCategories } from '@/components/suppliers/data';
import { SupplierForm } from '@/components/suppliers/SupplierForm';
import { SupplierLoadError } from '@/components/suppliers/SupplierLoadError';
import { suppliers as t } from '@/locales/he/suppliers';

export const metadata: Metadata = { title: t.meta.add };

type Props = { searchParams: Promise<{ type?: string | string[] }> };

/** Add a vendor. `?type=` comes from a type's page and ticks that type. */
export default async function NewSupplierPage({ searchParams }: Props) {
  await connection();
  const { type } = await searchParams;
  const state = await loadCategories();
  if (state.kind !== 'ok') return <SupplierLoadError />;
  const preselected = state.data.filter((category) => category.id === type).map((category) => category.id);
  return (
    <PageShell back={{ href: '/suppliers', label: t.back }}>
      <h1 className="text-large-title font-bold">{t.form.newTitle}</h1>
      <SupplierForm
        initial={{
          name: '', address: '', phone: '', note: '', editorName: '',
          categoryIds: preselected, newCategory: '', confirmedNewCategory: '',
        }}
        cancelHref="/suppliers"
        categories={state.data}
      />
    </PageShell>
  );
}
