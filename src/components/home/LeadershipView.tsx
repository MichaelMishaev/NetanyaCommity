import { Card } from '@/components/common/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Section } from '@/components/common/Section';
import { home } from '@/locales/he/home';
import type { LeadershipState } from './home-state';
import { HonourRoll } from './HonourRoll';

export const LEADERSHIP_ID = 'leadership';
const t = home.leadership;

type LeadershipViewProps = {
  state: LeadershipState;
  /** For the error state; inside a `SectionBoundary` the boundary's retry is used. */
  onRetry?: (() => void) | undefined;
};

/**
 * The citywide leadership (D-019, D-049): the section's title and count over the certificate of honour
 * (`HonourRoll`). The order is the admin's. Rows are not links (there is no person page). Contact details are never
 * shown here (design.md §9). The count beside the title is not part of the heading's name.
 */
export function LeadershipView({ state, onRetry }: LeadershipViewProps) {
  switch (state.kind) {
    case 'ok': {
      const { committeeName, members } = state.leadership;
      return (
        <Section id={LEADERSHIP_ID} title={committeeName} count={members.length}>
          {/* No scroll-driven row rise here (D-033): near the screen's bottom edge it leaves a member half-faded, and every
              name in this section must be readable at all times. The card's one-time entrance stays. */}
          <Card className="enter [--enter-i:5]">
            <HonourRoll members={members} />
          </Card>
        </Section>
      );
    }
    case 'empty':
      return (
        <Section id={LEADERSHIP_ID} title={t.title}>
          <Card>
            <EmptyState icon="people" title={t.emptyTitle} text={t.emptyText} />
          </Card>
        </Section>
      );
    case 'error':
      return (
        <Section id={LEADERSHIP_ID} title={t.title}>
          <Card>
            <ErrorState title={t.errorTitle} text={t.errorText} onRetry={onRetry} />
          </Card>
        </Section>
      );
  }
}
