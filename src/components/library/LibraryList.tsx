import { buttonVariants } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { Section } from '@/components/common/Section';
import { todayInIsrael } from '@/lib/datetime';
import { library as t } from '@/locales/he/library';
import type { PublicLibrary } from './data';
import { fileKind, fileSize } from './format';

/** `03.12.2026`: the day in Israel. */
function day(date: Date): string {
  return todayInIsrael(date).split('-').reverse().join('.');
}

/**
 * The files by category, each with its kind, size, school year and a download. The download is a plain link:
 * a `next/link` would fetch the file ahead of the click.
 */
export function LibraryList({ categories }: { categories: PublicLibrary }) {
  return (
    <>
      {categories.map((category) => (
        <Section
          key={category.id}
          id={`category-${category.id}`}
          title={<span className="wrap-anywhere">{category.name}</span>}
          count={category.items.length}
        >
          <Card className="rise-rows">
            <ul className="list-none divide-y divide-separator">
              {category.items.map((item) => (
                <li key={item.id} className="grid gap-1 px-4 py-3.5">
                  <h3 className="text-body leading-[1.3] font-semibold text-balance wrap-anywhere">{item.title}</h3>
                  {item.description !== null && (
                    <p className="max-w-[62ch] text-subhead leading-normal wrap-anywhere whitespace-pre-line text-label-2">
                      {item.description}
                    </p>
                  )}
                  <p className="text-footnote text-label-3">
                    <span dir="ltr">{fileKind(item.file.name)}</span>
                    {' · '}
                    <span dir="ltr">{fileSize(item.file.size)}</span>
                    {item.yearLabel !== null && ` · ${t.year(item.yearLabel)}`}
                    {' · '}
                    {t.updated(day(item.updatedAt))}
                  </p>
                  <a
                    href={`/files/${item.file.id}`}
                    className={`${buttonVariants({ variant: 'gray' })} mt-1.5 justify-self-start`}
                  >
                    {t.download}
                    <span className="sr-only">: {item.title}</span>
                  </a>
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      ))}
    </>
  );
}
