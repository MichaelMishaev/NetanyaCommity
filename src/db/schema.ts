import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
// Relative import: drizzle-kit loads this file without the `@/` path alias.
import {
  EVENT_LIMITS,
  LIBRARY_LIMITS,
  PROTOCOL_LIMITS,
  SCHOOL_LIMITS,
  SUPPLIER_LIMITS,
} from '../server/contracts';

/**
 * Canonical phone forms, as produced by `normalizeIsraeliPhone` (src/lib/phone.ts):
 * landline 0X-XXXXXXX, mobile and 07X 0XX-XXXXXXX, 1-599/700/800/801-XXX-XXX, star *XXXX.
 */
const PHONE_PATTERN = String.raw`^(0[23489]-[0-9]{7}|0[57][0-9]-[0-9]{7}|1-(599|700|800|801)-[0-9]{3}-[0-9]{3}|\*[0-9]{4})$`;

/** A literal for DDL: check constraints cannot take bind parameters. */
function literal(value: string | number) {
  return sql.raw(typeof value === 'number' ? String(value) : `'${value.replace(/'/g, "''")}'`);
}

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const municipality = pgTable(
  'municipality',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
  },
  (t) => [unique('municipality_slug').on(t.slug)],
);

export const academicYear = pgTable(
  'academic_year',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    municipalityId: uuid('municipality_id')
      .notNull()
      .references(() => municipality.id),
    label: text('label').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    isCurrent: boolean('is_current').notNull().default(false),
  },
  (t) => [
    uniqueIndex('academic_year_one_current').on(t.municipalityId).where(sql`is_current`),
    unique('academic_year_label').on(t.municipalityId, t.label),
    // Target of committee's composite key, so a committee's year is in the committee's municipality.
    unique('academic_year_id_municipality').on(t.id, t.municipalityId),
  ],
);

export const school = pgTable(
  'school',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    municipalityId: uuid('municipality_id')
      .notNull()
      .references(() => municipality.id),
    name: text('name').notNull(),
    /** `nameKey(name)`: the duplicate key. */
    nameKey: text('name_key').notNull(),
    status: text('status', { enum: ['active', 'archived'] }).notNull().default('active'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('school_name_key').on(t.municipalityId, t.nameKey),
    // Target of committee's composite key, so a committee's school is in the committee's municipality.
    unique('school_id_municipality').on(t.id, t.municipalityId),
    check('school_status', sql`${t.status} IN ('active', 'archived')`),
    check('school_name_length', sql`char_length(${t.name}) <= ${literal(SCHOOL_LIMITS.name)}`),
  ],
);

export const committee = pgTable(
  'committee',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    municipalityId: uuid('municipality_id')
      .notNull()
      .references(() => municipality.id),
    academicYearId: uuid('academic_year_id').notNull(),
    /** Set for a school's committee; null for the citywide one. */
    schoolId: uuid('school_id'),
    scope: text('scope', { enum: ['citywide', 'school'] }).notNull(),
    name: text('name').notNull(),
  },
  (t) => [
    foreignKey({
      name: 'committee_academic_year_fk',
      columns: [t.academicYearId, t.municipalityId],
      foreignColumns: [academicYear.id, academicYear.municipalityId],
    }),
    foreignKey({
      name: 'committee_school_fk',
      columns: [t.schoolId, t.municipalityId],
      foreignColumns: [school.id, school.municipalityId],
    }),
    uniqueIndex('committee_one_per_school_year')
      .on(t.schoolId, t.academicYearId)
      .where(sql`school_id IS NOT NULL`),
    uniqueIndex('committee_one_citywide')
      .on(t.municipalityId, t.academicYearId)
      .where(sql`scope = 'citywide'`),
    check('committee_scope', sql`${t.scope} IN ('citywide', 'school')`),
    index('committee_academic_year_id_idx').on(t.academicYearId),
  ],
);

export const person = pgTable('person', {
  id: uuid('id').primaryKey().defaultRandom(),
  municipalityId: uuid('municipality_id')
    .notNull()
    .references(() => municipality.id),
  fullName: text('full_name').notNull(),
});

