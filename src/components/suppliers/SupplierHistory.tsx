import type { ReactNode } from 'react';
import { formatDateTimeIL } from '@/lib/datetime';
import { summarizeRevision, type TextChange } from '@/lib/revision-diff';
import { suppliers as t } from '@/locales/he/suppliers';
import type { SupplierField, SupplierRevision } from '@/server/contracts';

const hairline =
  'not-first:before:absolute not-first:before:inset-x-4 not-first:before:top-0 not-first:before:h-[0.5px] not-first:before:bg-separator';

/**
 * The change history, newest first (`revisions` must be newest first, as the service returns them). Each
 * entry leads with what happened at body size: the changes (before struck through, ←, after), or, for the
 * creation, "נוסף לרשימה" with its values. The date, time and editor follow as a footnote (UX-S6).
 * `role="list"` keeps the list semantics Safari drops from an unstyled list.
 */
export function SupplierHistory({
  revisions,
  controls,
  categoryNames = {},
}: {
  revisions: SupplierRevision[];
  /** Type names by id, archived ones too. */
  categoryNames?: Record<string, string>;
  controls?: (revision: SupplierRevision) => ReactNode;
}) {
  const typeNames = (ids: string[]) => ids.map((id) => categoryNames[id] ?? t.history.unknownType).join(', ');
  return (
    <ol role="list" className="list-none">
      {revisions.map((revision, index) => {
        const summary = summarizeRevision(revisions[index + 1] ?? null, revision);
        return (
          <li key={revision.revision} className={`relative grid gap-1 px-4 py-3 ${hairline}`}>
            {summary.kind === 'created' ? (
              <>
                <p className="text-body font-semibold">{t.history.created}</p>
                <ul role="list" className="list-none">
                  {summary.values.map(({ field, value }) => (
                    <li key={field} className="text-body leading-normal">
                      <span className="text-label-2">
                        {t.history.fields[field]}
                        {t.history.fieldSeparator}
                      </span>
                      <Value field={field} value={value} />
                    </li>
                  ))}
                  {revision.categoryIds.length > 0 && (
                    <li className="text-body leading-normal">
                      <span className="text-label-2">
                        {t.history.fields.categories}
                        {t.history.fieldSeparator}
                      </span>
                      <bdi>{typeNames(revision.categoryIds)}</bdi>
                    </li>
                  )}
                </ul>
              </>
            ) : summary.changes.length ? (
              <ul role="list" className="list-none">
                {summary.changes.map((change) => (
                  <ChangeLine
                    key={change.field}
                    change={
                      change.field === 'categories'
                        ? {
                            field: change.field,
                            before: typeNames(change.before) || null,
                            after: typeNames(change.after) || null,
                          }
                        : change
                    }
                  />
                ))}
              </ul>
            ) : (
              <p className="text-body">{t.history.noFieldChanges}</p>
            )}
            <p className="text-footnote text-label-3">
              {formatDateTimeIL(revision.createdAt)}
              {t.history.metaSeparator}
              <bdi>{revision.editorName ?? t.history.anonymous}</bdi>
            </p>
            {controls?.(revision)}
          </li>
        );
      })}
    </ol>
  );
}

/** `{field}: {before} ← {after}`: before in `label-3`, struck through; after in `label`, 600. */
function ChangeLine({ change }: { change: TextChange | { field: 'categories'; before: string | null; after: string | null } }) {
  const { field, before, after } = change;
  return (
    <li className="text-body leading-normal">
      <span className="text-label-2">
        {t.history.fields[field]}
        {t.history.fieldSeparator}
      </span>
      {before === null ? (
        <span className="text-label-3">{t.history.missing}</span>
      ) : (
        <del className="text-label-3">
          <Value field={field} value={before} />
        </del>
      )}
      <span className="text-label-3">{t.history.arrow}</span>
      {after === null ? (
        <span className="text-label-3">{t.history.missing}</span>
      ) : (
        <ins className="font-semibold text-label no-underline">
          <Value field={field} value={after} />
        </ins>
      )}
    </li>
  );
}

/**
 * A value, isolated from the Hebrew around it so Latin text or digits cannot reverse the arrow's reading
 * order. A phone is always left-to-right.
 */
function Value({ field, value }: { field: SupplierField | 'categories'; value: string }) {
  return field === 'phone' ? <bdi dir="ltr">{value}</bdi> : <bdi>{value}</bdi>;
}
