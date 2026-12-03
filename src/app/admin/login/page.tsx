import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/admin/LoginForm';
import { PageShell } from '@/components/common/PageShell';
import { admin as t } from '@/locales/he/admin';
import { isAdmin } from '@/server/admin/guard';

export const metadata: Metadata = { title: t.login.metaTitle, robots: { index: false, follow: false } };

export default async function AdminLoginPage() {
  if (await isAdmin()) redirect('/admin');
  return (
    <PageShell back={{ href: '/', label: t.back }}>
      <div className="grid w-full max-w-phone gap-4 self-center">
        <h1 className="text-large-title font-bold">{t.login.title}</h1>
        <LoginForm />
      </div>
    </PageShell>
  );
}
