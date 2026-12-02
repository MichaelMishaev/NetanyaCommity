import type { Metadata } from 'next';
import { LinkButton } from '@/components/common/Button';
import { PageShell } from '@/components/common/PageShell';
import { common } from '@/locales/he/common';

export const metadata: Metadata = { title: common.notFound.pageTitle };

/** Any address that names no page, in Hebrew, with its own title (UX-P2). */
export default function NotFound() {
  return (
    <PageShell>
      <h1 className="text-large-title font-bold">{common.notFound.title}</h1>
      <p className="max-w-[62ch] text-subhead leading-[1.55] text-label-2">{common.notFound.text}</p>
      <LinkButton href="/" variant="primary" className="lg:self-start">
        {common.notFound.back}
      </LinkButton>
    </PageShell>
  );
}
