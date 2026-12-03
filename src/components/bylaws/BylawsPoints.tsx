import type { BylawsPoint } from '@/content/bylaws';
import { cn } from '@/lib/utils';

/**
 * The clauses of one chapter, as the source numbers them: an ordered list whose markers ("3.", "א.") are
 * written out, with sub-clauses nested under their clause. A clause that is only the heading of its
 * sub-clauses has no paragraph of its own. Markers follow the page's direction, so "3." reads in Hebrew
 * order. The text is shown as copied (`content/bylaws.ts`).
 */
export function BylawsPoints({ points, depth = 0 }: { points: readonly BylawsPoint[]; depth?: number }) {
  return (
    // The markers are in the text, so the list draws none of its own.
    <ol className={cn('grid list-none', depth === 0 ? 'gap-4' : 'gap-3')}>
      {points.map((point, index) => {
        const hasParagraph = point.text !== '' || point.lead !== undefined;
        return (
          <li key={index} className="flex gap-2">
            {point.marker !== undefined ? (
              <span className={cn('shrink-0 font-semibold text-tint-ink tabular-nums', depth === 0 ? 'w-8' : 'w-7')}>
                {point.marker}
              </span>
            ) : (
              // An unnumbered paragraph under a clause lines up with its numbered neighbours.
              depth > 0 && <span aria-hidden="true" className="w-7 shrink-0" />
            )}
            <div className="grid min-w-0 flex-1 gap-3">
              {hasParagraph && (
                <p>
                  {point.lead !== undefined && <strong className="font-bold">{point.lead} </strong>}
                  {point.text}
                </p>
              )}
              {point.children && <BylawsPoints points={point.children} depth={depth + 1} />}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
