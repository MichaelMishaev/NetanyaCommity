import type { Metadata } from 'next';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { FileField } from '@/components/library/FileField';
import { ItemFields } from '@/components/library/ItemFields';
import { UploadError } from '@/components/library/UploadError';
import { VisibilityField } from '@/components/library/VisibilityField';
import { libraryAdmin as t } from '@/locales/he/library';
import { requireAdmin } from '@/server/admin/guard';

export const metadata: Metadata = { title: t.newMetaTitle, robots: { index: false, follow: false } };

const EMPTY = { title: '', description: '' };

/** A new file: one multipart request holds the details and the file, and works without JavaScript. */
export default async function AdminNewLibraryItemPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  await requireAdmin();
  const { error } = await searchParams;

  return (
    <PageShell back={{ href: '/admin/library', label: t.back }}>
      <div className="grid w-full max-w-phone gap-5.5 self-center">
        <h1 className="text-large-title font-bold">{t.newTitle}</h1>
        <UploadError code={error} />
        <Card className="p-4">
          <form method="post" action="/admin/library/upload" encType="multipart/form-data" className="grid gap-4">
            <ItemFields values={EMPTY} />
            <FileField />
            <VisibilityField defaultValue="false" />
            <Button type="submit" variant="primary">
              {t.upload}
            </Button>
          </form>
        </Card>
      </div>
    </PageShell>
  );
}
