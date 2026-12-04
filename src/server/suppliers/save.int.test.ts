import { DrizzleQueryError, eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDb, type Db } from '@/db/client';
import { supplier, supplierRevision } from '@/db/schema';
import { countRows, insertCategory, linkedCategoryIds } from '@/test/categories';
import { getTestDb, resetDb } from '@/test/db';
import { resetRateLimit } from '../rate-limit';
import { logSaveFailure, saveSupplier, type SupplierForm } from './save';
import { getSupplier } from './service';

// The save path for the public, anonymous write: honeypot, then rate limit, then create/update, mapped to a
// plain outcome. Each guard has a test that fails when the guard is removed.

const db = getTestDb();

const city = '30000000-0000-4000-8000-000000000001';
const type = '30000000-0000-4000-8000-0000000000a1';
const otherType = '30000000-0000-4000-8000-0000000000a2';
/** The new form fields as `form()` sends them, and as every echoed state must carry them. */
const typed = { note: '', categoryIds: [type], newCategory: '', confirmedNewCategory: '' };

function form(overrides: Partial<SupplierForm> = {}): SupplierForm {
  return {
    id: '',
    version: '',
    name: 'היכל התרבות נתניה',
    address: 'רזיאל 4',
    phone: '09-8308811',
    editorName: '',
    website: '',
    ...typed,
    ...overrides,
  };
}

async function count(): Promise<{ suppliers: number; revisions: number }> {
  const [s] = await db.select({ n: sql<number>`count(*)::int` }).from(supplier);
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(supplierRevision);
  return { suppliers: s?.n ?? 0, revisions: r?.n ?? 0 };
}

beforeEach(async () => {
  resetRateLimit();
  await resetDb(db);
  await db.execute(sql`INSERT INTO municipality (id, slug, name) VALUES (${city}::uuid, 'save-city', 'עיר בדיקה')`);
  await insertCategory(db, { id: type, municipalityId: city, name: 'סוג בדיקה', sortOrder: 1 });
  await insertCategory(db, { id: otherType, municipalityId: city, name: 'סוג אחר', sortOrder: 2 });
});

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.RATE_LIMIT_MAX_WRITES;
});

describe('saveSupplier: happy paths', () => {
  it('creates a vendor and redirects to its page with the saved notice, revalidating the list', async () => {
    const outcome = await saveSupplier(db, city, form(), 'caller', 1_000);

    const [row] = await db.select({ id: supplier.id }).from(supplier);
    expect(outcome).toEqual({ kind: 'redirect', to: `/suppliers/${row?.id}?saved=1`, revalidate: true });
    expect(await count()).toEqual({ suppliers: 1, revisions: 1 });
  });

  it('updates with the loaded version, and says "unchanged" when nothing differs', async () => {
    await saveSupplier(db, city, form(), 'caller', 1_000);
    const [row] = await db.select({ id: supplier.id }).from(supplier);
    const id = row?.id ?? '';

    expect(await saveSupplier(db, city, form({ id, version: '1', phone: '09-8308812' }), 'caller', 2_000)).toEqual({
      kind: 'redirect',
      to: `/suppliers/${id}?saved=1`,
      revalidate: true,
    });
    expect(await saveSupplier(db, city, form({ id, version: '2', phone: '09-8308812' }), 'caller', 3_000)).toEqual({
      kind: 'redirect',
      to: `/suppliers/${id}?unchanged=1`,
      revalidate: true,
    });
  });
});

