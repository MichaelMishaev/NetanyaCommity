import type { MetadataRoute } from 'next';
import { common } from '@/locales/he/common';

/** Makes the site installable, with the logo as the app icon. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: common.site.title,
    short_name: common.site.shortTitle,
    description: common.site.description,
    lang: 'he',
    dir: 'rtl',
    // `id` names the app apart from its address, so a later change of start_url keeps installs as one app.
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    // The logo's own white, so the splash screen shows no box around it.
    background_color: '#ffffff',
    // The `page` token of globals.css, as in the viewport of layout.tsx.
    theme_color: '#f2f2f7',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
