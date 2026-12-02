'use client';

import { useContext } from 'react';
import { Icon } from './Icon';
import { RetryButton } from './RetryButton';
import { RetryContext } from './retry-context';

type ErrorStateProps = {
  /** What failed. */
  title: string;
  text: string;
  /** Defaults to the retry of the enclosing `RefreshOnRetry` or `SectionBoundary`. No retry, no button. */
  onRetry?: (() => void) | undefined;
};

/** Error state inside a card: red icon, what failed, "טעינה מחדש" for this section only (design.md §8). */
export function ErrorState({ title, text, onRetry }: ErrorStateProps) {
  const boundaryRetry = useContext(RetryContext);
  const retry = onRetry ?? boundaryRetry;

  return (
    <div role="alert" className="grid justify-items-start gap-2 p-4">
      <span className="grid size-11 place-items-center rounded-full bg-bad-bg text-bad">
        <Icon name="alert" />
      </span>
      <p className="text-body leading-[1.3] font-bold">{title}</p>
      <p className="text-subhead leading-normal text-label-2">{text}</p>
      {retry && (
        <div className="mt-1 flex flex-wrap gap-2">
          <RetryButton onRetry={retry} />
        </div>
      )}
    </div>
  );
}
