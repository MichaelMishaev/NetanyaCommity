# Schools and Chairpersons Implementation Plan

> **For agentic workers:** executed by parallel fresh agents, each owning the files listed for its task. Do not
> edit files outside your task. Never run `next build`, `pnpm build` or Playwright: the coordinator does (other
> sessions share `.next`). Never touch the dev database; integration tests use the test database. Never commit.

**Goal:** the admin keeps the list of schools and each school's parents-committee chairperson for the current year;
the home page shows them.

**Spec:** `docs/admin.md` §4.5; PRD §4 item "Schools and chosen representatives" (name and the representative's name
and position only); D-008 and the brief in `docs/flow.md` §4; `docs/design.md`; `docs/dev-rules.md`.

## Decisions (Claude's, under D-030; the owner delegated)

- The animation shows school and chairperson only. There are no school profile pages yet, so rows are not links.
- The tab bar is unchanged in this plan.
- No schools are seeded; the admin enters them.

## Global Constraints

- Admin writes, schema and migration are critical: a separate agent writes failing tests first (frozen), a
  separate agent reviews. Every write action calls `requireAdmin()` before reading its input.
- Scoped to the municipality; chairpersons to its **current** academic year. Nothing is deleted. Every change that
  changes something writes one `audit_log` row in the same transaction; changes in one municipality are serialized.
- Hebrew, RTL, 320px first, targets 44px or more, works without JavaScript. Strings in `src/locales/he/`.
- Existing tests pass unchanged. With no schools, the home page is as today (the "בקרוב באתר" card keeps its three
  rows).

## Contract

**Schema** (`src/db/schema.ts` + migration): table `school` (`id`, `municipalityId`, `name`, `nameKey`, `status`
`'active'|'archived'` default active, `createdAt`), unique (`municipality_id`,`name_key`), unique
(`id`,`municipality_id`), check on status and name length. `committee`: composite foreign key
(`school_id`,`municipality_id`) → `school`, and a unique index on (`school_id`,`academic_year_id`) where
`school_id` is not null. `committee.school_id` stays nullable.

**`src/server/contracts.ts`:** `SCHOOL_LIMITS = { name: 80 } as const`;
`type AdminSchool = { id: string; name: string; archived: boolean; chair: AdminMember | null; formerChairs: AdminMember[] }`;
`type PublicSchool = { id: string; name: string; chair: { fullName: string; positionTitle: string } | null }`;
`type SchoolErrorCode = 'required' | 'too_long' | 'duplicate' | 'invalid_date' | 'future_date' | 'before_start'`;
`type SchoolErrors = Partial<Record<'name' | 'fullName' | 'positionTitle' | 'date', SchoolErrorCode>>`;
`type SchoolResult = { ok: true; id: string; changed: boolean } | { ok: false; reason: 'invalid'; errors: SchoolErrors } | { ok: false; reason: 'not_found' } | { ok: false; reason: 'occupied' }`.
Chairperson names and positions use `LEADERSHIP_LIMITS` and `parseMemberInput`; dates use `parseEndDate`.

**`src/server/schools.ts`:** `listPublicSchools(db, municipalityId): Promise<PublicSchool[]>`: active schools sorted
by name with the `he-IL-x-icu` collation; `chair` is the active membership of that school's committee in the current
year, else null.

**`src/server/admin/schools/validation.ts`:**
`parseSchoolName(value: string): { ok: true; name: string } | { ok: false; errors: SchoolErrors }` (cleaned like
vendor input, trimmed, required, ≤ 80).

**`src/server/admin/schools/service.ts`** (all take `db, municipalityId` first):
- `listAdminSchools(): Promise<{ hasCurrentYear: boolean; active: AdminSchool[]; archived: AdminSchool[] }>`
- `getAdminSchool(schoolId): Promise<AdminSchool | null>`; `formerChairs` newest end first, current year only.
- `addSchool(name)`, `renameSchool(schoolId, name)`: a name equal to another school's after `nameKey` is
  `invalid` `{ name: 'duplicate' }`. `id` is the school's.
- `setSchoolArchived(schoolId, archived: boolean)`: repeating is `changed: false`. An archived school accepts no
  chairperson changes (`not_found`).
- `addChair(schoolId, input: MemberInput)`: creates the school's committee for the current year if missing; if it
  already has an active chairperson, `occupied`; no current year, `not_found`. `id` is the membership's.
- `updateChair(schoolId, chairId, input)`: corrects the active chairperson. As in leadership, a person shown by any
  other membership is not renamed: this membership gets a new person.
- `replaceChair(schoolId, chairId, input, date, today)`: ends `chairId` on `date` and adds the new chairperson with
  `effectiveFrom = date`, in one transaction. `chairId` already former: `changed: false` (a double submit creates
  nothing). `id` is the new membership's.
- `endChair(schoolId, chairId, date, today)`: already former: `changed: false`.
- A `chairId` that is not a membership of this school's current-year committee is `not_found`. Malformed ids are
  `not_found`.
- The date floor is the membership's `effectiveFrom`; when unknown, the academic year's start if it is not after
  today (as in leadership). Date errors are `{ date: code }`.