describe('saveSupplier: result mapping', () => {
  it('returns invalid with the errors, the typed values and the submitted version', async () => {
    const outcome = await saveSupplier(db, city, form({ id: '', name: '   ' }), 'caller', 1_000);

    expect(outcome).toEqual({
      kind: 'state',
      state: {
        status: 'invalid',
        errors: { name: 'required' },
        values: { name: '   ', address: 'רזיאל 4', phone: '09-8308811', editorName: '', ...typed },
        version: null,
      },
    });
    expect(await count()).toEqual({ suppliers: 0, revisions: 0 });
  });

  it('returns duplicate with the existing id', async () => {
    await saveSupplier(db, city, form(), 'caller', 1_000);
    const [row] = await db.select({ id: supplier.id }).from(supplier);

    const outcome = await saveSupplier(db, city, form({ name: 'היכל  התרבות נתניה' }), 'caller', 2_000);

    expect(outcome).toMatchObject({ kind: 'state', state: { status: 'duplicate', existingId: row?.id, version: null } });
  });

  it('returns conflict with the current vendor when the version is stale', async () => {
    await saveSupplier(db, city, form(), 'caller', 1_000);
    const [row] = await db.select({ id: supplier.id }).from(supplier);
    const id = row?.id ?? '';
    await saveSupplier(db, city, form({ id, version: '1', phone: '09-8308812' }), 'caller', 2_000);

    const outcome = await saveSupplier(db, city, form({ id, version: '1', address: 'אחר 1' }), 'caller', 3_000);

    expect(outcome).toMatchObject({ kind: 'state', state: { status: 'conflict', current: { id, phone: '09-8308812', version: 2 } } });
  });

  it('returns not_found for an id that is not a vendor', async () => {
    const outcome = await saveSupplier(db, city, form({ id: '00000000-0000-4000-8000-000000000000', version: '1' }), 'caller', 1_000);

    expect(outcome).toEqual({ kind: 'not_found' });
  });

  it('treats a non-integer version as "no version known" in the echoed state', async () => {
    const outcome = await saveSupplier(db, city, form({ id: '00000000-0000-4000-8000-000000000000', version: 'x', name: '' }), 'caller', 1_000);

    expect(outcome).toMatchObject({ kind: 'state', state: { status: 'invalid', version: null } });
  });
});

describe('saveSupplier: honeypot', () => {
  it('drops a filled honeypot quietly: redirects to the list and writes nothing', async () => {
    const outcome = await saveSupplier(db, city, form({ website: 'http://spam.example' }), 'caller', 1_000);

    expect(outcome).toEqual({ kind: 'redirect', to: '/suppliers', revalidate: false });
    expect(await count()).toEqual({ suppliers: 0, revisions: 0 });
  });

  it('does not spend rate-limit budget on a honeypot hit', async () => {
    process.env.RATE_LIMIT_MAX_WRITES = '1';
    await saveSupplier(db, city, form({ website: 'x' }), 'caller', 1_000);

    expect(await saveSupplier(db, city, form(), 'caller', 1_001)).toMatchObject({ kind: 'redirect', revalidate: true });
  });
});

describe('saveSupplier: rate limit', () => {
  it('answers rate_limited, with the typed values and version, and writes nothing once the caller is over the limit', async () => {
    process.env.RATE_LIMIT_MAX_WRITES = '2';
    await saveSupplier(db, city, form({ name: 'ספק א' }), 'caller', 1_000);
    await saveSupplier(db, city, form({ name: 'ספק ב' }), 'caller', 1_001);

    const outcome = await saveSupplier(db, city, form({ name: 'ספק ג', id: 'abc', version: '4' }), 'caller', 1_002);

    expect(outcome).toEqual({
      kind: 'state',
      state: {
        status: 'rate_limited',
        values: { name: 'ספק ג', address: 'רזיאל 4', phone: '09-8308811', editorName: '', ...typed },
        version: 4,
      },
    });
    expect(await count()).toEqual({ suppliers: 2, revisions: 2 });
    expect((await db.select().from(supplier).where(eq(supplier.name, 'ספק ג'))).length).toBe(0);
  });

  it('counts per caller key', async () => {
    process.env.RATE_LIMIT_MAX_WRITES = '1';
    await saveSupplier(db, city, form({ name: 'ספק א' }), 'one', 1_000);

    expect(await saveSupplier(db, city, form({ name: 'ספק ב' }), 'two', 1_001)).toMatchObject({ kind: 'redirect' });
    expect(await saveSupplier(db, city, form({ name: 'ספק ג' }), 'one', 1_002)).toMatchObject({ kind: 'state', state: { status: 'rate_limited' } });
  });
});

