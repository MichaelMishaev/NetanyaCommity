/** Keys the log line sets itself; a context key with the same name is dropped, never overrides them. */
const RESERVED = new Set(['level', 'event', 'message', 'stack', 'time']);

function write(entry: Record<string, string | number>): void {
  process.stderr.write(`${JSON.stringify({ ...entry, time: new Date().toISOString() })}\n`);
}

function safe(context: Record<string, string | number> | undefined): Record<string, string | number> {
  return Object.fromEntries(Object.entries(context ?? {}).filter(([key]) => !RESERVED.has(key)));
}

/**
 * Writes one JSON line to stderr: `{ level: 'error', event, message, stack?, ...context, time }`.
 * Server code only. Pass no personal data in `context` (ids and counts, not names, phones or addresses).
 */
export function logError(event: string, error: unknown, context?: Record<string, string | number>): void {
  write({
    level: 'error',
    event,
    message: error instanceof Error ? error.message : String(error),
    ...(error instanceof Error && error.stack ? { stack: error.stack } : {}),
    ...safe(context),
  });
}

/**
 * The same for something that happened and is not an error: `{ level: 'info', event, message: event, ...context,
 * time }`. Railway's structured logs expect a `message`.
 */
export function logInfo(event: string, context?: Record<string, string | number>): void {
  write({ level: 'info', event, message: event, ...safe(context) });
}
