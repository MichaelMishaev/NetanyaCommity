import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Card } from '@/components/common/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { IconSquare } from '@/components/common/IconSquare';
import { List, ListRow } from '@/components/common/ListRow';
import { PageShell } from '@/components/common/PageShell';
import { dayParts } from '@/components/events/format';
import { loadProtocols } from '@/components/protocols/data';
import { ProtocolsLoadError } from '@/components/protocols/ProtocolsLoadError';
import { protocols as t } from '@/locales/he/protocols';

export const metadata: Metadata = { title: t.meta.list, description: t.intro };

const BACK = { href: '/', label: t.backHome };

/** The published protocols, newest meeting first, of this year and past ones. Public, read per request. */
export default async function ProtocolsPage() {
  await connection();
  const state = await loadProtocols();
  if (state.kind !== 'ok') return <ProtocolsLoadError back={BACK} />;
  const list = state.data;

  return (
    <PageShell back={BACK}>
      <div className="grid w-full max-w-tablet gap-5.5 self-center">
        <div className="grid gap-3">
          <h1 className="text-large-title font-bold">{t.title}</h1>
          <p className="max-w-[62ch] text-subhead leading-[1.55] text-label-2">{t.intro}</p>
        </div>
        <Card>
          {list.length > 0 ? (
            <List>
              {list.map((entry) => (
                <ListRow
                  key={entry.id}
                  href={`/protocols/${entry.id}`}
                  leading={<IconSquare icon="doc" color="documents" />}
                  title={<span className="wrap-anywhere">{entry.title}</span>}
                  detail={
                    <span className="wrap-anywhere">
                      <time dateTime={entry.date}>{dayParts(entry.date).full}</time>
                      {entry.hasFile && ` · ${t.hasFile}`}
                    </span>
                  }
                />
              ))}
            </List>
          ) : (
            <EmptyState icon="doc" title={t.empty} text={t.emptyText} />
          )}
        </Card>
      </div>
    </PageShell>
  );
}
