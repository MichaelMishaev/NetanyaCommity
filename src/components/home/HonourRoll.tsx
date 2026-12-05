import { hueAt } from '@/components/common/hues';
import { initials } from '@/lib/initials';
import { roleKind } from '@/lib/role-kind';
import { cn } from '@/lib/utils';
import type { Leadership } from '@/server/contracts';
import { RoleIcon } from './RoleIcon';
import styles from './leadership.module.css';

type Member = Leadership['members'][number];

/** The logo, drawn simply: the yellow double ring, the five figures and the two red waves. */
function Emblem() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" data-emblem className="mx-auto mb-4 block size-14">
      <circle cx="32" cy="32" r="29" fill="none" strokeWidth="3" className="stroke-sun" />
      <circle cx="32" cy="32" r="25.5" fill="none" strokeWidth="1.2" className="stroke-sun" />
      <circle cx="19" cy="27" r="3" className="fill-sky" />
      <circle cx="24" cy="19.5" r="3" className="fill-leaf" />
      <circle cx="32" cy="16" r="3" className="fill-lime" />
      <circle cx="40" cy="19.5" r="3" className="fill-sun" />
      <circle cx="45" cy="27" r="3" className="fill-amber" />
      <g fill="none" strokeWidth="2.6" strokeLinecap="round" className="stroke-coral">
        <path d="M17 39c6-4 12-4 15-2s9 2 15-2" />
        <path d="M19 44c6-4 11-4 14-2s8 2 13-2" />
      </g>
    </svg>
  );
}

/** Under the first member: two short gold rules and the logo's waves. */
function Waves() {
  return (
    <svg viewBox="0 0 150 22" aria-hidden="true" focusable="false" className="mx-auto mt-[18px] block h-[22px] w-[150px]">
      <path d="M2 11h40M108 11h40" fill="none" strokeWidth="1.5" className="stroke-sun" />
      <g fill="none" strokeWidth="2" strokeLinecap="round" className="stroke-coral">
        <path d="M50 9c6-4 12-4 15-2s10 2 16-2 13-3 19 0" opacity=".8" />
        <path d="M52 15c6-4 11-4 14-2s10 2 16-2 12-3 17 0" opacity=".55" />
      </g>
    </svg>
  );
}

/** A small shield in one of the logo's colours, holding the role's icon. */
function Shield({ position, index }: { position: string; index: number }) {
  const hue = hueAt(index);
  return (
    <span className={cn('relative mb-1.5 grid h-11 w-10 place-items-center', hue.ink)}>
      <svg viewBox="0 0 40 44" aria-hidden="true" focusable="false" className="absolute inset-0 size-full">
        <path
          d="M20 2.5l15.5 5.5v12.5c0 10-6.6 17.4-15.5 21-8.9-3.6-15.5-11-15.5-21V8z"
          strokeWidth="1.5"
          className={styles[`shield${index % 6}`]}
        />
      </svg>
      <RoleIcon kind={roleKind(position)} className="relative mb-[3px] size-[1.125rem]" />
    </span>
  );
}

/**
 * The citywide leadership as a certificate of honour (D-049): a cream card in a double gold frame, the emblem, the
 * first member in the admin's order in a gold-ringed medallion, the waves, then everyone else centred with a role
 * shield. One list, so a screen reader hears one count. From four members after the first they stand two to a row,
 * and an odd count ends with three on a row, so nobody stands alone. Names are set in the serif (D-049) and always
 * show whole.
 */
export function HonourRoll({ members }: { members: Member[] }) {
  const [lead, ...rest] = members;
  const pairs = rest.length >= 4;
  // Six columns: a pair's member takes three, one of the closing three takes two.
  const thirdsFrom = rest.length % 2 === 1 ? rest.length - 3 : rest.length;
  return (
    <div className={cn(styles.frame, 'px-[22px] pt-7 pb-[26px] text-center')}>
      <Emblem />
      <ul role="list" className={cn('grid list-none', pairs ? 'grid-cols-6 gap-x-2 gap-y-5' : 'gap-[18px]')}>
        {lead && (
          <li className={cn('min-w-0', pairs && 'col-span-full')}>
            {/* A div, not a span: its ring reaches outside it, which is not a cut-off name. */}
            <div aria-hidden="true" data-medal className={cn(styles.medal, 'mx-auto mb-3')}>
              {initials(lead.fullName)}
            </div>
            <span className="block font-serif text-[1.75rem] leading-[1.15] font-bold text-balance wrap-break-word">
              {lead.fullName}
            </span>
            <span className="mt-1.5 flex items-start justify-center gap-1.5 text-subhead leading-[1.35] font-semibold text-tint-ink">
              <RoleIcon kind={roleKind(lead.positionTitle)} className="mt-px size-[1.125rem] shrink-0" />
              <span className="min-w-0 text-balance">{lead.positionTitle}</span>
            </span>
            <Waves />
          </li>
        )}
        {rest.map((member, index) => (
          <li
            key={member.id}
            className={cn(
              styles.member,
              'flex min-w-0 flex-col items-center',
              pairs && (index >= thirdsFrom ? 'col-span-2' : 'col-span-3'),
            )}
            style={{ animationDelay: `${350 + index * 80}ms` }}
          >
            <Shield position={member.positionTitle} index={index} />
            <span
              className={cn(
                'block max-w-full font-serif leading-[1.2] font-bold text-balance wrap-break-word',
                pairs ? 'text-[1.1875rem]' : 'text-[1.3125rem]',
              )}
            >
              {member.fullName}
            </span>
            <span className="mt-0.5 block max-w-full text-[0.875rem] leading-[1.35] text-balance text-label-2">
              {member.positionTitle}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