describe('saveSupplier: database failure', () => {
  it('answers failed with the typed values and the submitted version when the database is closed', async () => {
    const closed = createDb(process.env.TEST_DATABASE_URL ?? '');
    await closed.close();
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    const outcome = await saveSupplier(closed.db, city, form({ id: '00000000-0000-4000-8000-000000000000', version: '3', name: 'שם שהוקלד' }), 'caller', 1_000);

    expect(outcome).toEqual({
      kind: 'state',
      state: {
        status: 'failed',
        values: { name: 'שם שהוקלד', address: 'רזיאל 4', phone: '09-8308811', editorName: '', ...typed },
        version: 3,
      },
    });
    // Drizzle wraps the driver's connection error in a "Failed query ... params ..." error: no typed value may be logged.
    const line = String(stderr.mock.calls[0]?.[0]);
    const entry = JSON.parse(line) as { event: string; stack?: string };
    expect(entry.event).toBe('supplier.save_failed');
    expect(line).not.toContain('שם שהוקלד');
    expect(line).not.toContain('רזיאל 4');
    expect(line).not.toContain('09-8308811');
    expect(line).not.toMatch(/Failed query|params/);
    expect(entry.stack).toMatch(/\n\s+at /);
  });

  it('logs no field value when the real Drizzle wrapper wraps a plain connection error with a code', async () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const connectionClosed = Object.assign(new Error('write CONNECTION_CLOSED localhost:5433'), { code: 'CONNECTION_CLOSED' });
    const broken = {
      transaction: async () => {
        throw new DrizzleQueryError('insert into "supplier" ("name", "address", "phone") values ($1, $2, $3)', ['שם-סודי', 'כתובת-סודית', '053-9999999'], connectionClosed);
      },
    } as unknown as Db;

    const outcome = await saveSupplier(
      broken,
      city,
      form({ name: 'שם-סודי', address: 'כתובת-סודית', phone: '053-9999999', editorName: 'עורך-סודי' }),
      'caller',
      1_000,
    );

    expect(outcome).toMatchObject({ kind: 'state', state: { status: 'failed', version: null } });
    const line = String(stderr.mock.calls[0]?.[0]);
    for (const secret of ['שם-סודי', 'כתובת-סודית', '053-9999999', 'עורך-סודי']) expect(line).not.toContain(secret);
    expect(line).not.toMatch(/Failed query|params/);
    expect(JSON.parse(line)).toMatchObject({ event: 'supplier.save_failed', code: 'CONNECTION_CLOSED' });
  });

  it('logs no field value when the wrapper wraps a code-less error', () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    logSaveFailure(new DrizzleQueryError('insert ... values ($1)', ['שם-סודי'], new Error('socket hang up')));

    const line = String(stderr.mock.calls[0]?.[0]);
    expect(line).not.toContain('שם-סודי');
    expect(line).not.toMatch(/Failed query|params/);
  });

  it('keeps the own message of an error that has no query in its chain', () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    logSaveFailure(Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5433'), { code: 'ECONNREFUSED' }));

    expect(JSON.parse(String(stderr.mock.calls[0]?.[0]))).toMatchObject({ message: 'connect ECONNREFUSED 127.0.0.1:5433', code: 'ECONNREFUSED' });
  });

  it('logs a query failure without the typed values, keeping the code and the stack frames', async () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    // A municipality id that is not a uuid makes the insert fail inside Postgres (22P02).
    const outcome = await saveSupplier(db, 'not-a-uuid', form({ name: 'שם-סודי-להקלדה', phone: '09-8308811' }), 'caller', 1_000);

    expect(outcome).toMatchObject({ kind: 'state', state: { status: 'failed', version: null } });
    const line = String(stderr.mock.calls[0]?.[0]);
    const entry = JSON.parse(line) as { code: string; message: string; stack?: string };
    expect(entry.code).toBe('22P02');
    expect(entry.message).toContain('22P02');
    expect(line).not.toContain('שם-סודי-להקלדה');
    expect(line).not.toContain('09-8308811');
    expect(line).not.toMatch(/Failed query|params/);
    expect(entry.stack).toMatch(/\n\s+at /);
    expect(await count()).toEqual({ suppliers: 0, revisions: 0 });
  });

  it('keeps nothing half-written: the vendor is untouched after a failed update', async () => {
    await saveSupplier(db, city, form(), 'caller', 1_000);
    const [row] = await db.select({ id: supplier.id }).from(supplier);
    const id = row?.id ?? '';
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    await saveSupplier(db, 'not-a-uuid', form({ id, version: '1', phone: '09-8308812' }), 'caller', 2_000);

    expect(await getSupplier(db, city, id)).toMatchObject({ phone: '09-8308811', version: 1 });
  });
});

