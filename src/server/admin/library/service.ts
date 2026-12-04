import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { academicYear, fileCategory, libraryItem, libraryVersion, storedFile } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import type { FileInfo } from '../../contracts';
import { isCurrentVersion } from '../../library';
import { currentYear, lockMunicipality, writeAudit, type AuditValues, type Tx } from '../changes';
import {
  parseCategoryName,
  parseItemInput,
  type ItemFields,
  type ItemInput,
  type LibraryErrors,
  type LibraryResult,
} from './validation';

/**
 * The admin's file library (docs/admin.md §4.8). Everything is scoped to the municipality: any other id is "not
 * found". Nothing is deleted, and a new file is a new version. Each change and its audit row are written in one
 * transaction, and changes in one municipality run one at a time. Callers check the session first.
 */

export type FileCategory = { id: string; name: string; archived: boolean };
export type AdminLibraryItem = {
  id: string; title: string; description: string | null; categoryId: string; categoryName: string;
  yearLabel: string | null; visible: boolean; archived: boolean; file: FileInfo; updatedAt: Date;
};
export type AdminLibraryVersion = { version: number; file: FileInfo; createdAt: Date };
/** `versions` are newest first; the first is the current file. */
export type AdminLibraryItemDetail = AdminLibraryItem & { versions: AdminLibraryVersion[] };

export type NewItemInput = ItemInput & { visible: boolean; fileId: string };
/** `visible` left out keeps the item's visibility. */
export type ItemChanges = ItemInput & { visible?: boolean | undefined };

const NOT_FOUND = { ok: false, reason: 'not_found' } as const;
const DUPLICATE = { ok: false, reason: 'invalid', errors: { name: 'duplicate' } } as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function invalid(errors: LibraryErrors) {
  return { ok: false, reason: 'invalid', errors } as const;
}

/** The categories by name in Hebrew order, active and archived. */
export async function listAllFileCategories(db: Db, municipalityId: string): Promise<FileCategory[]> {
  const rows = await db
    .select({ id: fileCategory.id, name: fileCategory.name, status: fileCategory.status })
    .from(fileCategory)
    .where(eq(fileCategory.municipalityId, municipalityId))
    .orderBy(sql`${fileCategory.name} COLLATE "he-IL-x-icu"`, asc(fileCategory.id));
  return rows.map(({ id, name, status }) => ({ id, name, archived: status === 'archived' }));
}

const FILE_COLUMNS = {
  fileId: storedFile.id,
  fileName: storedFile.originalName,
  contentType: storedFile.contentType,
  size: storedFile.size,
};

function readItems(db: Db, municipalityId: string, itemId?: string) {
  return db
    .select({
      id: libraryItem.id,
      title: libraryItem.title,
      description: libraryItem.description,
      categoryId: libraryItem.categoryId,
      categoryName: fileCategory.name,
      yearLabel: academicYear.label,
      visible: libraryItem.visible,
      status: libraryItem.status,
      updatedAt: libraryItem.updatedAt,
      ...FILE_COLUMNS,
    })
    .from(libraryItem)
    .innerJoin(fileCategory, eq(fileCategory.id, libraryItem.categoryId))
    .innerJoin(libraryVersion, and(eq(libraryVersion.itemId, libraryItem.id), isCurrentVersion))
    .innerJoin(storedFile, eq(storedFile.id, libraryVersion.fileId))
    .leftJoin(academicYear, eq(academicYear.id, libraryItem.academicYearId))
    .where(
      and(eq(libraryItem.municipalityId, municipalityId), itemId === undefined ? undefined : eq(libraryItem.id, itemId)),
    )
    .orderBy(sql`${libraryItem.title} COLLATE "he-IL-x-icu"`, asc(libraryItem.id));
}

function adminItem({
  status,
  fileId,
  fileName,
  contentType,
  size,
  ...row
}: Awaited<ReturnType<typeof readItems>>[number]): AdminLibraryItem {
  return { ...row, archived: status === 'archived', file: { id: fileId, name: fileName, contentType, size } };
}

/** Every item by title, hidden and archived ones included. */
export async function listAdminLibrary(db: Db, municipalityId: string): Promise<AdminLibraryItem[]> {
  return (await readItems(db, municipalityId)).map(adminItem);
}

