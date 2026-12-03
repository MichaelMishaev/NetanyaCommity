import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logInfo } from './log';

const NOW = '2026-12-03T10:00:00.000Z';

let stderr: string[] = [];
let stdout: string[] = [];

beforeEach(() => {
  stderr = [];
  stdout = [];
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk: unknown) => {
    stderr.push(String(chunk));
    return true;
  });
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk: unknown) => {
    stdout.push(String(chunk));
    return true;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** The one line written, parsed. */
function line(): unknown {
  const output = stderr.join('');
  expect(output.endsWith('\n')).toBe(true);
  expect(output.slice(0, -1)).not.toContain('\n');
  return JSON.parse(output);
}

describe('logInfo', () => {
  it('writes one JSON line to stderr with the level, the event, the message, the context and the time', () => {
    logInfo('synthetic_event', { outcome: 'ok', count: 2 });
    expect(line()).toEqual({ level: 'info', event: 'synthetic_event', message: 'synthetic_event', outcome: 'ok', count: 2, time: NOW });
    expect(stdout).toEqual([]);
  });

  it('needs no context', () => {
    logInfo('synthetic_event');
    expect(line()).toEqual({ level: 'info', event: 'synthetic_event', message: 'synthetic_event', time: NOW });
  });

  it('drops context keys that the line sets itself, as logError does', () => {
    logInfo('synthetic_event', { level: 'error', event: 'other', message: 'm', stack: 's', time: 'never', outcome: 'ok' });
    expect(line()).toEqual({ level: 'info', event: 'synthetic_event', message: 'synthetic_event', outcome: 'ok', time: NOW });
  });

  it('stays on one line when a value holds a line break', () => {
    logInfo('synthetic_event', { note: 'first\n{"level":"forged"}' });
    expect(line()).toEqual({ level: 'info', event: 'synthetic_event', message: 'synthetic_event', note: 'first\n{"level":"forged"}', time: NOW });
  });
});
