import Link from 'next/link';
import { buttonVariants } from '@/components/common/Button';
import { Icon } from '@/components/common/Icon';
import { telHref, whatsappHref } from '@/lib/phone';
import { cn } from '@/lib/utils';
import { suppliers as t } from '@/locales/he/suppliers';
import type { SupplierCategory, SupplierListItem } from '@/server/contracts';
import { categoryStyle } from './category-style';

type VendorRowProps = {
  vendor: SupplierListItem;
  /** Types to name under the vendor: all of them in search results, the other ones inside a type's list. */
  types: SupplierCategory[];
  /** Words before the types, e.g. "גם ב:". */
  typesLead?: string | undefined;
};

/** One vendor: the name links to its page; calling and WhatsApp are their own buttons, never nested in it. */
export function VendorRow({ vendor, types, typesLead }: VendorRowProps) {
  const whatsapp = whatsappHref(vendor.phone);
  return (
    <li className="relative grid min-w-0 gap-1 px-4 py-3 not-first:before:absolute not-first:before:inset-x-4 not-first:before:top-0 not-first:before:h-[0.5px] not-first:before:bg-separator">
      <Link
        href={`/suppliers/${vendor.id}`}
        className="flex min-h-11 items-center justify-between gap-2 text-body font-semibold"
      >
        <span className="min-w-0 wrap-break-word">{vendor.name}</span>
        <Icon name="chevron" className="size-4 text-gray" />
      </Link>
      {vendor.note && <p className="text-subhead leading-normal wrap-break-word text-label-2">{vendor.note}</p>}
      {vendor.address && (
        <p className="flex items-start gap-1 text-subhead text-label-3">
          <Icon name="pin" className="mt-[0.15em] size-[1em]" />
          <span className="min-w-0 wrap-break-word">{vendor.address}</span>
        </p>
      )}
      {types.length > 0 && (
        <p className="flex flex-wrap items-center gap-1.5 text-footnote text-label-3">
          {typesLead && <span>{typesLead}</span>}
          {types.map((type) => {
            const { hue } = categoryStyle(type);
            return (
              <span key={type.id} className={cn('rounded-full px-2 py-0.5 font-semibold', hue.soft, hue.ink)}>
                {type.name}
              </span>
            );
          })}
        </p>
      )}
      <div className="mt-1 flex flex-wrap gap-2">
        {vendor.phone === null ? (
          <span className="text-subhead text-label-3">{t.list.noPhone}</span>
        ) : (
          <>
            <a
              href={telHref(vendor.phone)}
              aria-label={t.browse.call(vendor.name, vendor.phone)}
              className={buttonVariants({ variant: 'gray' })}
            >
              <Icon name="phone" />
              <span dir="ltr">{vendor.phone}</span>
            </a>
            {whatsapp && (
              <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t.browse.whatsappTo(vendor.name)}
                className={buttonVariants({ variant: 'gray' })}
              >
                <Icon name="chat" />
                {t.browse.whatsapp}
              </a>
            )}
          </>
        )}
      </div>
    </li>
  );
}
