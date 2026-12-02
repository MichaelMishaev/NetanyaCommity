import { Card } from '@/components/common/Card';
import type { IconName } from '@/components/common/Icon';
import { IconSquare, type IconSquareColor } from '@/components/common/IconSquare';
import { List, ListRow } from '@/components/common/ListRow';
import { Section } from '@/components/common/Section';
import { home } from '@/locales/he/home';

const t = home.soon;

type Topic = { id: string; icon: IconName; color: IconSquareColor; copy: { title: string; text: string } };

// The sections that have no data yet (D-018). Each row keeps its section's old anchor, so links to
// /#schools, /#events, /#purchase and /#bylaws still land here.
const TOPICS: readonly Topic[] = [
  { id: 'schools', icon: 'school', color: 'schools', copy: t.schools },
  { id: 'events', icon: 'calendar', color: 'events', copy: t.events },
  { id: 'purchase', icon: 'bag', color: 'purchases', copy: t.purchase },
  { id: 'bylaws', icon: 'doc', color: 'documents', copy: t.bylaws },
];

/**
 * "בקרוב באתר": one compact card for the sections without data, a short row each with no chevron and
 * no check mark, since nothing is finished or clear there yet. It replaces their empty cards (D-018).
 */
export function ComingSoon() {
  return (
    <Section id="soon" title={t.title}>
      <Card>
        <List>
          {TOPICS.map(({ id, icon, color, copy }) => (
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
