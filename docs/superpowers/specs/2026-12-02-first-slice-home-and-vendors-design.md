# First slice: information home and open vendors list — design

Date 2026-12-02. Status: **approved by the owner 2026-12-02**. A builder check was run; its questions are answered below or marked as my call. Decisions behind it: D-014, D-015, D-016 in
`docs/decision.md`. Interface rules: `docs/design.md` and the approved mock `docs/uiux/mockups/design-c-ios27.html`.

## 1. Intent

Turn the approved home mock into the real public first page, reading real data from a database, and add the
vendors list the owner already keeps, open for anyone to edit with a stored history. No admin area yet, but
every value shown comes from stored data the admin will edit later. Nothing on the page is invented.

**Goals**
- The home at `/`: page head, the citywide leadership (six real people), the remaining sections in their
  empty states, and the vendors button. Built phone-first at 320px, Hebrew RTL.
- A vendors area at `/suppliers`: list, add, edit and per-vendor history. Anyone may add and edit; no login.
- PostgreSQL + Drizzle with migrations, and a seed of the real public data the owner supplied.
- Tests: unit, real-PostgreSQL integration, Playwright at 320 and 375px.

**Non-goals (this slice)**: admin area and password; schools, events, purchases, documents and bylaws
data; search; notifications; the "⋯" and year menus; academic-year switching; the schools animation (D-008);
supplier categories, recommendations, reviews and prices (F04, F05); deploy to Railway.

**Anti-goals**: a placeholder number or sample row anywhere on the page; links that lead nowhere; a vendor
edit that loses the earlier value; a second person's edit silently overwriting the first one's.

## 2. Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | PostgreSQL + Drizzle, Next.js server components read through a service layer; vendor writes are Server Actions calling the same service | Matches `tech-stack.md` and D-015; one service layer shared later by the admin area | **Chosen by the owner (D-015)** |
| B | SQLite on a Railway volume | Simpler to run; weaker for the concurrency rules ahead (purchases, attendance); off the proposed stack | Rejected by the owner |
| C | Data in JSON files in the repo | Admin edits would need a redeploy; no history for public edits | Rules itself out: the data must be editable at runtime |

Vendor writes use **Server Actions** rather than `/api/v1` route handlers (my call): the only client is our
own forms, and actions work without JavaScript (progressive enhancement). A public JSON API, with an OpenAPI
contract, comes when something else needs it.

## 3. Stack and versions (checked 2026-12-02)

Next.js 16.4.6 (App Router), React 19.3.1, TypeScript strict (dev-rules flags), Tailwind CSS 4.3.5, shadcn/ui
CLI 4.23.1 with Base UI and `rtl: true`, Drizzle ORM 0.45.4 + drizzle-kit 0.31.11, `postgres` (postgres.js)
4.2.0, Zod 4.6.7, Vitest 5.1.2, Playwright 1.65.2, ESLint 10.16. **pnpm 11.29.0**, pinned in `packageManager`:
12.25.1 fails to start on this Mac (D-009). PostgreSQL 18 in Docker Compose (my call; match whatever Railway
provisions when it is connected).

## 4. Data model (this slice)

Every table carries `municipality_id` where it is tenant-owned. Names in snake_case.

- `municipality` — id, name (נתניה), slug.
- `academic_year` — id, municipality_id, label (תשפ״ז), starts_on 2026-09-01, ends_on 2027-08-31, is_current.
  One current year per municipality (partial unique index).
- `committee` — id, municipality_id, academic_year_id, school_id (null; no school table yet), scope
  (`citywide` | `school`, a check constraint, not an enum type, so adding values is a plain migration), name.
- `person` — id, municipality_id, full_name. No contact fields in this slice.
- `membership` — id, committee_id, person_id, position_title (free text, admin-editable), sort_order,
  effective_from (nullable: unknown, never inferred), effective_to (nullable), status (`active` | `former`).
