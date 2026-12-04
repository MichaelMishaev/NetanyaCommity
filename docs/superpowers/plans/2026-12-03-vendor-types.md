# Vendor Types Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Vendors have types and a short note; `/suppliers` shows type tiles first; anyone can add a type after being asked whether it already exists.

**Architecture:** Two new tables (`supplier_category`, `supplier_category_link`) plus `note` and `category_ids` on the vendor and its revisions. The existing save path (`save.ts` → `service.ts`) gains types, with the "are you sure" question enforced on the server. Pages read the whole directory per request; search filters it in the browser and on the server from `?q=`.

**Tech Stack:** Next.js 16 App Router, React 19, Drizzle 0.45 on PostgreSQL, Zod 4, Tailwind 4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-vendor-types-design.md`. Approved look: `docs/uiux/mockups/suppliers-categories-options.html`, design א.

## Global Constraints

- **No commits, no push** unless the owner asks. The tree holds other people's uncommitted work, including `src/db/schema.ts`, `docs/decision.md` and migrations 0003–0005. Before editing a shared file run `git status` and re-read it; make surgical edits only.
- **Critical change** (`src/db/**`, `drizzle/**`, `src/server/suppliers/**`; `docs/dev-rules.md`): the failing tests of Tasks 1–3 are written by a separate agent given the spec and this plan, then frozen. Task 8 has a separate adversarial review.
- Limits: note 140, type name 40, types per vendor 1–5. Existing limits unchanged.
- Types are data, never a code enum. Names are compared with `nameKey` (`src/lib/name-key.ts`).
- All user-facing strings are Hebrew, in `src/locales/he/suppliers.ts`. RTL, 320px first, targets ≥44px, works without JavaScript.
- No recommender names. No private vendor numbers in any tracked file; tests use synthetic data.
- The migration is additive. Do not edit migrations 0000–0005.
- Do not run `pnpm build`, `pnpm ci` or Playwright while a server is on 4310/4311. Browser tests run only when the owner asks.
- If a `pnpm` shim fails, use `corepack pnpm`.

## Review Focus

1. A "new" type typed with other quotes or spacing (`ספקי תל"ן` for `ספקי תל״ן`) → joins the existing type, no question (Task 2).
2. Many people creating the same new type at once → one type, every vendor saved (Task 2).
3. Opening edit and saving without touching types → no revision, types kept, whatever their order (Task 2).
4. Confirming one new name, then changing it before saving → asked again (Task 2).
5. Searching `צלם` or `תלן` → finds `צלמים` and `תל״ן` (Task 4).

---

### Task 1: Data model, migration, seeded types

**Files:**
- Modify: `src/server/contracts.ts`, `src/db/schema.ts`, `src/db/seed/{types.ts,seed.ts,data.ts}`, `tests/e2e/fixtures/seed-data.ts`
- Create: `drizzle/0006_*.sql` (generated)
- Test: `src/db/schema.int.test.ts`, `src/db/seed/seed.int.test.ts`

**Interfaces — Produces:**

```ts
export const SUPPLIER_LIMITS = { name: 120, address: 200, phone: 30, editorName: 60, note: 140, category: 40, categoriesPerSupplier: 5 } as const;
export type CategoryHue = 'sky' | 'leaf' | 'lime' | 'sun' | 'amber' | 'coral';
export type SupplierCategory = { id: string; name: string; icon: string; hue: CategoryHue };
export type SupplierField = 'name' | 'address' | 'phone' | 'note';
export type SupplierFields = { name: string; address: string | null; phone: string | null; note: string | null };
export type SupplierDetails = SupplierFields & { categoryIds: string[] };
export type SupplierListItem = { id: string } & SupplierDetails;
// SupplierRevision = SupplierDetails & { revision, action, editorName, createdAt }
// SeedData gains categories: { name: string; icon: string; hue: CategoryHue }[]; SeedReport gains categories: number
```

Schema (`supplierCategory`, `supplierCategoryLink` exports):
- `supplier_category`: `id, municipality_id → municipality, name, name_key, icon text default 'bag', hue text default 'amber', sort_order int default 0, status 'active'|'archived', created_at`. Unique `(municipality_id, name_key)` named `supplier_category_name_key`; unique `(id, municipality_id)`; checks on status, hue and name length ≤40.
- `supplier_category_link`: `supplier_id, category_id, municipality_id`, primary key `(supplier_id, category_id)`, composite FKs to `supplier(id, municipality_id)` and `supplier_category(id, municipality_id)`, index on `category_id`.
- `supplier`: add `note` (check ≤140) and unique `(id, municipality_id)`.
- `supplier_revision`: add `note` (check ≤140) and `category_ids uuid[] not null default '{}'`.

- [ ] **Step 1 (test author): write failing tests**
  - schema: `rejects two types with the same name_key in one municipality, allows it across municipalities`; `rejects a link between a vendor of one municipality and a type of another` (both `municipality_id` choices); `rejects a duplicate link`; `rejects a 41-character type name and a 141-character note`; `existing revision rows read category_ids as an empty array`.
  - seed: `inserts the types in order with icon and hue`; `a second run inserts no type`; `adds missing types to a database that already has vendors` (`report.categories` equals the number missing, vendors untouched).
- [ ] **Step 2:** `pnpm test:int` → the new tests fail (unknown relation or export).
- [ ] **Step 3:** Change contracts and schema, run `pnpm db:generate`, read the SQL: only `CREATE TABLE`, `ADD COLUMN`, `ADD CONSTRAINT`, `CREATE INDEX`. Then `pnpm db:migrate`.
- [ ] **Step 4:** Seed types inside the existing advisory-locked transaction: insert each whose `nameKey` is missing; `sortOrder` is its position. `realData.categories`, in order, as name / icon / hue:
  `מתנ״סים ואולמות` building sky · `צלמים ומגנטים` camera coral · `הגברה` speaker amber · `תאורה` bulb sun · `ספר מחזור` book sky · `הפנינג ומתנפחים` balloon lime · `אוכל וקייטרינג` utensils amber · `סופגניות` donut sun · `ספקי תל״ן` star coral.
  Seeded vendors get `note: null` and no types here (Task 7 assigns them).
- [ ] **Step 5:** `pnpm test:int` passes for `src/db`. `pnpm typecheck` still fails only in code Tasks 2–6 change.

---

### Task 2: Validation and service

**Files:**
- Modify: `src/server/suppliers/{validation.ts,service.ts}`, `src/server/contracts.ts`
- Create: `src/server/suppliers/categories.ts`
- Test: `src/server/suppliers/{validation.test.ts,categories.int.test.ts}`; extend the input builders in the existing supplier tests with the new fields

**Interfaces — Consumes:** Task 1. **Produces:**

```ts
export type SupplierInput = { name: string; address: string; phone: string; note: string; editorName: string;
  categoryIds: string[]; newCategory: string; confirmedNewCategory: string };
export type FieldErrorCode = 'required' | 'too_long' | 'invalid_phone' | 'too_many' | 'unknown_category';
export type FieldErrors = Partial<Record<SupplierField | 'editorName' | 'categories' | 'newCategory', FieldErrorCode>>;
// SaveResult adds: | { ok: false; reason: 'confirm_category'; name: string }
parseSupplierInput(input): { ok: true; fields: SupplierFields; categoryIds: string[]; newCategory: string | null;
  confirmedNewCategory: string | null; editorName: string | null } | { ok: false; errors: FieldErrors }
// categories.ts
listCategories(db, municipalityId): Promise<SupplierCategory[]>           // active, by sort_order then Hebrew name
ensureCategory(tx, municipalityId, name): Promise<string | null>          // id of the active type with nameKey(name), creating it; null if that name is archived
// service.ts
insertSupplierWithRevision(tx, municipalityId, details: SupplierDetails, editorName): Promise<string>
// listSuppliers, getSupplier, listSupplierRevisions return note and categoryIds (ordered by the type's sort_order)
```

Rules:
- `note` and `newCategory` are cleaned and trimmed like other text; blank → null. `categoryIds` are de-duplicated.
- No type and no new name → `categories: 'required'`. Chosen plus new over 5 → `categories: 'too_many'`. An id that is not an active type of this municipality → `categories: 'unknown_category'`. New name over 40 → `newCategory: 'too_long'`.
- New name whose `nameKey` matches an active type → use that type. Otherwise, unless `nameKey(confirmedNewCategory) === nameKey(newCategory)` → `confirm_category`, nothing written.
- The type is created in the vendor's transaction: `INSERT … ON CONFLICT DO NOTHING`, then select. New types get `icon 'bag'`, `hue 'amber'`, `sort_order` = current maximum + 1.
- A change of note or of the set of types is a change: version + 1, revision with the full `categoryIds`, links replaced.

- [ ] **Step 1 (test author): write failing tests**
  - validation: each rule above, with 140/141 and 40/41 and 5/6 boundaries.
  - service: `asks before creating a new type and writes nothing` (vendor, revision and type counts 0); `creates the type with the vendor once confirmed`; `a name differing only in gershayim and spaces joins the existing type without asking`; `a confirmation for another name asks again`; `a duplicate vendor name leaves no new type`; `20 parallel saves naming the same confirmed new type create one type and 20 vendors`; `refuses a type id from another municipality`; `saving the same types in another order writes no revision`; `changing only the types writes a revision holding them`; `listSuppliers returns note and categoryIds without a query per vendor`.
- [ ] **Step 2:** `pnpm vitest run src/server/suppliers` → new tests fail.
- [ ] **Step 3:** Implement the interfaces above.
- [ ] **Step 4:** Same command → all pass.

---

### Task 3: Save path, form state, conflict merge

**Files:**
- Modify: `src/server/suppliers/{save.ts,actions.ts}`, `src/components/suppliers/{form-action.ts,conflict-merge.ts,data.ts}`
- Create: `src/components/suppliers/read-form.ts`
- Test: `save.int.test.ts`, `conflict-merge.test.ts`, `src/components/suppliers/read-form.test.ts`

**Interfaces — Consumes:** Task 2. **Produces:**

```ts
// SupplierForm (save.ts) = SupplierInput & { id: string; version: string; website: string }
// SupplierFormState adds: | { status: 'confirm_category'; name: string; values: SupplierInput; version: number | null }
//                        | { status: 'picking'; values: SupplierInput; version: number | null }
readSupplierForm(formData): SupplierForm                       // categoryIds = formData.getAll('categoryIds')
applyPick(formData): { values: SupplierInput; version: number | null } | null
// null unless 'pickCategory' was submitted; a non-empty value adds that id to categoryIds and clears newCategory; '' changes nothing
loadRevisionFields(id, version): Promise<SupplierDetails | null>
loadDirectory(): Promise<LoadState<{ suppliers: SupplierListItem[]; categories: SupplierCategory[] }>>
```

`saveSupplierFormAction` returns `{ status: 'picking', … }` from `applyPick` without calling the save, so picking never writes or counts against the rate limit. `mergeAfterConflict` treats `categoryIds` as one field compared as a set; `fieldsDifferingFromCurrent` may return `'note'` and `'categories'`.

- [ ] **Step 1 (test author): write failing tests:** `confirm_category becomes a form state keeping every typed value and the loaded version`; `readSupplierForm collects several categoryIds`; `applyPick adds the type and clears the new name`; `applyPick with an empty value keeps the values`; `applyPick is null on a normal submit`; `merge takes the stored types when the visitor did not touch them, keeps theirs when they did`; `a filled honeypot with a new type creates nothing`.
- [ ] **Step 2:** run those files → fail. **Step 3:** implement. **Step 4:** `pnpm test` for `src/server/suppliers` and `src/components/suppliers/*.test.ts` passes.

---

### Task 4: Pure helpers

**Files:**
- Create: `src/lib/vendor-search.ts`, `src/lib/category-similar.ts` and their `.test.ts`
- Modify: `src/lib/phone.ts`, `src/lib/phone.test.ts`, `src/lib/revision-diff.ts`, `src/lib/revision-diff.test.ts`

**Interfaces — Produces:**

```ts
searchKey(text: string): string   // lower case; ך→כ ם→מ ן→נ ף→פ ץ→צ; quotes, geresh, gershayim, hyphens, maqaf, dots, commas removed; spaces collapsed
matchesVendor(vendor: SupplierListItem, typeNames: string[], query: string): boolean  // every word of the query is in name+note+address+type names
orderBySimilarity(name: string, categories: SupplierCategory[]): (SupplierCategory & { similar: boolean })[]
// similar: a word of 3+ letters (leading ה or ו dropped) shares its first 3 letters with a word of the type; similar first, otherwise the given order
whatsappHref(phone: string | null): string | null   // only 05X numbers: '052-1234567' → 'https://wa.me/972521234567'
// summarizeRevision/diffRevisions gain 'note', and a change { field: 'categories'; before: string[]; after: string[] } compared as sets
```

- [ ] **Step 1:** Write tests: `searchKey` lets `צלם` match `צלמים` and `תלן` match `ספקי תל״ן`; blank query matches all; two words must both match; `קייטרינג בשרי` marks `אוכל וקייטרינג` similar and lists it first; `whatsappHref` is null for `09-8308811`, `*1234`, `1-700-123-456`, `077-1234567` and null; reordered types are no change.
- [ ] **Step 2:** fail. **Step 3:** implement. **Step 4:** `pnpm vitest run src/lib` passes.

---

### Task 5: Browse screens

**Files:**
- Create: `src/components/suppliers/{VendorRow.tsx,TypeTiles.tsx,TypeNav.tsx,VendorBrowser.tsx,category-style.ts}`, `src/app/suppliers/types/[id]/page.tsx`
- Modify: `src/app/suppliers/page.tsx`, `src/components/common/Icon.tsx`, `src/locales/he/suppliers.ts`
- Delete: `SupplierListView.tsx` and its test (replaced here)
- Test: `src/components/suppliers/VendorBrowser.test.tsx`, `VendorRow.test.tsx`

**Interfaces — Consumes:** `loadDirectory`, Task 4. **Produces:** `categoryStyle(category): { icon: IconName; hue: Hue }` (unknown icon → `'bag'`); `VendorBrowser({ state, typeId, initialQuery })` where `typeId` is a type id, `'other'` or null.

- Icons added to `Icon.tsx`, paths copied from the mockup's `P` object: `building camera speaker bulb book balloon utensils donut star phone chat`.
- `/suppliers?q=`: heading, "הוספה", search (a GET form, so it works without JavaScript; with it, filtering is live and `?q=` is kept with `history.replaceState`), then tiles two across: only types with an active vendor, in order, with counts; "עוד ספקים" last when some vendor has no type.
- `/suppliers/types/[id]`: back to ספקים, type heading and count, rows A–ת with "גם ב:", "הוספת ספק ל{type}" → `/suppliers/new?type={id}`. Unknown id → `notFound()`. Search here is within the type, with "חיפוש בכל הסוגים" on no result.
- From 1024px: `TypeNav` side column; `/suppliers` shows the vendors grouped by type beside it.
- `VendorRow`: name links to `/suppliers/{id}`; note; address only when known; call button showing the number (`dir="ltr"`); WhatsApp button when `whatsappHref` is not null; else "לא צוין טלפון". Buttons are never nested in the name link. A long name wraps.
- Copy: heading question `מה צריך?`; search placeholder `חיפוש: שם, סוג או מה צריך`; intro `ספקים שוועדי ההורים עבדו איתם. כל אחד יכול להוסיף ספק ולעדכן פרטים, וכל שינוי נשמר בהיסטוריה.`; empty, error and no-result texts as in the mockup.

- [ ] **Step 1:** Write tests: tiles with counts and no tile for an empty type; "עוד ספקים" only when needed; typing filters to rows and hides tiles; call link `tel:` and WhatsApp only on mobile; missing phone in words; empty, error and no-result states.
- [ ] **Step 2:** fail. **Step 3:** build. **Step 4:** `pnpm test:unit` passes.

---

### Task 6: Form, vendor page, history

**Files:**
- Create: `src/components/suppliers/{TypePicker.tsx,NewTypeConfirm.tsx}`
- Modify: `SupplierForm.tsx`, `SupplierFormView.tsx`, `SupplierHistory.tsx`, `src/app/suppliers/new/page.tsx`, `src/app/suppliers/[id]/page.tsx`, `src/app/suppliers/[id]/edit/page.tsx`, `src/locales/he/suppliers.ts`
- Test: `SupplierFormView.test.tsx`, `SupplierHistory.test.tsx`

**Interfaces — Consumes:** Tasks 3–4. **Produces:** `SupplierFormView` gains `categories: SupplierCategory[]`; `SupplierHistory` gains `categoryNames: Record<string, string>`.

- `TypePicker`: a fieldset "סוג הספק" of checkbox chips (`name="categoryIds"`), hint `אפשר לבחור יותר מסוג אחד, למשל הגברה וגם תאורה.`, and `<details>` "סוג שלא ברשימה" holding the `newCategory` input (open when it has a value or an error). `/new?type={id}` pre-ticks it.
- Note field `מה הספק נותן (לא חובה)`, `maxLength` 140.
- `NewTypeConfirm` (state `confirm_category`): `role="alertdialog"` bottom sheet titled `בטוחים שהסוג לא קיים?`, text `לפני שנוצר ״{name}״, בדקו אם אחד מהסוגים האלה מתאים.`, the types from `orderBySimilarity` as submit buttons `name="pickCategory"` (similar marked `דומה`), `כן, זה סוג חדש` as `name="confirmedNewCategory" value={name}`, `חזרה לטופס` as `name="pickCategory" value=""`. It sits after the main submit button in the DOM, so Enter never triggers it. Focus moves into it; Escape presses `חזרה לטופס`.
- Vendor page shows types (linking to their pages) and the note; history shows note and type changes by name.
- New errors: `צריך לבחור לפחות סוג אחד`, `אפשר לבחור עד 5 סוגים`, `אחד הסוגים כבר לא קיים, בחרו שוב`.

- [ ] **Step 1:** Write tests: picker keeps ticks after an error; confirm sheet lists similar first and carries the submitter names above; `picking` state shows the added tick; history names added and removed types.
- [ ] **Step 2:** fail. **Step 3:** build. **Step 4:** `pnpm test:unit`, `pnpm typecheck`, `pnpm lint` all pass.
- [ ] **Step 5:** On the dev server with JavaScript off and on, add a vendor with a new type: the question appears, and "כן" saves one vendor and one type. This confirms the submitter's name reaches the action.

---

### Task 7: Import the 20 vendors (local database only)

**Files:**
- Create: `src/db/import/{vendors.ts,run.ts}`, `src/db/import/vendors.int.test.ts`
- Modify: `package.json` (script `db:import-vendors`)
- Reads: `.data/vendors-import.json` (exists, git-ignored): `{ editorName, suppliers: [{ name, address, phone, note, categories: string[] }] }`

**Interfaces — Produces:** `importVendors(db, municipalitySlug, file): Promise<{ created: number; typed: number; skipped: number }>`.

One transaction. Types are matched by `nameKey`; an unknown type name throws. A vendor matched by name that has no type gets the file's types (and note, if it has none) as a new revision; one that already has a type is skipped; others are created. Name, address and phone of existing vendors are never overwritten. Refuses to run unless the database host is `localhost` or `127.0.0.1`.

- [ ] **Step 1:** Tests with synthetic data: creates; types an existing untyped vendor without changing its phone; second run changes nothing; unknown type writes nothing; non-local URL refused.
- [ ] **Step 2:** fail. **Step 3:** implement. **Step 4:** pass.
- [ ] **Step 5:** `pnpm db:seed && pnpm db:import-vendors`. Expected: 9 types added, `{ created: 14, typed: 6, skipped: 0 }`. Check the vendors count is 20; report if the local data differs.

---

### Task 8: Records, browser spec, review

**Files:**
- Modify: `docs/decision.md` (new entry, next free number), `docs/design.md`, `docs/flow.md`, the spec's status line, `tests/e2e/suppliers.spec.ts`, `tests/e2e/fixtures/seed-data.ts`

- [ ] **Step 1:** Decision entry: owner chose design א; anyone may create a type after the confirmation; recommender names left out; admin rename/hide of types and vendors is not built yet.
- [ ] **Step 2:** Update the browser spec for tiles, types and the confirmation. Do not run it.
- [ ] **Step 3:** `pnpm lint && pnpm typecheck && pnpm test` → all pass; report any failure that comes from other uncommitted work separately.
- [ ] **Step 4:** A separate agent reviews the critical diff adversarially against the spec. Fix findings, each with a test.
- [ ] **Step 5:** Check `/suppliers`, a type page and the form at 320px and 1280px, then open the running app for the owner.

---

## Addendum (2026-12-04): vendor moderation landed first (commit f3900b5)

These rules extend Tasks 1–3, 5 and 6 and win over them where they differ.

- `category_ids` is stored sorted ascending, in `supplier_revision`, so two snapshots compare by equality.
- A snapshot is name, address, phone, note and `category_ids`. `sameSnapshot`, `getConflictBase`'s hidden-snapshot
  exclusion, `getAdminSupplier` and `moderateSupplier` (`src/server/admin/suppliers/moderation.ts`,
  `src/server/suppliers/service.ts`) all use all five.
- Revert, and hide with a replacement, restore the note and replace the vendor's type links. A target revision with
  no types recorded (older than types) keeps the vendor's current types.
- Archive keeps the note and types in its revision.
- `getConflictBase` returns `SupplierDetails`; the revision proof is unchanged.
- History is admin-only: the public vendor page shows types and note, never history. `SupplierHistory` (admin) shows
  note and type changes.
- `existingId` of a duplicate may be null (archived holder); keep that.
- `form-action.ts` keeps `revisionProof` on every state, the new `picking` and `confirm_category` states included.
- `listSupplierRevisions` is no longer used by public pages; `loadSupplierWithHistory` is gone.
- Tests added to Task 2: revert restores note and types; revert to a pre-types revision keeps current types; a hidden
  revision that differs only in note or types does not hide its twin from `getConflictBase`.
