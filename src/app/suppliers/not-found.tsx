import type { Metadata } from 'next';
import { LinkButton } from '@/components/common/Button';
import { PageShell } from '@/components/common/PageShell';
import { suppliers as t } from '@/locales/he/suppliers';

/**
 * Next reads this when it resolves the not-found title itself. The vendor pages also set it in their
 * `generateMetadata`, which is what applies when they call `notFound()` (UX-P2).
 */
export const metadata: Metadata = { title: t.meta.notFound };

/** An unknown vendor (`notFound()` from the vendor pages and the save action), in Hebrew. */
export default function SupplierNotFound() {
  return (
    <PageShell>
      <h1 className="text-large-title font-bold">{t.notFound.title}</h1>
      <p className="max-w-[62ch] text-subhead leading-[1.55] text-label-2">{t.notFound.text}</p>
      <LinkButton href="/suppliers" variant="primary" className="lg:self-start">
        {t.notFound.back}
      </LinkButton>
    </PageShell>
  );
}
