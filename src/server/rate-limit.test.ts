import { afterEach, describe, expect, it } from 'vitest';
import { clientKey, rateLimit, resetRateLimit, trackedKeys } from './rate-limit';

const MIN = 60_000;
const T0 = 1_800_000_000_000;

afterEach(() => {
  delete process.env.RATE_LIMIT_MAX_WRITES;
  resetRateLimit();
});

describe('rateLimit', () => {
  it('allows 10 calls in the window and denies the 11th', () => {
    for (let i = 0; i < 10; i += 1) expect(rateLimit('a', T0 + i * 1000)).toBe(true);
    expect(rateLimit('a', T0 + 11_000)).toBe(false);
  });

  it('allows again once the window has passed', () => {
    for (let i = 0; i < 10; i += 1) rateLimit('b', T0);
    expect(rateLimit('b', T0 + 9 * MIN)).toBe(false);
    expect(rateLimit('b', T0 + 10 * MIN + 1)).toBe(true);
  });

  it('is a sliding window: old calls expire one by one', () => {
    for (let i = 0; i < 10; i += 1) rateLimit('c', T0 + i * MIN);
    expect(rateLimit('c', T0 + 9 * MIN + 1)).toBe(false);
    // The first call (T0) has left the window; one slot is free.
    expect(rateLimit('c', T0 + 10 * MIN + 1)).toBe(true);
    expect(rateLimit('c', T0 + 10 * MIN + 2)).toBe(false);
  });

  it('counts each key on its own', () => {
    for (let i = 0; i < 10; i += 1) rateLimit('d', T0);
    expect(rateLimit('d', T0)).toBe(false);
    expect(rateLimit('e', T0)).toBe(true);
  });

  it('does not count denied calls against the window', () => {
    for (let i = 0; i < 10; i += 1) rateLimit('f', T0);
    for (let i = 0; i < 20; i += 1) expect(rateLimit('f', T0 + 5 * MIN)).toBe(false);
    expect(rateLimit('f', T0 + 10 * MIN + 1)).toBe(true);
  });

  it('reads the maximum from RATE_LIMIT_MAX_WRITES', () => {
    process.env.RATE_LIMIT_MAX_WRITES = '2';
    expect(rateLimit('g', T0)).toBe(true);
    expect(rateLimit('g', T0)).toBe(true);
    expect(rateLimit('g', T0)).toBe(false);
  });

  it('falls back to 10 when RATE_LIMIT_MAX_WRITES is not a positive number', () => {
    process.env.RATE_LIMIT_MAX_WRITES = 'abc';
    for (let i = 0; i < 10; i += 1) expect(rateLimit('h', T0)).toBe(true);
    expect(rateLimit('h', T0)).toBe(false);
  });
});

describe('memory bounds', () => {
  it('forgets keys that went quiet, pruning at most once a minute', () => {
    for (let i = 0; i < 50; i += 1) rateLimit(`old${i}`, T0);
    expect(trackedKeys()).toBe(50);
    // Inside the window nothing is stale yet.
    rateLimit('fresh', T0 + 5 * MIN);
    expect(trackedKeys()).toBe(51);
    // The window has passed: the next call after a minute without a prune drops every quiet key.
    rateLimit('later', T0 + 11 * MIN);
    expect(trackedKeys()).toBeLessThanOrEqual(2);
  });

  it('does not scan on every call', () => {
    for (let i = 0; i < 20; i += 1) rateLimit(`old${i}`, T0);
    rateLimit('probe', T0 + 11 * MIN); // prunes: the 20 old keys go
    expect(trackedKeys()).toBe(1);
    // 20 keys whose calls are already outside the window (clock stepped back), added after that prune.
    for (let i = 0; i < 20; i += 1) rateLimit(`stale${i}`, T0);
    // 30 s after the last prune there is no new scan, so they are still tracked.
    rateLimit('probe2', T0 + 11 * MIN + 30_000);
    expect(trackedKeys()).toBe(22);
    // A minute after the last prune, the scan runs and drops them.
    rateLimit('probe3', T0 + 12 * MIN + 1);
    expect(trackedKeys()).toBeLessThanOrEqual(3);
  });

  it('caps the tracked keys at 10,000, evicting the oldest first', () => {
    process.env.RATE_LIMIT_MAX_WRITES = '1';
    for (let i = 0; i <= 10_000; i += 1) rateLimit(`k${i}`, T0);
    expect(trackedKeys()).toBe(10_000);
    // k0 was evicted, so it counts as new again; the newest key is still limited.
    expect(rateLimit('k10000', T0)).toBe(false);
    expect(rateLimit('k0', T0)).toBe(true);
    expect(trackedKeys()).toBe(10_000);
  });
});

describe('clientKey', () => {
  it('groups IPv6 addresses by their /64 prefix', () => {
    const a = clientKey(new Headers({ 'x-forwarded-for': '2001:db8:1:2:aaaa:bbbb:cccc:dddd' }));
    const b = clientKey(new Headers({ 'x-forwarded-for': '2001:0DB8:0001:0002::1' }));
    const other = clientKey(new Headers({ 'x-forwarded-for': '2001:db8:1:3::1' }));
    expect(a).toBe(b);
    expect(a).not.toBe(other);
    expect(a).toBe('2001:db8:1:2::/64');
  });

  it('expands :: before taking the prefix', () => {
    expect(clientKey(new Headers({ 'x-forwarded-for': '2001:db8::1' }))).toBe('2001:db8:0:0::/64');
    expect(clientKey(new Headers({ 'x-forwarded-for': '::1' }))).toBe('0:0:0:0::/64');
  });

  it('keys an IPv4-mapped IPv6 address as the IPv4 address', () => {
    expect(clientKey(new Headers({ 'x-forwarded-for': '::ffff:203.0.113.7' }))).toBe('203.0.113.7');
  });

  it('leaves IPv4 addresses and unparseable values as they are', () => {
    expect(clientKey(new Headers({ 'x-forwarded-for': '203.0.113.7' }))).toBe('203.0.113.7');
    expect(clientKey(new Headers({ 'x-forwarded-for': 'not-an-ip' }))).toBe('not-an-ip');
  });

  it('takes the right-most X-Forwarded-For entry, trimmed', () => {
    const headers = new Headers({ 'x-forwarded-for': '1.2.3.4, 5.6.7.8 ,  9.9.9.9 ' });
    expect(clientKey(headers)).toBe('9.9.9.9');
  });

  it('takes the only entry', () => {
    expect(clientKey(new Headers({ 'x-forwarded-for': '203.0.113.7' }))).toBe('203.0.113.7');
  });

  it('is "local" without the header or with an empty one', () => {
    expect(clientKey(new Headers())).toBe('local');
    expect(clientKey(new Headers({ 'x-forwarded-for': ' , ' }))).toBe('local');
  });
});