- Audit: school changes `targetType: 'school'`, actions `school.add|school.rename|school.archive|school.restore`;
  chairperson changes `targetType: 'membership'`, actions `membership.add|membership.update|membership.end`, with
  `schoolId` in `after`; a replacement writes the end and the add. `actor: 'admin'`; `before`/`after` hold the
  changed values (`before` null for add).

**`src/server/admin/schools/actions.ts`** (`'use server'`; form fields `schoolId`, `chairId`, `name`, `fullName`,
`positionTitle`, `date`, `archived` = `'true'|'false'`):
`addSchoolAction(prev, fd)`, `renameSchoolAction(prev, fd)`, `archiveSchoolAction(fd)`, `addChairAction(prev, fd)`,
`updateChairAction(prev, fd)`, `replaceChairAction(prev, fd)`, `endChairAction(prev, fd)`.
`today` = `todayInIsrael(new Date())`. Success: `revalidatePath('/')`, then redirect to `/admin/schools/<schoolId>`
(`archiveSchoolAction` to `/admin/schools`).

**Admin screens and copy** (all `noindex`, `requireAdmin()`, `PageShell` with back link):
- `/admin` gets a link "בתי ספר ונציגים".
- `/admin/schools` (h1 "בתי ספר ונציגים"): active schools, each a link named by the school with the chairperson or
  "אין יו״ר" beside it (outside the link); form field "שם בית הספר", button "הוספה"; section "בארכיון" (only when
  any) with a button "החזרת <school>" each. No current year: "אין שנת לימודים נוכחית."; none: "אין עדיין בתי ספר."
- `/admin/schools/[id]` (h1 = school name; unknown id: not found; archived: only a restore button "החזרת <school>"):
  - section "פרטי בית הספר": field "שם בית הספר", button "שמירת השם".
  - section "יו״ר ועד ההורים". No chairperson: "שם מלא", "תפקיד" (prefilled "יו״ר ועד ההורים"), button "הוספת
    יו״ר". With one: "שם מלא", "תפקיד" prefilled, button "שמירה"; `<details>` summary "החלפת יו״ר" with fields "שם
    היו״ר החדש", "תפקיד היו״ר החדש" (prefilled), "תאריך ההחלפה" (date, today), button "אישור ההחלפה"; `<details>`
    summary "סיום כהונה" with "תאריך סיום" (date, today), the sentence "הכהונה של <name> תסתיים.", button "אישור
    סיום הכהונה". Date inputs carry `max` today and `min` the floor.
  - section "יו״ר לשעבר" (only when any): name, position, "עד dd.mm.yyyy".
  - `<details>` summary "העברה לארכיון" with "בית הספר יוסר מדף הבית. שום מידע לא נמחק.", button "אישור ההעברה".
- Errors under their field: required "צריך למלא את השדה.", too_long "עד 80 תווים.", duplicate "בית ספר בשם הזה כבר
  קיים.", dates as in leadership; `occupied`: "כבר רשום יו״ר לבית הספר." Typed values stay. Element ids are unique
  on the page.

**Home:** `src/components/home/SchoolsView.tsx`, `export function SchoolsView({ schools }: { schools: readonly PublicSchool[] })`,
renders nothing for an empty list; otherwise a section `id="schools"`, title "בתי ספר ונציגים" with the count, one
list item per school with its name and "יו״ר הוועד: <name>" or "עדיין לא עודכן יו״ר", each school exactly once in
the accessibility tree. Animation per the brief (transform and opacity only, pause button, stops on hover, focus and
hidden tab, none with reduced motion), in a CSS module, not `globals.css`. Placed after `StructureView`; when shown,
"בקרוב באתר" drops its schools row. A failed read leaves the page as with no schools, and is logged.

## Tasks and owners

1. **Tests** (independent author): `src/server/admin/schools/*.test.ts`, `src/server/schools.int.test.ts`,
   `src/components/home/SchoolsView.test.tsx`, `tests/e2e/admin-schools.spec.ts` (resets the seed before and after).
2. **Design** (Fable): `src/components/home/SchoolsView.tsx`, `src/components/home/schools.module.css`, any small
   client component it needs under `src/components/home/`.
3. **Backend**: schema, migration, contracts, `src/server/schools.ts`, `src/server/admin/schools/{validation,service,actions}.ts`.
4. **Admin UI**: `src/app/admin/**`, `src/components/admin/**`, `src/locales/he/admin.ts`.
5. **Home wiring** (coordinator): `src/app/page.tsx`, `src/components/home/ComingSoon.tsx`, `src/locales/he/home.ts`.
6. **Review** (independent), then the coordinator runs CI, the browser suite, migrates and restarts.

1 and 2 run first, in parallel; then 3 and 4 in parallel.

## Added by the test author (binding)

- `archiveSchoolAction` writes nothing unless `archived` is exactly `'true'` or `'false'`.
- A refused action returns state that holds the error code (including `occupied`) and the typed values; no redirect,
  no revalidation. A refused date keeps its `<details>` open. After a replacement the main form shows the new name.
- A chairperson whose person belongs to another municipality is not shown.
- With no current year: `updateChair`, `replaceChair`, `endChair` are `not_found`; `listAdminSchools` still lists
  schools, with no chair. `updateChair` on a former chairperson is `not_found`.
- Audit keys: school rename `name`; chair `fullName`, `positionTitle`, `status`, `effectiveTo`.
