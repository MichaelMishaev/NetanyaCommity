import type { Metadata } from 'next';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { errorMessage } from '@/components/protocols/error-message';
import { ProtocolForm } from '@/components/protocols/ProtocolForm';
import { protocols } from '@/locales/he/protocols';
import { requireAdmin } from '@/server/admin/guard';

const t = protocols.admin;

export const metadata: Metadata = { title: t.newMetaTitle, robots: { index: false, follow: false } };

/** A new protocol: a title, a day, and text or a file. A refused save comes back here with `?error=`. */
export default async function NewProtocolPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  await requireAdmin();
  const code = (await searchParams).error;
  const error = errorMessage(code);

  return (
    <PageShell back={{ href: '/admin/protocols', label: t.title }}>
      <div className="grid w-full max-w-tablet min-w-0 gap-5.5 self-center">
        <h1 className="text-large-title font-bold">{t.newProtocol}</h1>
        {error && (
          <div role="alert" className="grid gap-1 rounded-tile bg-bad-bg px-4 py-3 text-subhead text-bad">
            <p className="font-semibold">
              {t.notSaved} {error}
            </p>
            <p>{t.chooseFileAgain}</p>
          </div>
        )}
        <Card className="p-4">
          <ProtocolForm
            protocolId={null}
            title=""
            date=""
            body=""
            visible={false}
            version={null}
            file={null}
            refused={code === undefined ? null : 'other'}
            saved={null}
          />
        </Card>
      </div>
    </PageShell>
  );
}
