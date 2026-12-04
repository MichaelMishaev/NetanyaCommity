import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { buttonVariants } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { dayParts } from '@/components/events/format';
import { loadProtocol } from '@/components/protocols/data';
import { fileSize } from '@/components/protocols/format';
import { ProtocolsLoadError } from '@/components/protocols/ProtocolsLoadError';
import { common } from '@/locales/he/common';
import { protocols as t } from '@/locales/he/protocols';

type Props = { params: Promise<{ id: string }> };

const BACK = { href: '/protocols', label: t.backList };

/** The meeting's title in the tab; the same read as the page, once per request. A hidden one names nothing. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await connection();
  const state = await loadProtocol((await params).id);
  if (state.kind === 'ok') return { title: t.meta.one(state.data.title) };
  return { title: state.kind === 'not_found' ? common.notFound.pageTitle : t.meta.list };
}

/**
 * One published protocol. Nothing may stream before `notFound()`, so that an unknown or hidden one answers 404:
 * no `loading.tsx` under `/protocols`.
 */
export default async function ProtocolPage({ params }: Props) {
  await connection();
  const state = await loadProtocol((await params).id);
  if (state.kind === 'not_found') notFound();
  if (state.kind === 'error') return <ProtocolsLoadError back={BACK} />;
  const { title, date, body, file } = state.data;

  return (
    <PageShell back={BACK}>
      <article className="grid w-full max-w-tablet min-w-0 gap-5.5 self-center">
        <div className="grid min-w-0 gap-2">
          <h1 className="text-large-title font-bold wrap-anywhere">{title}</h1>
          <p className="text-subhead wrap-anywhere text-label-2">
            <time dateTime={date}>{dayParts(date).full}</time>
          </p>
        </div>
        {body && (
          <Card className="p-4">
            <h2 className="sr-only">{t.contentTitle}</h2>
            <p className="text-body leading-[1.55] wrap-anywhere whitespace-pre-wrap">{body}</p>
          </Card>
        )}
        {file && (
          <Card className="grid gap-3 p-4">
            <h2 className="text-headline font-bold">{t.fileTitle}</h2>
            <p className="min-w-0 text-subhead wrap-anywhere text-label-2">
              <span dir="auto">{file.name}</span>
              {' · '}
              {fileSize(file.size)}
            </p>
            {/* A plain link: the route answers with the file, not with a page. */}
            <a href={`/files/${file.id}`} className={buttonVariants({ variant: 'gray' })}>
              {t.download}
            </a>
          </Card>
        )}
      </article>
    </PageShell>
  );
}
