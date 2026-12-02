import type { Metadata } from 'next';
import { connection } from 'next/server';
import { PageShell } from '@/components/common/PageShell';
import { SupplierForm } from '@/components/suppliers/SupplierForm';
import { suppliers as t } from '@/locales/he/suppliers';

export const metadata: Metadata = { title: t.meta.add };

/** Add a vendor. Needs no data, so no database read; still per request, like its siblings. */
export default async function NewSupplierPage() {
  await connection();
  return (
    <PageShell back={{ href: '/suppliers', label: t.back }}>
      <h1 className="text-large-title font-bold">{t.form.newTitle}</h1>
      <SupplierForm initial={{ name: '', address: '', phone: '', editorName: '' }} cancelHref="/suppliers" />
    </PageShell>
  );
}
