import { Card } from '@/components/common/Card';
import type { IconName } from '@/components/common/Icon';
import { IconSquare, type IconSquareColor } from '@/components/common/IconSquare';
import { List, ListRow } from '@/components/common/ListRow';
import { Section } from '@/components/common/Section';
import { home } from '@/locales/he/home';

const t = home.soon;

type Topic = { id: string; icon: IconName; color: IconSquareColor; copy: { title: string; text: string } };

// The sections that have no data yet (D-018). Each row keeps its section's old anchor, so links to
// /#schools, /#events and /#purchase still land here. The bylaws left this card when their text was
// added (D-020): `#bylaws` is now their own section.
const TOPICS: readonly Topic[] = [
  { id: 'schools', icon: 'school', color: 'schools', copy: t.schools },
  { id: 'events', icon: 'calendar', color: 'events', copy: t.events },
  { id: 'purchase', icon: 'bag', color: 'purchases', copy: t.purchase },
];

/**
 * "בקרוב באתר": one compact card for the sections without data, a short row each with no chevron and
 * no check mark, since nothing is finished or clear there yet. It replaces their empty cards (D-018).
 */
export function ComingSoon({ hasSchools = false, hasEvents = false }: { hasSchools?: boolean; hasEvents?: boolean }) {
  // A row leaves once its section has data (D-018).
  const hasData: Partial<Record<string, boolean>> = { schools: hasSchools, events: hasEvents };
  const topics = TOPICS.filter(({ id }) => !hasData[id]);
  return (
    <Section id="soon" title={t.title}>
      <Card className="enter rise-rows [--enter-i:7]">
        <List>
          {topics.map(({ id, icon, color, copy }) => (
            <ListRow
              key={id}
              id={id}
              leading={<IconSquare icon={icon} color={color} />}
              title={copy.title}
              detail={copy.text}
            />
          ))}
        </List>
      </Card>
    </Section>
  );
}
