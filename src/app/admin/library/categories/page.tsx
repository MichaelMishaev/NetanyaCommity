import type { Metadata } from 'next';
import { Button, buttonVariants } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { Section } from '@/components/common/Section';
import { AddCategoryForm, RenameCategoryForm } from '@/components/library/CategoryForm';
import { getDb } from '@/db/client';
import { libraryAdmin as t } from '@/locales/he/library';
import { requireAdmin } from '@/server/admin/guard';
import { archiveCategoryAction } from '@/server/admin/library/actions';
import { listAllFileCategories } from '@/server/admin/library/service';
import { resolveMunicipality } from '@/server/municipality';

export const metadata: Metadata = { title: t.categoriesMetaTitle, robots: { index: false, follow: false } };

/** The library's categories: adding, renaming, archiving, and restoring the archived ones. */
export default async function AdminFileCategoriesPage() {
  await requireAdmin();
  const db = getDb();
  const municipality = await resolveMunicipality(db);
  const categories = await listAllFileCategories(db, municipality.id);
  const active = categories.filter((category) => !category.archived);
  const archived = categories.filter((category) => category.archived);

  return (
    <PageShell back={{ href: '/admin/library', label: t.back }}>
      <div className="grid w-full max-w-phone gap-5.5 self-center">
        <h1 className="text-large-title font-bold">{t.categories}</h1>
        {active.length > 0 ? (
          <Card>
            <ul className="list-none divide-y divide-separator">
              {active.map((category) => (
                <li key={category.id} className="grid gap-3 px-4 py-3">
                  <p className="min-w-0 text-body font-semibold wrap-anywhere">{category.name}</p>
                  {/* Keyed by the saved name: after a rename it starts closed, with the name as stored. */}
                  <RenameCategoryForm key={category.name} category={{ id: category.id, name: category.name }} />
                  <details>
                    <summary className={`${buttonVariants({ variant: 'gray' })} w-full cursor-pointer list-none`}>
                      {t.archiveStep}
                    </summary>
                    <form action={archiveCategoryAction} className="grid gap-3 pt-3">
                      <input type="hidden" name="categoryId" value={category.id} />
                      <input type="hidden" name="archived" value="true" />
                      <p className="text-subhead">{t.categoryArchiveWarning}</p>
                      <Button type="submit" variant="primary">
                        {t.archiveConfirm}
                      </Button>
                    </form>
                  </details>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          archived.length === 0 && (
            <Card className="p-4">
              <p>{t.noCategories}</p>
            </Card>
          )
        )}

        <Card className="p-4">
          {/* A new key after each addition: the form starts empty again. */}
          <AddCategoryForm key={categories.length} />
        </Card>

        {archived.length > 0 && (
          <Section id="archived-categories" title={t.archivedTitle}>
            <Card>
              <ul className="list-none divide-y divide-separator">
                {archived.map((category) => (
                  <li key={category.id} className="px-4 py-3">
                    <form action={archiveCategoryAction} className="grid">
                      <input type="hidden" name="categoryId" value={category.id} />
                      <input type="hidden" name="archived" value="false" />
                      <Button type="submit" variant="gray" className="min-w-0 py-2 wrap-anywhere">
                        {t.restoreCategory(category.name)}
                      </Button>
                    </form>
                  </li>
                ))}
              </ul>
            </Card>
          </Section>
        )}
      </div>
    </PageShell>
  );
}
