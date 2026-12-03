import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EndMemberForm } from '@/components/admin/EndMemberForm';
import { MemberForm } from '@/components/admin/MemberForm';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { Section } from '@/components/common/Section';
import { getDb } from '@/db/client';
import { todayInIsrael } from '@/lib/datetime';
import { admin } from '@/locales/he/admin';
import { requireAdmin } from '@/server/admin/guard';
import { getAdminLeadership, getEndDateFloor } from '@/server/admin/leadership/service';
import { resolveMunicipality } from '@/server/municipality';

const t = admin.leadership;

export const metadata: Metadata = { title: t.editMetaTitle, robots: { index: false, follow: false } };

/** One current member: correct the name or position, or end the membership. A former or unknown id is not found. */
export default async function AdminMemberPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const db = getDb();
  const municipality = await resolveMunicipality(db);
  const member = (await getAdminLeadership(db, municipality.id))?.active.find((candidate) => candidate.id === id);
  if (!member) notFound();
  const today = todayInIsrael(new Date());
  const floor = await getEndDateFloor(db, municipality.id, member.effectiveFrom, today);

  return (
    <PageShell back={{ href: '/admin/leadership', label: t.back }}>
      <div className="grid w-full max-w-phone gap-5.5 self-center">
        <h1 className="text-large-title font-bold">{t.editTitle}</h1>
        <Card className="grid gap-4 p-4">
          <p className="text-subhead text-label-2">{t.renameHint}</p>
          <MemberForm editing={member} />
        </Card>
        <Section id="end-member" title={t.endTitle}>
          <Card className="p-4">
            <EndMemberForm membershipId={member.id} name={member.fullName} today={today} floor={floor} />
          </Card>
        </Section>
      </div>
    </PageShell>
  );
}
