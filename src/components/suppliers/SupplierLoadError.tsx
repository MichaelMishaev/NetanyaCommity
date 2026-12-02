import { Card } from '@/components/common/Card';
import { ErrorState } from '@/components/common/ErrorState';
import { PageShell } from '@/components/common/PageShell';
import { RefreshOnRetry } from '@/components/common/RefreshOnRetry';
import { common } from '@/locales/he/common';
import { suppliers as t } from '@/locales/he/suppliers';

/**
 * A vendor's page (details or edit) when the vendor cannot be read: its error state with "טעינה מחדש", which
 * reads the page again, and the top bar's way back to the list.
 */
export function SupplierLoadError() {
  return (
    <PageShell back={{ href: '/suppliers', label: t.back }}>
      <h1 className="text-large-title font-bold">{t.detail.fallbackTitle}</h1>
      <RefreshOnRetry>
        <Card>
          <ErrorState title={t.detail.errorTitle} text={common.states.errorText} />
        </Card>
      </RefreshOnRetry>
    </PageShell>
  );
}
