'use client';

import { useEffect, useRef } from 'react';
import { buttonVariants } from '@/components/common/Button';
import { Icon } from '@/components/common/Icon';
import { orderBySimilarity } from '@/lib/category-similar';
import { cn } from '@/lib/utils';
import { suppliers as t } from '@/locales/he/suppliers';
import type { SupplierCategory } from '@/server/contracts';
import { categoryStyle } from './category-style';

/**
 * "Are you sure this type does not exist?" before a new one is created. A bottom sheet of submit buttons inside
 * the vendor form, so it works without JavaScript; it comes after the form's own submit button, so Enter never
 * presses one of these. The server asks again unless the confirmed name is the typed one.
 */
export function NewTypeConfirm({ name, categories }: { name: string; categories: SupplierCategory[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    ref.current?.querySelector('button')?.focus();
  }, [name]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-label/40 p-2">
      <div
        ref={ref}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="new-type-title"
        aria-describedby="new-type-text"
        onKeyDown={(event) => {
          if (event.key === 'Escape') back.current?.click();
        }}
        className="flex max-h-[85svh] w-full max-w-phone flex-col gap-3 rounded-card bg-card p-4"
      >
        <h2 id="new-type-title" className="text-section font-bold">
          {t.types.confirmTitle}
        </h2>
        <p id="new-type-text" className="text-subhead leading-normal text-label-2">
          {t.types.confirmText(name)}
        </p>
        <ul role="list" className="min-h-0 list-none overflow-y-auto rounded-tile bg-fill-2">
          {orderBySimilarity(name, categories).map((category) => {
            const { icon, hue } = categoryStyle(category);
            return (
              <li key={category.id} className="not-first:border-t not-first:border-separator">
                <button
                  type="submit"
                  name="pickCategory"
                  value={category.id}
                  className="flex min-h-12 w-full items-center gap-2.5 px-3 text-start text-body"
                >
                  <span className={cn('grid size-8 shrink-0 place-items-center rounded-square', hue.soft, hue.ink)}>
                    <Icon name={icon} className="size-4.5" />
                  </span>
                  <span className="min-w-0 flex-1">{category.name}</span>
                  {category.similar && (
                    <span className="rounded-full bg-fill px-2 py-0.5 text-footnote font-bold">{t.types.similar}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        <button
          type="submit"
          name="confirmedNewCategory"
          value={name}
          className={buttonVariants({ variant: 'primary' })}
        >
          {t.types.yes}
        </button>
        <button
          ref={back}
          type="submit"
          name="pickCategory"
          value=""
          className={buttonVariants({ variant: 'plain' })}
        >
          {t.types.back}
        </button>
      </div>
    </div>
  );
}
