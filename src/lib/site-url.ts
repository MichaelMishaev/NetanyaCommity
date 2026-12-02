type Env = Record<string, string | undefined>;

/**
 * The public address of the site. Link previews need absolute image URLs (`metadataBase`).
 * SITE_URL wins (custom domain), then the domain Railway provides, then the local server.
 */
export function siteUrl(env: Env = process.env): URL {
  if (env.SITE_URL) return new URL(env.SITE_URL);
  if (env.RAILWAY_PUBLIC_DOMAIN) return new URL(`https://${env.RAILWAY_PUBLIC_DOMAIN}`);
  return new URL(`http://localhost:${env.PORT || '4310'}`);
}
