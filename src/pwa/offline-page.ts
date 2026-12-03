import { common } from '@/locales/he/common';

/** The logo on the offline page. The service worker keeps a copy, since the network is gone when it shows. */
export const OFFLINE_LOGO = '/icons/icon-192.png';

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ENTITIES[char] ?? char);
}

/**
 * The page the installed app shows when a page cannot load for lack of a connection (D-021).
 *
 * A whole document on its own, not a Next.js page: served offline in place of `/suppliers`, a page's
 * scripts would start the router with another address's data. Its look copies the tokens of
 * `globals.css` (page, label, label-2, tint), as it cannot load the stylesheet.
 *
 * "טעינה מחדש" is a link to the same address, so it works without scripts; the small script only
 * reloads by itself when the connection returns.
 */
export function offlinePageHtml(): string {
  const t = common.offline;
  return `<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#f2f2f7">
<meta name="robots" content="noindex">
<title>${escapeHtml(t.pageTitle)}</title>
<style>
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;min-height:100svh;display:grid;place-items:center;background:#f2f2f7;color:#1c1c1e;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","SF Hebrew",Heebo,system-ui,"Segoe UI",Arial,sans-serif;line-height:1.45;-webkit-font-smoothing:antialiased}
main{display:grid;justify-items:center;gap:12px;max-width:440px;padding:calc(24px + env(safe-area-inset-top)) 24px calc(24px + env(safe-area-inset-bottom));text-align:center}
img{width:96px;height:96px;border-radius:50%;background:#fff;box-shadow:0 0 0 .5px rgb(0 0 0/.08),0 8px 24px rgb(1 71 75/.16)}
h1{margin:12px 0 0;font-size:1.75rem;line-height:1.2;font-weight:700}
p{margin:0;max-width:34ch;font-size:1.0625rem;line-height:1.55;color:#48484a}
a{display:inline-flex;align-items:center;justify-content:center;min-height:50px;margin-top:12px;padding:0 24px;border-radius:9999px;background:#0a6f96;color:#fff;font-size:1.0625rem;font-weight:600;text-decoration:none}
a:focus-visible{outline:3px solid #1c1c1e;outline-offset:2px}
</style>
</head>
<body>
<main>
<img src="${OFFLINE_LOGO}" alt="${escapeHtml(t.logoAlt)}" width="96" height="96">
<h1>${escapeHtml(t.title)}</h1>
<p>${escapeHtml(t.text)}</p>
<a href="">${escapeHtml(common.states.retry)}</a>
</main>
<script>addEventListener("online",function(){location.reload()})</script>
</body>
</html>
`;
}
