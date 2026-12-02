# Decision Log

Newest first. A decision here overrides conflicting proposals in `PRD.md` and `tech-stack.md`.

## D-018 — Sections without data: one compact "בקרוב באתר" card (2026-12-02)

**Decided by the owner**, choosing the UI/UX critic's proposal over keeping five full-size empty cards (they took 51% of
the home at 375px, and two tabs led into them). Amends D-015's empty-state choice; nothing is invented and nothing is
hidden.

- After the leadership section and the vendors button, one card titled "בקרוב באתר" lists the sections that have no data
  yet (בתי ספר ונציגים, אירועים, רכישות קבוצתיות, תקנון ועד עירוני), one short row each, no chevrons.
- "דורש תשומת לב" is not shown until events or purchases exist, since it has nothing to compute from.
- The tab bar shows only בית and ספקים until the other sections have data.
- Also decided: the home keeps the wording "ספקים מומלצים"; no disclaimer is added to the open vendors list (the owner
  declined the critic's proposal).

## D-017 — No Codex; independent Claude agents write critical tests and review (2026-12-02)

**Decided by the owner**, choosing "Replace Codex with a separate Claude agent" after asking "why codex? i asked
remove it". Replaces the Codex rows of `dev-rules.md` (critical tests authored by Codex; the Codex adversarial
gate). The safety idea stays: for a critical change, a separate Claude agent writes the failing tests, which are
then frozen, and another separate Claude agent does the adversarial review. Neither is the implementer.

- The two frozen test files of the first slice (`src/db/schema.int.test.ts`,
  `src/server/suppliers/service.int.test.ts`) were already written by Codex. The owner chose to keep them, with a
  Claude review.

## D-016 — The vendors list is open: anyone may add and edit, with history in the database (2026-12-02)

**Decided by the owner**, about the vendors list he supplied: "vendors list that already exists ... must be
editable by anyone who want. but must have update history in db".

- The vendors list is public, and anyone, with no login, can add and edit entries. Every change is stored as
  history in the database: who typed what, when, before and after.
- This overrides D-010 ("data change can be made ONLY by admin") for the vendors list only. Every other area
  stays admin-only.
- It also changes F04 for this list. The owner's existing entries have no recommending school, so for now a
  vendor can exist without a school-linked recommendation. Whether recommendations, reviews, categories and
  prices (F04, F05) become part of the open list is still open.

**Open, to confirm with the owner:** who may remove or archive a vendor, and how vandalism is undone.
Proposal: only the admin archives or reverts; anyone can add and edit.

## D-015 — First slice uses PostgreSQL + Drizzle and real data (2026-12-02)

**Decided by the owner**, on the home page data: "this is real data, do not mock data. remember, all data
must be updateble by admin." The owner supplied the six members of the citywide leadership (names and
positions) to appear on the home. He also chose PostgreSQL with Drizzle ORM, the proposal in `tech-stack.md`.

- Amends D-009 ("synthetic data, no database"). The first slice is the information home plus the vendors
  list, reading real data from PostgreSQL with Drizzle ORM and reviewed migrations. Local development runs
  PostgreSQL in Docker Compose; Railway Postgres comes later.
- The PostgreSQL + Drizzle "Data" row of `tech-stack.md` is now approved. The API style and file storage rows
  are still proposals.
- Tests still use synthetic data. The seed of public information uses the real data the owner supplied
  (D-014). All of it can be edited by the admin.
- **Placement** (chosen by the owner from proposed options): the citywide leadership appears as a new home
  section titled "הנהגת ההורים העירונית", right after the page introduction and before "needs attention" and
  the schools.
- **Empty states** (chosen by the owner): sections with no real data yet (needs attention, schools, events,
  open purchase, bylaws) are shown with their designed empty states. They are not hidden and never filled
  with invented data.

## D-014 — The site publishes public information; leadership names may be committed (2026-12-02)

**Decided by the owner**: "the site is public, open for all. the names are from social networks, open for all.
update prd: the page is public for all, its inteded to provide public information. update docs".

- The site's purpose is public information, not a private workspace.
- The names and positions of committee officeholders, and the vendors list the owner supplied, are public
  information. They may be committed to the public repository as seed data (`devops.md`).
- This answers the open D-010 point "confirm that representatives' names may be public", and the PRD §9
  question about names on the home.
- **Still admin-only until the owner says otherwise** (unchanged from D-010): representatives' personal
  contact details and financial documents.
- **Reading, not the owner's words:** vendors' business addresses and phone numbers are public, because the
  owner supplied that list for the public vendors page.

## D-013 — One branch, `main`; public GitHub repository (2026-12-02)

**Decided by the owner:** "new public repo" and "we must have single branch - main".

- Remote `origin`: https://github.com/MichaelMishaev/NetanyaCommity, **public**. Everything committed,
  history included, is public; `devops.md` lists what must never be committed.
- `main` is the only branch, locally and on GitHub. `develop` and feature branches are dropped. This
  overrides the branch model of `~/Desktop/devRules` (D-011) and of the global `devops` skill.