export const membership = pgTable(
  'membership',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    committeeId: uuid('committee_id')
      .notNull()
      .references(() => committee.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => person.id),
    positionTitle: text('position_title').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    /** Null means not known; never inferred. */
    effectiveFrom: date('effective_from'),
    effectiveTo: date('effective_to'),
    status: text('status', { enum: ['active', 'former'] }).notNull().default('active'),
  },
  (t) => [
    check('membership_status', sql`${t.status} IN ('active', 'former')`),
    index('membership_committee_id_idx').on(t.committeeId),
    // Whether a person is also shown by another membership, before a rename.
    index('membership_person_id_idx').on(t.personId),
  ],
);

export const supplier = pgTable(
  'supplier',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    municipalityId: uuid('municipality_id')
      .notNull()
      .references(() => municipality.id),
    name: text('name').notNull(),
    /** `nameKey(name)`: the duplicate key. */
    nameKey: text('name_key').notNull(),
    address: text('address'),
    phone: text('phone'),
    note: text('note'),
    status: text('status', { enum: ['active', 'archived'] }).notNull().default('active'),
    /** Optimistic lock: every update checks and increments it. */
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('supplier_name_key').on(t.municipalityId, t.nameKey),
    // Target of the type link's composite key, so a vendor's types are in the vendor's municipality.
    unique('supplier_id_municipality').on(t.id, t.municipalityId),
    check('supplier_note_length', sql`char_length(${t.note}) <= ${literal(SUPPLIER_LIMITS.note)}`),
    check('supplier_status', sql`${t.status} IN ('active', 'archived')`),
    check('supplier_phone_format', sql`${t.phone} IS NULL OR ${t.phone} ~ ${literal(PHONE_PATTERN)}`),
    check('supplier_name_length', sql`char_length(${t.name}) <= ${literal(SUPPLIER_LIMITS.name)}`),
    check('supplier_address_length', sql`char_length(${t.address}) <= ${literal(SUPPLIER_LIMITS.address)}`),
    check('supplier_phone_length', sql`char_length(${t.phone}) <= ${literal(SUPPLIER_LIMITS.phone)}`),
  ],
);

/** Insert-only history: one full snapshot per create or update, written in the same transaction. */
export const supplierRevision = pgTable(
  'supplier_revision',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    supplierId: uuid('supplier_id')
      .notNull()
      .references(() => supplier.id),
    revision: integer('revision').notNull(),
    action: text('action', { enum: ['create', 'update'] }).notNull(),
    name: text('name').notNull(),
    address: text('address'),
    phone: text('phone'),
    note: text('note'),
    /** The types at that revision, sorted ascending so two snapshots compare by equality. */
    categoryIds: uuid('category_ids').array().notNull().default(sql`'{}'::uuid[]`),
    editorName: text('editor_name'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('supplier_revision_number').on(t.supplierId, t.revision),
    check('supplier_revision_action', sql`${t.action} IN ('create', 'update')`),
    check('supplier_revision_phone_format', sql`${t.phone} IS NULL OR ${t.phone} ~ ${literal(PHONE_PATTERN)}`),
    check('supplier_revision_name_length', sql`char_length(${t.name}) <= ${literal(SUPPLIER_LIMITS.name)}`),
    check('supplier_revision_address_length', sql`char_length(${t.address}) <= ${literal(SUPPLIER_LIMITS.address)}`),
    check('supplier_revision_phone_length', sql`char_length(${t.phone}) <= ${literal(SUPPLIER_LIMITS.phone)}`),
    check(
      'supplier_revision_editor_name_length',
      sql`char_length(${t.editorName}) <= ${literal(SUPPLIER_LIMITS.editorName)}`,
    ),
    check('supplier_revision_note_length', sql`char_length(${t.note}) <= ${literal(SUPPLIER_LIMITS.note)}`),
    index('supplier_revision_supplier_id_idx').on(t.supplierId),
  ],
);

