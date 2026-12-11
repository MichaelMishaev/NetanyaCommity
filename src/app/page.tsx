import { connection } from 'next/server';
import { loadHomeLibrary } from '@/components/library/data';
import { LibraryCard } from '@/components/library/LibraryCard';
import { loadHomeProtocols } from '@/components/protocols/data';
import { ProtocolsCard } from '@/components/protocols/ProtocolsCard';
import { loadHomeEvents } from '@/components/events/data';
import { PageShell } from '@/components/common/PageShell';
import { SectionBoundary } from '@/components/common/SectionBoundary';
import { BylawsView } from '@/components/home/BylawsView';
import { ComingSoon } from '@/components/home/ComingSoon';
import { EventsView } from '@/components/home/EventsView';
import { loadHomeState } from '@/components/home/home-state';
import { LEADERSHIP_ID, LeadershipView } from '@/components/home/LeadershipView';
import { loadSchools } from '@/components/home/load-schools';
import { PageHead } from '@/components/home/PageHead';
import { SchoolsView } from '@/components/home/SchoolsView';
import { VendorsShelf } from '@/components/home/VendorsShelf';
import { loadDirectory } from '@/components/suppliers/data';
import { getDb } from '@/db/client';
import { israelParts } from '@/lib/israel-time';
import { home } from '@/locales/he/home';
import { getCitywideLeadership } from '@/server/leadership';
import { resolveMunicipality } from '@/server/municipality';
import { listPublicSchools } from '@/server/schools';

/**
 * The information home (spec §6, D-015, D-018, D-020): the masthead; who leads (the citywide leadership);
 * "מהכיתה ועד העיר" is hidden for now (D-034); then the bylaws, the vendors shelf, and one
 * "בקרוב באתר" card for the sections without data; the schools and their chairpersons once the admin has entered
 * any. Read per request and rendered fully on the server,
 * with no streaming, so the leaders, the city and the year are in the HTML even without JavaScript. A
 * failed read shows the leadership's error state with "טעינה מחדש"; the rest, which reads no data, still
 * renders. From 1024px, two columns that each flow on their own: the people, then the documents.
 */
export default async function HomePage() {
  await connection();
  const state = await loadHomeState(async () => {
    const db = getDb();
    const municipality = await resolveMunicipality(db);
    const leadership = await getCitywideLeadership(db, municipality.id);
    return { municipalityName: municipality.name, leadership };
  });
  // Apart from the leadership: a failed read here leaves the page as it is with no schools.
  const schools = await loadSchools(async () => {
    const db = getDb();
    return listPublicSchools(db, (await resolveMunicipality(db)).id);
  });

  // Logs a failed read itself and shows as no events.
  const events = await loadHomeEvents();
  const protocols = await loadHomeProtocols();
  const library = await loadHomeLibrary();
  // A failed read leaves the card with its two links and no numbers.
  const vendors = await loadDirectory();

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
          <EventsView events={events} today={israelParts(new Date()).date} />
          {/* "מהכיתה ועד העיר" (StructureView) is hidden for now (D-034); the component stays for when it returns. */}
          <SchoolsView schools={schools} />
        </div>
        <div className="flex min-w-0 flex-col gap-5.5 lg:flex-1">
          <BylawsView />
          <ProtocolsCard count={protocols.length} />
          <LibraryCard items={library} />
          <VendorsShelf state={vendors} />
          <ComingSoon hasSchools={schools.length > 0} hasEvents={events.some((event) => event.status !== 'cancelled')} />
        </div>
      </div>
    </PageShell>
  );
}
