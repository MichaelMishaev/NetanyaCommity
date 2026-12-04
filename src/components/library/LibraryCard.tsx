import { Card } from '@/components/common/Card';
import { IconSquare } from '@/components/common/IconSquare';
import { List, ListRow } from '@/components/common/ListRow';
import { Section } from '@/components/common/Section';
import { library as t } from '@/locales/he/library';
import type { PublicLibrary } from './data';

export const LIBRARY_ID = 'library';

/**
 * The home's way into the library (D-032): one row that says how many files there are. `categories` comes as
 * `listPublicLibrary` gives it, so only visible files are counted; with none, nothing is rendered.
 */
export function LibraryCard({ categories }: { categories: PublicLibrary }) {
  const count = categories.reduce((total, category) => total + category.items.length, 0);
  if (count === 0) return null;
  return (
    <Section id={LIBRARY_ID} title={t.title}>
      <Card className="rise-rows">
        <List>
          <ListRow
            href="/library"
            leading={<IconSquare icon="doc" color="documents" />}
            title={t.home.link}
            detail={t.home.count(count)}
          />
        </List>
      </Card>
    </Section>
  );
}