/** A vendor type. Data anyone may add through a vendor save, never a code enum. */
export const supplierCategory = pgTable(
  'supplier_category',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    municipalityId: uuid('municipality_id')
      .notNull()
      .references(() => municipality.id),
    name: text('name').notNull(),
    /** `nameKey(name)`: the duplicate key. */
    nameKey: text('name_key').notNull(),
    icon: text('icon').notNull().default('bag'),
    hue: text('hue', { enum: ['sky', 'leaf', 'lime', 'sun', 'amber', 'coral'] }).notNull().default('amber'),
    sortOrder: integer('sort_order').notNull().default(0),
    status: text('status', { enum: ['active', 'archived'] }).notNull().default('active'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('supplier_category_name_key').on(t.municipalityId, t.nameKey),
    unique('supplier_category_id_municipality').on(t.id, t.municipalityId),
    check('supplier_category_status', sql`${t.status} IN ('active', 'archived')`),
    check('supplier_category_hue', sql`${t.hue} IN ('sky', 'leaf', 'lime', 'sun', 'amber', 'coral')`),
    check('supplier_category_name_length', sql`char_length(${t.name}) <= ${literal(SUPPLIER_LIMITS.category)}`),
  ],
);

export const supplierCategoryLink = pgTable(
  'supplier_category_link',
  {
    supplierId: uuid('supplier_id').notNull(),
    categoryId: uuid('category_id').notNull(),
    municipalityId: uuid('municipality_id').notNull(),
  },
  (t) => [
    primaryKey({ name: 'supplier_category_link_pk', columns: [t.supplierId, t.categoryId] }),
    foreignKey({
      name: 'supplier_category_link_supplier_fk',
      columns: [t.supplierId, t.municipalityId],
      foreignColumns: [supplier.id, supplier.municipalityId],
    }),
    foreignKey({
      name: 'supplier_category_link_category_fk',
      columns: [t.categoryId, t.municipalityId],
      foreignColumns: [supplierCategory.id, supplierCategory.municipalityId],
    }),
    index('supplier_category_link_category_idx').on(t.categoryId),
  ],
);

/** Admin-managed data, never a code enum (PRD F07). */
export const eventType = pgTable(
  'event_type',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    municipalityId: uuid('municipality_id')
      .notNull()
      .references(() => municipality.id),
    name: text('name').notNull(),
    /** `nameKey(name)`: the duplicate key. */
    nameKey: text('name_key').notNull(),
    status: text('status', { enum: ['active', 'archived'] }).notNull().default('active'),
    // Unused since D-039 (every event can have a protocol); kept, as nothing is dropped.
    requiresProtocol: boolean('requires_protocol').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    unique('event_type_name_key').on(t.municipalityId, t.nameKey),
    // Target of event's composite key, so an event's type is in the event's municipality.
    unique('event_type_id_municipality').on(t.id, t.municipalityId),
    check('event_type_status', sql`${t.status} IN ('active', 'archived')`),
    check('event_type_name_length', sql`char_length(${t.name}) <= ${literal(EVENT_LIMITS.typeName)}`),
  ],
);