export async function getAdminLibraryItem(
  db: Db,
  municipalityId: string,
  itemId: string,
): Promise<AdminLibraryItemDetail | null> {
  // Ids come from URLs; a malformed one names no item (and must not reach Postgres as a uuid).
  if (!UUID.test(itemId)) return null;
  const [row] = await readItems(db, municipalityId, itemId);
  if (!row) return null;
  const versions = await db
    .select({ version: libraryVersion.version, createdAt: libraryVersion.createdAt, ...FILE_COLUMNS })
    .from(libraryVersion)
    .innerJoin(storedFile, eq(storedFile.id, libraryVersion.fileId))
    .where(eq(libraryVersion.itemId, row.id))
    .orderBy(desc(libraryVersion.version));
  return {
    ...adminItem(row),
    versions: versions.map(({ version, createdAt, fileId, fileName, contentType, size }) => ({
      version,
      createdAt,
      file: { id: fileId, name: fileName, contentType, size },
    })),
  };
}

/** Runs one change, alone in its municipality. */
function change(db: Db, municipalityId: string, run: (tx: Tx) => Promise<LibraryResult>): Promise<LibraryResult> {
  return db.transaction(async (tx) => {
    await lockMunicipality(tx, municipalityId);
    return run(tx);
  });
}

function auditCategory(
  tx: Tx,
  municipalityId: string,
  action: 'add' | 'rename' | 'archive' | 'restore',
  targetId: string,
  before: AuditValues | null,
  after: AuditValues,
): Promise<void> {
  const entry = { municipalityId, action: `file_category.${action}`, targetType: 'file_category' as const };
  return writeAudit(tx, { ...entry, targetId, before, after });
}

function auditItem(
  tx: Tx,
  municipalityId: string,
  action: 'add' | 'update' | 'show' | 'hide' | 'archive' | 'restore' | 'version',
  targetId: string,
  before: AuditValues | null,
  after: AuditValues,
): Promise<void> {
  const entry = { municipalityId, action: `library_item.${action}`, targetType: 'library_item' as const };
  return writeAudit(tx, { ...entry, targetId, before, after });
}

async function findCategory(tx: Db | Tx, municipalityId: string, categoryId: string) {
  if (!UUID.test(categoryId)) return null;
  const [found] = await tx
    .select({ id: fileCategory.id, name: fileCategory.name, status: fileCategory.status })
    .from(fileCategory)
    .where(and(eq(fileCategory.municipalityId, municipalityId), eq(fileCategory.id, categoryId)));
  return found ?? null;
}

/** Whether a category other than `exceptId`, archived or not, has this name after normalization. */
async function nameTaken(tx: Tx, municipalityId: string, key: string, exceptId?: string): Promise<boolean> {
  const [found] = await tx
    .select({ id: fileCategory.id })
    .from(fileCategory)
    .where(and(eq(fileCategory.municipalityId, municipalityId), eq(fileCategory.nameKey, key)));
  return found !== undefined && found.id !== exceptId;
}

export async function addCategory(db: Db, municipalityId: string, value: string): Promise<LibraryResult> {
  const parsed = parseCategoryName(value);
  if (!parsed.ok) return invalid(parsed.errors);
  const { name } = parsed;
  const key = nameKey(name);

  return change(db, municipalityId, async (tx) => {
    if (await nameTaken(tx, municipalityId, key)) return DUPLICATE;
    const [created] = await tx
      .insert(fileCategory)
      .values({ municipalityId, name, nameKey: key })
      .returning({ id: fileCategory.id });
    if (!created) throw new Error('file category insert returned no row');
    await auditCategory(tx, municipalityId, 'add', created.id, null, { name });
    return { ok: true, id: created.id, changed: true };
  });
}

export async function renameCategory(
  db: Db,
  municipalityId: string,
  categoryId: string,
  value: string,
): Promise<LibraryResult> {
  const parsed = parseCategoryName(value);
  if (!parsed.ok) return invalid(parsed.errors);
  const { name } = parsed;
  const key = nameKey(name);

  return change(db, municipalityId, async (tx) => {
    const found = await findCategory(tx, municipalityId, categoryId);
    if (!found) return NOT_FOUND;
    if (found.name === name) return { ok: true, id: found.id, changed: false };
    if (await nameTaken(tx, municipalityId, key, found.id)) return DUPLICATE;
    await tx.update(fileCategory).set({ name, nameKey: key }).where(eq(fileCategory.id, found.id));
    await auditCategory(tx, municipalityId, 'rename', found.id, { name: found.name }, { name });
    return { ok: true, id: found.id, changed: true };
  });
}