- There is no QA environment. Once Railway deploys from `main`, every push is a production deploy, so a push
  needs the owner's word and full CI first (`devops.md`, `dev-rules.md`).

## D-012 — One design kept: `design-c-ios27.html` (2026-12-02)

**Decided by the owner:** "we chose design-c-ios27.html … sharp this design, delete others". The owner chose
what to delete: the other home mockups, the citywide dashboard set (with its PNGs) and the other design-canvas
artboards. The unused logo options and `uiux/mockups/page-layers.html` (the content wireframe) are kept.

- Uncommitted mockups were committed first (`5721d6f`), then removed (`62a6a0f`); read one with
  `git show 5721d6f:docs/uiux/mockups/<file>`. Removed canvas artboards remain in the canvas's version history.
- The sharpening pass is recorded in `uiux/design-exploration.md` §8 and in `design.md`.

## D-011 — `~/Desktop/devRules` is the source of truth for development and release rules (2026-12-02)

**Decided by the owner:** "follow /Users/michaelmishayev/Desktop/devRules, update local". The project copies
(`dev-rules.md`, `devops.md`) follow it, including where the global `devops` skill differs. The skill itself
was not changed.

## D-010 — The site is public; only the admin area has a password (2026-12-02)

**Decided by the owner:** "everybody can see it, its open page! admin entrance only to admin with password".
Answers who can read the site (D-002) and replaces the "private platform, verified representatives only"
requirement (PRD §1, §2). There are no shared or per-school codes.

**Confirmed by the owner** (2026-12-02): "data change can be made ONLY by admin". Visitors only read; the admin
adds, edits and archives everything, including recommendations, reviews, purchase participation and attendance. School-scoped write permissions,
membership-based access and per-user notifications have no one to apply to.

**Still open.** Until answered, treat these as admin-only: personal contact details, financial documents
(quotes, invoices, contracts). Also to confirm: whether supplier prices and reviews are public. The home
already shows representatives' names and positions (`design.md` §9); confirm that they may be public.

**Amended by D-014 and D-016 (2026-12-02):** D-014 answers the names point (public information). D-016 makes
the vendors list editable by anyone, with stored history; every other area stays admin-only.

## D-009 — First slice tooling: TypeScript, pnpm, ESLint, Vitest (2026-12-02)

**Decided by the owner**, for the first slice: the information home with synthetic data, no database and no
login. Playwright was already set by D-004. The database, API and file storage rows of `tech-stack.md` are
still proposals.

**Amended by D-015 (2026-12-02):** the first slice now has a PostgreSQL database (Drizzle ORM) and real public
data. Tests still use synthetic data.

- pnpm 12.25.1, the current Corepack default on this Mac, fails to start. Pin a version that runs when
  scaffolding.

## D-008 — Schools animation: the mock's highlight is a placeholder; Fable designs the real one (2026-12-02)

**Decided by the owner.** The highlight that moves down the schools list in the approved mock stands in until
that section is built. Fable designs the animation then, within `design.md`. The brief is the to-do in
`flow.md` §4. It is not started before then.

## D-007 — Font: Apple's system font first, Heebo elsewhere (2026-12-02)

**Decided by the owner**, as recommended. Replaces the font sentence in D-004.

