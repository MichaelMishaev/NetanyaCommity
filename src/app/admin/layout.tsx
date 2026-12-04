import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { SavedToast } from '@/components/admin/SavedToast';
import { SAVED_COOKIE } from '@/lib/saved-flash';

/** Every admin page, with the toast of the last save. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const flash = (await cookies()).get(SAVED_COOKIE)?.value;
  return (
    <>
      {children}
      <SavedToast flash={flash} />
    </>
  );
}
