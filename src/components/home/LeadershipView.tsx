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
 * The citywide leadership: a row per member with an initials avatar, the name and the position. Rows
 * are not links (there is no person page). Contact details are never shown here (design.md §9). The
 * count beside the title is not part of the heading's name.
 */
export function LeadershipView({ state, onRetry }: LeadershipViewProps) {
  switch (state.kind) {
    case 'ok': {
      const { committeeName, members } = state.leadership;
      return (
        <Section id={LEADERSHIP_ID} title={committeeName} count={members.length}>
          <Card>
            <List inset="avatar">
              {members.map((member, index) => (
                <ListRow
                  key={member.id}
                  leading={<Avatar name={member.fullName} index={index} />}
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
