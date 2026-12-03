import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptLogin } from './admin/login';
import { rateLimit, resetRateLimit, trackedKeys } from './rate-limit';

vi.mock('./admin/password', () => ({ verifyPassword: async () => false }));

const now = 1_800_000_000_000;

beforeEach(resetRateLimit);
afterEach(resetRateLimit);

describe('vendor and admin rate-limit storage', () => {
  it('keeps login attempts out of the vendor-write key budget', async () => {
    await expect(attemptLogin({
      password: 'synthetic-input',
      clientKey: 'synthetic-login',
      nowMs: now,
      config: { passwordHash: 'mock-hash', sessionSecret: 'mock-session-value' },
    })).resolves.toEqual({ kind: 'wrong' });

    expect(trackedKeys()).toBe(0);
    expect(rateLimit('synthetic-vendor-one', now)).toBe(true);
    expect(rateLimit('synthetic-vendor-two', now)).toBe(true);
    expect(trackedKeys()).toBe(2);
  });
});
