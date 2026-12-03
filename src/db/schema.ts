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
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
// Relative import: drizzle-kit loads this file without the `@/` path alias.
import { SCHOOL_LIMITS, SUPPLIER_LIMITS } from '../server/contracts';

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
    status: text('status', { enum: ['active', 'archived'] }).notNull().default('active'),
    /** Optimistic lock: every update checks and increments it. */
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('supplier_name_key').on(t.municipalityId, t.nameKey),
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
    index('supplier_revision_supplier_id_idx').on(t.supplierId),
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
