import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as addVersionPost } from '@/app/admin/library/upload/[id]/route';
import { POST as addItemPost } from '@/app/admin/library/upload/route';
import { POST as protocolPost } from '@/app/admin/protocols/upload/route';
import * as events from './events/actions';
import * as leadership from './leadership/actions';
import * as library from './library/actions';
import * as protocols from './protocols/actions';
import * as schools from './schools/actions';

/**
 * Which admin writes raise the "saved" flag: a successful one, and no other. The services, the file store and
 * the session are stand-ins, so no database is used. Synthetic data only.
 */

const { session, jarSet, services, storeUpload } = vi.hoisted(() => {
  const fns = <K extends string>(...names: K[]) =>
    Object.fromEntries(names.map((name) => [name, vi.fn()])) as Record<K, ReturnType<typeof vi.fn>>;
  return {
    session: { admin: true },
    jarSet: vi.fn(),
    storeUpload: vi.fn(),
    services: {
      leadership: fns('addMember', 'updateMember', 'moveMember', 'endMember', 'restoreMember'),
      schools: fns('addSchool', 'renameSchool', 'setSchoolArchived', 'addChair', 'updateChair', 'replaceChair', 'endChair'),
      events: fns('addEvent', 'updateEvent', 'setEventCancelled'),
      library: fns(
        'addCategory', 'renameCategory', 'setCategoryArchived', 'updateItem', 'setItemVisible', 'setItemArchived',
        'checkNewItem', 'addItem', 'getAdminLibraryItem', 'addVersion',
      ),
      protocols: fns('setProtocolArchived', 'refuseProtocolSave', 'saveProtocol'),
    },
  };
});

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, set: jarSet }),
}));
vi.mock('next/navigation', () => ({
  redirect: (url: string): never => {
    throw new Error(`REDIRECT ${url}`);
  },
  notFound: (): never => {
    throw new Error('NOT_FOUND');
  },
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && /^(REDIRECT|NOT_FOUND)/.test(error.message)) throw error;
  },
}));
vi.mock('@/db/client', () => ({ getDb: () => ({}) }));
vi.mock('../municipality', () => ({ resolveMunicipality: async () => ({ id: 'city-from-server' }) }));
vi.mock('./guard', () => ({
  isAdmin: async () => session.admin,
  requireAdmin: async () => {
    if (!session.admin) throw new Error('REDIRECT /admin/login');
  },
}));
vi.mock('../files/store', () => ({ storeUpload }));
vi.mock('./leadership/service', () => services.leadership);
vi.mock('./schools/service', () => services.schools);
vi.mock('./events/service', () => services.events);
vi.mock('./library/service', () => services.library);
vi.mock('./protocols/service', () => services.protocols);

const ID = '40000000-0000-4000-8000-000000000091';
const OK = { ok: true, id: ID, changed: true, version: 2 };
const NOT_FOUND = { ok: false, reason: 'not_found' };
const INVALID = { ok: false, reason: 'invalid', errors: {} };

/** Every flag set through `cookies()`. */
const flags = () => jarSet.mock.calls.filter((call) => call[0] === 'admin_saved');
const FLAG_OPTIONS = { path: '/admin', maxAge: 60, sameSite: 'lax', httpOnly: false };