/** An archived category and its items are no longer public; the items themselves are left as they are. */
export async function setCategoryArchived(
  db: Db,
  municipalityId: string,
  categoryId: string,
  archived: boolean,
): Promise<LibraryResult> {
  const status = archived ? 'archived' : 'active';
  return change(db, municipalityId, async (tx) => {
    const found = await findCategory(tx, municipalityId, categoryId);
    if (!found) return NOT_FOUND;
    if (found.status === status) return { ok: true, id: found.id, changed: false };
    await tx.update(fileCategory).set({ status }).where(eq(fileCategory.id, found.id));
    const action = archived ? 'archive' : 'restore';
    await auditCategory(tx, municipalityId, action, found.id, { status: found.status }, { status });
    return { ok: true, id: found.id, changed: true };
  });
}

/**
 * The category an item may be in: the municipality's active ones, or the item's own even when archived since
 * (`current`). Its id as stored, or null.
 */
async function allowedCategory(tx: Db | Tx, municipalityId: string, categoryId: string, current?: string) {
  const found = await findCategory(tx, municipalityId, categoryId);
  return found && (found.status === 'active' || found.id === current) ? found.id : null;
}

/** A stored file of this municipality. */
async function findFile(tx: Tx, municipalityId: string, fileId: string) {
  if (!UUID.test(fileId)) return null;
  const [found] = await tx
    .select({ id: storedFile.id, sha256: storedFile.sha256 })
    .from(storedFile)
    .where(and(eq(storedFile.municipalityId, municipalityId), eq(storedFile.id, fileId)));
  return found ?? null;
}

/**
 * An active item that already is what is being added: the same title and category, and a current file of the same
 * content. Its id, or null.
 */
async function findSameItem(tx: Tx, municipalityId: string, fields: ItemFields, sha256: string) {
  const [found] = await tx
    .select({ id: libraryItem.id })
    .from(libraryItem)
    .innerJoin(libraryVersion, and(eq(libraryVersion.itemId, libraryItem.id), isCurrentVersion))
    .innerJoin(storedFile, eq(storedFile.id, libraryVersion.fileId))
    .where(
      and(
        eq(libraryItem.municipalityId, municipalityId),
        eq(libraryItem.categoryId, fields.categoryId),
        eq(libraryItem.title, fields.title),
        eq(libraryItem.status, 'active'),
        eq(storedFile.sha256, sha256),
      ),
    )
    .limit(1);
  return found?.id ?? null;
}

/** What is wrong with a new item's fields, asked before its file is stored; null when nothing is. */
export async function checkNewItem(
  db: Db,
  municipalityId: string,
  input: ItemInput,
): Promise<LibraryErrors | null> {
  const parsed = parseItemInput(input);
  if (!parsed.ok) return parsed.errors;
  const category = await allowedCategory(db, municipalityId, parsed.fields.categoryId);
  return category ? null : { categoryId: 'invalid_choice' };
}

/** A new item with its first version, in the current academic year. A repeat of a double submit adds none. */
export async function addItem(db: Db, municipalityId: string, input: NewItemInput): Promise<LibraryResult> {
  const parsed = parseItemInput(input);
  if (!parsed.ok) return invalid(parsed.errors);
  const { visible } = input;

  return change(db, municipalityId, async (tx) => {
    const categoryId = await allowedCategory(tx, municipalityId, parsed.fields.categoryId);
    if (!categoryId) return invalid({ categoryId: 'invalid_choice' });
    const file = await findFile(tx, municipalityId, input.fileId);
    if (!file) return invalid({ fileId: 'invalid_choice' });
    const fields: ItemFields = { ...parsed.fields, categoryId };
    const same = await findSameItem(tx, municipalityId, fields, file.sha256);
    if (same) return { ok: true, id: same, changed: false };
    const fileId = file.id;
    const year = await currentYear(tx, municipalityId);

    const [created] = await tx
      .insert(libraryItem)
      .values({ ...fields, municipalityId, academicYearId: year?.id ?? null, visible })
      .returning({ id: libraryItem.id });
    if (!created) throw new Error('library item insert returned no row');
    await tx.insert(libraryVersion).values({ itemId: created.id, fileId, version: 1 });
    await auditItem(tx, municipalityId, 'add', created.id, null, { ...fields, visible, fileId });
    return { ok: true, id: created.id, changed: true };
  });
}

async function findItem(tx: Tx, municipalityId: string, itemId: string) {
  if (!UUID.test(itemId)) return null;
  const [found] = await tx
    .select()
    .from(libraryItem)
    .where(and(eq(libraryItem.municipalityId, municipalityId), eq(libraryItem.id, itemId)));
  return found ?? null;
}