export const event = pgTable(
  'event',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    municipalityId: uuid('municipality_id')
      .notNull()
      .references(() => municipality.id),
    academicYearId: uuid('academic_year_id').notNull(),
    /** Unused since D-040, as are `schoolId`, `endsAt`, `contact` and `representative`: nothing is dropped. */
    typeId: uuid('type_id'),
    /** The hosting school, if any. */
    schoolId: uuid('school_id'),
    title: text('title').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    /** Null means not known; never inferred. */
    endsAt: timestamp('ends_at', { withTimezone: true }),
    place: text('place'),
    description: text('description'),
    /** Admin only: never read for a public page. */
    contact: text('contact'),
    representative: text('representative', { enum: ['missing', 'assigned', 'confirmed'] })
      .notNull()
      .default('missing'),
    status: text('status', { enum: ['scheduled', 'changed', 'cancelled'] }).notNull().default('scheduled'),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Target of protocol's composite key, so a protocol's event is in the protocol's municipality.
    unique('event_id_municipality').on(t.id, t.municipalityId),
    foreignKey({
      name: 'event_type_fk',
      columns: [t.typeId, t.municipalityId],
      foreignColumns: [eventType.id, eventType.municipalityId],
    }),
    foreignKey({
      name: 'event_academic_year_fk',
      columns: [t.academicYearId, t.municipalityId],
      foreignColumns: [academicYear.id, academicYear.municipalityId],
    }),
    foreignKey({
      name: 'event_school_fk',
      columns: [t.schoolId, t.municipalityId],
      foreignColumns: [school.id, school.municipalityId],
    }),
    check('event_ends_after_start', sql`${t.endsAt} > ${t.startsAt}`),
    check('event_representative', sql`${t.representative} IN ('missing', 'assigned', 'confirmed')`),
    check('event_status', sql`${t.status} IN ('scheduled', 'changed', 'cancelled')`),
    check('event_title_length', sql`char_length(${t.title}) <= ${literal(EVENT_LIMITS.title)}`),
    check('event_place_length', sql`char_length(${t.place}) <= ${literal(EVENT_LIMITS.place)}`),
    check('event_description_length', sql`char_length(${t.description}) <= ${literal(EVENT_LIMITS.description)}`),
    check('event_contact_length', sql`char_length(${t.contact}) <= ${literal(EVENT_LIMITS.contact)}`),
    // Every read is one municipality's events of one year, in order of start.
    index('event_year_starts_idx').on(t.municipalityId, t.academicYearId, t.startsAt),
  ],
);

/** No longer written or shown (D-046). An archived one still keeps its old items from the public. */
export const fileCategory = pgTable(
  'file_category',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    municipalityId: uuid('municipality_id')
      .notNull()
      .references(() => municipality.id),
    name: text('name').notNull(),
    /** `nameKey(name)`: the duplicate key. */
    nameKey: text('name_key').notNull(),
    status: text('status', { enum: ['active', 'archived'] }).notNull().default('active'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('file_category_name_key').on(t.municipalityId, t.nameKey),
    // Target of library_item's composite key, so an item's category is in the item's municipality.
    unique('file_category_id_municipality').on(t.id, t.municipalityId),
    check('file_category_status', sql`${t.status} IN ('active', 'archived')`),
    check('file_category_name_length', sql`char_length(${t.name}) <= ${literal(LIBRARY_LIMITS.category)}`),
  ],
);

/** One uploaded blob, never overwritten. */
export const storedFile = pgTable(
  'stored_file',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    municipalityId: uuid('municipality_id')
      .notNull()
      .references(() => municipality.id),
    storageKey: text('storage_key').notNull(),
    originalName: text('original_name').notNull(),
    contentType: text('content_type').notNull(),
    size: integer('size').notNull(),
    sha256: text('sha256').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique('stored_file_storage_key').on(t.storageKey),
    // Target of protocol's composite key, so a protocol's file is in the protocol's municipality.
    unique('stored_file_id_municipality').on(t.id, t.municipalityId),
    check('stored_file_original_name_length', sql`char_length(${t.originalName}) <= ${literal(LIBRARY_LIMITS.fileName)}`),
    check('stored_file_size_positive', sql`${t.size} > 0`),
  ],
);

export const libraryItem = pgTable(
  'library_item',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    municipalityId: uuid('municipality_id')
      .notNull()
      .references(() => municipality.id),
    /** Only on items saved before D-046, which removed the library's categories; new items have none. */
    categoryId: uuid('category_id'),
    /** Null: not tied to one year. */
    academicYearId: uuid('academic_year_id'),
    title: text('title').notNull(),
    description: text('description'),
    visible: boolean('visible').notNull().default(false),
    status: text('status', { enum: ['active', 'archived'] }).notNull().default('active'),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'library_item_category_fk',
      columns: [t.categoryId, t.municipalityId],
      foreignColumns: [fileCategory.id, fileCategory.municipalityId],
    }),
    foreignKey({
      name: 'library_item_academic_year_fk',
      columns: [t.academicYearId, t.municipalityId],
      foreignColumns: [academicYear.id, academicYear.municipalityId],
    }),
    check('library_item_status', sql`${t.status} IN ('active', 'archived')`),
    check('library_item_title_length', sql`char_length(${t.title}) <= ${literal(LIBRARY_LIMITS.title)}`),
    check('library_item_description_length', sql`char_length(${t.description}) <= ${literal(LIBRARY_LIMITS.description)}`),
    index('library_item_category_idx').on(t.municipalityId, t.categoryId),
  ],
);

