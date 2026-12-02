import { DrizzleQueryError } from 'drizzle-orm';

/** How far down an error's `cause` chain to look (Drizzle wraps the driver's error one level deep). */
const MAX_DEPTH = 5;

export type DatabaseErrorInfo = {
  /** The Postgres SQLSTATE (or a driver/system code such as ECONNREFUSED). */
  code: string;
  /** The violated constraint's name, when Postgres reported one. */
  constraint: string | null;
};

/** The error and its causes, outermost first, at most MAX_DEPTH deep. */
function* causeChain(error: unknown): Generator<object> {
  let current: unknown = error;
  for (let depth = 0; depth < MAX_DEPTH && typeof current === 'object' && current !== null; depth += 1) {
    yield current;
    current = (current as { cause?: unknown }).cause;
  }
}

/**
 * True when a query error is `error` or anywhere in its cause chain: its message carries the query and the
 * parameters (the visitor's input), so it must never be logged. Drizzle's `DrizzleQueryError` never sets its
 * own `name` (it reads "Error"), so it is recognised by class, or by the `query` and `params` it always holds;
 * the driver's `PostgresError` by name (its message can quote values, e.g. an invalid uuid).
 */
export function isQueryError(error: unknown): boolean {
  for (const link of causeChain(error)) {
    if (link instanceof DrizzleQueryError) return true;
    if ((link as { name?: unknown }).name === 'PostgresError') return true;
    if (Object.hasOwn(link, 'query') && Object.hasOwn(link, 'params')) return true;
  }
  return false;
}

/** The first Postgres code (and constraint) found along the `cause` chain, or null when there is none. */
export function databaseErrorInfo(error: unknown): DatabaseErrorInfo | null {
  let code: string | null = null;
  let constraint: string | null = null;
  for (const link of causeChain(error)) {
    const { code: linkCode, constraint_name: name } = link as { code?: unknown; constraint_name?: unknown };
    if (code === null && typeof linkCode === 'string') code = linkCode;
    if (constraint === null && typeof name === 'string') constraint = name;
  }
  return code === null ? null : { code, constraint };
}

/** True when `error`, or a cause in its chain, is a unique violation (23505) on `constraint`. */
export function isUniqueViolation(error: unknown, constraint: string): boolean {
  for (const link of causeChain(error)) {
    const { code, constraint_name: name } = link as { code?: unknown; constraint_name?: unknown };
    if (code === '23505' && name === constraint) return true;
  }
  return false;
}
