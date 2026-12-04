import { Card } from '@/components/common/Card';
import { IconSquare } from '@/components/common/IconSquare';
import { List, ListRow } from '@/components/common/ListRow';
import { Section } from '@/components/common/Section';
import { BYLAWS_SOURCE } from '@/content/bylaws';
import { home } from '@/locales/he/home';

export const BYLAWS_ID = 'bylaws';
const t = home.bylaws;

/**
 * The bylaws card on the home (PRD §4, F08) links to the full text on `/bylaws`.
 */
export function BylawsView() {
  return (
    <Section id={BYLAWS_ID} title={t.title}>
      <Card className="rise-rows">
        <List>
          <ListRow
            href="/bylaws"
            leading={<IconSquare icon="doc" color="documents" />}
            title={t.read}
            detail={BYLAWS_SOURCE.title}
          />
        </List>
      </Card>
    </Section>
  );
}
