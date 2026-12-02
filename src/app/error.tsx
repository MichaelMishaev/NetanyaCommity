'use client';

import { LinkButton } from '@/components/common/Button';
import { PageShell } from '@/components/common/PageShell';
import { RetryButton } from '@/components/common/RetryButton';
import { common } from '@/locales/he/common';

/**
 * Any page that fails unexpectedly, in Hebrew, with "טעינה מחדש" (Next's `retry` reads the page
 * again) and a way home. The server logs the error; Next hides its message from the browser.
 */
export default function RootError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <PageShell>
      <h1 className="text-large-title font-bold">{common.failure.title}</h1>
      <p className="max-w-[62ch] text-subhead leading-[1.55] text-label-2">{common.states.errorText}</p>
      <div className="flex flex-wrap gap-2">
        <RetryButton onRetry={retry} variant="primary" />
        <LinkButton href="/" variant="gray" className="min-h-[50px]">
          {common.notFound.back}
        </LinkButton>
      </div>
    </PageShell>
  );
}
