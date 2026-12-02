import { afterEach, describe, expect, it, vi } from 'vitest';
import nextConfig from '../next.config';

async function headerMap(): Promise<Map<string, string>> {
  const rules = (await nextConfig.headers?.()) ?? [];
  expect(rules).toHaveLength(1);
  expect(rules[0]?.source).toBe('/:path*');
  return new Map((rules[0]?.headers ?? []).map(({ key, value }) => [key, value]));
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('next.config security headers', () => {
  it('does not advertise the framework', () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it('keeps cacheComponents off', () => {
    expect(nextConfig.cacheComponents).toBeFalsy();
  });

  it('sends the framing, sniffing and referrer headers on every route, in every environment', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const headers = await headerMap();

    expect(headers.get('X-Frame-Options')).toBe('DENY');
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(headers.has('Strict-Transport-Security')).toBe(false);
  });

  it('adds HSTS in production only', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    expect((await headerMap()).get('Strict-Transport-Security')).toBe('max-age=63072000; includeSubDomains');
  });
});
