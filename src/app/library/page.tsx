import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Button, LinkButton } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { PageShell } from '@/components/common/PageShell';
import { RefreshOnRetry } from '@/components/common/RefreshOnRetry';
import { TextField } from '@/components/admin/TextField';
import { loadLibrary } from '@/components/library/data';
import { LibraryList } from '@/components/library/LibraryList';
import { common } from '@/locales/he/common';
import { library as t } from '@/locales/he/library';
import { LIBRARY_LIMITS } from '@/server/contracts';

export const metadata: Metadata = { title: t.meta.list };

type Props = { searchParams: Promise<{ search?: string | string[] }> };

/**
 * The public library (D-032): the visible files by category, searched by title. The search is a plain GET form,
 * so it works without JavaScript and its result has its own address.
 */
export default async function LibraryPage({ searchParams }: Props) {
  await connection();
  const query = (await searchParams).search;
  const search = (typeof query === 'string' ? query : '').trim().slice(0, LIBRARY_LIMITS.title);
  const state = await loadLibrary(search || undefined);

  return (
    <PageShell back={{ href: '/', label: t.backHome }}>
      <div className="grid w-full max-w-tablet gap-5.5 self-center">
        <div className="grid gap-3">
          <h1 className="text-large-title font-bold">{t.title}</h1>
          <p className="max-w-[62ch] text-subhead leading-[1.55] text-label-2">{t.intro}</p>
        </div>
        <Card className="p-4">
          <form method="get" action="/library" className="grid gap-3">
            {/* Keyed by the searched words: React applies a default only on mount. */}
            <TextField key={search} label={t.search} name="search" type="search" defaultValue={search} />
            <Button type="submit" variant="gray">
              {t.searchSubmit}
            </Button>
          </form>
        </Card>

        {state.kind !== 'ok' ? (
          <Card>
            <RefreshOnRetry>
              <ErrorState title={t.errorTitle} text={common.states.errorText} />
            </RefreshOnRetry>
          </Card>
        ) : state.data.length > 0 ? (
          <LibraryList categories={state.data} />
        ) : search ? (
          <Card className="grid justify-items-start gap-2 p-4">
            <p role="status">{t.noMatches(search)}</p>
            <LinkButton href="/library" variant="gray">
              {t.clearSearch}
            </LinkButton>
          </Card>
        ) : (
          <Card>
            <EmptyState icon="doc" title={t.emptyTitle} text={t.emptyText} />
          </Card>
        )}
      </div>
    </PageShell>
  );
}
