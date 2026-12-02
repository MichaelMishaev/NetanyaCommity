'use client';

import { catchError, type ErrorInfo } from 'next/error';
import type { ReactNode } from 'react';
import { common } from '@/locales/he/common';
import { Card } from './Card';
import { ErrorState } from './ErrorState';
import { RefreshOnRetry } from './RefreshOnRetry';
import { Section } from './Section';

type BoundaryProps = {
  /** What failed, e.g. "לא הצלחנו לטעון את חברי ההנהגה". */
  fallbackTitle: string;
  /** When set, the error keeps the section's heading and anchor. */
  section?: { id: string; title: string } | undefined;
};

function SectionError({ fallbackTitle, section }: BoundaryProps, { retry }: ErrorInfo) {
  const error = (
    <Card>
      <ErrorState title={fallbackTitle} text={common.states.errorText} onRetry={retry} />
    </Card>
  );
  return section ? (
    <Section id={section.id} title={section.title}>
      {error}
    </Section>
  ) : (
    error
  );
}

// Next's boundary: lets notFound() and redirect() through, and its retry() refreshes the route
// (router.refresh() in a transition) and re-renders the children.
const Boundary = catchError(SectionError);

/**
 * Error boundary for one section: a failure shows `ErrorState` with "טעינה מחדש" in place of that
 * section only. Error states rendered inside it get the same retry (`RefreshOnRetry`).
 */
export function SectionBoundary({ fallbackTitle, section, children }: BoundaryProps & { children: ReactNode }) {
  return (
    <RefreshOnRetry>
      <Boundary fallbackTitle={fallbackTitle} section={section}>
        {children}
      </Boundary>
    </RefreshOnRetry>
  );
}
