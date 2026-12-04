# Admin Leadership Editing Implementation Plan

> **For agentic workers:** executed natively in one session. Steps use checkbox syntax.

**Goal:** the signed-in admin adds, edits, orders, ends and restores the citywide leadership, and every change is
audited.

**Architecture:** a pure validation module and a service that takes `db`, `municipalityId` and input, writes the
change and its audit row in one transaction; thin server actions that call `requireAdmin()` first; two admin pages
that work without JavaScript.

**Tech Stack:** existing: Next.js 16 server actions, Drizzle, PostgreSQL, Zod, Vitest, Playwright.

**Spec:** `docs/admin.md` §4.4; `docs/dev-rules.md` (Critical sections, Data and correctness, Audit); D-030.

## Global Constraints

- Critical change: a separate agent writes the failing tests first (frozen); a separate agent reviews.
- Every write action calls `requireAdmin()` itself, before reading its input.
- Everything is scoped to the municipality's **current** year's **citywide** committee. A membership outside it is
  `not_found`; past years are never changed.
- Nothing is deleted. Unknown dates stay null; never inferred.
- Every change writes one audit row in the same transaction. A call that changes nothing writes none.
- Hebrew, RTL, 320px first, targets 44px or more. Strings in `src/locales/he/admin.ts`.
- Do not touch the home page components, `tests/e2e/home.spec.ts`, the mocks or `docs/design.md` (another session).
- `tests/e2e/admin.spec.ts` expects the note "מסכי העריכה יתווספו כאן." on `/admin`: it stays.

## Review Focus

- A forged membership id (another municipality, a past year, a school committee, not a uuid) changes nothing.
- A write action posted without a session changes nothing.
- Two moves or two endings at the same moment leave a consistent order and one audit row per real change.
- A name of only invisible characters is refused as empty.
- An end date in the future (Asia/Jerusalem), not a real date, or before the start date is refused.

---

### Task 1: Audit table, validation and service

**Files:** modify `src/db/schema.ts` (+ generated migration), `src/server/contracts.ts`; create
`src/server/admin/leadership/{validation,service}.ts`; modify `src/lib/datetime.ts`.

**Interfaces (Produces):**
- Table `auditLog` (`audit_log`) in `@/db/schema`: `id` uuid pk, `municipalityId` uuid not null → municipality,
  `actor` text not null, `action` text not null, `targetType` text not null, `targetId` uuid not null,
  `before` jsonb, `after` jsonb, `createdAt` timestamptz not null default now. Index on
  (`municipality_id`, `target_type`, `target_id`).
- `contracts.ts`: `LEADERSHIP_LIMITS = { fullName: 80, positionTitle: 80 } as const`;
  `type AdminMember = { id: string; fullName: string; positionTitle: string; effectiveFrom: string | null; effectiveTo: string | null }`
  (ids are membership ids, dates ISO `YYYY-MM-DD`);
  `type AdminLeadership = { committeeName: string; academicYearLabel: string; active: AdminMember[]; former: AdminMember[] }`;
  `type MemberInput = { fullName: string; positionTitle: string }`;
  `type MemberErrorCode = 'required' | 'too_long' | 'invalid_date' | 'future_date' | 'before_start'`;
  `type MemberErrors = Partial<Record<'fullName' | 'positionTitle' | 'endDate', MemberErrorCode>>`;
  `type MemberResult = { ok: true; id: string; changed: boolean } | { ok: false; reason: 'invalid'; errors: MemberErrors } | { ok: false; reason: 'not_found' }`.
- `datetime.ts`: `todayInIsrael(now: Date): string` (ISO date in Asia/Jerusalem).
- `validation.ts`: `parseMemberInput(input: MemberInput): { ok: true; fields: MemberInput } | { ok: false; errors: MemberErrors }`
  (invisible and control characters removed as vendor input does, trimmed, then required and length limits);
  `parseEndDate(value: string, today: string, effectiveFrom: string | null): { ok: true; date: string } | { ok: false; code: 'required' | 'invalid_date' | 'future_date' | 'before_start' }`.
  Today is allowed; the start date itself is allowed.
- `service.ts` (all take `db: Db, municipalityId: string` first):
  `getAdminLeadership(db, municipalityId): Promise<AdminLeadership | null>` (active by `sort_order` then id, as the
  home shows them; former by `effective_to` newest first; null when there is no current citywide committee);
  `addMember(db, municipalityId, input: MemberInput): Promise<MemberResult>` (new person and membership, last in
  order, status active, dates null);
  `updateMember(db, municipalityId, membershipId: string, input: MemberInput): Promise<MemberResult>` (active
  members only; `changed: false` when equal after cleaning);
  `moveMember(db, municipalityId, membershipId, direction: 'up' | 'down'): Promise<MemberResult>` (active only;
  `changed: false` at the end of the list; active members end up numbered 1..n);
  `endMember(db, municipalityId, membershipId, endDate: string, today: string): Promise<MemberResult>` (status
  `former`, `effective_to` set; an already former member is `changed: false`);
  `restoreMember(db, municipalityId, membershipId): Promise<MemberResult>` (back to active, `effective_to` null,
  last in order; an active member is `changed: false`).
  Writes to one committee are serialized (transaction advisory lock).
