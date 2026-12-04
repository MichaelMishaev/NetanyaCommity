import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Button, buttonVariants } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { Section } from '@/components/common/Section';
import { EditItemForm } from '@/components/library/EditItemForm';
import { FileField } from '@/components/library/FileField';
import { fileKind, fileSize } from '@/components/library/format';
import { UploadError } from '@/components/library/UploadError';
import { getDb } from '@/db/client';
import { formatDateTimeIL } from '@/lib/datetime';
import { libraryAdmin as t } from '@/locales/he/library';
import { requireAdmin } from '@/server/admin/guard';
import { archiveItemAction } from '@/server/admin/library/actions';
import { getAdminLibraryItem, listAllFileCategories } from '@/server/admin/library/service';
import { resolveMunicipality } from '@/server/municipality';

export const metadata: Metadata = { title: t.editMetaTitle, robots: { index: false, follow: false } };

/** One file: its details and visibility, a new version, every version's download, archiving and restoring. */
export default async function AdminLibraryItemPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const { error } = await searchParams;
  const db = getDb();
  const municipality = await resolveMunicipality(db);
  const item = await getAdminLibraryItem(db, municipality.id, id);
  if (!item) notFound();
  const all = await listAllFileCategories(db, municipality.id);
  // The file keeps its own category even once that is archived.
  const categories = all.filter((category) => !category.archived || category.id === item.categoryId);
  const categoryArchived = all.some((category) => category.id === item.categoryId && category.archived);

  return (
    <PageShell back={{ href: '/admin/library', label: t.back }}>
      <div className="grid w-full max-w-phone gap-5.5 self-center">
        <div className="grid gap-1">
          <h1 className="text-large-title font-bold">{t.editTitle}</h1>
          {item.yearLabel !== null && <p className="text-subhead text-label-2">{t.year(item.yearLabel)}</p>}
        </div>
        <UploadError code={error} />
        {item.archived && (
          <p className="rounded-tile bg-bad-bg px-4 py-3 text-subhead font-semibold text-bad">{t.isArchived}</p>
        )}
        {categoryArchived && (
          <p className="rounded-tile bg-warn-bg px-4 py-3 text-subhead font-semibold text-warn">{t.categoryArchived}</p>
        )}
        <Card className="p-4">
          {/* A new key after a save: the form shows what is stored. */}
          <EditItemForm
            key={item.updatedAt.getTime()}
            itemId={item.id}
            categories={categories.map(({ id, name }) => ({ id, name }))}
            saved={{
              title: item.title,
              categoryId: item.categoryId,
              description: item.description ?? '',
              visible: item.visible,
            }}
          />
        </Card>

        <Section id="new-version" title={t.newVersion}>
          <Card className="p-4">
            <form
              method="post"
              action={`/admin/library/upload/${item.id}`}
              encType="multipart/form-data"
              className="grid gap-4"
            >
              <p className="text-subhead">{t.newVersionText}</p>
              <FileField />
              <Button type="submit" variant="primary">
                {t.upload}
              </Button>
            </form>
          </Card>
        </Section>

        <Section id="versions" title={t.versions}>
          <Card>
            <ul className="list-none divide-y divide-separator">
              {item.versions.map((version, index) => (
                <li key={version.version} className="grid gap-1 px-4 py-3">
                  <p className="text-body font-semibold">
                    {t.version(version.version)}
                    {index === 0 && ` · ${t.current}`}
                  </p>
                  <p className="text-subhead wrap-anywhere text-label-2">
                    <bdi>{version.file.name}</bdi>
                  </p>
                  <p className="text-footnote text-label-3">
                    <span dir="ltr">{fileKind(version.file.name)}</span>
                    {' · '}
                    <span dir="ltr">{fileSize(version.file.size)}</span>
                    {' · '}
                    {formatDateTimeIL(version.createdAt)}
                  </p>
                  <a
                    href={`/files/${version.file.id}`}
                    className={`${buttonVariants({ variant: 'gray' })} mt-1 justify-self-start`}
                  >
                    {t.download}
                    <span className="sr-only">: {t.version(version.version)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </Card>
        </Section>

        {item.archived ? (
          <form action={archiveItemAction} className="grid">
            <input type="hidden" name="itemId" value={item.id} />
            <input type="hidden" name="archived" value="false" />
            <Button type="submit" variant="gray">
              {t.restore}
            </Button>
          </form>
        ) : (
          <details>
            <summary className={`${buttonVariants({ variant: 'gray' })} w-full cursor-pointer list-none`}>
              {t.archiveStep}
            </summary>
            <form action={archiveItemAction} className="grid gap-3 pt-3">
              <input type="hidden" name="itemId" value={item.id} />
              <input type="hidden" name="archived" value="true" />
              <p className="text-subhead">{t.archiveWarning}</p>
              <Button type="submit" variant="primary">
                {t.archiveConfirm}
              </Button>
            </form>
          </details>
        )}
      </div>
    </PageShell>
  );
}
