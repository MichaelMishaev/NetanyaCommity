import { LinkButton } from './Button';
import { Icon, type IconName } from './Icon';

type EmptyStateProps = {
  icon: IconName;
  /** What is empty. */
  title: string;
  /** One sentence. */
  text: string;
  /** A next step, only to a page that exists. */
  action?: { href: string; label: string } | undefined;
};

/** Empty state inside a card: icon, what is empty, one sentence, an optional next step (design.md §8). */
export function EmptyState({ icon, title, text, action }: EmptyStateProps) {
  return (
    <div className="grid justify-items-start gap-2 p-4">
      <span className="grid size-11 place-items-center rounded-full bg-fill text-label-2">
        <Icon name={icon} />
      </span>
      <p className="text-body leading-[1.3] font-bold">{title}</p>
      <p className="text-subhead leading-normal text-label-2">{text}</p>
      {action && (
        <div className="mt-1 flex flex-wrap gap-2">
          <LinkButton href={action.href} variant="gray">
            {action.label}
          </LinkButton>
        </div>
      )}
    </div>
  );
}
