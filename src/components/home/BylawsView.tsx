import { Card } from '@/components/common/Card';
import { IconSquare } from '@/components/common/IconSquare';
import { List, ListRow } from '@/components/common/ListRow';
import { Section } from '@/components/common/Section';
import { BYLAWS_SOURCE } from '@/content/bylaws';
import { home } from '@/locales/he/home';

export const BYLAWS_ID = 'bylaws';
const t = home.bylaws;

/**
 * The bylaws on the home (PRD §4, F08, D-020, D-041): two rows and nothing else. The first opens the full text on
 * `/bylaws`; the second opens the original PDF, to keep. Static: the text is in `content/bylaws.ts`. The anchor is
 * `bylaws`, the id its "בקרוב באתר" row had (D-018).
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
          <ListRow
            href={BYLAWS_SOURCE.pdfUrl}
            external
            chevron={false}
            leading={<IconSquare icon="install" color="documents" />}
            title={t.download}
            detail={t.downloadDetail}
          />
        </List>
      </Card>
    </Section>
  );
}
