'use client';

import { Card } from '@/components/common/Card';
import { ErrorState } from '@/components/common/ErrorState';
import { PageShell } from '@/components/common/PageShell';
import { suppliers as t } from '@/locales/he/suppliers';

/**
 * Shown when something unexpected fails below /suppliers, e.g. a save when the database is down. The
 * Server Action logs it first; Next hides its message from the browser.
 */
export default function SuppliersError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <PageShell>
      <h1 className="text-large-title font-bold">{t.list.title}</h1>
      <Card>
        <ErrorState title={t.failure.title} text={t.failure.text} onRetry={retry} />
      </Card>
    </PageShell>
  );
}
