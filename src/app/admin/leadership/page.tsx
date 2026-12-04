import type { Metadata } from 'next';
import { day } from '@/components/admin/day';
import { MemberForm } from '@/components/admin/MemberForm';
import { MemberOrder, Person } from '@/components/admin/MemberOrder';
import { Button, buttonVariants } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { Section } from '@/components/common/Section';
import { getDb } from '@/db/client';
import { admin } from '@/locales/he/admin';
import { requireAdmin } from '@/server/admin/guard';
import { restoreMemberAction } from '@/server/admin/leadership/actions';
import { getAdminLeadership } from '@/server/admin/leadership/service';
import { resolveMunicipality } from '@/server/municipality';

const t = admin.leadership;

export const metadata: Metadata = { title: t.metaTitle, robots: { index: false, follow: false } };

/** The admin's list of the current citywide leadership: order, edit, add, and former members. */
export default async function AdminLeadershipPage() {
  await requireAdmin();
  const db = getDb();
  const municipality = await resolveMunicipality(db);
  const leadership = await getAdminLeadership(db, municipality.id);

  return (
    <PageShell back={{ href: '/admin', label: admin.home.title }}>
      <div className="grid w-full max-w-tablet gap-5.5 self-center">
        <h1 className="text-large-title font-bold">{t.title}</h1>
        {!leadership ? (
          <Card className="p-4">
            <p>{t.noCommittee}</p>
          </Card>
        ) : (
          <>
            <MemberOrder members={leadership.active} />

            <Section id="add-member" title={t.addTitle}>
              <Card className="p-4">
                {/* A new key after each addition: the form starts empty again. */}
                <MemberForm key={leadership.active.length + leadership.former.length} />
              </Card>
            </Section>

            {leadership.former.length > 0 && (
              <Section id="former-members" title={t.formerTitle}>
                <Card>
                  <ul className="list-none divide-y divide-separator">
                    {leadership.former.map((member) => (
                      <li key={member.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                        <Person
                          member={member}
                          detail={
                            member.effectiveTo === null
                              ? member.positionTitle
                              : `${member.positionTitle} · ${t.until(day(member.effectiveTo))}`
                          }
                        />
                        {/* A second step: restoring erases the recorded end date. */}
                        <details className="ms-auto open:basis-full">
                          <summary className={`${buttonVariants({ variant: 'gray' })} cursor-pointer list-none`}>
                            {t.restoreShort}
                          </summary>
                          <form action={restoreMemberAction} className="grid gap-3 pt-3">
                            <input type="hidden" name="membershipId" value={member.id} />
                            <p className="text-subhead">{t.restoreWarning}</p>
                            <Button type="submit" variant="primary" aria-label={t.restore(member.fullName)}>
                              {t.restoreConfirm}
                            </Button>
                          </form>
                        </details>
                      </li>
                    ))}
                  </ul>
                </Card>
              </Section>
            )}
          </>
        )}
      </div>
    </PageShell>
  );
}
