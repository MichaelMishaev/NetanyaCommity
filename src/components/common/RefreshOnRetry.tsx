'use client';

import { useRouter } from 'next/navigation';
import { useCallback, type ReactNode } from 'react';
import { RetryContext } from './retry-context';

/**
 * The one retry of the site: gives every `ErrorState` inside it, including those rendered by a server
 * component, a "טעינה מחדש" that refreshes the route, which reads the data again. `SectionBoundary`
 * uses it; wrap a page's data views in it directly when they need no error boundary.
 */
export function RefreshOnRetry({ children }: { children: ReactNode }) {
  const router = useRouter();
  const refresh = useCallback(() => router.refresh(), [router]);
  return <RetryContext value={refresh}>{children}</RetryContext>;
}