- `supplier` — id, municipality_id, name, name_key (normalized, unique per municipality, for duplicates),
  address (nullable), phone (nullable; canonical form only, backed by a check constraint, see "Phone numbers"), status (`active` | `archived`), version (int, optimistic lock),
  created_at, updated_at.
- `supplier_revision` — id, supplier_id, revision (1, 2, …; unique per supplier), action (`create` |
  `update`), full snapshot (name, address, phone), editor_name (optional, typed by the visitor), created_at.
  Insert-only. The current row and its revision are written in **one transaction**.

**Name normalization for duplicates:** trim, collapse spaces, treat `״`/`"` and `׳`/`'` and the dashes
`–`/`-`/`־` as the same. "מתנ״ס דרום" and `מתנ"ס  דרום` collide.

**Phone numbers** (owner, 2026-12-02: "when phonenumbers, so validate phone format"). Validated on the server
and stored in one canonical form; the database check constraint accepts only these forms:

| Kind | Input (digits after clean-up) | Stored and shown |
|---|---|---|
| Landline 02, 03, 04, 08, 09 | 0 + area digit + 7 digits | `09-8308811` |
| Mobile 050–059 | 05X + 7 digits | `053-3202289` |
| 07X numbers | 07X + 7 digits | `077-1234567` |
| 1-599, 1-700, 1-800, 1-801 | prefix + 6 digits | `1-800-123-456` |
| Star numbers | `*` + 4 digits | `*6050` |

Spaces, hyphens, en dashes, dots, brackets and Unicode direction marks are removed before checking; a `+972`,
`00972` or `972` prefix becomes `0`. Anything else is rejected with a Hebrew message that gives an example. A
number missing its leading 0 is rejected, not repaired. Phone is optional. Shown left-to-right inside Hebrew
text (`dir="ltr"`) so it never reads reversed, and linked as `tel:` with the digits only.

**Concurrency:** an edit carries the `version` it was loaded with. `UPDATE … WHERE id = $1 AND version = $2`;
zero rows updated means someone saved first. The visitor sees a Hebrew message with the current values, and
nothing is overwritten.

## 5. Seed (real, committed per D-014)

Idempotent: inserts only what is missing, keyed by natural keys, and never overwrites a value that has
been edited since.

- Municipality נתניה; academic year תשפ״ז (current); the citywide committee "הנהגת ההורים העירונית".
- Six memberships, positions **verbatim** from the owner, in this order:
  יו״ר הנהגת הורים העירוני – אודי ארביב; מזכירת ועד עירוני – ענבל ירושלמי; סגנית חינוך מיוחד – לילך רובין;
  סגנית ממלכתי דתי – לירון פריג; סגנית על יסודי – טלי לוי; סגנית יסודי – עטרה רפאל.
  effective_from left empty (not known).
- Six vendors, verbatim from the owner's sheet (columns שם, כתובת, טלפון). Each gets revision 1 with
  editor_name "ייבוא מהרשימה הקיימת". The address is one free-text field; nothing is parsed or completed
  (no city is added to "רזיאל 4", no number to "פנחס לבון").

  | # | שם | כתובת | טלפון |
  |---|---|---|---|
  | 1 | היכל התרבות נתניה | רזיאל 4 | 09-8308811 |
  | 2 | מתנ"ס דרום – רשת פנאי וקהילה | בני ברמן 6, נתניה | 09-8353911 |
  | 3 | מרכז קהילתי מזרח נתניה | עובדיה אברהם הכהן 33, נתניה | 09-8619911 |
  | 4 | מרכז קהילתי דורה-רמת ידין | נחום 35, נתניה | 09-8356845 |
  | 5 | בית הגדודים | שדרות בן גוריון, אביחייל | 09-8822212 |
  | 6 | בית ספר צליל עוגות מעוצבות | פנחס לבון | 053-3202289 |

  **Row 6 phone:** the sheet shows `533202289`, a mobile number whose leading 0 a spreadsheet drops. The owner
  confirmed `053-3202289` (2026-12-02).

## 6. Pages

