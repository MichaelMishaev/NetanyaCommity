'use client';

import { Heebo } from 'next/font/google';
import { LinkButton } from '@/components/common/Button';
import { RetryButton } from '@/components/common/RetryButton';
import { common } from '@/locales/he/common';
import './globals.css';

// The same font as the root layout, which this file replaces when the layout itself fails.
const heebo = Heebo({ subsets: ['hebrew', 'latin'], variable: '--font-heebo', preload: false, display: 'swap' });

/**
 * When the root layout itself fails: its own Hebrew, right-to-left document (no page shell, which
 * belongs to the layout), with "טעינה מחדש" and a way home.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="he" dir="rtl" className={heebo.variable}>
      <body>
        <title>{common.failure.pageTitle}</title>
        <main
          id="main"
          className="mx-auto grid max-w-phone gap-3 px-4 pt-[calc(24px+env(safe-area-inset-top))] pb-[calc(24px+env(safe-area-inset-bottom))] md:max-w-tablet lg:max-w-desktop lg:px-6"
        >
          <h1 className="text-large-title font-bold">{common.failure.title}</h1>
          <p className="max-w-[62ch] text-subhead leading-[1.55] text-label-2">{common.states.errorText}</p>
          <div className="flex flex-wrap gap-2">
            <RetryButton onRetry={retry} variant="primary" />
            <LinkButton href="/" variant="gray" className="min-h-[50px]">
              {common.notFound.back}
            </LinkButton>
          </div>
        </main>
      </body>
    </html>
  );
}
