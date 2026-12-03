import { buttonVariants } from '@/components/common/Button';
import { Icon } from '@/components/common/Icon';
import { BYLAWS_SOURCE } from '@/content/bylaws';
import { cn } from '@/lib/utils';
import { bylaws as t } from '@/locales/he/bylaws';

type OriginalLinkProps = {
  /** The original PDF, or the page the copy was taken from. */
  to: 'pdf' | 'page';
  variant?: 'gray' | 'plain';
  className?: string;
};

/**
 * A link to the bylaws' source on beeri.online. It leaves the site, so it opens in a new tab (the reader
 * keeps their place) and says so to a screen reader.
 */
export function OriginalLink({ to, variant = 'plain', className }: OriginalLinkProps) {
  return (
    <a
      href={to === 'pdf' ? BYLAWS_SOURCE.pdfUrl : BYLAWS_SOURCE.pageUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(buttonVariants({ variant }), className)}
    >
      <Icon name="external" />
      <span>
        {to === 'pdf' ? t.pdfLink : t.pageLink}
        <span className="sr-only">{t.newTab}</span>
      </span>
    </a>
  );
}
