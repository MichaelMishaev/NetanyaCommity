import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { VendorModerationForm } from '@/components/admin/VendorModerationForm';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { Section } from '@/components/common/Section';
import { SupplierHistory } from '@/components/suppliers/SupplierHistory';
import { getDb } from '@/db/client';
import { suppliers as t } from '@/locales/he/suppliers';
import { requireAdmin } from '@/server/admin/guard';
import { getAdminSupplier, sameSnapshot } from '@/server/admin/suppliers/moderation';
import { resolveMunicipality } from '@/server/municipality';
import { listAllCategories } from '@/server/suppliers/categories';

export const metadata: Metadata = { title: t.history.title, robots: { index: false, follow: false } };

const outcomes = {
  saved: t.admin.saved, conflict: t.admin.conflict, invalid: t.admin.invalid,
  duplicate: t.admin.duplicate, failed: t.admin.failed,
};

type Props = {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ moderation?: string | string[] }>;
};

export default async function AdminSupplierPage({ params, searchParams }: Props) {
  await requireAdmin();

  const { id } = await params;
  const db = getDb();
  const { id: municipalityId } = await resolveMunicipality(db);
  const vendor = await getAdminSupplier(db, municipalityId, id);
  if (!vendor) notFound();

  const categoryNames = Object.fromEntries(
    (await listAllCategories(db, municipalityId)).map((type) => [type.id, type.name]),
  );
  const { current, revisions, hidden } = vendor;
  const { moderation } = (await searchParams) ?? {};
  const outcome = typeof moderation === 'string' && Object.hasOwn(outcomes, moderation)
    ? outcomes[moderation as keyof typeof outcomes]
    : null;
  const active = current.status === 'active';
  const hiddenSnapshots = revisions.filter((entry) => hidden.includes(entry.revision));
  const safeRevisions = revisions
    .filter((entry) => entry.revision < current.version &&
      !hiddenSnapshots.some((item) => sameSnapshot(item, entry)));
  const replacementOptions = safeRevisions.filter((entry) => !sameSnapshot(entry, current))
    .map((entry) => entry.revision);

  return (
    <PageShell back={{ href: '/admin/suppliers', label: t.admin.title }}>
      <h1 className="text-large-title font-bold">{current.name}</h1>
      {outcome && <p role={moderation === 'saved' ? 'status' : 'alert'}>{outcome}</p>}
      {active ? (
        <VendorModerationForm id={id} version={current.version} action="archive" />
      ) : (
        <p className="text-body">{t.admin.archived}</p>
      )}
      <Section id="history" title={t.history.title}>
        <Card>
          <SupplierHistory
            revisions={revisions}
            categoryNames={categoryNames}
            controls={(entry) => {
              const { revision } = entry;
              if (hidden.includes(revision)) {
                return <p className="text-subhead font-semibold text-label-3">{t.admin.hidden}</p>;
              }
              if (!active) return null;
              return (
                <div className="grid gap-2">
                  {safeRevisions.some((item) => item.revision === revision) && (
                    <VendorModerationForm id={id} version={current.version} action="revert" revision={revision} />
                  )}
                  <VendorModerationForm
                    id={id}
                    version={current.version}
                    action="hide"
                    revision={revision}
                    {...(sameSnapshot(entry, current) ? { replacementOptions } : {})}
                  />
                </div>
              );
            }}
          />
        </Card>
      </Section>
    </PageShell>
  );
}
