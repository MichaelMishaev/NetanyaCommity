import type { Metadata } from 'next';
import { Cousine, Frank_Ruhl_Libre } from 'next/font/google';
import { BylawsPoints } from '@/components/bylaws/BylawsPoints';
import { OriginalLink } from '@/components/bylaws/OriginalLink';
import { Icon } from '@/components/common/Icon';
import { PageShell } from '@/components/common/PageShell';
import { BYLAWS_CHAPTERS, BYLAWS_SOURCE } from '@/content/bylaws';
import { chapterAnchor } from '@/content/bylaws-digest';
import { cn } from '@/lib/utils';
import { bylaws as t } from '@/locales/he/bylaws';
import styles from './retro.module.css';

// Only this page uses them, so only this page loads them.
const serif = Frank_Ruhl_Libre({ subsets: ['hebrew', 'latin'], variable: '--font-retro-serif', display: 'swap' });
const typewriter = Cousine({
  subsets: ['hebrew', 'latin'],
  weight: ['400', '700'],
  variable: '--font-retro-type',
  display: 'swap',
});

const TOC_ID = 'bylaws-toc';

export const metadata: Metadata = { title: t.meta.title, description: t.subtitle };

/**
 * The bylaws in full (PRD §4, F08, D-020), as an old typed document (D-029, mock
 * `docs/uiux/mockups/bylaws-retro.html`): a stamped cover, a table of contents, one punched and
 * numbered sheet per chapter with its clauses typed as copied and a filing stamp, then where the copy came from and the original document. Static: nothing is read
 * per request, and it reads the same without JavaScript.
 */
export default function BylawsPage() {
  return (
    <PageShell back={{ href: '/', label: t.back }}>
      <div className={cn(styles.desk, serif.variable, typewriter.variable)}>
        <header className={cn(styles.sheet, styles.cover)}>
          <p className={styles.over}>{t.subtitle}</p>
          <h1 className={styles.title}>{BYLAWS_SOURCE.title}</h1>
          <p className={styles.stamp}>
            <Icon name="doc" className="size-4" />
            {t.stamp}
          </p>
        </header>

        <nav id={TOC_ID} tabIndex={-1} aria-label={t.chaptersNav} className={cn(styles.sheet, styles.toc)}>
          <h2 className={styles.tocTitle}>{t.tocTitle}</h2>
          <ol>
            {BYLAWS_CHAPTERS.map((chapter) => (
              <li key={chapter.id}>
                <a href={`#${chapterAnchor(chapter.id)}`}>
                  <span className={styles.tocName}>{chapter.title}</span>
                  <span aria-hidden="true" className={styles.dots} />
                  <Icon name="chevron" className={cn(styles.tocArrow, 'size-4')} />
                </a>
              </li>
            ))}
          </ol>
        </nav>

        {BYLAWS_CHAPTERS.map((chapter, index) => {
          const anchor = chapterAnchor(chapter.id);
          return (
            <section key={chapter.id} id={anchor} tabIndex={-1} aria-labelledby={`h-${anchor}`} className={cn(styles.sheet, styles.page)}>
              <header className={styles.chapterHead}>
                <p className={styles.kicker}>{t.chapterNumber(index + 1)}</p>
                <h2 id={`h-${anchor}`}>{chapter.title}</h2>
              </header>
              <div className={styles.clauses}>
                <BylawsPoints points={chapter.points} />
              </div>
              <p className={styles.up}>
                <a href={`#${TOC_ID}`}>{t.backToToc}</a>
              </p>
              {/* Decoration: the chapter's number is already in its heading. */}
              <p aria-hidden="true" className={styles.filed}>
                <span>{t.sheetStamp}</span>
                <span>{t.chapterNumber(index + 1)}</span>
              </p>
            </section>
          );
        })}

        <footer className={cn(styles.sheet, styles.source)}>
          <p>{t.sourceNote}</p>
          <div>
            <OriginalLink to="pdf" variant="gray" />
          </div>
        </footer>
      </div>
    </PageShell>
  );
}
