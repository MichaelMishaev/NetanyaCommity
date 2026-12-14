import { Avatar } from '@/components/common/Avatar';
import { Icon } from '@/components/common/Icon';
import { cn } from '@/lib/utils';
import { schools as t } from '@/locales/he/schools';
import type { PublicSchool } from '@/server/contracts';
import styles from './schools.module.css';

/** The public school roll, with each school's current chairperson when one is recorded. */
export function SchoolsRoll({ schools }: { schools: readonly PublicSchool[] }) {
  return (
    <ul className={cn(styles.list, 'list-none')} role="list">
      {schools.map((school, index) => (
        <li key={school.id} className={cn(styles.row, 'relative flex min-h-16 items-center gap-3 px-4 py-2.5')}>
          {school.chair ? (
            <Avatar name={school.chair.fullName} hue={index} />
          ) : (
            <span
              aria-hidden="true"
              className="grid size-[2.5rem] shrink-0 place-items-center rounded-full bg-fill text-label-3"
            >
              <Icon name="school" />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block text-body font-semibold text-balance wrap-break-word">{school.name}</span>
            <span className={cn('block text-subhead leading-[1.35] text-balance wrap-break-word',
              school.chair ? 'text-label-2' : 'text-label-3')}>
              {school.chair ? t.chair(school.chair.positionTitle, school.chair.fullName) : t.noChair}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