describe('saveSupplier: vendor types', () => {
  const asked = { categoryIds: [], newCategory: 'סוג חדש לגמרי', note: 'הערה לבדיקה', editorName: 'עורכת בדיקה' };
  const echoed = {
    name: 'היכל התרבות נתניה', address: 'רזיאל 4', phone: '09-8308811', editorName: 'עורכת בדיקה',
    note: 'הערה לבדיקה', categoryIds: [], newCategory: 'סוג חדש לגמרי', confirmedNewCategory: '',
  };

  it('turns confirm_category into a form state keeping every typed value, writing nothing', async () => {
    const outcome = await saveSupplier(db, city, form(asked), 'caller', 1_000);

    expect(outcome).toEqual({
      kind: 'state',
      state: { status: 'confirm_category', name: 'סוג חדש לגמרי', values: echoed, version: null },
    });
    expect(await count()).toEqual({ suppliers: 0, revisions: 0 });
    expect(await countRows(db, 'supplier_category')).toBe(2);
  });

  it('keeps the loaded version in the confirm_category state of an edit', async () => {
    await saveSupplier(db, city, form(), 'caller', 1_000);
    const [row] = await db.select({ id: supplier.id }).from(supplier);
    const id = row?.id ?? '';

    const outcome = await saveSupplier(db, city, form({ ...asked, id, version: '1' }), 'caller', 2_000);

    expect(outcome).toEqual({
      kind: 'state',
      state: { status: 'confirm_category', name: 'סוג חדש לגמרי', values: echoed, version: 1 },
    });
    expect(await getSupplier(db, city, id)).toMatchObject({ version: 1, categoryIds: [type] });
    expect(await count()).toEqual({ suppliers: 1, revisions: 1 });
  });

  it('saves the note and every ticked type, and creates the new type once confirmed', async () => {
    const outcome = await saveSupplier(
      db, city,
      form({ categoryIds: [type, otherType], newCategory: 'סוג חדש לגמרי', confirmedNewCategory: 'סוג חדש לגמרי', note: ' הערה ' }),
      'caller', 1_000,
    );

    expect(outcome).toMatchObject({ kind: 'redirect', revalidate: true });
    const [row] = await db.select({ id: supplier.id }).from(supplier);
    expect(await linkedCategoryIds(db, row?.id ?? '')).toHaveLength(3);
    expect(await getSupplier(db, city, row?.id ?? '')).toMatchObject({ note: 'הערה' });
    expect(await countRows(db, 'supplier_category')).toBe(3);
  });

  it('returns the type errors with the typed values', async () => {
    const outcome = await saveSupplier(db, city, form({ categoryIds: [] }), 'caller', 1_000);

    expect(outcome).toMatchObject({ kind: 'state', state: { status: 'invalid', errors: { categories: 'required' } } });
  });

  it('drops a filled honeypot with a confirmed new type: no type, no vendor', async () => {
    const outcome = await saveSupplier(
      db, city,
      form({ categoryIds: [], newCategory: 'סוג זבל', confirmedNewCategory: 'סוג זבל', website: 'http://spam.example' }),
      'caller', 1_000,
    );

    expect(outcome).toEqual({ kind: 'redirect', to: '/suppliers', revalidate: false });
    expect(await count()).toEqual({ suppliers: 0, revisions: 0 });
    expect(await countRows(db, 'supplier_category')).toBe(2);
  });

  it('creates no type for a rate-limited caller', async () => {
    process.env.RATE_LIMIT_MAX_WRITES = '1';
    await saveSupplier(db, city, form({ name: 'ספק א' }), 'caller', 1_000);

    const outcome = await saveSupplier(
      db, city, form({ name: 'ספק ב', newCategory: 'סוג זבל', confirmedNewCategory: 'סוג זבל' }), 'caller', 1_001,
    );

    expect(outcome).toMatchObject({ kind: 'state', state: { status: 'rate_limited' } });
    expect(await countRows(db, 'supplier_category')).toBe(2);
  });
});
