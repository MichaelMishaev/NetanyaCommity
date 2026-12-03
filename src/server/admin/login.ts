import { rateLimit } from '../rate-limit';
import type { AdminConfig } from './config';
import { verifyPassword } from './password';
import { createSessionToken, SESSION_MS } from './session';

export const LOGIN_MAX_ATTEMPTS = 5;
// The per-address limit does not bound a flood from many addresses, and scrypt runs on Node's four threads,
// which DNS lookups and file reads share. So only two checks run at once, eight wait, and the rest are refused.
export const MAX_VERIFICATIONS_RUNNING = 2;
export const MAX_VERIFICATIONS_WAITING = 8;

let running = 0;
const waiting: (() => void)[] = [];

function queueIsFull(): boolean {
  return running >= MAX_VERIFICATIONS_RUNNING && waiting.length >= MAX_VERIFICATIONS_WAITING;
}

/** Runs `task` when a slot is free. Call only when the queue is not full. */
async function inSlot<T>(task: () => Promise<T>): Promise<T> {
  // Everything up to this await happens synchronously, so the counts are right for the next caller.
  if (running >= MAX_VERIFICATIONS_RUNNING) await new Promise<void>((resolve) => waiting.push(resolve));
  else running += 1;
  try {
    return await task();
  } finally {
    // The slot passes to the next in line, or is freed.
    const next = waiting.shift();
    if (next) next();
    else running -= 1;
  }
}

export type LoginResult =
  | { kind: 'ok'; token: string; expiresAtMs: number }
  | { kind: 'wrong' }
  | { kind: 'rate_limited' }
  | { kind: 'unconfigured' };

export async function attemptLogin(input: {
  password: string;
  clientKey: string;
  nowMs: number;
  config: AdminConfig | null;
}): Promise<LoginResult> {
  const { password, clientKey, nowMs, config } = input;
  if (!config) return { kind: 'unconfigured' };
  // Room first, so an attempt that is never checked does not count against the address. Then count it. Both
  // before any await, so attempts sent at once cannot all pass. Its own key: not the vendor writes'.
  if (queueIsFull()) return { kind: 'rate_limited' };
  if (!rateLimit(`login:${clientKey}`, nowMs, LOGIN_MAX_ATTEMPTS)) return { kind: 'rate_limited' };
  if (!(await inSlot(() => verifyPassword(password, config.passwordHash)))) return { kind: 'wrong' };
  return { kind: 'ok', token: createSessionToken(config, nowMs), expiresAtMs: nowMs + SESSION_MS };
}
