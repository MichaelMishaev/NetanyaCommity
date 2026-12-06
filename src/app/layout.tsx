import type { Metadata, Viewport } from 'next';
import { Frank_Ruhl_Libre, Heebo } from 'next/font/google';
import { Suspense, type ReactNode } from 'react';
import { GoogleAnalytics } from '@/components/common/GoogleAnalytics';
import { ServiceWorkerRegistration } from '@/components/common/ServiceWorkerRegistration';
import { siteUrl } from '@/lib/site-url';
import { common } from '@/locales/he/common';
import './globals.css';

// D-007: Apple's system font first (see --font-sans); Heebo elsewhere. Not preloaded, so devices that
// draw the system font never download it.
const heebo = Heebo({
  subsets: ['hebrew', 'latin'],
  variable: '--font-heebo',
  preload: false,
  display: 'swap',
});

// D-049: the serif of the representatives' names in the leadership section, and nowhere else.
const frank = Frank_Ruhl_Libre({
  subsets: ['hebrew', 'latin'],
  weight: ['700'],
  variable: '--font-frank',
  preload: false,
  display: 'swap',
});

// The icons and the share image are files beside this one (favicon.ico, icon.png, apple-icon.png,
// opengraph-image.jpg, manifest.ts); Next writes their tags.
export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: common.site.title,
  description: common.site.description,
  // No title or description here: each page's own are used for its link preview.
  openGraph: { type: 'website', locale: 'he_IL', siteName: common.site.title },
  appleWebApp: { capable: true, title: common.site.shortTitle, statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  // The `page` token of globals.css: metadata cannot read CSS variables.
  themeColor: '#f2f2f7',
  colorScheme: 'light',
  // Content may reach under the notch; safe-area insets are applied in the shell.
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // data-scroll-behavior: in-page anchors scroll smoothly; route changes jump to the top at once.
    <html lang="he" dir="rtl" className={`${heebo.variable} ${frank.variable}`} data-scroll-behavior="smooth">
      <body>
        {children}
        <ServiceWorkerRegistration />
        <Suspense fallback={null}>
          <GoogleAnalytics />
        </Suspense>
      </body>
    </html>
  );
}
