import type { Metadata } from 'next';
import Link from 'next/link';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { getDb } from '@/db/client';
import { admin } from '@/locales/he/admin';
import { suppliers as t } from '@/locales/he/suppliers';
import { requireAdmin } from '@/server/admin/guard';
import { listAdminSuppliers } from '@/server/admin/suppliers/moderation';
import { resolveMunicipality } from '@/server/municipality';

export const metadata: Metadata = { title: t.admin.title, robots: { index: false, follow: false } };

export default async function AdminSuppliersPage() {
  await requireAdmin();
  const db = getDb();
  const { id: municipalityId } = await resolveMunicipality(db);
  const suppliers = await listAdminSuppliers(db, municipalityId);

  return (
    <PageShell back={{ href: '/admin', label: admin.home.title }}>
      <h1 className="text-large-title font-bold">{t.admin.title}</h1>
      <p className="text-body text-label-2">{t.admin.intro}</p>
      <Card>
        {suppliers.length ? (
          <ul className="list-none divide-y divide-separator">
            {suppliers.map((supplier) => (
              <li key={supplier.id}>
                <Link
                  href={`/admin/suppliers/${supplier.id}`}
                  className="flex min-h-11 items-center px-4 py-2 font-semibold text-tint-ink"
                >
                  {supplier.name}
                  {supplier.status === 'archived' && (
                    <span className="ms-2 text-subhead font-normal text-label-3">{t.admin.archived}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-4 text-body">{t.list.emptyTitle}</p>
        )}
      </Card>
    </PageShell>
  );
}