function formWith(overrides: Record<string, string> = {}): FormData {
  const data = new FormData();
  const fields = {
    membershipId: ID, schoolId: ID, chairId: ID, eventId: ID, categoryId: ID, itemId: ID,
    name: 'שם לבדיקה', fullName: 'דנה בדיקה', positionTitle: 'תפקיד לדוגמה', title: 'כותרת לבדיקה',
    date: '2098-01-01', startsAt: '2098-01-01T18:00', endDate: '2098-01-01', direction: 'up', archived: 'true', cancelled: 'true',
    visible: 'true', version: '1',
    ...overrides,
  };
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

type Action = (...args: never[]) => Promise<unknown>;
type Case = {
  action: Action;
  write: ReturnType<typeof vi.fn>;
  /** `(previousState, formData)`; its refusals come back as a state. */
  stateful?: true;
  /** A field the action returns early on when it is malformed. */
  flag?: string;
};

const { leadership: L, schools: S, events: E, library: B, protocols: P } = services;

const CASES: Case[] = [
  { action: leadership.addMemberAction, write: L.addMember, stateful: true },
  { action: leadership.updateMemberAction, write: L.updateMember, stateful: true },
  { action: leadership.moveMemberAction, write: L.moveMember, flag: 'direction' },
  { action: leadership.endMemberAction, write: L.endMember, stateful: true },
  { action: leadership.restoreMemberAction, write: L.restoreMember },
  { action: schools.addSchoolAction, write: S.addSchool, stateful: true },
  { action: schools.renameSchoolAction, write: S.renameSchool, stateful: true },
  { action: schools.archiveSchoolAction, write: S.setSchoolArchived, flag: 'archived' },
  { action: schools.addChairAction, write: S.addChair, stateful: true },
  { action: schools.updateChairAction, write: S.updateChair, stateful: true },
  { action: schools.replaceChairAction, write: S.replaceChair, stateful: true },
  { action: schools.endChairAction, write: S.endChair, stateful: true },
  { action: events.addEventAction, write: E.addEvent, stateful: true },
  { action: events.updateEventAction, write: E.updateEvent, stateful: true },
  { action: events.cancelEventAction, write: E.setEventCancelled, flag: 'cancelled' },
  { action: library.addCategoryAction, write: B.addCategory, stateful: true },
  { action: library.renameCategoryAction, write: B.renameCategory, stateful: true },
  { action: library.archiveCategoryAction, write: B.setCategoryArchived, flag: 'archived' },
  { action: library.updateItemAction, write: B.updateItem, stateful: true },
  { action: library.setItemVisibleAction, write: B.setItemVisible, flag: 'visible' },
  { action: library.archiveItemAction, write: B.setItemArchived, flag: 'archived' },
  { action: protocols.setProtocolArchivedAction, write: P.setProtocolArchived, flag: 'archived' },
];

function run({ action, stateful }: Case, data = formWith()): Promise<unknown> {
  const call = action as unknown as (...args: unknown[]) => Promise<unknown>;
  return stateful ? call({ status: 'idle' }, data) : call(data);
}

const named = (cases: Case[]) => cases.map((entry) => [entry.action.name, entry] as const);

beforeEach(() => {
  session.admin = true;
  for (const group of Object.values(services)) for (const fn of Object.values(group)) fn.mockReset();
  storeUpload.mockReset();
  jarSet.mockReset();
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});
afterEach(() => {
  vi.restoreAllMocks();
});

it('covers every admin action', () => {
  const exported = [leadership, schools, events, library, protocols]
    .flatMap((module) => Object.values(module as Record<string, unknown>))
    .filter((value) => typeof value === 'function');

  expect(new Set(CASES.map((entry) => entry.action))).toEqual(new Set(exported));
});

describe.each(named(CASES))('%s', (_name, entry) => {
  it('raises the saved flag when the write succeeds', async () => {
    entry.write.mockResolvedValue(OK);

    await expect(run(entry)).rejects.toThrow(/^REDIRECT \/admin/);

    expect(entry.write).toHaveBeenCalledTimes(1);
    expect(flags()).toEqual([['admin_saved', expect.any(String), FLAG_OPTIONS]]);
  });

  it('does not raise it when the target is not found', async () => {
    entry.write.mockResolvedValue(NOT_FOUND);

    await expect(run(entry)).rejects.toThrow('NOT_FOUND');

    expect(flags()).toEqual([]);
  });

  it('does not raise it when the write fails', async () => {
    entry.write.mockRejectedValue(new Error('synthetic failure'));

    // Thrown on, or turned into a redirect to `?error=`.
    await expect(run(entry)).rejects.toThrow(/synthetic failure|\?error=/);

    expect(flags()).toEqual([]);
  });

  it('does not raise it without a session', async () => {
    session.admin = false;
    entry.write.mockResolvedValue(OK);

    await expect(run(entry)).rejects.toThrow('REDIRECT /admin/login');

    expect(flags()).toEqual([]);
  });
});

describe.each(named(CASES.filter((entry) => entry.stateful)))('%s with refused input', (_name, entry) => {
  it('does not raise the saved flag', async () => {
    entry.write.mockResolvedValue(INVALID);

    await expect(run(entry)).resolves.toMatchObject({ status: 'invalid' });

    expect(flags()).toEqual([]);
  });
});

describe.each(named(CASES.filter((entry) => entry.flag)))('%s with a malformed field', (_name, entry) => {
  it('returns early without raising the saved flag', async () => {
    entry.write.mockResolvedValue(OK);

    await expect(run(entry, formWith({ [entry.flag as string]: 'maybe' }))).resolves.toBeUndefined();

    expect(entry.write).not.toHaveBeenCalled();
    expect(flags()).toEqual([]);
  });
});

describe('other action outcomes', () => {
  it('does not raise the flag when the chair post is occupied', async () => {
    S.addChair.mockResolvedValue({ ok: false, reason: 'occupied' });

    await expect(schools.addChairAction({ status: 'idle' }, formWith())).resolves.toMatchObject({ status: 'occupied' });

    expect(flags()).toEqual([]);
  });

  it('does not raise the flag when archiving a protocol conflicts', async () => {
    P.setProtocolArchived.mockResolvedValue({ ok: false, reason: 'conflict' });

    await expect(protocols.setProtocolArchivedAction(formWith())).rejects.toThrow('?error=conflict');

    expect(flags()).toEqual([]);
  });

  it('raises the flag for an accepted save that changed nothing', async () => {
    L.updateMember.mockResolvedValue({ ok: true, id: ID, changed: false });

    await expect(leadership.updateMemberAction({ status: 'idle' }, formWith())).rejects.toThrow('REDIRECT');

    expect(flags()).toHaveLength(1);
  });
});

// The upload routes answer with a Response, so their flag travels in its Set-Cookie header.

const ORIGIN = 'http://localhost:4310';

function upload(options: { file?: boolean; origin?: string; body?: BodyInit; headers?: Record<string, string> } = {}) {
  let body = options.body;
  if (body === undefined) {
    const data = formWith();
    if (options.file !== false) data.set('file', new File(['synthetic'], 'test.pdf', { type: 'application/pdf' }));
    body = data;
  }
  return new Request(`${ORIGIN}/admin/upload`, {
    method: 'POST',
    headers: { origin: options.origin ?? ORIGIN, ...options.headers },
    body,
  });
}

const flagHeaders = (response: Response) =>
  response.headers.getSetCookie().filter((header) => header.startsWith('admin_saved='));

function expectNoFlag(response: Response) {
  expect(flagHeaders(response)).toEqual([]);
  expect(flags()).toEqual([]);
}

type Route = {
  name: string;
  post: (request: Request) => Promise<Response>;
  success: string;
  arrange: () => void;
  /** Each leaves nothing saved; `status` and `location` show that the route took that path. */
  refusals: [string, () => void, number, string | null][];
};

const STORE_REFUSES = () => storeUpload.mockResolvedValue({ ok: false, code: 'empty' });
const THROWS = (fn: ReturnType<typeof vi.fn>) => () => fn.mockRejectedValue(new Error('synthetic failure'));

const ROUTES: Route[] = [
  {
    name: 'a new library item',
    post: addItemPost,
    success: '/admin/library',
    arrange: () => {
      B.checkNewItem.mockResolvedValue(null);
      storeUpload.mockResolvedValue({ ok: true, fileId: ID });
      B.addItem.mockResolvedValue(OK);
    },
    refusals: [
      ['a refused field', () => B.checkNewItem.mockResolvedValue({ title: 'required' }), 303, '?error=title_required'],
      ['a refused file', STORE_REFUSES, 303, '?error=empty'],
      ['a refused write', () => B.addItem.mockResolvedValue(INVALID), 303, '?error=failed'],
      ['a failed write', THROWS(B.addItem), 303, '?error=failed'],
    ],
  },
  {
    name: 'a new version of an item',
    post: (request) => addVersionPost(request, { params: Promise.resolve({ id: ID }) }),
    success: `/admin/library/${ID}`,
    arrange: () => {
      B.getAdminLibraryItem.mockResolvedValue({ id: ID });
      storeUpload.mockResolvedValue({ ok: true, fileId: ID });
      B.addVersion.mockResolvedValue(OK);
    },
    refusals: [
      ['an unknown item', () => B.getAdminLibraryItem.mockResolvedValue(null), 404, null],
      ['a refused file', STORE_REFUSES, 303, '?error=empty'],
      ['an item gone at the write', () => B.addVersion.mockResolvedValue(NOT_FOUND), 404, null],
      ['a refused write', () => B.addVersion.mockResolvedValue(INVALID), 303, '?error=failed'],
      ['a failed write', THROWS(B.addVersion), 303, '?error=failed'],
    ],
  },
  {
    name: 'a protocol',
    post: protocolPost,
    success: `/admin/protocols/${ID}?saved=2`,
    arrange: () => {
      P.refuseProtocolSave.mockResolvedValue(null);
      storeUpload.mockResolvedValue({ ok: true, fileId: ID });
      P.saveProtocol.mockResolvedValue(OK);
    },
    refusals: [
      ['a stale version', () => P.refuseProtocolSave.mockResolvedValue({ ok: false, reason: 'conflict' }), 303, '?error=conflict'],
      ['a refused text', () => P.refuseProtocolSave.mockResolvedValue({ ok: false, reason: 'invalid', errors: { body: 'required' } }), 303, '?error=required'],
      ['an unknown meeting', () => P.refuseProtocolSave.mockResolvedValue(NOT_FOUND), 404, null],
      ['a refused file', STORE_REFUSES, 303, '?error=empty'],
      ['a conflict at the write', () => P.saveProtocol.mockResolvedValue({ ok: false, reason: 'conflict' }), 303, '?error=conflict'],
      ['a cancelled meeting', () => P.saveProtocol.mockResolvedValue({ ok: false, reason: 'cancelled' }), 303, '?error=cancelled'],
      ['a failed write', THROWS(P.saveProtocol), 303, '?error=failed'],
    ],
  },
];

describe.each(ROUTES.map((route) => [route.name, route] as const))('uploading %s', (_name, route) => {
  beforeEach(() => route.arrange());

  it('raises the saved flag on the answer when it succeeds', async () => {
    const response = await route.post(upload());

    expect(response.status).toBe(303);
    expect(response.headers.get('Location')).toBe(route.success);
    expect(flagHeaders(response)).toHaveLength(1);
  });

  it.each(route.refusals)('does not raise it for %s', async (_case, arrange, status, location) => {
    arrange();

    const response = await route.post(upload());

    expect(response.status).toBe(status);
    if (location !== null) expect(response.headers.get('Location')).toContain(location);
    expectNoFlag(response);
  });

  it.each([
    ['no session', () => upload(), 401],
    ['a foreign origin', () => upload({ origin: 'http://elsewhere.test' }), 403],
    ['a body over the limit', () => upload({ headers: { 'content-length': String(1024 ** 3) } }), 303],
    ['a body that is not a form', () => upload({ body: 'text' }), 303],
  ] as const)('does not raise it with %s', async (reason, request, status) => {
    if (reason === 'no session') session.admin = false;

    const response = await route.post(request());

    expect(response.status).toBe(status);
    expectNoFlag(response);
  });
});
