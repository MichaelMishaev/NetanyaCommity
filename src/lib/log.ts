/** Keys the log line sets itself; a context key with the same name is dropped, never overrides them. */
const RESERVED = new Set(['level', 'event', 'message', 'stack', 'time']);

/**
 * Writes one JSON line to stderr: `{ level: 'error', event, message, stack?, ...context, time }`.
 * Server code only. Pass no personal data in `context` (ids and counts, not names, phones or addresses).
 */
export function logError(event: string, error: unknown, context?: Record<string, string | number>): void {
  const safeContext = Object.fromEntries(Object.entries(context ?? {}).filter(([key]) => !RESERVED.has(key)));
  const entry = {
    level: 'error',
    event,
    message: error instanceof Error ? error.message : String(error),
    ...(error instanceof Error && error.stack ? { stack: error.stack } : {}),
    ...safeContext,
    time: new Date().toISOString(),
  };
  process.stderr.write(`${JSON.stringify(entry)}\n`);
}
