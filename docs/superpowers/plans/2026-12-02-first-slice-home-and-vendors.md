# First Slice: Information Home and Open Vendors List — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A public Hebrew RTL home page and an open vendors list, both reading real data from PostgreSQL, with every vendor change kept as history.

**Architecture:** Next.js App Router renders pages on the server. Pages call a thin service layer (`src/server/**`) that takes the database as an argument. Vendor writes are Server Actions that call the same service. Drizzle owns the schema and the reviewed SQL migrations. One seed fills only empty scopes with the owner's real public data. Tests seed their own synthetic data.

**Tech Stack:** Next.js 16.4.6, React 19.3.1, TypeScript (strict), Tailwind CSS 4.3.5, shadcn/ui 4.23.1 (Base UI, RTL), Drizzle ORM 0.45.4 + drizzle-kit 0.31.11, postgres.js 4.2.0, Zod 4.6.7, Vitest 5.1.2, Playwright 1.65.2, ESLint 10, pnpm 11.29.0, PostgreSQL 18 (Docker Compose).

**Spec:** `docs/superpowers/specs/2026-12-02-first-slice-home-and-vendors-design.md`. Read it with this plan. Also read `docs/design.md`, the mock `docs/uiux/mockups/design-c-ios27.html` and `docs/dev-rules.md`.

## Global Constraints

