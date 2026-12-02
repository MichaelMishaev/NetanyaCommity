import { connection } from 'next/server';
import { PageShell } from '@/components/common/PageShell';
import { SectionBoundary } from '@/components/common/SectionBoundary';
import { ComingSoon } from '@/components/home/ComingSoon';
import { loadHomeState } from '@/components/home/home-state';
import { LEADERSHIP_ID, LeadershipView } from '@/components/home/LeadershipView';
import { PageHead } from '@/components/home/PageHead';
import { VendorsButton } from '@/components/home/VendorsButton';
import { getDb } from '@/db/client';
import { home } from '@/locales/he/home';
import { getCitywideLeadership } from '@/server/leadership';
import { resolveMunicipality } from '@/server/municipality';

/**
 * The information home (spec §6, D-015, D-018): page head, the citywide leadership, the vendors button,
 * and one "בקרוב באתר" card for the sections without data. Read per request and rendered fully on the
 * server, with no streaming, so the leaders, the city and the year are in the HTML even without
 * JavaScript. A failed read shows the leadership's error state with "טעינה מחדש"; the rest still renders.
 * From 1024px, two columns that each flow on their own: the leadership, then the vendors and the rest.
 */
export default async function HomePage() {
  await connection();
  const state = await loadHomeState(async () => {
    const db = getDb();
    const municipality = await resolveMunicipality(db);
    const leadership = await getCitywideLeadership(db, municipality.id);
    return { municipalityName: municipality.name, leadership };
  });

  return (
    <PageShell compactSubtitle={state.yearLabel === null ? undefined : home.head.year(state.yearLabel)}>
      <PageHead municipalityName={state.municipalityName} yearLabel={state.yearLabel} />
      <div className="flex flex-col gap-5.5 lg:flex-row lg:items-start lg:gap-6">
        <div className="flex min-w-0 flex-col gap-5.5 lg:flex-1">
          <SectionBoundary
            fallbackTitle={home.leadership.errorTitle}
            section={{ id: LEADERSHIP_ID, title: home.leadership.title }}
          >
            <LeadershipView state={state.leadership} />
          </SectionBoundary>
        </div>
        <div className="flex min-w-0 flex-col gap-5.5 lg:flex-1">
          <VendorsButton />
          <ComingSoon />
        </div>
      </div>
    </PageShell>
  );
}