**Home `/`** (server-rendered, `dynamic` so edits appear at once). Order, per D-015:
1. Top bar: logo button (to top) and the compact title once scrolled. No notifications badge or "⋯" menu
   until their destinations exist.
2. Page head: "הנהגת ההורים", "ועד ההורים העירוני · נתניה", the current year as text (not a menu yet), the
   lead, topic shortcuts (anchors to the sections below; ספקים goes to `/suppliers`). No "נתוני דוגמה" pill.
3. **הנהגת ההורים העירונית** (new section): count, one card, a row per member: initials avatar (design.md
   colours, rotating), name, position. Rows are not links yet (no person page).
4. דורש תשומת לב, בתי ספר ונציגים, אירועים, רכישה קבוצתית פתוחה, תקנון ועד עירוני: the empty state from the mock,
   each without its "go to" button, since those pages do not exist yet. No counts.
5. Vendors button → `/suppliers`; its line describes what exists ("רשימה פתוחה: כל אחד יכול להוסיף ולעדכן").
6. Tab bar: בית, בתי ספר, אירועים (anchors), ספקים (`/suppliers`). חיפוש is left out until search exists.

The leadership section has loading (route `loading` skeleton), empty ("עדיין לא הוזנו חברי ההנהגה") and error
states (an error boundary for that section with "טעינה מחדש"), as design.md §8 requires.

**Vendors** (no mock exists; built from design.md components):
- `/suppliers`: title, one line saying anyone can add and edit and every change is kept, "הוספת ספק" button,
  one flat list in a single white card (the iOS "grouped" style of design.md, not grouped by any key), sorted
  by name in Hebrew order (`he` collation); each row shows name, address and phone and links to the vendor.
  The phone is a `tel:` link on the vendor page.
- `/suppliers/new` and `/suppliers/[id]/edit`: fields שם (required), כתובת, טלפון, "השם שלך (לא חובה)";
  a hidden honeypot field. Server validation with Zod; Hebrew messages beside each field; the form keeps
  what was typed on error. A duplicate links to the existing vendor when that vendor is active.
