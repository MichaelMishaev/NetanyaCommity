import type { Metadata } from 'next';
import Link from 'next/link';
import { day } from '@/components/admin/day';
import { MemberForm } from '@/components/admin/MemberForm';
import { Button, buttonVariants } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { Section } from '@/components/common/Section';
import { getDb } from '@/db/client';
import { admin } from '@/locales/he/admin';
import type { AdminMember } from '@/server/contracts';
import { requireAdmin } from '@/server/admin/guard';
import { moveMemberAction, restoreMemberAction } from '@/server/admin/leadership/actions';
import { getAdminLeadership } from '@/server/admin/leadership/service';
import { resolveMunicipality } from '@/server/municipality';

const t = admin.leadership;

export const metadata: Metadata = { title: t.metaTitle, robots: { index: false, follow: false } };

const SQUARE = `${buttonVariants({ variant: 'gray' })} size-11 px-0 disabled:opacity-40`;

function MoveButton({ member, direction, disabled }: { member: AdminMember; direction: 'up' | 'down'; disabled: boolean }) {
  return (
    <form action={moveMemberAction}>
      <input type="hidden" name="membershipId" value={member.id} />
      <input type="hidden" name="direction" value={direction} />
      <button
        type="submit"
        disabled={disabled}
        aria-label={direction === 'up' ? t.moveUp(member.fullName) : t.moveDown(member.fullName)}
        className={SQUARE}
      >
        <span aria-hidden="true">{direction === 'up' ? '↑' : '↓'}</span>
      </button>
    </form>
  );
}

function Person({ member, detail }: { member: AdminMember; detail: string }) {
  return (
    <p className="min-w-0 flex-1 basis-40 wrap-break-word">
      <span className="block text-body font-semibold">{member.fullName}</span>
      <span className="block text-subhead text-label-3">{detail}</span>
    </p>
  );
}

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
            <Card>
              {leadership.active.length === 0 ? (
                <p className="p-4">{t.empty}</p>
              ) : (
                <ol className="list-none divide-y divide-separator">
                  {leadership.active.map((member, index) => (
                    <li key={member.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                      <Person member={member} detail={member.positionTitle} />
                      <div className="ms-auto flex gap-2">
                        <MoveButton member={member} direction="up" disabled={index === 0} />
                        <MoveButton member={member} direction="down" disabled={index === leadership.active.length - 1} />
                        <Link href={`/admin/leadership/${member.id}`} aria-label={t.edit(member.fullName)} className={SQUARE}>
                          <span aria-hidden="true">✎</span>
                        </Link>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Card>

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
