import type { Metadata } from 'next';
import { EventForm } from '@/components/admin/EventForm';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { getDb } from '@/db/client';
import { admin } from '@/locales/he/admin';
import { currentYear } from '@/server/admin/changes';
import { requireAdmin } from '@/server/admin/guard';
import { resolveMunicipality } from '@/server/municipality';

const t = admin.events;

export const metadata: Metadata = { title: t.newMetaTitle, robots: { index: false, follow: false } };

/** A new event of the current year. */
export default async function AdminNewEventPage() {
  await requireAdmin();
  const db = getDb();
  const municipality = await resolveMunicipality(db);
  const year = await currentYear(db, municipality.id);

  return (
    <PageShell back={{ href: '/admin/events', label: t.back }}>
      <div className="grid w-full max-w-phone gap-5.5 self-center">
        <h1 className="text-large-title font-bold">{t.newTitle}</h1>
        <Card className="p-4">
          {year ? <EventForm year={{ startsOn: year.startsOn, endsOn: year.endsOn }} /> : <p>{t.noYear}</p>}
        </Card>
      </div>
    </PageShell>
  );
}