- Audit rows: `actor: 'admin'`, `targetType: 'membership'`, `targetId` the membership id, `action` one of
  `membership.add | membership.update | membership.move | membership.end | membership.restore`; `before`/`after`
  hold the changed values (`before` null for add).

- [ ] Separate agent writes failing unit, integration and browser tests; then implement until they pass unchanged.

### Task 2: Actions and screens

**Files:** create `src/server/admin/leadership/actions.ts`, `src/app/admin/leadership/page.tsx`,
`src/app/admin/leadership/[id]/page.tsx`, `src/components/admin/{MemberForm,EndMemberForm,TextField}.tsx`;
modify `src/app/admin/page.tsx`, `src/locales/he/admin.ts`.

- `/admin` gets a link "הנהגת ההורים העירונית" to `/admin/leadership`.
- `/admin/leadership` (h1 "הנהגת ההורים העירונית"): the active members in order, each with its name, position,
  buttons labelled "העלאת <name>" and "הורדת <name>" (disabled at the ends) and a link "עריכת <name>"; a section
  "הוספת חבר" with fields "שם מלא" and "תפקיד" and button "הוספה"; a section "חברים לשעבר" (only when there are
  any) with a button "החזרת <name>" each. No current committee: "אין ועד עירוני לשנה הנוכחית."; no members:
  "אין עדיין חברים.".
- `/admin/leadership/[id]` (h1 "עריכת חבר"): the two fields and "שמירה" with the hint "לתיקון שגיאה. להחלפת חבר:
  מסיימים את הכהונה ומוסיפים חבר חדש."; a section "סיום כהונה" with field "תאריך סיום" (type date, today filled
  in) and button "סיום כהונה". Unknown or former id: not found.
- Errors under their field: required "צריך למלא את השדה.", too_long "עד 80 תווים.", invalid_date "תאריך לא
  תקין.", future_date "התאריך לא יכול להיות בעתיד.", before_start "התאריך קודם לתחילת הכהונה.". Typed values stay.
- After a change: the home shows it (revalidate), and the admin lands on `/admin/leadership`.
- Both pages: `requireAdmin()`, `noindex`, `PageShell` with a back link.

- [ ] Implement; browser tests pass. The browser spec restores the seed in `afterAll` (`resetAndSeed`), since later
  specs read the seeded members.

### Rulings after review

- Ending and restoring need a second, confirming step that names the person (`<details>`, works without
  JavaScript). Restoring is for an end recorded by mistake; a real return is a new member.
- An end date is not before the membership's start; when unknown, not before the academic year's start (if the year
  has begun).
- Audit rows also record `personId` and `sortOrder` (add), the old and new `personId` when it changes, `sortOrder`
  (end, restore) and `swappedWith` (move).

### Final

- [ ] `corepack pnpm db:migrate` (local), `ci`, `test:e2e`; independent review; update `docs/admin.md`; restart 4310.

### Several presses on an arrow (owner, 2026-12-03: "move as many times as clicked")

- With JavaScript, presses on a member's arrows are counted while the row stays where it is. Up counts -1, down +1,
  so opposite presses cancel. The count is clamped to the places available.
- 700ms after the last press the member moves that many places in ONE save. Pressing another member's arrow saves the
  waiting one at once, first. A net of 0 saves nothing. The pending save is not lost if more presses arrive while an
  earlier save is still running.
- While waiting, the pressed arrow shows the number of places, and a polite live region says
  "<name>: <n> מקומות למעלה" (or "למטה"; for one: "מקום אחד").
- Arrows keep their accessible names ("העלאת <name>", "הורדת <name>"). An arrow is disabled when the member is
  already at that end and nothing is waiting in the other direction.
- Without JavaScript one press submits one step, as before.
- Server: `moveMember(db, municipalityId, membershipId, direction, steps = 1)` moves up to `steps` places (clamped to
  the list), renumbers 1..n, writes ONE audit row (`position` before and after; `swappedWith` is replaced by
  `passed`: the ids moved past, in order). `moveMemberAction(formData)` reads optional `steps`: a whole number 1..100;
  anything else moves nothing. A missing `steps` means 1.
- Component: `src/components/admin/MemberOrder.tsx`.
