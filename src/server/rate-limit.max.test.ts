import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { rateLimit, resetRateLimit } from './rate-limit';

const MIN = 60_000;
const T0 = 1_800_000_000_000;

beforeEach(() => {
  delete process.env.RATE_LIMIT_MAX_WRITES;
  resetRateLimit();
});

afterEach(() => {
  delete process.env.RATE_LIMIT_MAX_WRITES;
  resetRateLimit();
});

/** How many of `calls` calls at the same moment are allowed. */
function allowed(key: string, calls: number, max?: number, nowMs = T0): number {
  return Array.from({ length: calls }, () => rateLimit(key, nowMs, max)).filter(Boolean).length;
}

describe('rateLimit with an explicit maximum', () => {
  it('allows that many calls and denies the next', () => {
    expect(allowed('a', 5, 5)).toBe(5);
    expect(rateLimit('a', T0, 5)).toBe(false);
  });

  it('can be higher than the default', () => {
    expect(allowed('b', 20, 15)).toBe(15);
  });

  it.each(['1000', '1'])('wins over RATE_LIMIT_MAX_WRITES=%s', (value) => {
    process.env.RATE_LIMIT_MAX_WRITES = value;
    expect(allowed('c', 20, 5)).toBe(5);
  });

  it('keeps the 10-minute sliding window, without counting denied calls', () => {
    for (let i = 0; i < 5; i += 1) rateLimit('d', T0 + i * MIN, 5);
    expect(allowed('d', 10, 5, T0 + 9 * MIN)).toBe(0);
    // Only the first call has left the window.
    expect(allowed('d', 3, 5, T0 + 10 * MIN + 1)).toBe(1);
  });

  it('counts each key on its own', () => {
    expect(allowed('e', 6, 5)).toBe(5);
    expect(allowed('f', 6, 5)).toBe(5);
  });
});

describe('rateLimit without the third argument', () => {
  it('still allows 10', () => {
    expect(allowed('g', 20)).toBe(10);
  });

  it('still reads RATE_LIMIT_MAX_WRITES', () => {
    process.env.RATE_LIMIT_MAX_WRITES = '3';
    expect(allowed('h', 20)).toBe(3);
  });

  it('is not changed by an earlier call that passed a maximum', () => {
    allowed('i', 6, 5);
    expect(allowed('j', 20)).toBe(10);
  });
});
