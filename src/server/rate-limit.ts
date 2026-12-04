import { isIP } from 'node:net';

const WINDOW_MS = 10 * 60 * 1000;
const DEFAULT_MAX_WRITES = 10;
/** Quiet keys are swept at most this often, so a flood of distinct keys does not make every call a full scan. */
const PRUNE_EVERY_MS = 60 * 1000;
/** Hard cap on tracked keys; past it the oldest-inserted key is dropped. Bounds memory under a flood of addresses. */
const MAX_KEYS = 10_000;

type RateLimitState = { hits: Map<string, number[]>; lastPruneMs: number };

function createState(): RateLimitState {
  return { hits: new Map(), lastPruneMs: Number.NEGATIVE_INFINITY };
}

/** Independent stores keep public vendor traffic from evicting admin login counters. */
const vendorWrites = createState();
const adminLogins = createState();

function maxWrites(): number {
  const configured = Number(process.env.RATE_LIMIT_MAX_WRITES ?? DEFAULT_MAX_WRITES);
  return Number.isInteger(configured) && configured > 0 ? configured : DEFAULT_MAX_WRITES;
}

function pruneQuietKeys(state: RateLimitState, nowMs: number): void {
  if (nowMs - state.lastPruneMs < PRUNE_EVERY_MS) return;
  state.lastPruneMs = nowMs;
  const windowStart = nowMs - WINDOW_MS;
  for (const [key, times] of state.hits) {
    if (times.every((time) => time <= windowStart)) state.hits.delete(key);
  }
}

/**
 * Sliding window of 10 minutes, at most `max` calls per key; without one, `RATE_LIMIT_MAX_WRITES` (default 10),
 * the limit on writes.
 * Returns true when the write is allowed (and counts it); a denied call is not counted.
 */
export function rateLimit(key: string, nowMs: number, max: number = maxWrites()): boolean {
  return allow(vendorWrites, key, nowMs, max);
}

export function rateLimitLogin(key: string, nowMs: number, max: number): boolean {
  return allow(adminLogins, key, nowMs, max);
}

function allow(state: RateLimitState, key: string, nowMs: number, max: number): boolean {
  pruneQuietKeys(state, nowMs);
  const { hits } = state;
  const windowStart = nowMs - WINDOW_MS;
  const recent = (hits.get(key) ?? []).filter((time) => time > windowStart);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(nowMs);
  if (!hits.has(key) && hits.size >= MAX_KEYS) {
    const oldest = hits.keys().next();
    if (!oldest.done) hits.delete(oldest.value);
  }
  hits.set(key, recent);
  return true;
}

/** How many keys are tracked (for tests). */
export function trackedKeys(): number {
  return vendorWrites.hits.size;
}

/** Forgets every key (for tests). */
export function resetRateLimit(): void {
  for (const state of [vendorWrites, adminLogins]) {
    state.hits.clear();
    state.lastPruneMs = Number.NEGATIVE_INFINITY;
  }
}

const HEX_GROUP = /^[0-9a-f]{1,4}$/i;
const MAPPED_IPV4 = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i;

/**
 * An IPv6 address is keyed by its /64 prefix, since one subscriber holds a whole /64 and could otherwise
 * rotate through addresses to dodge the limit. IPv4-mapped addresses key as the IPv4 address. Anything
 * that does not parse is returned unchanged.
 */
function groupKey(address: string): string {
  const mapped = MAPPED_IPV4.exec(address);
  if (mapped?.[1]) return mapped[1];
  if (!address.includes(':')) return address;

  const halves = address.split('::');
  if (halves.length > 2) return address;
  const head = halves[0] === '' || halves[0] === undefined ? [] : halves[0].split(':');
  const tail = halves.length === 2 && halves[1] !== '' && halves[1] !== undefined ? halves[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return address;
  const groups = [...head, ...Array.from({ length: halves.length === 2 ? missing : 0 }, () => '0'), ...tail];
  if (groups.length !== 8 || !groups.every((group) => HEX_GROUP.test(group))) return address;
  const prefix = groups.slice(0, 4).map((group) => Number.parseInt(group, 16).toString(16));
  return `${prefix.join(':')}::/64`;
}

/**
 * Railway supplies the visitor in `X-Real-IP`. Enable this mode only behind Railway's public edge.
 * Other hosts use the final `X-Forwarded-For` entry from their trusted proxy. An unavailable Railway
 * visitor address uses one shared bucket. IPv6 addresses are grouped by /64.
 */
export function clientKey(headers: Headers): string {
  if (process.env.TRUST_RAILWAY_CLIENT_IP === 'true') {
    const real = headers.get('x-real-ip')?.trim();
    return real && isIP(real) ? groupKey(real) : 'local';
  }
  const last = headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
  return last ? groupKey(last) : 'local';
}