- Hebrew only: `<html lang="he" dir="rtl">`. Logical utilities only (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`), never `left`/`right`/`ml-`/`mr-`.
- Mobile-first: unprefixed styles target 320px; add `min-width` breakpoints at 768, 1024 and 1440 only. Touch targets are 44px or more. Horizontal overflow is never allowed.
- Colours come only from the design.md tokens (`@theme` in `src/app/globals.css`), never as raw values in components. Glass appears only on the top bar controls and the tab bar.
- Every user-facing string lives in `src/locales/he/*.ts` (`as const` objects). Reading a missing key is a type error.
- TypeScript: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`. No `any`, no non-null `!`, no floating promises, no `console.*` in `src/` (tests excepted).
- Nothing on a page is invented: no sample rows, placeholder counts or "דוגמה" labels. A section with no data shows its empty state. Links point only to pages that exist.
- Data-reading server components call `await connection()` (from `next/server`) before querying, so `next build` never needs a database.
- Animation: only `transform` and `opacity`. With `prefers-reduced-motion: reduce`, nothing animates.
- Dates: `he-IL`, `Asia/Jerusalem`, 24-hour clock. Short date `02.12.2026`.
- Phone numbers are rendered inside `dir="ltr"`.
- Agents do **not** run `git add`, `git commit` or `git push` (shared checkout; the owner decides commits). They edit only the files their task lists. If a dependency is missing, they report it and do not install it.
- Tests use synthetic data only. The real data lives only in `src/db/seed/data.ts`.
- Frozen tests (Task 3; written by Codex before D-017, kept by the owner) are never edited by an implementer. If one contradicts this plan, stop and report to the controller.

## Review Focus

1. **Phone typed the way people paste it**, with spaces, `+972`, direction marks from RTL text, or a missing leading 0. It is either canonicalized or rejected with a Hebrew example, and never stored malformed. Pinned in Task 2 (`phone.test.ts`) and Task 3 (DB check constraint).
2. **Hebrew quote and dash variants making duplicates**: `מתנ"ס` vs `מתנ״ס`, `דורה-רמת` vs `דורה–רמת`, double spaces. They are rejected as the same vendor. Pinned in Task 2 (`name-key.test.ts`) and Task 3 (service duplicate test).
3. **Two visitors editing one vendor at once.** The second sees the conflict, with both versions, and nothing is lost. Pinned in Task 3 (parallel update test) and Task 8 (two-page e2e).
4. **The database is down or slow.** Each section shows its own error with "טעינה מחדש", or its skeleton, never a blank or crashed page. Pinned in Task 5 (`LeadershipSection` error test) and Task 7 (list page error state).
5. **Long Hebrew names and missing address or phone at 320px.** Text wraps, nothing overflows sideways, and missing values read "לא צוינה כתובת" / "לא צוין טלפון", not blank. Pinned in Task 8 (overflow e2e on `/suppliers` with a 120-character synthetic name and a vendor with no address and no phone).

---

## File map

| Path | Owner task | Responsibility |
|---|---|---|
| `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`, `components.json`, `vitest.config.ts`, `playwright.config.ts`, `docker-compose.yml`, `docker/init-test-dbs.sql`, `.env.example`, `drizzle.config.ts` | 1 | Tooling |
| `src/server/contracts.ts` | 1 | Shared types (below), the only cross-task contract |
| `src/db/client.ts` | 1 | `Db` type, `createDb`, `getDb` |
| `src/db/migrate.ts` | 1 | `migrateDb(url)` and the `db:migrate` CLI |
| `src/test/db.ts`, `src/test/global-setup.ts` | 1 | Integration-test database helpers |
| stub files for Task 2–4 modules | 1 | Exact signatures that throw `not implemented` |
| `src/lib/phone.ts`, `src/lib/name-key.ts` (+ tests) | 2 | Phone canonicalization, duplicate key |
| `src/db/schema.int.test.ts`, `src/server/suppliers/service.int.test.ts` | 3 (Codex) | Frozen failing tests |
| `src/db/schema.ts`, `drizzle/*`, `src/server/municipality.ts`, `src/server/leadership.ts`, `src/server/suppliers/service.ts`, `src/server/suppliers/validation.ts`, `src/db/seed/*` | 4 | Schema, migration, services, seed |
| `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`, `src/app/loading.tsx`, `src/components/common/*`, `src/components/home/*`, `src/lib/initials.ts`, `src/locales/he/common.ts`, `src/locales/he/home.ts`, `public/logo.png` | 5 | Theme, shared UI, home |
| `src/server/rate-limit.ts`, `src/server/suppliers/actions.ts`, `src/app/suppliers/**`, `src/components/suppliers/*`, `src/lib/datetime.ts`, `src/lib/revision-diff.ts`, `src/locales/he/suppliers.ts` | 7 | Vendors vertical |
| `tests/e2e/**` | 8 | Browser journeys |

Task 6 does not exist (folded into Task 7). Task order: **1 → (2, 3, 5 in parallel) → 4 → (7, 8 in parallel) → 9.**

---

### Task 1: Scaffold, tooling and contracts

**Files:** everything owned by Task 1 in the file map; modify `CLAUDE.md` ("Project state" section only) and `.gitignore` (merge only).

**Produces** (`src/server/contracts.ts`, exactly):

```ts
export type Municipality = { id: string; slug: string; name: string };

export type LeadershipMember = { id: string; fullName: string; positionTitle: string };
export type Leadership = { committeeName: string; academicYearLabel: string; members: LeadershipMember[] };

export type SupplierField = 'name' | 'address' | 'phone';
export type SupplierFields = { name: string; address: string | null; phone: string | null };
export type SupplierListItem = { id: string } & SupplierFields;
export type Supplier = SupplierListItem & { version: number; updatedAt: Date };
export type SupplierRevision = SupplierFields & {
  revision: number; action: 'create' | 'update'; editorName: string | null; createdAt: Date;
};
/** Raw form strings, untrimmed. */
export type SupplierInput = { name: string; address: string; phone: string; editorName: string };
export type FieldErrorCode = 'required' | 'too_long' | 'invalid_phone';
export type FieldErrors = Partial<Record<SupplierField | 'editorName', FieldErrorCode>>;
export type SaveResult =
  | { ok: true; id: string; changed: boolean }
  | { ok: false; reason: 'invalid'; errors: FieldErrors }
  | { ok: false; reason: 'duplicate'; existingId: string }
  | { ok: false; reason: 'conflict'; current: Supplier }
  | { ok: false; reason: 'not_found' };

export const SUPPLIER_LIMITS = { name: 120, address: 200, phone: 30, editorName: 60 } as const;
```

`src/db/client.ts`: `export type Db = PostgresJsDatabase<typeof schema>`; `createDb(url: string): { db: Db; close(): Promise<void> }`; `getDb(): Db` (process-wide singleton from `DATABASE_URL`; throws `Error('DATABASE_URL is not set')`). `src/db/schema.ts` starts as an empty module that Task 4 fills.

Stubs with these exact signatures, each body `throw new Error('not implemented')`:
- `src/lib/phone.ts`: `normalizeIsraeliPhone(raw: string): string | null`, `telHref(phone: string): string`
- `src/lib/name-key.ts`: `nameKey(name: string): string`
- `src/server/municipality.ts`: `resolveMunicipality(db: Db): Promise<Municipality>`
- `src/server/leadership.ts`: `getCitywideLeadership(db: Db, municipalityId: string): Promise<Leadership | null>`
- `src/server/suppliers/validation.ts`: `parseSupplierInput(input: SupplierInput): { ok: true; fields: SupplierFields; editorName: string | null } | { ok: false; errors: FieldErrors }`
- `src/server/suppliers/service.ts`: `listSuppliers(db, municipalityId): Promise<SupplierListItem[]>`, `getSupplier(db, municipalityId, id): Promise<Supplier | null>`, `listSupplierRevisions(db, municipalityId, supplierId): Promise<SupplierRevision[]>`, `createSupplier(db, municipalityId, input: SupplierInput): Promise<SaveResult>`, `updateSupplier(db, municipalityId, id, expectedVersion: number, input: SupplierInput): Promise<SaveResult>`

`src/test/db.ts`: `getTestDb(): Db` (from `TEST_DATABASE_URL`), `resetDb(db: Db): Promise<void>` (TRUNCATE every table in `public` except Drizzle's migrations table, `RESTART IDENTITY CASCADE`), `closeTestDb(): Promise<void>`. `src/test/global-setup.ts` runs `migrateDb(TEST_DATABASE_URL)`.

- [ ] **Step 1: Create the app.** Use `corepack pnpm@11.29.0` (12.25.1 fails on this Mac). `create-next-app@16.4.6` with TypeScript, ESLint, Tailwind, App Router, `src/`, alias `@/*`, run in the session scratchpad. Move the result into the repo root, keeping the existing `docs/`, `CLAUDE.md`, `AGENTS.md` and `.gitignore` (merge new entries into it). Set `"packageManager": "pnpm@11.29.0"`.
- [ ] **Step 2: Add dependencies.** Runtime: `drizzle-orm`, `postgres`, `zod`, `server-only`. Dev: `drizzle-kit`, `vitest`, `vite-tsconfig-paths`, `@playwright/test`, `tsx`, `@testing-library/react`, `jsdom`. Install the versions in the Tech Stack line. Install Playwright's browsers (chromium, webkit).
- [ ] **Step 3: shadcn/ui.** `pnpm dlx shadcn@4.23.1 init` with Base UI primitives and RTL enabled (`"rtl": true` in `components.json`; confirm the flag names with `shadcn init --help`). Components go to `src/components/ui`. Add no components yet.
- [ ] **Step 4: Strict TypeScript and lint.** Add the five compiler flags from Global Constraints. ESLint, with type-aware linting: `@typescript-eslint/no-explicit-any`, `no-non-null-assertion`, `no-floating-promises` as errors; `no-console` as an error in `src/**` except `**/*.test.ts` and `src/db/migrate.ts`, `src/db/seed/run.ts`.
- [ ] **Step 5: Database.** `docker-compose.yml`: service `db`, image `postgres:18-alpine`, port **5433**:5432 (5432 may be taken by a local Postgres), user/password/db `netanya`, a healthcheck, a named volume. `docker/init-test-dbs.sql` creates `netanya_test` and `netanya_e2e`. `.env.example`: `DATABASE_URL=postgres://netanya:netanya@localhost:5433/netanya`, `TEST_DATABASE_URL=…/netanya_test`, `E2E_DATABASE_URL=…/netanya_e2e`, `MUNICIPALITY_SLUG=netanya`, `RATE_LIMIT_MAX_WRITES=10`. Copy it to `.env.local` (git-ignored). `drizzle.config.ts`: schema `src/db/schema.ts`, out `drizzle`, dialect postgresql.
- [ ] **Step 6: Scripts.** `dev`, `build`, `start`, `lint`, `typecheck` (`tsc --noEmit`), `test` (vitest run, all projects), `test:unit`, `test:int`, `test:e2e` (playwright), `db:up` (`docker compose up -d --wait`), `db:generate` (drizzle-kit generate), `db:migrate` (`tsx --env-file=.env.local src/db/migrate.ts`), `db:seed` (`tsx --env-file=.env.local src/db/seed/run.ts`), `ci` (lint, typecheck, test, build).
- [ ] **Step 7: Vitest.** `vitest.config.ts` with two projects. `unit`: `src/**/*.test.{ts,tsx}` excluding `*.int.test.ts`; node environment, and `*.test.tsx` files run in `jsdom`. `int`: `src/**/*.int.test.ts`, `globalSetup: src/test/global-setup.ts`, `fileParallelism: false`, env loaded from `.env.local`.
- [ ] **Step 8: Playwright.** `playwright.config.ts`: `testDir: tests/e2e`, `baseURL http://localhost:3100`. `webServer`: `pnpm build && pnpm start -p 3100` with `DATABASE_URL` set to `E2E_DATABASE_URL` and `RATE_LIMIT_MAX_WRITES=1000`. `globalSetup: tests/e2e/global-setup.ts` (Task 8 writes it; create an empty export now). Projects: `chromium-320` (viewport 320×640), `chromium-375` (375×812), `webkit-375` (iPhone-like 375×812).
- [ ] **Step 9: Contracts and stubs.** Write `src/server/contracts.ts`, `src/db/client.ts`, `src/db/migrate.ts`, `src/test/*` and every stub above.
- [ ] **Step 10: Verify.** Run `pnpm db:up`, `pnpm lint`, `pnpm typecheck`, `pnpm test:unit` ("no test files" is fine) and `pnpm build`. Expected: all exit 0 and `docker compose ps` shows `db` healthy.
- [ ] **Step 11: Record commands.** In `CLAUDE.md` "Project state", replace the greenfield text with the real commands, including how to run one test: `pnpm vitest run src/lib/phone.test.ts` and `pnpm playwright test tests/e2e/home.spec.ts --project=chromium-320`. Pin the critical path globs: `src/db/**`, `drizzle/**`, `src/server/suppliers/**`.

---

### Task 2: Phone and duplicate-key helpers (pure, TDD)

**Files:** `src/lib/phone.ts`, `src/lib/phone.test.ts`, `src/lib/name-key.ts`, `src/lib/name-key.test.ts`
**Consumes:** stubs from Task 1. **Produces:** `normalizeIsraeliPhone`, `telHref`, `nameKey` (signatures in Task 1).

- [ ] **Step 1: Write the failing tests.**

`phone.test.ts`, as `it.each` tables:
- Accepted → canonical: `'09-8308811'`→`'09-8308811'`; `'098308811'`→`'09-8308811'`; `'09 830 8811'`→`'09-8308811'`; `'+972 9-830-8811'`→`'09-8308811'`; `'00972 9 8308811'`→`'09-8308811'`; `'972-9-8308811'`→`'09-8308811'`; `'(09) 8308811'`→`'09-8308811'`; `'‏09-8308811‎'`→`'09-8308811'`; `'02-6234567'`→`'02-6234567'`; `'03.5551234'`→`'03-5551234'`; `'04-8123456'`→`'04-8123456'`; `'08-6123456'`→`'08-6123456'`; `'0533202289'`→`'053-3202289'`; `'053–320–2289'` (en dashes)→`'053-3202289'`; `'+972 53 320 2289'`→`'053-3202289'`; `'077-1234567'`→`'077-1234567'`; `'1-800-123-456'`→`'1-800-123-456'`; `'1700123456'`→`'1-700-123-456'`; `'1-599-123-456'`→`'1-599-123-456'`; `'1801123456'`→`'1-801-123-456'`; `'*6050'`→`'*6050'`; `' *6050 '`→`'*6050'`.
- Rejected → `null`: `'533202289'` (leading 0 missing); `'09-830881'` (too short); `'09-83088111'` (too long); `'01-8308811'`; `'06-8308811'`; `'0601234567'`; `'1-900-123-456'`; `'*605'`; `'*60501'`; `'abc'`; `'050-1234567x'`; `'+1 202 555 0100'`; `''`.
- `telHref('09-8308811')` → `'tel:098308811'`; `telHref('*6050')` → `'tel:%2A6050'`.

`name-key.test.ts`: `nameKey('מתנ"ס דרום')` equals `nameKey('מתנ״ס  דרום ')`; `nameKey("בית ספר ג'")` equals `nameKey('בית ספר ג׳')`; `nameKey('דורה-רמת ידין')` equals `nameKey('דורה–רמת ידין')` and `nameKey('דורה־רמת ידין')`; `nameKey('Abc')` equals `nameKey('abc')`; `nameKey('היכל התרבות')` does not equal `nameKey('היכל התרבות נתניה')`.

- [ ] **Step 2: Run the tests and confirm they fail.** Run `pnpm vitest run src/lib/phone.test.ts src/lib/name-key.test.ts`. Expected: FAIL with "not implemented".
- [ ] **Step 3: Implement.**
  - `normalizeIsraeliPhone` follows the spec's "Phone numbers" table:
    1. Trim. A leading `*` takes the star rule.
    2. Remove whitespace, `-`, `–`, `־`, `.`, `(`, `)`, `/` and the characters U+200E, U+200F and U+202A–U+202E.
    3. `+972`, `00972` or `972` becomes `0`.
    4. Require digits only, then match `^0([23489])(\d{7})$`, `^0(5\d)(\d{7})$`, `^0(7\d)(\d{7})$` or `^1(599|700|800|801)(\d{3})(\d{3})$`.
  - `nameKey`:
    1. NFC normalize, then map `״`→`"`, `׳`→`'`, `–`/`—`/`־`→`-`.
    2. Collapse whitespace, trim and lowercase.
- [ ] **Step 4: Run the tests and confirm they pass.** Run the same command. Expected: PASS.

---

### Task 3: Frozen failing tests for the schema and the vendor service (Codex)

Critical: these cover migrations and races (dev-rules). They are written by Codex, not by the Task 4 implementer, and then frozen.

**Files:** `src/db/schema.int.test.ts`, `src/server/suppliers/service.int.test.ts`
**Consumes:** contracts, `getTestDb`/`resetDb` (Task 1), the table and column names below.

- [ ] **Step 1: Run Codex.** From the repo root:

```bash
CODEX_HOME=~/.codex-cli codex exec -m gpt-5.6-terra -s workspace-write -c model_reasoning_effort="high" \
  "Read docs/superpowers/plans/2026-12-02-first-slice-home-and-vendors.md (Task 3 and Task 1 contracts) and the spec it names. Write ONLY the two test files listed in Task 3, no implementation code. Use vitest, getTestDb/resetDb from src/test/db.ts, synthetic data only. Insert fixture rows with raw SQL (db.execute(sql\`...\`)) using the table and column names in Task 3, not the Drizzle schema objects."
```

Tables and columns the tests may rely on (Task 4 must create exactly these):
- `municipality(id uuid, slug, name)`
- `academic_year(id, municipality_id, label, starts_on date, ends_on date, is_current bool)`
- `committee(id, municipality_id, academic_year_id, school_id null, scope, name)`
- `person(id, municipality_id, full_name)`
- `membership(id, committee_id, person_id, position_title, sort_order, effective_from, effective_to, status)`
- `supplier(id, municipality_id, name, name_key, address, phone, status, version, created_at, updated_at)`
- `supplier_revision(id, supplier_id, revision, action, name, address, phone, editor_name, created_at)`

All `id` columns default to `gen_random_uuid()`.

Required tests (names and assertions):
- **`schema.int.test.ts`**
  - `rejects a second current academic year for one municipality`: a unique violation (23505).
  - `rejects two suppliers with the same name_key in one municipality`: 23505. The same name_key in another municipality is allowed.
  - `rejects a malformed phone`: inserting `phone = '533202289'` or `'098308811'` fails with 23514. `'09-8308811'`, `'053-3202289'`, `'1-800-123-456'`, `'*6050'` and `NULL` succeed.
  - `rejects a duplicate revision number for one supplier`: 23505.
  - `rejects an unknown committee scope, supplier status and revision action`: 23514.
- **`service.int.test.ts`** (municipality A, plus B for isolation)
  - `createSupplier writes the supplier and revision 1`: result `{ ok: true, changed: true }`. `getSupplier` gives `version 1`, the canonical phone, and `address null` when the input address is `'  '`. `listSupplierRevisions` gives one row: `revision 1, action 'create'`, the editorName passed in or `null` when `''`.
  - `createSupplier rejects invalid input without writing`: `{ name: '' , phone: '533202289' }` → `reason 'invalid'`, `errors.name 'required'`, `errors.phone 'invalid_phone'`. A 121-character name → `errors.name 'too_long'`. The supplier count is unchanged.
  - `createSupplier rejects a duplicate after normalization`: an existing `מתנ"ס דרום`, then creating `מתנ״ס  דרום` → `{ reason: 'duplicate', existingId }`.
  - `updateSupplier writes revision n+1 in the same transaction`: after an update, `version 2` and revisions `[2,1]` newest first, with revision 2 holding the new snapshot.
  - `updateSupplier with unchanged values writes nothing`: `{ ok: true, changed: false }`; version and revision count are unchanged. Unchanged means equal after canonicalization: `'098308811'` equals the stored `'09-8308811'`.
  - `updateSupplier rejects a stale version`: `reason 'conflict'`, and `current` carries the stored values and version. The database is unchanged.
  - `parallel updates with the same version: exactly one wins`: `Promise.all` of 5 updates with `expectedVersion 1` and different names. Exactly 1 `ok`, 4 `conflict`, final `version 2`, exactly 2 revisions.
  - `updateSupplier into another supplier's name is a duplicate`.
  - `suppliers are scoped by municipality`: `getSupplier(db, B, idInA)` → `null`. `updateSupplier(db, B, idInA, …)` → `not_found`. `listSuppliers(db, B)` excludes A's suppliers.
  - `listSuppliers returns active suppliers sorted in Hebrew order`: insert `ב`, `א`, then `ג` archived. Expect `[א, ב]`.
- [ ] **Step 2: Check the tests fail for the right reason.** Run `pnpm test:int`. Expected: FAIL, because the tables don't exist or the stubs throw "not implemented". Any compile error in the test files themselves is fixed by Codex, not by the controller.
- [ ] **Step 3: Freeze.** The controller records the two files' SHA-256 in the task log. Task 4 must leave them byte-identical.

---

### Task 4: Schema, migration, services and seed

**Files:**
- Modify: `src/db/schema.ts`, `src/server/municipality.ts`, `src/server/leadership.ts`, `src/server/suppliers/validation.ts`, `src/server/suppliers/service.ts`
- Create: `drizzle/0000_*.sql` (generated), `src/db/seed/types.ts`, `src/db/seed/data.ts`, `src/db/seed/seed.ts`, `src/db/seed/run.ts`
- Tests: `src/server/suppliers/validation.test.ts`, `src/server/leadership.int.test.ts`, `src/db/seed/seed.int.test.ts`

**Consumes:** Tasks 1–3. **Produces:**
- The tables named in Task 3, as Drizzle objects.
- `seed(db: Db, data: SeedData): Promise<SeedReport>`, with `SeedReport = { municipality: boolean; academicYear: boolean; committee: boolean; memberships: number; suppliers: number }` (what was inserted).
- `SeedData = { municipality: { slug: string; name: string }; academicYear: { label: string; startsOn: string; endsOn: string }; citywideCommittee: { name: string; members: { fullName: string; positionTitle: string }[] }; suppliers: SupplierFields[]; importEditorName: string }`.

- [ ] **Step 1: Write the schema.** The columns are in Task 3. Constraints are named, so errors can be mapped:
  - Partial unique `academic_year_one_current` on `(municipality_id) WHERE is_current`.
  - Unique `academic_year_label` on `(municipality_id, label)`.
  - Unique `committee_one_citywide` on `(municipality_id, academic_year_id) WHERE scope = 'citywide'`.
  - Checks: `committee.scope IN ('citywide','school')`, `membership.status IN ('active','former')`, `supplier.status IN ('active','archived')`, `supplier_revision.action IN ('create','update')`.
  - Unique `supplier_name_key` on `(municipality_id, name_key)`; unique `supplier_revision_number` on `(supplier_id, revision)`.
  - Check `supplier_phone_format`: `phone IS NULL OR phone ~ '^(0[23489]-[0-9]{7}|0[57][0-9]-[0-9]{7}|1-(599|700|800|801)-[0-9]{3}-[0-9]{3}|\*[0-9]{4})$'`.
  - Length checks for the `SUPPLIER_LIMITS` values.
  - Indexes on `membership.committee_id`, `supplier_revision.supplier_id` and `committee.academic_year_id`.
  - Timestamps are `timestamptz`, defaulting to `now()`; `version` defaults to 1.
- [ ] **Step 2: Generate and review the migration.** Run `pnpm db:generate`, read the SQL, then run `pnpm db:migrate`. Expected: `drizzle/0000_*.sql` contains every constraint above, and the migrate command exits 0.
- [ ] **Step 3: Run the schema tests.** Run `pnpm vitest run src/db/schema.int.test.ts`. Expected: PASS.
- [ ] **Step 4: Validation TDD.** Write `validation.test.ts` first:
  - Every field is trimmed, and an empty string becomes `null`. `name` is required.
  - Each field over its `SUPPLIER_LIMITS` value gives `too_long`; the limit is checked after trimming.
  - The phone goes through `normalizeIsraeliPhone`, and `null` gives `invalid_phone`.
  - A blank `editorName` becomes `null`.

  Then implement `parseSupplierInput` with Zod.
- [ ] **Step 5: Implement the service.** The Task 3 tests are the specification. The algorithms the tests don't pin down:
  - **Create:** parse, then insert the supplier (`name_key = nameKey(name)`) and revision 1 in one transaction. Map a 23505 on `supplier_name_key` to `duplicate`, looking up `existingId` by `(municipality_id, name_key)`.
  - **Update:**
    1. Parse, then load the current active row (missing → `not_found`).
    2. If the parsed fields equal the current ones → `{ ok: true, changed: false }`.
    3. Otherwise, in one transaction: `UPDATE … SET …, version = version + 1, updated_at = now() WHERE id AND municipality_id AND version = expectedVersion AND status = 'active' RETURNING version`. With 0 rows, re-read and return `conflict` (or `not_found`).
    4. Insert the revision with `revision = new version`.
  - **Sorting:** `listSuppliers` orders by `name COLLATE "he-IL-x-icu"`, or sorts with `Intl.Collator('he')` in TypeScript if the ICU collation is missing from the image. Revisions are listed newest first.
  - **Errors:** no `try/catch` that swallows errors. Unknown database errors are rethrown.
- [ ] **Step 6: Run the service tests.** Run `pnpm vitest run src/server/suppliers/service.int.test.ts`. Expected: PASS. The frozen files are unchanged (SHA-256 matches).
- [ ] **Step 7: Leadership TDD.** Write `leadership.int.test.ts` first, with a synthetic municipality, the current year, a citywide committee and three members.
  - The result carries `committeeName`, `academicYearLabel` and the members in `sort_order`.
  - A `former` member is excluded.
  - No current year gives `null`.
  - A committee with no members gives `members: []`.

  Then implement `getCitywideLeadership` and `resolveMunicipality`, which reads `process.env.MUNICIPALITY_SLUG ?? 'netanya'` and throws `Error('municipality not found')` when there is no row.
- [ ] **Step 8: Seed TDD.** Write `seed.int.test.ts` first, with a synthetic `SeedData`:
  - The first run inserts everything. Each supplier gets revision 1 with `editor_name = importEditorName`.
  - The second run returns all `false`/`0` and leaves the row counts unchanged.
  - After `updateSupplier` renames a seeded vendor, a third run neither re-adds the old name nor overwrites the new one. The rule: memberships are seeded only when the committee has none, and suppliers only when the municipality has none.
  - Seed phones go through `parseSupplierInput`, and an invalid one throws.

  Then implement `seed` and `run.ts`, which calls `seed(getDb(), realData)` and prints the report.
- [ ] **Step 9: Write the real data.** In `src/db/seed/data.ts`, copy the values verbatim from the spec §5:
  - Municipality `{ slug: 'netanya', name: 'נתניה' }`.
  - Academic year `{ label: 'תשפ״ז', startsOn: '2026-09-01', endsOn: '2027-08-31' }`.
  - Committee name `'הנהגת ההורים העירונית'`.
  - The six members in the spec's order, with positions exactly `'יו״ר הנהגת הורים העירוני'`, `'מזכירת ועד עירוני'`, `'סגנית חינוך מיוחד'`, `'סגנית ממלכתי דתי'`, `'סגנית על יסודי'`, `'סגנית יסודי'`.
  - The six vendors from the spec table, with row 6 phone `'053-3202289'`.
  - `importEditorName: 'ייבוא מהרשימה הקיימת'`.

  Run `pnpm db:seed` twice. Expected: the first report shows 6 memberships and 6 suppliers; the second shows 0 and 0.
- [ ] **Step 10: Run all checks.** Run `pnpm test:unit && pnpm test:int && pnpm typecheck && pnpm lint`. Expected: all pass.

---

### Task 5: Theme, shared components and the home page

**Files:** owned by Task 5 in the file map; `src/lib/initials.ts` + `src/lib/initials.test.ts`; `src/components/home/LeadershipView.test.tsx`.
**Consumes:** `Leadership`, `Municipality`, `getDb`, `resolveMunicipality`, `getCitywideLeadership` (Task 1 signatures; the stubs throw until Task 4 lands, which is expected).
**Produces** (used by Task 7), in `src/components/common/`:
- `Section({ id, title, count?, action?, children })`: a section with an h2 title, an optional count and an optional end link.
- `Card`: the white grouped card.
- `ListRow({ href?, leading, title, detail?, chevron? })`: a 60px+ row; the whole row is the link.
- `Avatar({ name, index })`: initials avatar, rotating over the four design.md colours.
- `IconSquare({ icon, color })`.
- `EmptyState({ icon, title, text, action? })`.
- `ErrorState({ title, text, onRetry? })` (client).
- `SectionBoundary({ fallbackTitle, children })`: a client error boundary that renders `ErrorState` with "טעינה מחדש", which calls `router.refresh()`.
- `Skeleton({ rows, height })`.
- `Button` variants `primary | gray | plain` and `LinkButton`.
- `Icon` with the mock's symbols ported as React SVGs.
- `PageShell({ children })`: top bar, skip link, `<main id="main">`, tab bar.

- [ ] **Step 1: Initials TDD.** `initials('אודי ארביב')` → `'אא'`; `initials('עטרה רפאל')` → `'ער'`; `initials('  טלי   לוי ')` → `'טל'`; `initials('מדונה')` → `'מ'`; `initials('אבי בן דוד')` → `'אד'` (first and last word). Run, see it fail, implement, see it pass.
- [ ] **Step 2: Theme.** In `src/app/globals.css`:
  - Add the `@theme` tokens from design.md §11 and every token in §2, mapped onto shadcn's variables.
  - Add the `glass` utility from §5, with its fallbacks: no backdrop filter → .97; `prefers-reduced-transparency`/`prefers-contrast: more` → solid with an outline.
  - Add the top wash, and `scroll-padding` of 76px/104px plus the safe areas.

  In `src/app/layout.tsx`:
  - Set `lang="he" dir="rtl"` and load Heebo through `next/font/google` with `preload: false` and the D-007 font stack.
  - Add metadata: title "הנהגת ההורים העירונית נתניה", description from the lead.
  - Copy `docs/uiux/logos/3d-layered-acrylic.png` to `public/logo.png`.
- [ ] **Step 3: Shared components.** Build the list above to design.md §3–§7. Press feedback: scale .93 in 80ms, release over .4s, disabled under reduced motion.
- [ ] **Step 4: Home.** `src/app/page.tsx` is a server component. The order follows spec §6:
  1. **PageHead:**
     - `h1` "הנהגת ההורים".
     - The line "ועד ההורים העירוני · {municipality.name}".
     - "שנת {academicYearLabel}" as plain text in a glass-free capsule.
     - The lead from the mock.
     - Shortcuts to `#leadership`, `#schools`, `#events`, `#bylaws` and to `/suppliers` (label ספקים).
  2. **LeadershipSection** (`id="leadership"`), wrapped in `<SectionBoundary><Suspense fallback={<Skeleton rows={6} height={60}/>}>`. An async child awaits `connection()`, then `resolveMunicipality`, then `getCitywideLeadership`. It renders the title from `committeeName`, a count, and one `ListRow` per member with an `Avatar`, the name and `positionTitle`, with no link. With `null` or no members it shows the empty state "עדיין לא הוזנו חברי ההנהגה".
  3. **Empty sections:** "דורש תשומת לב", "בתי ספר ונציגים", "אירועים", "רכישה קבוצתית פתוחה", "תקנון ועד עירוני". Each gets the mock's empty icon and true copy (below), with no action button and no count. The copy:
     - attention: "אין כרגע פריטים שדורשים תשומת לב" / "פריטים יופיעו כאן כשיתווספו אירועים ורכישות."
     - schools: "עדיין לא הוזנו ועדים לשנה הזו" / "אחרי הבחירות יופיעו כאן בתי הספר ויושבי הראש שנבחרו."
     - events: "עדיין לא נוספו אירועים לשנה הזו" / "כשיתווספו אירועים הם יופיעו כאן, מחולקים לפי סוג."
     - purchase: "אין כרגע רכישה קבוצתית פתוחה" / "רכישות חדשות מופיעות כאן כשהן נפתחות להשתתפות."
     - bylaws: "התקנון עדיין לא פורסם כאן" / "התקנון של הנהגת ההורים העירונית יפורסם כאן."
  4. **Vendors button** to `/suppliers`: "ספקים" / "רשימה פתוחה: כל אחד יכול להוסיף ולעדכן".
  5. **Tab bar:**
     - Items: בית `#top`, בתי ספר `#schools`, אירועים `#events`, ספקים `/suppliers`.
     - A client component moves `aria-current` and the pill with an IntersectionObserver.
     - It does not float under `max-width: 19rem`.

  The top bar shows the compact title after the h1 scrolls away (IntersectionObserver). It has no notifications and no "⋯". `src/app/loading.tsx` is the page skeleton.
- [ ] **Step 5: State tests.** Split the section into a thin async loader and a pure `LeadershipView({ state })` with `state: { kind: 'ok'; leadership: Leadership } | { kind: 'empty' } | { kind: 'error' }`. The loader maps `null` or no members to `empty` and a thrown error to `error`. The tests render `LeadershipView`:
  - `ok` shows each name and position in order.
  - `empty` shows "עדיין לא הוזנו חברי ההנהגה".
  - `error` shows "לא הצלחנו לטעון את חברי ההנהגה" and the button "טעינה מחדש".
- [ ] **Step 6: Verify.** Run `pnpm typecheck && pnpm lint && pnpm test:unit && pnpm build`. Expected: all pass, and the build does not need the database. Once Task 4 has landed, run `pnpm dev` and open `/` at 320px: no horizontal scroll, and the six members show.

---

### Task 7: Vendors vertical (actions, pages, history)

**Files:** owned by Task 7 in the file map, plus `src/server/rate-limit.test.ts`, `src/lib/datetime.test.ts`, `src/lib/revision-diff.test.ts`.
**Consumes:** the service and validation (Task 4); the common components (Task 5); `telHref` (Task 2).
**Produces:** routes `/suppliers`, `/suppliers/new`, `/suppliers/[id]` and `/suppliers/[id]/edit`, with the labels that Task 8's selectors use (below).

- [ ] **Step 1: Pure helpers, TDD.**
  - `formatDateTimeIL(d: Date): string`: `new Date('2026-12-02T10:30:00Z')` → `'02.12.2026 · 12:30'`; `new Date('2026-07-01T10:30:00Z')` → `'01.07.2026 · 13:30'` (DST).
  - `diffRevisions(prev: SupplierFields | null, next: SupplierFields): { field: SupplierField; before: string | null; after: string | null }[]`: `null` prev lists the non-null fields of next; unchanged fields are omitted; order is name, address, phone.
  - `rateLimit(key: string, nowMs: number): boolean` (true = allowed): a sliding window of 10 minutes, max `Number(process.env.RATE_LIMIT_MAX_WRITES ?? 10)`. 10 calls are allowed, the 11th is denied, and it is allowed again after the window.
  - `clientKey(headers: Headers): string`: the right-most `X-Forwarded-For` entry, trimmed, else `'local'`.
- [ ] **Step 2: Actions.** In `src/server/suppliers/actions.ts` (`'use server'`), implement `saveSupplierAction(prev: SupplierFormState, formData: FormData): Promise<SupplierFormState>`. The form posts `id` (absent when creating), `version`, `name`, `address`, `phone`, `editorName` and the honeypot `website`. The flow:
  1. If the honeypot is filled, redirect to `/suppliers` without saving.
  2. If the rate limit refuses, return `rate_limited`.
  3. Call `createSupplier` or `updateSupplier`.
  4. On `ok`, `revalidatePath('/suppliers')`, then redirect to `/suppliers/{id}?saved=1`, or `?unchanged=1` when `changed` is false.
  5. Otherwise, map the result to the form state.

  ```ts
  export type SupplierFormState =
    | { status: 'idle' }
    | { status: 'invalid'; errors: FieldErrors; values: SupplierInput }
    | { status: 'duplicate'; existingId: string; values: SupplierInput }
    | { status: 'conflict'; current: Supplier; values: SupplierInput }
    | { status: 'rate_limited'; values: SupplierInput };
  ```
- [ ] **Step 3: Pages.** Copy goes in `src/locales/he/suppliers.ts`. Exact strings, which Task 8 relies on:
  - **`/suppliers`:**
    - `h1` "ספקים". Intro "כל אחד יכול להוסיף ספק ולעדכן פרטים. כל שינוי נשמר בהיסטוריה."
    - A primary link "הוספת ספק".
    - The list in one `Card`. Each row shows the name, the address or "לא צוינה כתובת", and the phone (in `dir="ltr"`) or "לא צוין טלפון", and links to `/suppliers/{id}`.
    - Empty state: "עדיין אין ספקים ברשימה". A load failure shows `ErrorState` "לא הצלחנו לטעון את רשימת הספקים".
  - **`/suppliers/[id]`:**
    - `h1` is the name. Address and phone, the phone as a `tel:` link from `telHref` in `dir="ltr"`.
    - A gray link "עריכה".
    - A status line "השינוי נשמר" (`?saved=1`) or "לא שונה דבר" (`?unchanged=1`), with `role="status"`.
    - `h2` "היסטוריית שינויים": revisions newest first, each "גרסה {n} · {formatDateTimeIL} · {editorName ?? 'ללא שם'}", with the action "נוסף" or "עודכן", and diff lines "{field label}: {before ?? '—'} ← {after ?? '—'}". The field labels are שם, כתובת, טלפון.
    - An unknown id calls `notFound()`.
  - **Form** (`SupplierForm`, a client component using `useActionState`). Labels "שם", "כתובת", "טלפון", "השם שלך (לא חובה)":
    - Phone: `type="tel" inputMode="tel" autoComplete="tel" dir="ltr"`, with the hint "לדוגמה 09-8308811 או 053-1234567".
    - The honeypot `website` is visually hidden, with `tabIndex={-1}` and `autoComplete="off"`.
    - Submit "שמירה". Inputs are 17px.
    - Errors sit under each field, linked with `aria-describedby`, and focus moves to the first invalid field:
      - required "צריך למלא שם"
      - too_long "הטקסט ארוך מדי (עד {max} תווים)"
      - invalid_phone "מספר הטלפון לא תקין. לדוגמה 09-8308811 או 053-1234567"
    - Duplicate: "ספק בשם הזה כבר קיים" with a link "לספק הקיים".
    - Rate limit: "יותר מדי שינויים בזמן קצר. נסו שוב בעוד כמה דקות."
    - Conflict: an alert "מישהו אחר שמר שינוי בזמן שערכת". The typed values stay, "הערכים השמורים עכשיו:" lists `current`, and a button "שמירה בכל זאת" resubmits with `version = current.version`.
  - **`/suppliers/new`:** `h1` "הוספת ספק". **`/suppliers/[id]/edit`:** `h1` "עריכת {name}", with the hidden `id` and `version`.
  - Every page calls `await connection()` before reading data, and uses `PageShell`.
- [ ] **Step 4: Verify.** Run `pnpm test:unit && pnpm typecheck && pnpm lint && pnpm build`. Expected: all pass. Then manually, with `pnpm dev` at 320px:
  1. Add a vendor with phone `0533202289`. The page shows `053-3202289`.
  2. Edit it. The history shows the before → after change.

---

### Task 8: End-to-end journeys

**Files:** `tests/e2e/global-setup.ts`, `tests/e2e/fixtures/seed-data.ts`, `tests/e2e/home.spec.ts`, `tests/e2e/suppliers.spec.ts`, `tests/e2e/helpers.ts`
**Consumes:** `migrateDb`, `seed`, `createDb` (Tasks 1 and 4); the labels from Tasks 5 and 7.

- [ ] **Step 1: Global setup.** Reset `E2E_DATABASE_URL`: drop and recreate the `public` schema and the drizzle schema. Then migrate, then seed the synthetic `SeedData`, which has:
  - Municipality `netanya`, "עיר בדיקה".
  - Year `תשפ״ז`.
  - Committee "הנהגת בדיקה".
  - Three members, e.g. `'נועה בדיקה'` / `'יו״ר לדוגמה'`.
  - Two vendors: one with every field filled, and one named with 120 Hebrew characters, with no address and no phone.
- [ ] **Step 2: Helper.** `expectNoHorizontalOverflow(page)` asserts `document.documentElement.scrollWidth <= window.innerWidth`.
- [ ] **Step 3: `home.spec.ts`.**
  - `html` has `dir="rtl"` and `lang="he"`.
  - The `h1` reads "הנהגת ההורים".
  - The section heading "הנהגת בדיקה" shows the 3 member names in order.
  - The five empty-state titles from Task 5 are visible.
  - No link has `href="#"`.
  - The link "ספקים" leads to `/suppliers`.
  - No horizontal overflow.
  - The skip link focuses `main`.
- [ ] **Step 4: `suppliers.spec.ts`.**
  - **Overflow:** the list shows "לא צוינה כתובת" and "לא צוין טלפון"; no overflow on the list or detail page.
  - **Add:** "הוספת ספק" with phone `0533202289`. The detail page shows `053-3202289` inside an element with `dir="ltr"`, the status "השינוי נשמר", and history "גרסה 1".
  - **Invalid phone:** `533202289` shows "מספר הטלפון לא תקין…"; the typed name stays in the field.
  - **Duplicate:** adding the existing name with `״` swapped for `"` shows "ספק בשם הזה כבר קיים".
  - **Edit:** change the address. History shows "גרסה 2" with "כתובת: {old} ← {new}".
  - **Unchanged:** saving without changes shows "לא שונה דבר" and no new version.
  - **Conflict:**
    1. Open the edit page in two pages.
    2. Save from the first.
    3. Save from the second, which shows "מישהו אחר שמר שינוי בזמן שערכת".
    4. "שמירה בכל זאת" succeeds.
    5. History shows 3 versions.
- [ ] **Step 5: Run.** Run `pnpm test:e2e`. Expected: all pass on `chromium-320`, `chromium-375` and `webkit-375`. Tests that write data create unique names per project, so the projects don't collide.

---

### Task 9: Review and full CI (controller)

- [ ] **Step 1: Full CI.** Run `pnpm ci && pnpm test:e2e`. Expected: all green.
- [ ] **Step 2: Frozen tests.** Check that the frozen test files are byte-identical to Task 3 (SHA-256).
- [ ] **Step 3: Adversarial review.** Independent Claude reviewers (an adversarial reviewer for the critical globs, D-017; a code reviewer for the rest) read the diff, not this plan's conclusions. Any critical finding is fixed with a regression test.
- [ ] **Step 4: Live check.** Run the app locally on the real seed: open `/` and `/suppliers` at 320, 375 and 1024px, and complete one real add/edit round on a throwaway vendor in the **test** database, not the dev one.
- [ ] **Step 5: Report** to the owner: what was built, the results, the open items (D-016 archive and revert, the grammar of the chair title), and the file list for a commit (no commit until the owner says).