- Stack: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Hebrew", Heebo, system-ui, "Segoe UI", Arial,
  sans-serif`, as in the approved mock.
- Heebo is loaded with `next/font` (self-hosted) and **not preloaded**, so devices that never draw it do not
  download it.
- **Who sees what**, checked on this Mac 2026-12-02: the Safari engine draws Hebrew in Apple's font and
  downloads no Heebo file. Chrome on a Mac draws Hebrew in Heebo, with digits and punctuation in Apple's font.
  A real iPhone is expected to match Safari, and Windows and Android to show Heebo; neither was tested. The
  recommendation had said "iPhone and Mac"; on a Mac that holds for Safari, not for Chrome.

## D-006 — Home design: iOS 27 style approved, `design.md` is its specification (2026-12-02)

**Decided by the owner.** Approved `uiux/mockups/design-c-ios27.html` and asked for the project's `design.md`.

- `design.md` is the specification of the interface. Earlier mocks and the discarded directions are history
  (`uiux/design-exploration.md`).
- The one difference from D-004, the font, is settled in D-007.

## D-005 — Home design: direction C, revised, with an iPhone-style glass look (2026-12-02)

**Decided by the owner.** Approved the revision of direction C that follows the UX checklist
(`uiux/mockups/design-c-ux.html` as it was then, now kept as `design-c-ux-flat.html`). In the same message the
owner asked for a glass effect like the iPhone's and for the page to feel like an iPhone.

- **Includes** the changes from the original C listed in `uiux/design-c-ux-review.md` §4.
- **Glass version:** `uiux/mockups/design-c-ux.html`. How the glass was applied is recorded in
  `uiux/design-exploration.md` §7. Superseded by D-006.
- **Follow-up (2026-12-02):** the owner asked for a design similar to iOS 27 as shown in the
  [MacStories review](https://www.macstories.net/stories/ios-and-ipados-27-review/2/). Built as
  `uiux/mockups/design-c-ios27.html` (`uiux/design-exploration.md` §8). Approved in D-006.

## D-004 — Styling and components: Tailwind CSS v4 and shadcn/ui, mobile-first (2026-12-01)

**Decided by the owner**, choosing option B over hand-written CSS Modules (option A) and a full component kit
such as MUI or Mantine (option C). This replaces "CSS Modules" in the Web row of `tech-stack.md`. The rest
of that stack is still a proposal.

- **Stack for the interface:** Next.js App Router, React, Tailwind CSS v4 and shadcn/ui with RTL enabled
  from the first commit (`rtl: true` in `components.json`). Use the current major versions when scaffolding.
  Checked on npm 2026-12-01: Next.js 16.4.6, React 19.3.1, Tailwind 4.3.5, shadcn CLI 4.23.1.
- **Mobile-first is a rule.** Write unprefixed styles for a 320px phone and add upward `min-width`
  breakpoints only (768, 1024, 1440). Use logical utilities (`ms-`, `me-`, `ps-`, `pe-`, `start`, `end`),
  never physical `left`/`right`. Touch targets are at least 44px. Playwright runs at 320 and 375 and fails on
  horizontal overflow. Animation respects `prefers-reduced-motion`.
- **Components belong to the project.** shadcn/ui copies component code into the repository; keep it in one
  folder and theme it with design tokens so the platform looks official, not like the shadcn default.

**Also decided by the owner (2026-12-01), as recommended:**
- **Primitives:** Base UI under shadcn/ui, the shadcn default for new projects since July 2026. Radix is the
  fallback if Base UI misbehaves in Hebrew. Confirm the exact init flag against the shadcn docs when
  scaffolding.
- **Design tokens:** a small set of semantic tokens (surface, text, accent, border, danger) as CSS variables
  in Tailwind v4 `@theme`, never raw colours in components. Colours come from the Layered Acrylic logo, with
  contrast of at least 4.5:1, a restrained palette and one accent. The font is a Hebrew-first variable font
  loaded with `next/font`, picked by rendering real Hebrew copy. *(Font replaced by D-007.)*
- **Animation:** CSS first. Use Motion (`motion/react`) only for what CSS cannot do, such as the schools and
  representatives feature. Load it with LazyMotion and set `reducedMotion="user"` on the root
  `MotionConfig`. Animate only `transform` and `opacity`. With reduced motion on, show the same content as a
  plain static list: no information exists only inside an animation.

**Still open:**
- ~~The token values and the font.~~ Settled: `design.md` (D-006) and D-007.
- shadcn's RTL support is new (January 2026) and Hebrew is untested here. The first slice includes a
  Playwright RTL check. Run shadcn's `migrate rtl` only once; a third-party report says it is not safe to
  repeat.

## D-003 — The information home shows live data (2026-12-01)

**Decided by the owner**, in answer to whether live data belongs on the information home. The home shows
what needs attention, upcoming events and open group purchases, in addition to the topic guide. This
changes PRD §4, which describes the home as a reading page with the operational dashboard as a secondary
destination; the dashboard stays a linked destination.

**Answered by D-010 (the site is public).** The original note:

**Consequence to settle:** with no user login (D-002), live data on the home is visible to whoever can
open the site. The access question in D-002 (who can read the site) now also covers this data. Compute
every figure from authorized real data and mark missing data as missing (PRD §4).

## D-002 — No user login; admin uses a password only (2026-12-01)

**Decided by the owner.** There are no user accounts or user login. Only the admin area is protected,
by a password. This replaces the Google sign-in proposal in `tech-stack.md`.

**Who can read and who can write are answered in D-010.** What stays open is listed there.

**Open: these PRD requirements depend on knowing who is acting.** Do not implement the affected areas
until each is answered.

| PRD requirement | Question |
|---|---|
| Private platform, verified representatives only (§1, §2) | Who can read the site: anyone, or only people with a link or shared code? |
| Restricted contacts and financial documents (§2, F08) | Are they visible to the admin only? |
| Representative and chairperson actions: recommend, review, purchase, attendance, school editing (§2, F04–F07) | Does the admin enter everything, or can visitors write? |
| School-scoped permissions (§2, F06) | How is a school stopped from changing another school's data? |
| Review authorship, audit actor (F04, §5) | Is a typed, unverified name acceptable? |
| Expired memberships lose access (F02, F09) | No longer enforceable without identity. |
| Per-user notifications (§5) | Who receives them? |

Required whatever the answers: the password is stored only as a hash in server configuration, never in
Git; the login route is rate-limited; sessions use `httpOnly`, `Secure`, `SameSite=Lax` cookies.

## D-001 — Hosting on Railway (2026-12-01)

**Decided by the owner.** QA and production run on Railway under the model in `devops.md`. The region,
services, database, file storage and backup setup are not decided.
