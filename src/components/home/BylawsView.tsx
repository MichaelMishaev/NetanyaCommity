import { OriginalLink } from '@/components/bylaws/OriginalLink';
import { Card } from '@/components/common/Card';
import { hueAt } from '@/components/common/hues';
import { IconSquare } from '@/components/common/IconSquare';
import { List, ListRow } from '@/components/common/ListRow';
import { Section } from '@/components/common/Section';
import { BYLAWS_CHAPTERS, BYLAWS_SOURCE } from '@/content/bylaws';
import { BYLAWS_FACTS, chapterHref, clauseCount, factChapterTitles } from '@/content/bylaws-digest';
import { cn } from '@/lib/utils';
import { home } from '@/locales/he/home';

export const BYLAWS_ID = 'bylaws';
const t = home.bylaws;

const subheadingClass = 'px-4 pt-4.5 pb-1.5 text-footnote font-semibold text-label-3';

/**
 * The bylaws on the home (PRD §4, F08, D-020): the document named with whose it is, four of its numbers
 * (each tile in one of the logo's colours) with the chapters they come from, and its chapters, each a link into the full text on `/bylaws`. Under
 * them, where the copy was taken from and the original document. Static: the text is in
 * `content/bylaws.ts`. The anchor is `bylaws`, the id its "בקרוב באתר" row had (D-018).
 */
export function BylawsView() {
  return (
    <Section id={BYLAWS_ID} title={t.title} action={{ href: '/bylaws', label: t.readAll }}>
      <Card className="rise-rows">
        <div className="flex items-center gap-3 px-4 pt-4">
          <IconSquare icon="doc" color="documents" />
          <p className="min-w-0 flex-1">
            <span className="block text-body font-semibold">{BYLAWS_SOURCE.title}</span>
            <span className="block text-subhead leading-[1.35] text-label-3">{t.publisher}</span>
          </p>
        </div>

        <h3 className={subheadingClass}>{t.factsTitle}</h3>
        {/* The label comes first for a screen reader ("חברים…: 15"); the figure is drawn above it. */}
        <dl className="grid grid-cols-2 gap-2 px-4 narrow:grid-cols-1">
          {BYLAWS_FACTS.map((fact, index) => {
            // Four tiles, four of the logo's colours: sky, sun, amber, coral (no green tile, D-023).
            const hue = hueAt(index === 0 ? 0 : index + 2);
            return (
              <div
                key={fact.key}
                className={cn('rise flex flex-col-reverse justify-end gap-0.5 rounded-tile px-3 pt-2 pb-2.5', hue.soft)}
              >
                <dt className="text-footnote leading-[1.35] text-label-2">{t.facts[fact.key]}</dt>
                <dd className={cn('text-large-title font-bold tabular-nums', hue.ink)}>{fact.value}</dd>
              </div>
            );
          })}
        </dl>
        <p className="px-4 pt-2 text-caption leading-[1.4] text-label-3">{t.factsSource(factChapterTitles())}</p>

        <h3 className={subheadingClass}>{t.chaptersTitle}</h3>
        <List>
          {BYLAWS_CHAPTERS.map((chapter, index) => (
            <ListRow
              key={chapter.id}
              href={chapterHref(chapter.id)}
              leading={
                <span
                  aria-hidden="true"
                  className="grid size-8 shrink-0 place-items-center rounded-square bg-fill text-subhead font-bold text-tint-ink tabular-nums"
                >
                  {index + 1}
                </span>
              }
              title={chapter.title}
              detail={t.clauses(clauseCount(chapter))}
            />
          ))}
        </List>

        <div className="relative flex flex-wrap items-center gap-x-2 px-4 py-1.5 before:absolute before:inset-x-0 before:top-0 before:h-[0.5px] before:bg-separator">
          <span className="text-footnote text-label-3">{t.source}</span>
          <OriginalLink to="pdf" />
        </div>
      </Card>
    </Section>
  );
}
