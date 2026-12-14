import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { LinkButton } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { Icon, type IconName } from '@/components/common/Icon';
import { PageShell } from '@/components/common/PageShell';
import { categoryStyle } from '@/components/suppliers/category-style';
import { loadCategories, loadSupplier } from '@/components/suppliers/data';
import { SaveNotice } from '@/components/suppliers/SaveNotice';
import { SupplierLoadError } from '@/components/suppliers/SupplierLoadError';
import { VendorShare } from '@/components/suppliers/VendorShare';
import { telHref } from '@/lib/phone';
import { cn } from '@/lib/utils';
import { suppliers as t } from '@/locales/he/suppliers';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string | string[]; unchanged?: string | string[] }>;
};

/** "הספק לא נמצא · …" for an unknown vendor (UX-P2); the same read as the page, once per request. */
export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  await connection();
  const { id } = await params;
  const state = await loadSupplier(id);
  return { title: state.kind === 'not_found' ? t.meta.notFound : t.meta.detail };
}

function saveNotice(query: Awaited<Props['searchParams']>, version: number): string | null {
  if (query.saved !== undefined) return version === 1 ? t.detail.added : t.detail.saved;
  if (query.unchanged !== undefined) return t.detail.unchanged;
  return null;
}

/** Public details for the current vendor. */
export default async function SupplierPage({ params, searchParams }: Props) {
  await connection();
  const { id } = await params;
  const query = await searchParams;
  const state = await loadSupplier(id);
  if (state.kind === 'not_found') notFound();
  if (state.kind === 'error') return <SupplierLoadError />;

  const supplier = state.data;
  const notice = saveNotice(query, supplier.version);
  // A failed read of the type names leaves the types out; the vendor's details still show.
  const types = supplier.categoryIds.length > 0 ? await loadCategories() : null;
  const named = types?.kind === 'ok' ? types.data.filter((type) => supplier.categoryIds.includes(type.id)) : [];

  const editHref = `/suppliers/${supplier.id}/edit`;

  return (
    <PageShell back={{ href: '/suppliers', label: t.back }}>
      <header className="grid gap-1">
        <h1 className="text-large-title font-bold wrap-break-word">{supplier.name}</h1>
        {supplier.note && <p className="text-body wrap-break-word text-label-2">{supplier.note}</p>}
        {named.length > 0 && (
          <ul aria-label={t.detail.typesLabel} className="flex list-none flex-wrap gap-x-2">
            {named.map((type) => {
              const { icon, hue } = categoryStyle(type);
              return (
                <li key={type.id} className="min-w-0">
                  {/* The link is 44px tall for touch; only the chip inside it is painted. */}
                  <Link href={`/suppliers/types/${type.id}`} className="press inline-flex min-h-11 items-center">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-subhead font-semibold',
                        hue.soft,
                        hue.ink,
                      )}
                    >
                      <Icon name={icon} className="size-4" />
                      {type.name}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </header>
      {notice && <SaveNotice text={notice} />}
      <Card className="overflow-hidden">
        <dl className="divide-y-[0.5px] divide-separator">
          <ContactRow
            icon="phone"
            label={t.detail.phoneLabel}
            value={
              supplier.phone === null ? null : (
                <span dir="ltr" className="font-semibold">
                  {supplier.phone}
                </span>
              )
            }
            missing={t.list.noPhone}
            action={
              supplier.phone === null
                ? { href: editHref, text: t.detail.addPhone }
                : { href: telHref(supplier.phone), text: t.detail.call }
            }
          />
          <ContactRow
            icon="pin"
            label={t.detail.addressLabel}
            value={supplier.address}
            missing={t.list.noAddress}
            action={supplier.address === null ? { href: editHref, text: t.detail.addAddress } : undefined}
          />
        </dl>
      </Card>
      <LinkButton href={editHref} variant="gray" className="w-full bg-card">
        {t.detail.edit}
      </LinkButton>
      <VendorShare vendorId={supplier.id} title={supplier.name} />
    </PageShell>
  );
}

type ContactRowProps = {
  icon: IconName;
  /** Read by screen readers; the icon says it to the eye. */
  label: string;
  value: ReactNode;
  /** Shown instead of a value the vendor does not have. */
  missing: string;
  /** When set, the whole row is this link. */
  action?: { href: string; text: string } | undefined;
};

/** One contact detail, at least 60px tall (design.md: list rows). */
function ContactRow({ icon, label, value, missing, action }: ContactRowProps) {
  const rowClass = 'flex min-h-15 items-center gap-3 px-4 py-2.5';
  const content = (
    <>
      <Icon name={icon} className="size-5 shrink-0 text-tint-ink" />
      <span className="min-w-0 flex-1">
        <span className={cn('block text-body wrap-break-word', value === null && 'text-label-3')}>
          {value ?? missing}
        </span>
        {action && <span className="block text-footnote text-label-3">{action.text}</span>}
      </span>
      {action && <Icon name="chevron" className="size-4 shrink-0 text-gray" />}
    </>
  );
  return (
    <div>
      <dt className="sr-only">{label}</dt>
      <dd>
        {action ? (
          <a href={action.href} className={cn(rowClass, 'active:bg-fill')}>
            {content}
          </a>
        ) : (
          <div className={rowClass}>{content}</div>
        )}
      </dd>
    </div>
  );
}
