import { notFound } from 'next/navigation';
import { describe, expect, it, vi } from 'vitest';
import type { Leadership } from '@/server/contracts';
import { loadHomeState, type HomeData } from './home-state';

// Synthetic data only.
const leadership: Leadership = {
  committeeName: 'הנהגת בדיקה',
  academicYearLabel: 'תשפ״ז',
  members: [{ id: 'm1', fullName: 'נועה בדיקה', positionTitle: 'יו״ר לדוגמה' }],
};
const data = (value: Leadership | null): HomeData => ({ municipalityName: 'עיר בדיקה', leadership: value });

describe('loadHomeState', () => {
  it('maps a leadership with members to ok, with the city and the school year', async () => {
    await expect(loadHomeState(async () => data(leadership))).resolves.toEqual({
      municipalityName: 'עיר בדיקה',
      yearLabel: 'תשפ״ז',
      leadership: { kind: 'ok', leadership },
    });
  });

  it('maps null (no current year or committee) to empty, keeping the city, with no year', async () => {
    await expect(loadHomeState(async () => data(null))).resolves.toEqual({
      municipalityName: 'עיר בדיקה',
      yearLabel: null,
      leadership: { kind: 'empty' },
    });
  });

  it('maps a committee with no members to empty, keeping the city and the year', async () => {
    await expect(loadHomeState(async () => data({ ...leadership, members: [] }))).resolves.toEqual({
      municipalityName: 'עיר בדיקה',
      yearLabel: 'תשפ״ז',
      leadership: { kind: 'empty' },
    });
  });

  it('maps a database failure to error instead of crashing the page, and logs it once', async () => {
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    try {
      const load = async (): Promise<HomeData> => {
        throw new Error('connect ECONNREFUSED 127.0.0.1:5433');
      };
      await expect(loadHomeState(load)).resolves.toEqual({
        municipalityName: null,
        yearLabel: null,
        leadership: { kind: 'error' },
      });

      expect(write).toHaveBeenCalledTimes(1);
      const line = String(write.mock.calls[0]?.[0]);
      expect(line.endsWith('\n')).toBe(true);
      const entry: unknown = JSON.parse(line);
      expect(entry).toMatchObject({
        level: 'error',
        event: 'home.leadership.load_failed',
        message: 'connect ECONNREFUSED 127.0.0.1:5433',
      });
      expect(entry).toHaveProperty('stack');
      expect(entry).toHaveProperty('time');
    } finally {
      write.mockRestore();
    }
  });

  it("lets Next's own control-flow errors through, unlogged", async () => {
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    try {
      await expect(loadHomeState(async () => notFound())).rejects.toHaveProperty(
        'digest',
        expect.stringContaining('NEXT_HTTP_ERROR_FALLBACK'),
      );
      expect(write).not.toHaveBeenCalled();
    } finally {
      write.mockRestore();
    }
  });

  it('does not log when the leadership loads or is empty', async () => {
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    try {
      await loadHomeState(async () => data(leadership));
      await loadHomeState(async () => data(null));
      expect(write).not.toHaveBeenCalled();
    } finally {
      write.mockRestore();
    }
  });
});
