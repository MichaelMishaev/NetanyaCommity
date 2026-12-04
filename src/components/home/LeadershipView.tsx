import { Avatar } from '@/components/common/Avatar';
import { Card } from '@/components/common/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { List, ListRow } from '@/components/common/ListRow';
import { Section } from '@/components/common/Section';
import { home } from '@/locales/he/home';
import type { LeadershipState } from './home-state';

export const LEADERSHIP_ID = 'leadership';
const t = home.leadership;

type LeadershipViewProps = {
  state: LeadershipState;
  /** For the error state; inside a `SectionBoundary` the boundary's retry is used. */
  onRetry?: (() => void) | undefined;
};

/**
 * The citywide leadership (D-019, D-033, D-036), built from the shared list: the first member in the admin's order as
 * the featured row (a 44px crest monogram, white on the action colour inside the logo's yellow ring, on a soft band of
 * the action colour), then the others as compact tiles two to a row, each with a 32px monogram in the logo's colours
 * in turn. The section stays short while every full name shows; a long name wraps and is never cut. When the count
 * leaves the last tile alone, it takes the whole row. Rows are not links (there is no person page). Contact details
 * are never shown here (design.md §9). The count beside the title is not part of the heading's name.
 */
export function LeadershipView({ state, onRetry }: LeadershipViewProps) {
  switch (state.kind) {
    case 'ok': {
      const { committeeName, members } = state.leadership;
      const [lead, ...rest] = members;
      return (
        <Section id={LEADERSHIP_ID} title={committeeName} count={members.length}>
          {/* No scroll-driven row rise here (D-033): near the screen's bottom edge it leaves a member half-faded, and every
              name in this section must be readable at all times. The card's one-time entrance stays. */}
          <Card className="enter [--enter-i:5]">
            <List columns={2}>
              {lead && (
                <ListRow
                  featured
                  leading={<Avatar name={lead.fullName} size="ml" tone="solid" />}
                  title={lead.fullName}
                  detail={lead.positionTitle}
                />
              )}
              {rest.map((member, index) => (
                <ListRow
                  key={member.id}
                  size="compact"
                  span={rest.length % 2 === 1 && index === rest.length - 1 ? 'full' : 'cell'}
                  leading={<Avatar name={member.fullName} size="sm" hue={index} />}
                  title={member.fullName}
                  detail={member.positionTitle}
                />
              ))}
            </List>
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
