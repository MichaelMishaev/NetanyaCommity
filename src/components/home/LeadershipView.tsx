import { Avatar } from '@/components/common/Avatar';
import { Card } from '@/components/common/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Section } from '@/components/common/Section';
import { cn } from '@/lib/utils';
import { home } from '@/locales/he/home';
import type { LeadershipMember } from '@/server/contracts';
import type { LeadershipState } from './home-state';

export const LEADERSHIP_ID = 'leadership';
const t = home.leadership;

type LeadershipViewProps = {
  state: LeadershipState;
  /** For the error state; inside a `SectionBoundary` the boundary's retry is used. */
  onRetry?: (() => void) | undefined;
};

/**
 * The first member in the admin's order, across the whole card on a soft band of the action colour: the crest
 * monogram (white on the action colour inside the logo's yellow ring), the name as a headline and the position in
 * its ink. A list item like the rest, so the list still reads in order.
 */
function LeadRow({ member }: { member: LeadershipMember }) {
  return (
    <li className="col-span-2 flex items-center gap-3.5 bg-linear-to-b from-tint-soft to-card px-4 pt-4 pb-3.5">
      <Avatar name={member.fullName} size="lg" tone="solid" />
      <span className="min-w-0 flex-1">
        <span className="block text-headline font-bold text-balance">{member.fullName}</span>
        <span className="block text-subhead font-semibold text-tint-ink text-balance">{member.positionTitle}</span>
      </span>
    </li>
  );
}

/**
 * Every other member as a tile, two to a row: the name, then the position. No monogram, so the name has the
 * tile's whole width; a long name or position wraps onto a second line and is never cut. Hairlines above each
 * tile and between the two columns. When the count leaves the last tile alone, it takes the whole row.
 */
function MemberTile({ member }: { member: LeadershipMember }) {
  return (
    <li
      className={cn(
        'min-w-0 border-t-[0.5px] border-separator px-4 py-3',
        // The first column's tiles (the lead is child 1, so they are the even children) draw the line between columns.
        'even:not-last:border-e-[0.5px]',
        'last:even:col-span-2',
      )}
    >
      <span className="block text-body font-semibold text-balance wrap-break-word">{member.fullName}</span>
      <span className="block text-subhead leading-[1.35] text-label-3 text-balance">{member.positionTitle}</span>
    </li>
  );
}

/**
 * The citywide leadership (D-019): the first member as the lead row, then the others as tiles two to a row, so
 * the section stays short while every full name shows. Rows are not links (there is no person page). Contact
 * details are never shown here (design.md §9). The count beside the title is not part of the heading's name.
 */
export function LeadershipView({ state, onRetry }: LeadershipViewProps) {
  switch (state.kind) {
    case 'ok': {
      const { committeeName, members } = state.leadership;
      const [lead, ...rest] = members;
      return (
        <Section id={LEADERSHIP_ID} title={committeeName} count={members.length}>
          <Card className="enter rise-rows [--enter-i:5]">
            <ul className="grid list-none grid-cols-2 overflow-hidden rounded-card">
              {lead && <LeadRow member={lead} />}
              {rest.map((member) => (
                <MemberTile key={member.id} member={member} />
              ))}
            </ul>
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
