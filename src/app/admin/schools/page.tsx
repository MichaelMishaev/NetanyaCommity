import type { Metadata } from 'next';
import Link from 'next/link';
import { BulkSchoolNameForm } from '@/components/admin/SchoolNameForm';
import { Button, LinkButton } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { Section } from '@/components/common/Section';
import { getDb } from '@/db/client';
import { admin } from '@/locales/he/admin';
import { currentYear } from '@/server/admin/changes';
import { requireAdmin } from '@/server/admin/guard';
import { archiveSchoolAction } from '@/server/admin/schools/actions';
import { listAdminSchools } from '@/server/admin/schools/service';
import { resolveMunicipality } from '@/server/municipality';

const t = admin.schools;

export const metadata: Metadata = { title: t.metaTitle, robots: { index: false, follow: false } };

/** The admin's list of schools: each with its chairperson of the current year, adding, and the archived ones. */
export default async function AdminSchoolsPage() {
  await requireAdmin();
  const db = getDb();
  const municipality = await resolveMunicipality(db);
  const { hasCurrentYear, active, archived } = await listAdminSchools(db, municipality.id);
  const year = hasCurrentYear ? await currentYear(db, municipality.id) : null;

  return (
    <PageShell back={{ href: '/admin', label: admin.home.title }}>
      <div className="grid w-full max-w-tablet gap-5.5 self-center">
        <h1 className="text-large-title font-bold">{t.title}</h1>
        {hasCurrentYear && active.some((school) => school.chair === null) && (
          <LinkButton href="/admin/schools/representatives" className="justify-self-start">
            {t.bulk.title}
          </LinkButton>
        )}
        {!hasCurrentYear && (
          <Card className="p-4">
            <p>{t.noYear}</p>
          </Card>
        )}
        {active.length > 0 ? (
          <Card>
            <ul className="list-none divide-y divide-separator">
              {active.map((school) => (
                <li key={school.id} className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-2">
                  <Link
                    href={`/admin/schools/${school.id}`}
                    className="press flex min-h-11 max-w-full min-w-11 items-center text-body font-semibold wrap-anywhere text-tint-ink"
                  >
                    {school.name}
                  </Link>
                  <span className="min-w-0 text-subhead wrap-anywhere text-label-3">
                    {school.chair?.fullName ?? t.noChair}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          archived.length === 0 && (
            <Card className="p-4">
              <p>{t.empty}</p>
            </Card>
          )
        )}

        <Card className="grid gap-3 p-4">
          <BulkSchoolNameForm academicYearId={year?.id ?? ''} />
        </Card>

        {archived.length > 0 && (
          <Section id="archived-schools" title={t.archivedTitle}>
            <Card>
              <ul className="list-none divide-y divide-separator">
                {archived.map((school) => (
                  <li key={school.id} className="px-4 py-3">
                    <form action={archiveSchoolAction} className="grid">
                      <input type="hidden" name="schoolId" value={school.id} />
                      <input type="hidden" name="archived" value="false" />
                      <Button type="submit" variant="gray" className="min-w-0 py-2 wrap-anywhere">
                        {t.restore(school.name)}
                      </Button>
                    </form>
                  </li>
                ))}
              </ul>
            </Card>
          </Section>
        )}
      </div>
    </PageShell>
  );
}
