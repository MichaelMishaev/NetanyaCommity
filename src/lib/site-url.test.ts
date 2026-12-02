import { describe, expect, it } from 'vitest';
import { siteUrl } from './site-url';

describe('siteUrl', () => {
  it('prefers SITE_URL, so a custom domain wins over the Railway one', () => {
    const url = siteUrl({ SITE_URL: 'https://example.org', RAILWAY_PUBLIC_DOMAIN: 'app.up.railway.app' });
    expect(url.href).toBe('https://example.org/');
  });

  it('uses the Railway public domain over https', () => {
    expect(siteUrl({ RAILWAY_PUBLIC_DOMAIN: 'app.up.railway.app' }).href).toBe('https://app.up.railway.app/');
  });

  it('falls back to the local address on the default port', () => {
    expect(siteUrl({}).href).toBe('http://localhost:4310/');
  });

  it('follows PORT locally and ignores empty values', () => {
    expect(siteUrl({ SITE_URL: '', RAILWAY_PUBLIC_DOMAIN: '', PORT: '3100' }).href).toBe('http://localhost:3100/');
  });
});
