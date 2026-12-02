'use client';

import { useTransition } from 'react';
import { common } from '@/locales/he/common';
import { Button } from './Button';
import { Icon } from './Icon';

/** "טעינה מחדש": runs `onRetry` in a transition and reads "טוענים מחדש…" until it settles. */
export function RetryButton({ onRetry, variant = 'gray' }: { onRetry: () => void; variant?: 'primary' | 'gray' }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant={variant}
      aria-disabled={pending || undefined}
      onClick={() => {
        if (!pending) startTransition(onRetry);
      }}
    >
      <Icon name="retry" />
      {pending ? common.states.retrying : common.states.retry}
    </Button>
  );
}
