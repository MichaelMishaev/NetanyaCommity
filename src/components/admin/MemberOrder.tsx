'use client';

import Link from 'next/link';
import { useEffect, useOptimistic, useRef, useState, useTransition, type FormEvent } from 'react';
import { buttonVariants } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { admin } from '@/locales/he/admin';
import { moveMemberAction } from '@/server/admin/leadership/actions';

const t = admin.leadership;
const SQUARE = `${buttonVariants({ variant: 'gray' })} size-11 px-0 disabled:opacity-40`;
/** How long after the last press the waiting move is saved. */
const SAVE_AFTER_MS = 700;

type Member = { id: string; fullName: string; positionTitle: string };
type Direction = 'up' | 'down';
/** Presses not yet saved: `net` places from the member's index `from`; negative is up. */
type Waiting = { member: Member; from: number; net: number };
type Move = { id: string; to: number };

/** Puts the member at an index, so applying the same move to an order that already has it changes nothing. */
function place<T extends Member>(members: readonly T[], { id, to }: Move): readonly T[] {
  const moved = members.find((member) => member.id === id);
  if (!moved) return members;
  const next = members.filter((member) => member !== moved);
  next.splice(to, 0, moved);
  return next;
}

/** A redirect is how a saved move ends; the router has already taken the new list from the response. */
function isRedirect(error: unknown): boolean {
  const digest = (error as { digest?: unknown } | null)?.digest;
  return typeof digest === 'string' && digest.startsWith('NEXT_REDIRECT');
}

export function Person({ member, detail }: { member: Member; detail: string }) {
  return (
    <p className="min-w-0 flex-1 basis-40 wrap-break-word">
      <span className="block text-body font-semibold">{member.fullName}</span>
      <span className="block text-subhead text-label-3">{detail}</span>
    </p>
  );
}

/** A real form, so one press moves one place without JavaScript. With it, `onPress` counts the press instead. */
function MoveButton({
  member,
  direction,
  places,
  disabled,
  onPress,
}: {
  member: Member;
  direction: Direction;
  places: number;
  disabled: boolean;
  onPress: () => void;
}) {
  function submit(event: FormEvent) {
    event.preventDefault();
    onPress();
  }

  return (
    <form action={moveMemberAction} onSubmit={submit}>
      <input type="hidden" name="membershipId" value={member.id} />
      <input type="hidden" name="direction" value={direction} />
      <button
        type="submit"
        disabled={disabled}
        aria-label={direction === 'up' ? t.moveUp(member.fullName) : t.moveDown(member.fullName)}
        className={SQUARE}
      >
        <span aria-hidden="true" className="tabular-nums">
          {direction === 'up' ? '↑' : '↓'}
          {places > 0 && places}
        </span>
      </button>
    </form>
  );
}

/**
 * The active members in their order. Several presses on a member's arrows are counted while the row stays where
 * it is, then saved as one move.
 */
export function MemberOrder({ members }: { members: readonly Member[] }) {
  // The order including the moves still being saved.
  const [order, addMove] = useOptimistic(members, place<Member>);
  const [, startSaving] = useTransition();
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  // The same value, current between a press and the next render.
  const waitingRef = useRef<Waiting | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Leaving the page drops a waiting move: saving it then would bring the admin back here.
  useEffect(() => () => clearTimeout(timer.current), []);

  function wait(next: Waiting | null) {
    waitingRef.current = next;
    setWaiting(next);
  }

  /** Saves the waiting move now, as one change, and returns it; null when there is nothing to save. */
  function save(): Move | null {
    clearTimeout(timer.current);
    const current = waitingRef.current;
    wait(null);
    if (!current || current.net === 0) return null;
    const move = { id: current.member.id, to: current.from + current.net };
    const data = new FormData();
    data.set('membershipId', move.id);
    data.set('direction', current.net < 0 ? 'up' : 'down');
    data.set('steps', String(Math.abs(current.net)));
    // Saves run one after another (the router queues actions), so presses during one are not lost.
    startSaving(async () => {
      addMove(move);
      try {
        await moveMemberAction(data);
      } catch (error) {
        if (!isRedirect(error)) throw error;
      }
    });
    return move;
  }

  function press(member: Member, direction: Direction) {
    let list = order;
    // Another member's waiting move is saved first, and this press counts from the order it leaves.
    if (waitingRef.current && waitingRef.current.member.id !== member.id) {
      const saved = save();
      if (saved) list = place(list, saved);
    }
    const from = list.findIndex((candidate) => candidate.id === member.id);
    const net = (waitingRef.current?.net ?? 0) + (direction === 'up' ? -1 : 1);
    wait({ member, from, net: Math.max(-from, Math.min(list.length - 1 - from, net)) });
    clearTimeout(timer.current);
    timer.current = setTimeout(save, SAVE_AFTER_MS);
  }

  const net = waiting?.net ?? 0;

  return (
    <>
      <Card>
        {order.length === 0 ? (
          <p className="p-4">{t.empty}</p>
        ) : (
          <ol className="list-none divide-y divide-separator">
            {order.map((member, index) => {
              const own = waiting?.member.id === member.id ? net : 0;
              return (
                <li key={member.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                  <Person member={member} detail={member.positionTitle} />
                  <div className="ms-auto flex gap-2">
                    <MoveButton
                      member={member}
                      direction="up"
                      places={Math.max(0, -own)}
                      disabled={index === 0 && own <= 0}
                      onPress={() => press(member, 'up')}
                    />
                    <MoveButton
                      member={member}
                      direction="down"
                      places={Math.max(0, own)}
                      disabled={index === order.length - 1 && own >= 0}
                      onPress={() => press(member, 'down')}
                    />
                    {/* Opening a member saves a waiting move first, so it is not dropped. */}
                    <Link
                      href={`/admin/leadership/${member.id}`}
                      aria-label={t.edit(member.fullName)}
                      className={SQUARE}
                      onClick={() => save()}
                    >
                      <span aria-hidden="true">✎</span>
                    </Link>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
      <p role="status" aria-live="polite" className="sr-only">
        {waiting && net !== 0 && t.pendingMove(waiting.member.fullName, Math.abs(net), net < 0 ? 'up' : 'down')}
      </p>
    </>
  );
}