/** Insert-only: the current file of an item is the one of its highest version. */
export const libraryVersion = pgTable(
  'library_version',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => libraryItem.id),
    fileId: uuid('file_id')
      .notNull()
      .references(() => storedFile.id),
    version: integer('version').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique('library_version_number').on(t.itemId, t.version),
    // A download looks a file up by its id.
    index('library_version_file_id_idx').on(t.fileId),
  ],
);

/**
 * A protocol (D-052): a short title saying what it is, the day it is of, and text, a file, or both. It stands on its
 * own; `eventId` belongs to the time when each belonged to an event (D-039), is empty on new ones and stays.
 */
export const protocol = pgTable(
  'protocol',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    municipalityId: uuid('municipality_id')
      .notNull()
      .references(() => municipality.id),
    eventId: uuid('event_id'),
    title: text('title').notNull(),
    /** The day the protocol is of: `YYYY-MM-DD`, as the admin typed it. */
    heldOn: date('held_on', { mode: 'string' }).notNull(),
    body: text('body'),
    fileId: uuid('file_id'),
    visible: boolean('visible').notNull().default(false),
    status: text('status', { enum: ['active', 'archived'] }).notNull().default('active'),
    /** Optimistic lock: every update checks and increments it. */
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('protocol_event').on(t.eventId),
    foreignKey({
      name: 'protocol_event_fk',
      columns: [t.eventId, t.municipalityId],
      foreignColumns: [event.id, event.municipalityId],
    }),
    foreignKey({
      name: 'protocol_file_fk',
      columns: [t.fileId, t.municipalityId],
      foreignColumns: [storedFile.id, storedFile.municipalityId],
    }),
    check('protocol_status', sql`${t.status} IN ('active', 'archived')`),
    check('protocol_title_length', sql`char_length(${t.title}) BETWEEN 1 AND ${literal(PROTOCOL_LIMITS.title)}`),
    check('protocol_body_length', sql`char_length(${t.body}) <= ${literal(PROTOCOL_LIMITS.body)}`),
    check('protocol_content', sql`${t.body} IS NOT NULL OR ${t.fileId} IS NOT NULL`),
    index('protocol_municipality_id_idx').on(t.municipalityId),
    // A download looks a file up by its id.
    index('protocol_file_id_idx').on(t.fileId),
  ],
);

/** Insert-only history: one full snapshot per change, written in the same transaction. */
export const protocolRevision = pgTable(
  'protocol_revision',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    protocolId: uuid('protocol_id')
      .notNull()
      .references(() => protocol.id),
    revision: integer('revision').notNull(),
    title: text('title').notNull(),
    heldOn: date('held_on', { mode: 'string' }).notNull(),
    body: text('body'),
    fileId: uuid('file_id').references(() => storedFile.id),
    visible: boolean('visible').notNull(),
    status: text('status', { enum: ['active', 'archived'] }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique('protocol_revision_number').on(t.protocolId, t.revision),
    check('protocol_revision_status', sql`${t.status} IN ('active', 'archived')`),
    check('protocol_revision_body_length', sql`char_length(${t.body}) <= ${literal(PROTOCOL_LIMITS.body)}`),
  ],
);

/** Insert-only record of the admin's changes (PRD §5): written in the same transaction as the change. */
export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    municipalityId: uuid('municipality_id')
      .notNull()
      .references(() => municipality.id),
    actor: text('actor').notNull(),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: uuid('target_id').notNull(),
    /** The changed values only; null when there was nothing before. */
    before: jsonb('before'),
    after: jsonb('after'),
    createdAt: createdAt(),
  },
  (t) => [index('audit_log_target_idx').on(t.municipalityId, t.targetType, t.targetId)],
);