- `/suppliers/[id]`: current public details and "עריכה" for active vendors.
- The [vendor moderation flow](#vendor-moderation-for-launch-f04) shows admins the history by most recent
  revision, with its local date and time, editor name when provided, and the changed fields.
- **Saving unchanged values** writes no revision and says "לא שונה דבר" (my call).
- **On a conflict** (someone saved first): the form keeps what the visitor typed, shows the values now saved
  beside it, and offers "שמירה בכל זאת", which saves against the new version and so records both edits in
  the history (my call).

## 7. Abuse protection for open editing

Rate limit vendor writes per IP: in memory, 10 writes per 10 minutes. The IP is the right-most entry of
`X-Forwarded-For` (the one Railway's proxy appends; entries to its left can be forged), else a single
shared bucket (my call). That is fine while Railway runs one
instance; a shared store comes later. Bots are filtered by the honeypot field. Values are length-limited
(name 120, address 200, phone 30, editor name 60) and rendered as text, never HTML. The IP is used only for the
limit and is not stored. Reverting vandalism is an admin task once the admin area exists; until then the
history keeps every earlier value.

## 8. Code layout

```
src/app/                     routes: page.tsx, loading.tsx, suppliers/…
src/components/ui/           shadcn components (owned, themed)
src/components/home/         home sections
src/components/suppliers/    vendor list, form, history
src/db/schema.ts, client.ts  Drizzle schema and connection
src/db/seed/                 data.ts (the real data) and run.ts
drizzle/                     generated, reviewed SQL migrations
src/server/                  services: leadership.ts, suppliers/ (service, validation, actions)
src/lib/                     hebrew.ts (normalization, initials), format.ts (he-IL, Asia/Jerusalem)
src/locales/he/              typed string objects; a missing key is a type error
tests/e2e/                   Playwright; unit and integration tests sit next to their code
docker-compose.yml, .env.example
```

**Critical path globs** (pinned in `CLAUDE.md`): `src/db/**`, `drizzle/**`, `src/server/suppliers/**`.
Migrations and concurrent vendor edits are critical (dev-rules): their failing tests are written first by
Codex (`CODEX_HOME=~/.codex-cli codex exec …`, as in dev-rules), inside this plan, then frozen.

## 9. Tests

- Unit: name normalization, initials from Hebrew names, revision diff, phone formats (every row of the table above, plus rejected inputs), field validation.
- Integration (real PostgreSQL, synthetic data): create writes revision 1; edit writes revision n+1 in the
  same transaction; a stale version is rejected and changes nothing; two parallel edits with the same version
  → exactly one wins; duplicate names (after normalization) are rejected; the seed run twice changes nothing.
- Playwright at 320 and 375px, against a test database seeded with synthetic data: no horizontal overflow,
  `dir="rtl"`, the test seed's leaders show from the database,
  add → edit → history shows before and after, the second of two stale edits gets the conflict message.

## 10. Left to the builder

Component internals, exact skeleton shapes, file names inside the folders above, the rate-limit helper, and
how the Playwright run gets a database (a dedicated test database, migrated and seeded with synthetic data).

## Vendor moderation for launch (F04)

Approved 2026-12-03 in [D-016](../../decision.md#d-016--the-vendors-list-is-open-anyone-may-add-and-edit-with-history-in-the-database-2026-12-02).
Public contributors can add and edit active vendors. The admin can remove harmful public content while
preserving the record of changes. Public pages show only the current fields of active vendors. Vendor
history, editor names and moderation reasons are admin-only. Keep private history until the owner
explicitly approves deletion. Permanent deletion is outside this release.

The admin opens Vendors from the admin home and selects a vendor. The vendor screen shows the current
record and its revisions, with archived and hidden states identified. The admin chooses Archive, Revert,
or Hide and confirms with a reason. Archive removes the vendor from public results. Revert copies a safe
prior snapshot to the current record and appends a revision. Hide marks an unsafe revision as unavailable
for reversion while keeping its snapshot in private history. If the unsafe revision supplies the current
public data, hiding requires a safe replacement or archival in the same transaction. A conflict shows a
reload message and preserves the newer change. Use the existing Hebrew, RTL, mobile-first admin controls
with keyboard access and visible labels for status, confirmation and errors.

### Acceptance criteria

| ID | Check | Verification |
| --- | --- | --- |
| F04-M01 | A visitor can still add and edit an active vendor. Public detail and list responses expose current fields only, including when fetched without JavaScript. They omit history, editor names and moderation reasons. | Public route and browser tests |
| F04-M02 | Signed-out, expired-session and wrong-municipality requests cannot read moderation history or write moderation changes, including direct action calls. The database remains unchanged after denied requests. | Action and database integration tests |
| F04-M03 | Archive makes the vendor unavailable through public list, detail and edit routes. The admin still sees the vendor and revisions. Duplicate-name feedback does not link to an unavailable public page. | Integration and browser tests |
| F04-M04 | Revert restores name, address and phone from a safe revision of the same vendor and municipality. It increments the version and appends history and audit without overwriting the selected snapshot. A hidden or unrelated revision is refused. | Database integration tests |
| F04-M05 | Hiding a prior revision stores its moderation status and audit event. Hiding the current revision requires a safe replacement or archive in the same transaction. Subsequent requests cannot restore the hidden content through the revert action. | Database integration tests |
| F04-M06 | Repeated submission after success and a stale submission after a concurrent edit do not write a duplicate action or overwrite a newer version. Failure to write the revision or audit rolls back the associated change. | Concurrency and transaction tests |
| F04-M07 | The admin can review, cancel and confirm an action using keyboard controls at mobile width. A refresh shows the persisted outcome. | Hebrew RTL browser test |

Local verification on 2026-12-03 passed the authorization, transaction, and supplier browser checks.
The Chromium 320px keyboard journey verified cancellation and archival after reload. Public conflict
resolution uses a signed proof issued for a previously displayed edit version. Hidden or archived
snapshots are excluded from automatic merging. Live verification is pending.
