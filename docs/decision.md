# Decision Log

Newest first. A decision here overrides conflicting proposals in `PRD.md` and `tech-stack.md`.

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

**Consequence to settle:** with no user login (D-002), live data on the home is visible to whoever can
open the site. The access question in D-002 (who can read the site) now also covers this data. Compute
every figure from authorized real data and mark missing data as missing (PRD §4).

## D-002 — No user login; admin uses a password only (2026-12-01)

**Decided by the owner.** There are no user accounts or user login. Only the admin area is protected,
by a password. This replaces the Google sign-in proposal in `tech-stack.md`.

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
