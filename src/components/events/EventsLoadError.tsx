import { Card } from '@/components/common/Card';
import { ErrorState } from '@/components/common/ErrorState';
import { PageShell } from '@/components/common/PageShell';
import { RefreshOnRetry } from '@/components/common/RefreshOnRetry';
import type { BackLink } from '@/components/common/TopBar';
import { common } from '@/locales/he/common';
import { events as t } from '@/locales/he/events';

/** A calendar page whose read failed: the title, what failed and "טעינה מחדש". */
export function EventsLoadError({ back }: { back: BackLink }) {
  return (
    <PageShell back={back}>
      <h1 className="text-large-title font-bold">{t.title}</h1>
      <Card>
        <RefreshOnRetry>
          <ErrorState title={t.errorTitle} text={common.states.errorText} />
        </RefreshOnRetry>
      </Card>
    </PageShell>
  );
}