/** Writes an item's new values and marks when. */
async function writeItem(tx: Tx, itemId: string, values: Partial<typeof libraryItem.$inferInsert>): Promise<void> {
  await tx
    .update(libraryItem)
    .set({ ...values, updatedAt: sql`now()` })
    .where(eq(libraryItem.id, itemId));
}

/** The item's fields and, when given, its visibility, in one change. */
export async function updateItem(
  db: Db,
  municipalityId: string,
  itemId: string,
  input: ItemChanges,
): Promise<LibraryResult> {
  const parsed = parseItemInput(input);

  return change(db, municipalityId, async (tx) => {
    const row = await findItem(tx, municipalityId, itemId);
    if (!row) return NOT_FOUND;
    if (!parsed.ok) return invalid(parsed.errors);
    const categoryId = await allowedCategory(tx, municipalityId, parsed.fields.categoryId, row.categoryId);
    if (!categoryId) return invalid({ categoryId: 'invalid_choice' });

    const next = { ...parsed.fields, categoryId, visible: input.visible ?? row.visible };
    const changed = (['title', 'categoryId', 'description', 'visible'] as const).filter((key) => row[key] !== next[key]);
    if (changed.length === 0) return { ok: true, id: row.id, changed: false };

    await writeItem(tx, row.id, next);
    const before: AuditValues = Object.fromEntries(changed.map((key) => [key, row[key]]));
    const after: AuditValues = Object.fromEntries(changed.map((key) => [key, next[key]]));
    await auditItem(tx, municipalityId, 'update', row.id, before, after);
    return { ok: true, id: row.id, changed: true };
  });
}

export async function setItemVisible(
  db: Db,
  municipalityId: string,
  itemId: string,
  visible: boolean,
): Promise<LibraryResult> {
  return change(db, municipalityId, async (tx) => {
    const row = await findItem(tx, municipalityId, itemId);
    if (!row) return NOT_FOUND;
    if (row.visible === visible) return { ok: true, id: row.id, changed: false };
    await writeItem(tx, row.id, { visible });
    await auditItem(tx, municipalityId, visible ? 'show' : 'hide', row.id, { visible: row.visible }, { visible });
    return { ok: true, id: row.id, changed: true };
  });
}

export async function setItemArchived(
  db: Db,
  municipalityId: string,
  itemId: string,
  archived: boolean,
): Promise<LibraryResult> {
  const status = archived ? 'archived' : 'active';
  return change(db, municipalityId, async (tx) => {
    const row = await findItem(tx, municipalityId, itemId);
    if (!row) return NOT_FOUND;
    if (row.status === status) return { ok: true, id: row.id, changed: false };
    await writeItem(tx, row.id, { status });
    const action = archived ? 'archive' : 'restore';
    await auditItem(tx, municipalityId, action, row.id, { status: row.status }, { status });
    return { ok: true, id: row.id, changed: true };
  });
}

/**
 * Makes a stored file the item's current one. Earlier versions are kept. The current content again is no new
 * version.
 */
export async function addVersion(
  db: Db,
  municipalityId: string,
  itemId: string,
  fileId: string,
): Promise<LibraryResult> {
  return change(db, municipalityId, async (tx) => {
    const row = await findItem(tx, municipalityId, itemId);
    if (!row) return NOT_FOUND;
    const file = await findFile(tx, municipalityId, fileId);
    if (!file) return invalid({ fileId: 'invalid_choice' });

    const [latest] = await tx
      .select({ version: libraryVersion.version, fileId: libraryVersion.fileId, sha256: storedFile.sha256 })
      .from(libraryVersion)
      .innerJoin(storedFile, eq(storedFile.id, libraryVersion.fileId))
      .where(eq(libraryVersion.itemId, row.id))
      .orderBy(desc(libraryVersion.version))
      .limit(1);
    if (latest?.sha256 === file.sha256) return { ok: true, id: row.id, changed: false };

    const version = (latest?.version ?? 0) + 1;
    await tx.insert(libraryVersion).values({ itemId: row.id, fileId: file.id, version });
    await writeItem(tx, row.id, {});
    const before = latest ? { fileId: latest.fileId, version: latest.version } : null;
    await auditItem(tx, municipalityId, 'version', row.id, before, { fileId: file.id, version });
    return { ok: true, id: row.id, changed: true };
  });
}
