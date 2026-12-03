import { LinkButton } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { hueAt } from '@/components/common/hues';
import { Section } from '@/components/common/Section';
import { STRUCTURE_CHAPTER_IDS, STRUCTURE_STEPS, chapterById, chapterHref } from '@/content/bylaws-digest';
import { cn } from '@/lib/utils';
import { home } from '@/locales/he/home';

export const STRUCTURE_ID = 'structure';
const t = home.structure;

/**
 * "מהכיתה ועד העיר" (D-020): the five institutions of the bylaws as a ladder, from one class up to the
 * citywide committee shown above. A numbered node per institution, in the logo's five colours in its
 * order (D-022), joined by a line that draws as the reader scrolls; the last carries the yellow ring of
 * the leadership's first monogram. The wording is the home's summary, tied to its clauses in
 * `content/bylaws-digest.ts`; under it are links to the chapters it was made from. Static: no data is read.
 */
export function StructureView() {
  const last = STRUCTURE_STEPS.length - 1;
  return (
    <Section id={STRUCTURE_ID} title={t.title}>
      <Card className="rise-rows px-4 pt-4 pb-1.5">
        <p className="max-w-[62ch] text-subhead leading-[1.55] text-label-2">{t.intro}</p>
        <ol className="mt-4.5 list-none">
          {STRUCTURE_STEPS.map((step, index) => {
            const hue = hueAt(index);
            return (
              <li key={step.key} className="relative flex gap-3 pb-5 last:pb-3">
                {/* From under this node to the next one. */}
                {index < last && (
                  <span aria-hidden="true" className="line-draw absolute start-[17px] top-9 bottom-0 w-0.5 rounded-full bg-gray/35" />
                )}
                <span
                  aria-hidden="true"
                  className={cn(
                    'relative grid size-9 shrink-0 place-items-center rounded-full text-subhead font-bold tabular-nums',
                    hue.soft,
                    hue.ink,
                    index === last ? 'shadow-crest' : cn(hue.rim, 'ring-2 ring-inset'),
                  )}
                >
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1 pt-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <b className="text-body font-semibold">{t.steps[step.key].name}</b>
                    <span className="inline-flex min-h-5.5 items-center rounded-full bg-fill px-2 text-caption font-semibold text-label-2">
                      {t.levels[step.level]}
                    </span>
                  </p>
                  <p className="mt-0.5 text-subhead leading-[1.45] text-label-3">{t.steps[step.key].text}</p>
                </div>
              </li>
            );
          })}
        </ol>
        {/* The links start at the card's text edge: -ms-1.5 takes back the plain button's own padding. */}
        <div className="relative pt-3 before:absolute before:inset-x-0 before:top-0 before:h-[0.5px] before:bg-separator">
          <p className="text-footnote text-label-3">{t.chaptersLead}</p>
          <div className="-ms-1.5 flex flex-wrap gap-x-2">
            {STRUCTURE_CHAPTER_IDS.map((id) => {
              const chapter = chapterById(id);
              return (
                chapter && (
                  <LinkButton key={id} href={chapterHref(id)} variant="plain" className="text-start">
                    {chapter.title}
                  </LinkButton>
                )
              );
            })}
          </div>
        </div>
      </Card>
    </Section>
  );
}
