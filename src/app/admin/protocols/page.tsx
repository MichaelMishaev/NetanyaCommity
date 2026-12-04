import type { Metadata } from 'next';
import Link from 'next/link';
import { day } from '@/components/admin/day';
import { buttonVariants, LinkButton } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { errorMessage } from '@/components/protocols/error-message';
import { getDb } from '@/db/client';
import { admin } from '@/locales/he/admin';
import { protocols } from '@/locales/he/protocols';
import { listMeetings, type Meeting } from '@/server/admin/protocols/service';
import { requireAdmin } from '@/server/admin/guard';
import { resolveMunicipality } from '@/server/municipality';

const t = protocols.admin;

export const metadata: Metadata = { title: t.metaTitle, robots: { index: false, follow: false } };

/** A meeting's marks, in words. */
function marks({ cancelled, missing, protocol }: Meeting): string[] {
  const state = !protocol
    ? missing || cancelled
      ? null
      : t.notWritten
    : protocol.archived
      ? t.archived
      : protocol.visible
        ? t.visible
        : t.hidden;
  return [cancelled ? t.cancelled : null, missing ? t.missing : null, state].filter((mark) => mark !== null);
}

/** The meetings by academic year, in the order given (the current year first). */
function byYear(meetings: Meeting[]): [string, Meeting[]][] {
  const years = new Map<string, Meeting[]>();
  for (const meeting of meetings) {
    const year = years.get(meeting.yearLabel);
    if (year) year.push(meeting);
    else years.set(meeting.yearLabel, [meeting]);
  }
  return [...years];
}

/**
 * Starting a protocol (D-044). A protocol belongs to an event, so this picks one that has none and opens its form.
 * A `<details>`, so it works without JavaScript.
 */
function NewProtocol({ meetings }: { meetings: Meeting[] }) {
  const free = meetings.filter((meeting) => !meeting.protocol && !meeting.cancelled);
  return (
    <details>
      <summary className={`${buttonVariants({ variant: 'primary' })} w-full cursor-pointer list-none`}>
        {t.newProtocol}
      </summary>
      <div className="grid min-w-0 justify-items-start gap-2 pt-3">
        {free.length > 0 ? (
          <>
            <h2 className="text-headline font-semibold">{t.chooseEvent}</h2>
            <Card className="w-full min-w-0">
              <ul className="list-none divide-y divide-separator">
                {free.map((meeting) => (
                  <li key={meeting.eventId}>
                    <Link
                      href={`/admin/protocols/${meeting.eventId}`}
                      className="press grid min-h-11 min-w-0 px-4 py-2 wrap-anywhere"
                    >
                      <span className="text-body font-semibold text-tint-ink">{meeting.title}</span>
                      <time className="text-subhead text-label-3" dateTime={`${meeting.date}T${meeting.startTime}`}>
                        {day(meeting.date)}
                      </time>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </>
        ) : (
          <p className="text-subhead font-semibold">{t.noFreeEvent}</p>
        )}
        <p className="text-subhead text-label-2">{t.newEventHint}</p>
        <LinkButton href="/admin/events/new" variant="gray">
          {t.newEvent}
        </LinkButton>
      </div>
    </details>
  );
}

/**
 * The meetings by year, newest first, each with its protocol's state: all of the current year's, and other years'
 * that have a protocol or are missing one. An upload that could not say which
 * meeting it was for lands here with `?error=`.
 */
export default async function AdminProtocolsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  await requireAdmin();
  const error = errorMessage((await searchParams).error);
  const db = getDb();
  const municipality = await resolveMunicipality(db);
  const meetings = await listMeetings(db, municipality.id, new Date());

  return (
    <PageShell back={{ href: '/admin', label: admin.home.title }}>
      <div className="grid w-full max-w-tablet gap-5.5 self-center">
        <h1 className="text-large-title font-bold">{t.title}</h1>
        {error && (
          <p role="alert" className="rounded-tile bg-bad-bg px-4 py-3 text-subhead font-semibold text-bad">
            {t.notSaved} {error}
          </p>
        )}
        <NewProtocol meetings={meetings} />
        {meetings.length > 0 ? (
          byYear(meetings).map(([year, entries]) => (
            <section key={year} className="grid min-w-0 gap-2">
              <h2 className="text-headline font-semibold wrap-anywhere">{year}</h2>
              <Card>
                <ul className="list-none divide-y divide-separator">
                  {entries.map((meeting) => (
                    <li key={meeting.eventId} className="px-4 py-2">
                      <Link
                        href={`/admin/protocols/${meeting.eventId}`}
                        className="press flex min-h-11 max-w-full min-w-11 items-center text-body font-semibold wrap-anywhere text-tint-ink"
                      >
                        {meeting.title}
                      </Link>
                      <p className="text-subhead wrap-anywhere text-label-3">
                        <time dateTime={`${meeting.date}T${meeting.startTime}`}>{day(meeting.date)}</time>
                      </p>
                      <p className={`text-subhead font-semibold ${meeting.missing ? 'text-warn' : ''}`}>
                        {marks(meeting).join(' · ')}
                      </p>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ))
        ) : (
          <Card className="grid justify-items-start gap-2 p-4">
            <p>{t.empty}</p>
            <p className="text-subhead text-label-2">{t.emptyHint}</p>
            <LinkButton href="/admin/events/new" variant="gray">
              {t.newEvent}
            </LinkButton>
          </Card>
        )}
      </div>
    </PageShell>
  );
}
