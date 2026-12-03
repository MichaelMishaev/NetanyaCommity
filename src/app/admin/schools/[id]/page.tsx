import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ChairForm } from '@/components/admin/ChairForm';
import { day } from '@/components/admin/day';
import { EndChairForm } from '@/components/admin/EndChairForm';
import { ReplaceChairForm } from '@/components/admin/ReplaceChairForm';
import { SchoolNameForm } from '@/components/admin/SchoolNameForm';
import { Button, buttonVariants } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { Section } from '@/components/common/Section';
import { getDb } from '@/db/client';
import { todayInIsrael } from '@/lib/datetime';
import { admin } from '@/locales/he/admin';
import { chairEndFloor, currentYear } from '@/server/admin/changes';
import { requireAdmin } from '@/server/admin/guard';
import { archiveSchoolAction } from '@/server/admin/schools/actions';
import { getAdminSchool } from '@/server/admin/schools/service';
import { resolveMunicipality } from '@/server/municipality';

const t = admin.schools;

export const metadata: Metadata = { title: t.editMetaTitle, robots: { index: false, follow: false } };

/**
 * One school: its name, the chairperson of the current year (add, correct, replace, end), former chairpersons
 * and archiving. An archived school offers only its restore. An unknown id is not found.
 */
export default async function AdminSchoolPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const db = getDb();
  const municipality = await resolveMunicipality(db);
  const school = await getAdminSchool(db, municipality.id, id);
  if (!school) notFound();
  const back = { href: '/admin/schools', label: t.back };

  if (school.archived) {
    return (
      <PageShell back={back}>
        <div className="grid w-full max-w-phone gap-5.5 self-center">
          <h1 className="text-large-title font-bold wrap-anywhere">{school.name}</h1>
          <form action={archiveSchoolAction} className="grid">
            <input type="hidden" name="schoolId" value={school.id} />
            <input type="hidden" name="archived" value="false" />
            <Button type="submit" variant="primary" className="min-w-0 py-2 wrap-anywhere">
              {t.restore(school.name)}
            </Button>
          </form>
        </div>
      </PageShell>
    );
  }

  const year = await currentYear(db, municipality.id);
  const { chair, formerChairs } = school;
  const today = todayInIsrael(new Date());
  // The date inputs' earliest day. The server applies the rule itself.
  const floor =
    chair && year
      ? chairEndFloor(chair.effectiveFrom, year.startsOn, today, formerChairs.map((former) => former.effectiveTo))
      : null;

  return (
    <PageShell back={back}>
      <div className="grid w-full max-w-phone gap-5.5 self-center">
        <h1 className="text-large-title font-bold wrap-anywhere">{school.name}</h1>

        <Section id="school-details" title={t.detailsTitle}>
          <Card className="p-4">
            <SchoolNameForm school={{ id: school.id, name: school.name }} />
          </Card>
        </Section>

        <Section id="school-chair" title={t.chairTitle}>
          <Card className="grid gap-4 p-4">
            {year ? (
              <>
                {/* No key: a refusal sent from a stale page, without JavaScript, still finds its form. */}
                <ChairForm schoolId={school.id} chair={chair} />
                {chair && (
                  // Keyed by the term: after a replacement both start closed and empty.
                  <div key={chair.id} className="grid gap-3">
                    <ReplaceChairForm schoolId={school.id} chairId={chair.id} today={today} floor={floor} />
                    <EndChairForm
                      schoolId={school.id}
                      chairId={chair.id}
                      name={chair.fullName}
                      today={today}
                      floor={floor}
                    />
                  </div>
                )}
              </>
            ) : (
              <p>{t.noYear}</p>
            )}
          </Card>
        </Section>

        {formerChairs.length > 0 && (
          <Section id="former-chairs" title={t.formerTitle}>
            <Card>
              <ul className="list-none divide-y divide-separator">
                {formerChairs.map((former) => (
                  <li key={former.id} className="px-4 py-3 wrap-anywhere">
                    <span className="block text-body font-semibold">{former.fullName}</span>
                    <span className="block text-subhead text-label-3">
                      {former.effectiveTo === null
                        ? former.positionTitle
                        : `${former.positionTitle} · ${admin.leadership.until(day(former.effectiveTo))}`}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </Section>
        )}

        <details>
          <summary className={`${buttonVariants({ variant: 'gray' })} w-full cursor-pointer list-none`}>
            {t.archiveStep}
          </summary>
          <form action={archiveSchoolAction} className="grid gap-3 pt-3">
            <input type="hidden" name="schoolId" value={school.id} />
            <input type="hidden" name="archived" value="true" />
            <p className="text-subhead">{t.archiveWarning}</p>
            <Button type="submit" variant="primary">
              {t.archiveConfirm}
            </Button>
          </form>
        </details>
      </div>
    </PageShell>
  );
}
