import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { day } from '@/components/admin/day';
import { Button, buttonVariants } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { errorMessage } from '@/components/protocols/error-message';
import { ProtocolForm } from '@/components/protocols/ProtocolForm';
import { RefusedDraft } from '@/components/protocols/RefusedDraft';
import { getDb } from '@/db/client';
import { protocols } from '@/locales/he/protocols';
import { setProtocolArchivedAction } from '@/server/admin/protocols/actions';
import { getMeeting } from '@/server/admin/protocols/service';
import { parseShownVersion } from '@/server/admin/protocols/validation';
import { requireAdmin } from '@/server/admin/guard';
import { resolveMunicipality } from '@/server/municipality';

const t = protocols.admin;

export const metadata: Metadata = { title: t.oneMetaTitle, robots: { index: false, follow: false } };

type Props = {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ error?: string | string[]; saved?: string | string[] }>;
};

/** One meeting's protocol: writing, editing, archiving and restoring. Any other id is not found. */
export default async function AdminProtocolPage({ params, searchParams }: Props) {
  await requireAdmin();
  const { eventId } = await params;
  const { error: code, saved: savedParam } = await searchParams;
  // Only a version number is proof of a save.
  const saved = (typeof savedParam === 'string' && parseShownVersion(savedParam)) || null;
  const db = getDb();
  const municipality = await resolveMunicipality(db);
  const meeting = await getMeeting(db, municipality.id, eventId, new Date());
  if (!meeting) notFound();
  const { protocol, cancelled, body, file } = meeting;
  const error = errorMessage(code);

  return (
    <PageShell back={{ href: '/admin/protocols', label: t.title }}>
      <div className="grid w-full max-w-tablet min-w-0 gap-5.5 self-center">
        <div className="grid min-w-0 gap-1">
          <h1 className="text-large-title font-bold">{t.oneTitle}</h1>
          <p className="text-body font-semibold wrap-anywhere">{meeting.title}</p>
          <p className="text-subhead wrap-anywhere text-label-2">
            <time dateTime={`${meeting.date}T${meeting.startTime}`}>{day(meeting.date)}</time>
          </p>
        </div>

        {error && (
          <div role="alert" className="grid gap-1 rounded-tile bg-bad-bg px-4 py-3 text-subhead text-bad">
            <p className="font-semibold">
              {t.notSaved} {error}
            </p>
            {!cancelled && <p>{t.chooseFileAgain}</p>}
          </div>
        )}
        {code === 'conflict' && protocol && (
          <div className="grid min-w-0 gap-2">
            <p className="text-subhead font-semibold">{t.currently(protocol.visible ? t.visible : t.hidden)}</p>
            {body && (
              <details>
                <summary className={`${buttonVariants({ variant: 'gray' })} w-full cursor-pointer list-none`}>
                  {t.savedText}
                </summary>
                <p className="pt-3 text-body wrap-anywhere whitespace-pre-wrap">{body}</p>
              </details>
            )}
          </div>
        )}
        {protocol?.archived && (
          <p className="rounded-tile bg-warn-bg px-4 py-3 text-subhead font-semibold text-warn">{t.isArchived}</p>
        )}

        {cancelled ? (
          <>
            <p className="rounded-tile bg-bad-bg px-4 py-3 text-subhead font-semibold text-bad">{t.cancelledNote}</p>
            {saved === null && <RefusedDraft eventId={meeting.eventId} stored={body ?? ''} />}
          </>
        ) : (
          <Card className="p-4">
            <ProtocolForm
              key={protocol?.version ?? 'new'}
              eventId={meeting.eventId}
              body={body ?? ''}
              visible={protocol?.visible ?? false}
              version={protocol?.version ?? null}
              file={file}
              refused={code === undefined ? null : code === 'conflict' ? 'conflict' : 'other'}
              saved={saved}
            />
          </Card>
        )}

        {protocol &&
          (protocol.archived ? (
            <form action={setProtocolArchivedAction} className="grid">
              <input type="hidden" name="eventId" value={meeting.eventId} />
              <input type="hidden" name="archived" value="false" />
              <input type="hidden" name="version" value={protocol.version} />
              <Button type="submit" variant="gray">
                {t.restore}
              </Button>
            </form>
          ) : (
            <details>
              <summary className={`${buttonVariants({ variant: 'gray' })} w-full cursor-pointer list-none`}>
                {t.archiveStep}
              </summary>
              <form action={setProtocolArchivedAction} className="grid gap-3 pt-3">
                <input type="hidden" name="eventId" value={meeting.eventId} />
                <input type="hidden" name="archived" value="true" />
                <input type="hidden" name="version" value={protocol.version} />
                <p className="text-subhead">{t.archiveWarning}</p>
                <Button type="submit" variant="primary">
                  {t.archiveConfirm}
                </Button>
              </form>
            </details>
          ))}
      </div>
    </PageShell>
  );
}
