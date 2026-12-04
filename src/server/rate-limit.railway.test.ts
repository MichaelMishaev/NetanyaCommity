import { afterEach, describe, expect, it, vi } from 'vitest';
import { clientKey } from './rate-limit';

const forwarded = '198.51.100.9, 10.23.0.4';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('clientKey behind the Railway edge', () => {
  it('uses the edge visitor address instead of the last internal forwarding hop', () => {
    vi.stubEnv('TRUST_RAILWAY_CLIENT_IP', 'true');
    const headers = new Headers({ 'x-real-ip': '203.0.113.7', 'x-forwarded-for': forwarded });

    expect(clientKey(headers)).toBe('203.0.113.7');
  });

  it('keeps IPv6 prefix grouping for trusted edge visitor addresses', () => {
    vi.stubEnv('TRUST_RAILWAY_CLIENT_IP', 'true');
    const headers = new Headers({ 'x-real-ip': '2001:db8:1:2::3', 'x-forwarded-for': forwarded });

    expect(clientKey(headers)).toBe('2001:db8:1:2::/64');
  });

  it.each([undefined, '', 'not-an-ip', '203.0.113.7, 198.51.100.9'])(
    'uses the shared bucket when the edge visitor address is missing or invalid (%s)',
    (realIp) => {
      vi.stubEnv('TRUST_RAILWAY_CLIENT_IP', 'true');
      const headers = new Headers({ 'x-forwarded-for': forwarded });
      if (realIp !== undefined) headers.set('x-real-ip', realIp);

      expect(clientKey(headers)).toBe('local');
    },
  );

  it.each([undefined, 'false'])('preserves default forwarding outside Railway trust mode (%s)', (flag) => {
    vi.stubEnv('TRUST_RAILWAY_CLIENT_IP', flag);
    const headers = new Headers({ 'x-real-ip': '203.0.113.7', 'x-forwarded-for': forwarded });

    expect(clientKey(headers)).toBe('10.23.0.4');
    headers.delete('x-forwarded-for');
    expect(clientKey(headers)).toBe('local');
  });
});
