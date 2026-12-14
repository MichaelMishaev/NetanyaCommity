import { Avatar } from '@/components/common/Avatar';
import { buttonVariants, LinkButton } from '@/components/common/Button';
import { Icon } from '@/components/common/Icon';
import { ListRow } from '@/components/common/ListRow';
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
  /** The position in the list: the monogram takes the logo's colours in turn. */
  hue?: number;
};

/**
 * A call or WhatsApp button. Phone first: tighter padding so both fit side by side at 320px, each growing to share
 * the row (one alone fills it). If they cannot fit (a large text size), they wrap to two full-width lines instead of
 * overflowing. From 768px they size to their words.
 */
const actionClass = 'grow gap-1 px-2.5 whitespace-nowrap md:grow-0 md:gap-1.5 md:px-4';

/**
 * One vendor, a `ListRow` of a `List inset="avatar"`: the monogram, name and note are the link to its page; the
 * address, types, and the call and WhatsApp buttons sit below it, outside that link.
 */
export function VendorRow({ vendor, types, typesLead, hue = 0 }: VendorRowProps) {
  const whatsapp = whatsappHref(vendor.phone);
  return (
    <ListRow
      href={`/suppliers/${vendor.id}`}
      // Top-aligned: with a long name and note on a phone the monogram stays beside the name, not mid-block.
      leading={
        <span className="flex shrink-0 self-start">
          <Avatar name={vendor.name} hue={hue} />
        </span>
      }
      title={<span className="wrap-break-word">{vendor.name}</span>}
      detail={vendor.note ? <span className="wrap-break-word">{vendor.note}</span> : undefined}
      below={
        <div className="contents lg:flex lg:flex-wrap lg:items-center lg:justify-between lg:gap-x-4">
          <div className="contents lg:grid lg:min-w-0 lg:flex-1 lg:basis-32 lg:gap-1">
            {vendor.address && (
              <p className="flex items-start gap-1 text-subhead text-label-3">
                <Icon name="pin" className="mt-[0.15em] size-[1em] shrink-0" />
                <span className="min-w-0 wrap-break-word">{vendor.address}</span>
              </p>
            )}
            {types.length > 0 && (
              <p className="flex flex-wrap items-center gap-1.5 text-footnote text-label-3">
                {typesLead && <span>{typesLead}</span>}
                {types.map((type) => {
                  const { hue: typeHue } = categoryStyle(type);
                  return (
                    <span key={type.id} className={cn('rounded-full px-2 py-0.5 font-semibold', typeHue.soft, typeHue.ink)}>
                      {type.name}
                    </span>
                  );
                })}
              </p>
            )}
          </div>
          <div className="contents lg:flex lg:max-w-full lg:flex-wrap lg:items-center lg:justify-end lg:gap-2">
            {vendor.phone === null ? (
              <p className="text-subhead text-label-3">{t.list.noPhone}</p>
            ) : (
              <div className="flex flex-wrap gap-2 lg:gap-1.5">
                <a
                  href={telHref(vendor.phone)}
                  aria-label={t.browse.call(vendor.name, vendor.phone)}
                  className={cn(buttonVariants({ variant: 'gray' }), actionClass)}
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
                    className={cn(buttonVariants({ variant: 'gray' }), actionClass)}
                  >
                    <Icon name="chat" />
                    {t.browse.whatsapp}
                  </a>
                )}
              </div>
            )}
            <LinkButton
              href={`/suppliers/${vendor.id}/edit`}
              aria-label={t.browse.editVendor(vendor.name)}
              variant="plain"
              className="min-w-11 justify-self-start"
            >
              {t.detail.edit}
            </LinkButton>
          </div>
        </div>
      }
    />
  );
}
