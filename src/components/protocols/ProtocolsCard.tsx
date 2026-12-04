import { Card } from '@/components/common/Card';
import { IconSquare } from '@/components/common/IconSquare';
import { List, ListRow } from '@/components/common/ListRow';
import { Section } from '@/components/common/Section';
import { protocols as t } from '@/locales/he/protocols';

export const PROTOCOLS_ID = 'protocols';

/**
 * The home's way to the published protocols. `count` is the number of visible ones; with none the card is not
 * rendered, so the home never says that a hidden protocol exists.
 */
export function ProtocolsCard({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <Section id={PROTOCOLS_ID} title={t.home.title}>
      <Card>
        <List>
          <ListRow
            href="/protocols"
            leading={<IconSquare icon="doc" color="documents" />}
            title={t.home.linkTitle}
            detail={t.home.count(count)}
          />
        </List>
      </Card>
    </Section>
  );
}
