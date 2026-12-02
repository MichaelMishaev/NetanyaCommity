import { describe, expect, it, vi } from 'vitest';
import { loadState } from './load-state';

describe('loadState', () => {
  it('returns the data as ok', async () => {
    await expect(loadState('t.load', async () => [1, 2])).resolves.toEqual({ kind: 'ok', data: [1, 2] });
  });

  it('keeps an empty list as ok (the view shows the empty state)', async () => {
    await expect(loadState('t.load', async () => [])).resolves.toEqual({ kind: 'ok', data: [] });
  });

  it('maps null to not_found', async () => {
    await expect(loadState('t.load', async () => null)).resolves.toEqual({ kind: 'not_found' });
  });

  it('maps a database failure to error and logs it once', async () => {
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    try {
      const load = async (): Promise<string | null> => {
        throw new Error('connect ECONNREFUSED 127.0.0.1:5433');
      };
      await expect(loadState('suppliers.list.load_failed', load)).resolves.toEqual({ kind: 'error' });
      expect(write).toHaveBeenCalledTimes(1);
      const entry: unknown = JSON.parse(String(write.mock.calls[0]?.[0]));
      expect(entry).toMatchObject({ level: 'error', event: 'suppliers.list.load_failed', message: 'connect ECONNREFUSED 127.0.0.1:5433' });
    } finally {
      write.mockRestore();
    }
  });

  it('does not log on success', async () => {
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    try {
      await loadState('t.load', async () => 'x');
      await loadState('t.load', async () => null);
      expect(write).not.toHaveBeenCalled();
    } finally {
      write.mockRestore();
    }
  });
});
