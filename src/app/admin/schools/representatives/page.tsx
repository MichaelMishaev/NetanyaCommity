import type { Metadata } from 'next';
import { SchoolChairsTable } from '@/components/admin/SchoolChairsTable';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { getDb } from '@/db/client';
import { admin } from '@/locales/he/admin';
import { currentYear } from '@/server/admin/changes';
import { requireAdmin } from '@/server/admin/guard';
import { listAdminSchools } from '@/server/admin/schools/service';
import { resolveMunicipality } from '@/server/municipality';

const t = admin.schools;

export const metadata: Metadata = { title: t.bulk.title, robots: { index: false, follow: false } };

export default async function SchoolRepresentativesPage() {
  await requireAdmin();
  const db = getDb();
  const { id } = await resolveMunicipality(db);
  const year = await currentYear(db, id);
  const { active } = await listAdminSchools(db, id);
  const schools = active.filter((school) => school.chair === null).map(({ id: schoolId, name }) => ({ id: schoolId, name }));

  return (
    <PageShell back={{ href: '/admin/schools', label: t.back }}>
      <div className="grid w-full max-w-tablet gap-5.5 self-center">
        <h1 className="text-large-title font-bold">{t.bulk.title}</h1>
        <Card className="min-w-0 p-4">
          {year && schools.length > 0
            ? <SchoolChairsTable academicYearId={year.id} schools={schools} />
            : <p>{year ? t.bulk.noSchools : t.noYear}</p>}
        </Card>
      </div>
    </PageShell>
  );
}
