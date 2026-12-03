import type { Metadata } from 'next';
import { Button, LinkButton } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { admin as t } from '@/locales/he/admin';
import { suppliers } from '@/locales/he/suppliers';
import { signOutAction } from '@/server/admin/actions';
import { requireAdmin } from '@/server/admin/guard';

export const metadata: Metadata = { title: t.home.metaTitle, robots: { index: false, follow: false } };

/** The admin area. The editing screens (D-029) are added here. */
export default async function AdminPage() {
  await requireAdmin();
  return (
    <PageShell back={{ href: '/', label: t.back }}>
      <div className="grid w-full max-w-phone gap-4 self-center">
        <h1 className="text-large-title font-bold">{t.home.title}</h1>
        <Card className="grid gap-4 p-4">
          <LinkButton href="/admin/leadership" variant="primary">
            {t.leadership.title}
          </LinkButton>
          <LinkButton href="/admin/schools" variant="primary">
            {t.schools.title}
          </LinkButton>
          <LinkButton href="/admin/suppliers" variant="primary">
            {suppliers.admin.title}
          </LinkButton>
          <p className="text-body">{t.home.note}</p>
          <form action={signOutAction} className="grid">
            <Button type="submit" variant="gray">
              {t.home.signOut}
            </Button>
          </form>
        </Card>
      </div>
    </PageShell>
  );
}
