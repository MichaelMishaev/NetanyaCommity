import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemberOrder } from './MemberOrder';

/**
 * "Several presses on an arrow" (docs/superpowers/plans/2026-12-03-admin-leadership-editing.md): presses are
 * counted while the row stays put, and 700ms after the last one the member moves in one save. Synthetic data.
 */

const { moveMemberAction } = vi.hoisted(() => ({ moveMemberAction: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('@/server/admin/leadership/actions', () => ({
  moveMemberAction,
  addMemberAction: vi.fn(),
  updateMemberAction: vi.fn(),
  endMemberAction: vi.fn(),
  restoreMemberAction: vi.fn(),
}));

const WAIT = 700;

type Member = { id: string; fullName: string; positionTitle: string };

const member = (n: number, fullName: string): Member => ({
  id: `30000000-0000-4000-8000-00000000000${n}`,
  fullName,
  positionTitle: `תפקיד ${n} לדוגמה`,
});

const A = member(1, 'אורית בדיקה');
const B = member(2, 'בועז לדוגמה');
const C = member(3, 'גלית בדיקתית');
const D = member(4, 'דורון לבדיקה');
const E = member(5, 'הילה לדוגמה');
const MEMBERS = [A, B, C, D, E];

const up = (m: Member) => screen.getByRole<HTMLButtonElement>('button', { name: `העלאת ${m.fullName}` });
const down = (m: Member) => screen.getByRole<HTMLButtonElement>('button', { name: `הורדת ${m.fullName}` });

/** What each save sent, in order. */
const saves = () =>
  moveMemberAction.mock.calls.map(([data]) => {
    const form = data as FormData;
    return { membershipId: form.get('membershipId'), direction: form.get('direction'), steps: form.get('steps') };
  });
const save = (m: Member, direction: 'up' | 'down', steps: number) => ({
  membershipId: m.id,
  direction,
  steps: String(steps),
});

async function wait(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function press(button: HTMLElement, times = 1): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await act(async () => {
      fireEvent.click(button);
    });
  }
}

/** The texts of the polite live regions that say something. */
const announced = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('[aria-live="polite"], [role="status"], output'))
    .map((region) => region.textContent?.trim() ?? '')
    .filter(Boolean);

const rowOrder = () => screen.getAllByRole('listitem').map((item) => MEMBERS.find((m) => item.textContent?.includes(m.fullName))?.id);

beforeEach(() => {
  vi.useFakeTimers();
  moveMemberAction.mockReset();
  moveMemberAction.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('MemberOrder: the list', () => {
  it('shows every member in order, with the position, the two arrows and the edit link', () => {
    render(<MemberOrder members={MEMBERS} />);
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(MEMBERS.length);
    for (const [index, m] of MEMBERS.entries()) {
      const item = within(rows[index] as HTMLElement);
      expect(rows[index]?.textContent).toContain(m.fullName);
      expect(rows[index]?.textContent).toContain(m.positionTitle);
      expect(item.getByRole('button', { name: `העלאת ${m.fullName}` })).toBeTruthy();
      expect(item.getByRole('button', { name: `הורדת ${m.fullName}` })).toBeTruthy();
      expect(item.getByRole('link', { name: `עריכת ${m.fullName}` }).getAttribute('href')).toBe(`/admin/leadership/${m.id}`);
    }
  });

  it('has a polite live region from the start, saying nothing', () => {
    const { container } = render(<MemberOrder members={MEMBERS} />);
    expect(container.querySelector('[aria-live="polite"], [role="status"], output')).not.toBeNull();
    expect(announced(container)).toEqual([]);
  });

  it('without JavaScript each arrow submits its member, its direction and one step', () => {
    const host = document.createElement('div');
    host.innerHTML = renderToStaticMarkup(<MemberOrder members={MEMBERS} />);
    for (const m of MEMBERS) {
      for (const [direction, label] of [
        ['up', `העלאת ${m.fullName}`],
        ['down', `הורדת ${m.fullName}`],
      ] as const) {
        const button = within(host).getByRole<HTMLButtonElement>('button', { name: label });
        const form = button.closest('form');
        expect(form, label).not.toBeNull();
        expect(button.type, label).toBe('submit');
        const value = (name: string) =>
          button.name === name ? button.value : (form?.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.value ?? null);
        expect(value('membershipId'), label).toBe(m.id);
        expect(value('direction'), label).toBe(direction);
        expect([null, '1'], label).toContain(value('steps'));
        expect(button.disabled, label).toBe((m === A && direction === 'up') || (m === E && direction === 'down'));
      }
    }
  });
});

describe('MemberOrder: counting presses', () => {
  it('saves one press as one step, 700ms after it and not before', async () => {
    render(<MemberOrder members={MEMBERS} />);
    await press(down(B));
    await wait(WAIT - 1);
    expect(moveMemberAction).not.toHaveBeenCalled();
    await wait(1);
    expect(saves()).toEqual([save(B, 'down', 1)]);
    await wait(5_000);
    expect(moveMemberAction).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['down', A, 3],
    ['up', E, 4],
  ] as const)('saves several presses %s as one save of that many places', async (direction, m, times) => {
    render(<MemberOrder members={MEMBERS} />);
    await press(direction === 'up' ? up(m) : down(m), times);
    await wait(WAIT);
    expect(saves()).toEqual([save(m, direction, times)]);
  });

  it('counts the 700ms from the last press', async () => {
    render(<MemberOrder members={MEMBERS} />);
    await press(down(A));
    await wait(500);
    await press(down(A));
    await wait(500);
    await press(down(A));
    await wait(WAIT - 1);
    expect(moveMemberAction).not.toHaveBeenCalled();
    await wait(1);
    expect(saves()).toEqual([save(A, 'down', 3)]);
  });

  it('keeps the row where it is while waiting', async () => {
    render(<MemberOrder members={MEMBERS} />);
    await press(down(A), 2);
    await wait(WAIT - 1);
    expect(rowOrder()).toEqual(MEMBERS.map((m) => m.id));
  });

  it('lets opposite presses cancel, and saves the net', async () => {
    render(<MemberOrder members={MEMBERS} />);
    await press(down(C), 2);
    await press(up(C), 3);
    await wait(WAIT);
    expect(saves()).toEqual([save(C, 'up', 1)]);
  });

  it('saves nothing for a net of zero', async () => {
    const { container } = render(<MemberOrder members={MEMBERS} />);
    await press(down(C));
    await press(up(C));
    expect(announced(container)).toEqual([]);
    await wait(5_000);
    expect(moveMemberAction).not.toHaveBeenCalled();
  });

  it.each([
    ['down', 'up'],
    ['up', 'down'],
  ] as const)('clamps the count %s to the places available, so one press back is felt', async (direction, back) => {
    render(<MemberOrder members={MEMBERS} />);
    const arrow = { up: () => up(C), down: () => down(C) };
    // Two places are available either way.
    await press(arrow[direction](), 6);
    await press(arrow[back]());
    await wait(WAIT);
    expect(saves()).toEqual([save(C, direction, 1)]);
  });

  it('saves the clamped number of places', async () => {
    render(<MemberOrder members={MEMBERS} />);
    await press(down(B), 10);
    await wait(WAIT);
    expect(saves()).toEqual([save(B, 'down', 3)]);
  });
});

describe('MemberOrder: which arrows are disabled', () => {
  it('disables up for the first and down for the last', () => {
    render(<MemberOrder members={MEMBERS} />);
    expect(up(A).disabled).toBe(true);
    expect(down(A).disabled).toBe(false);
    expect(up(E).disabled).toBe(false);
    expect(down(E).disabled).toBe(true);
    for (const m of [B, C, D]) {
      expect(up(m).disabled).toBe(false);
      expect(down(m).disabled).toBe(false);
    }
  });

  it.each([
    ['first', A, down, up],
    ['last', E, up, down],
  ] as const)('enables the %s member’s outer arrow only while something waits the other way', async (_end, m, inward, outward) => {
    render(<MemberOrder members={MEMBERS} />);
    await press(inward(m), 2);
    expect(outward(m).disabled).toBe(false);
    await press(outward(m), 2);
    expect(outward(m).disabled).toBe(true);
    await wait(5_000);
    expect(moveMemberAction).not.toHaveBeenCalled();
  });
});

describe('MemberOrder: what is shown while waiting', () => {
  it.each([
    [`${B.fullName}: מקום אחד למטה`, 'down', B, 1],
    [`${D.fullName}: מקום אחד למעלה`, 'up', D, 1],
    [`${B.fullName}: 2 מקומות למטה`, 'down', B, 2],
    [`${E.fullName}: 3 מקומות למעלה`, 'up', E, 3],
  ] as const)('announces "%s" politely', async (message, direction, m, times) => {
    const { container } = render(<MemberOrder members={MEMBERS} />);
    await press(direction === 'up' ? up(m) : down(m), times);
    expect(announced(container)).toEqual([message]);
    // Not an assertive announcement.
    expect(container.querySelector('[aria-live="assertive"], [role="alert"]')?.textContent?.trim() ?? '').toBe('');
  });

  it('shows the number of places on the pressed arrow, which keeps its name', async () => {
    render(<MemberOrder members={MEMBERS} />);
    expect(down(A).textContent).not.toMatch(/\d/);
    await press(down(A), 3);
    // `down(A)` finds the arrow by its accessible name, so the number has not become part of it.
    expect(down(A).textContent).toContain('3');
    for (const other of [up(A), up(B), down(B)]) expect(other.textContent).not.toMatch(/\d/);
  });

  it('drops the number once the new order is shown', async () => {
    const { rerender } = render(<MemberOrder members={MEMBERS} />);
    await press(down(A), 2);
    await wait(WAIT);
    await act(async () => {
      rerender(<MemberOrder members={[B, C, A, D, E]} />);
    });
    expect(rowOrder()).toEqual([B, C, A, D, E].map((m) => m.id));
    expect(down(A).textContent).not.toMatch(/\d/);
    await wait(5_000);
    expect(moveMemberAction).toHaveBeenCalledTimes(1);
  });
});

describe('MemberOrder: more than one waiting move', () => {
  it('saves the waiting move at once when another member’s arrow is pressed, and then the new one', async () => {
    const { container } = render(<MemberOrder members={MEMBERS} />);
    await press(down(A), 2);
    await press(up(D));
    await wait(0);
    expect(saves()).toEqual([save(A, 'down', 2)]);
    expect(announced(container)).toEqual([`${D.fullName}: מקום אחד למעלה`]);
    await wait(WAIT);
    expect(saves()).toEqual([save(A, 'down', 2), save(D, 'up', 1)]);
    await wait(5_000);
    expect(moveMemberAction).toHaveBeenCalledTimes(2);
  });

  it('saves nothing for the first member when its net was zero', async () => {
    render(<MemberOrder members={MEMBERS} />);
    await press(down(B));
    await press(up(B));
    await press(down(D));
    await wait(WAIT);
    expect(saves()).toEqual([save(D, 'down', 1)]);
  });

  it.each([
    ['another member', D],
    ['the same member', B],
  ])('does not lose presses on %s made while an earlier save is still running', async (_name, next) => {
    let finish: () => void = () => {};
    moveMemberAction.mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)));
    render(<MemberOrder members={MEMBERS} />);

    await press(down(B));
    await wait(WAIT);
    expect(saves()).toEqual([save(B, 'down', 1)]);

    await press(down(next));
    await wait(WAIT);
    // Sent alongside or after the running one: either way it arrives, once.
    await act(async () => {
      finish();
    });
    await wait(5_000);
    expect(saves()).toEqual([save(B, 'down', 1), save(next, 'down', 1)]);
  });

  it('keeps a waiting move when the list is refreshed by the earlier save', async () => {
    const { rerender } = render(<MemberOrder members={MEMBERS} />);
    await press(down(A));
    await press(down(D));
    await wait(100);
    await act(async () => {
      rerender(<MemberOrder members={[B, A, C, D, E]} />);
    });
    await wait(WAIT);
    expect(saves()).toEqual([save(A, 'down', 1), save(D, 'down', 1)]);
  });
});
