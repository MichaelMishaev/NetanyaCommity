# Information home: flow and status

Working note, 2026-12-01. It records the owner's page flow and tracks what is done. It is not a decision
record: a decision goes in `decision.md`, and `PRD.md` stays the product source of truth until it is
updated (see "Pending" below).

## 1. The owner's note (verbatim)

Pasted by the owner on 2026-12-01. Two phrases are typed in reversed letter order in the original; they are
kept exactly as written and read in section 2.

```text
then:
schools and choset representives ירפס תיב דעו שאר בשוי its must be some animated
way, schools and its epresentive or something (for this feature use fable to
create something well designed and 'catch the eye'

events next

need place for ינוריע דעו ןונקת use data:
https://beeri.online/he/municipal-bylaws

button vendors

thatsit for now, all what implemented, update prd
```

## 2. The note read as a page flow

Order is the owner's. Text in *italics* is my reading, not the owner's wording.

| Step | Section | What the note says | Reading and open points |
|---|---|---|---|
| 1 | Schools and chosen representatives | Show the school committee chairperson (the reversed text reads *יושב ראש ועד בית ספר*). It "must be some animated way" showing schools and their representatives. Use Fable to make something well designed that "catches the eye". | Maps to F01 and F02. *Open: what the animation shows (school to chairperson to members?), and how it behaves for reduced-motion users and on a 320px phone.* |
| 2 | Events | "events next" | Maps to F07. *The mock `page-layers.html` has this as layer 3, with a direct link to each event type's own calendar.* |
| 3 | Municipal committee bylaws | "need place for" the bylaws (the reversed text reads *תקנון ועד עירוני*). Use the data from https://beeri.online/he/municipal-bylaws. | Maps to F08 (documents). *Not fetched yet. Open: copy the data once, or keep it linked to the beeri site? And who publishes it, since PRD §4 wants a clear publisher beside each reference?* |
| 4 | Vendors | "button vendors" | Maps to F04, F05. *A single button to the suppliers area, not a section.* |

Then: "that's it for now". The owner wants all that is implemented to be added to the PRD.

## 3. What is done

The first slice is implemented as code (2026-12-02, plan `superpowers/plans/2026-12-02-first-slice-home-and-vendors.md`),
not yet committed. Earlier rows were committed on branch `docs/home-design` unless the row says otherwise.

| Item | Status | Where |
|---|---|---|
| Product requirements and rules | Done, committed (`e619959`) | `PRD.md`, `decision.md`, `dev-rules.md`, `devops.md`, `tech-stack.md` |
| Platform logo (Layered Acrylic) | Chosen, recorded | `uiux/README.md`, `uiux/logos/3d-layered-acrylic.png` |
| Style mocks of the information home (Wallet-style variants) | Removed 2026-12-02 (D-012); in git at `5721d6f` | none in the folder; the design canvas keeps only the iOS 27 artboard |
| Layered wireframe of the information home (8 layers, data format and visibility rule per layer) | Done. Checked at 320 and 375px (no horizontal overflow). The desktop view is not a real adaptation. | `uiux/mockups/page-layers.html` |
| Design C mock revised against the UX checklist (covers steps 1 to 4 as a mock) | Approved 2026-12-02 (D-005); file removed (D-012) | `uiux/design-c-ux-review.md`; mock in git at `5721d6f` |
| iPhone-style glass on that mock | Done 2026-12-02, superseded by the iOS 27 version; file removed (D-012) | `uiux/design-exploration.md` §7 |
| iOS 27 style version, after the MacStories review | Approved 2026-12-02 (D-006), the only design kept (D-012), sharpened the same day; not tried on a real iPhone | `uiux/mockups/design-c-ios27.html`, `uiux/design-exploration.md` §8 |
| Interface specification | Written 2026-12-02 | `design.md` |
| Leadership section (citywide committee) | Built (first slice), real data from the database | `src/components/home/`, seed `src/db/seed/data.ts` (D-015) |
| Step 1: schools and representatives, animated | Not started; shown as a row of the "בקרוב באתר" card (D-018) | `uiux/mockups/design-c-ios27.html` |
| Step 2: events section | Not built; a row of the "בקרוב באתר" card (D-018) | `uiux/mockups/page-layers.html` |
| Step 3: municipal committee bylaws | Built 2026-12-03 (D-020): copied from beeri.online, shown on the home (`#bylaws`) and in full on `/bylaws`; with it, the summary section "מהכיתה ועד העיר", hidden from the home since D-034 | `src/content/bylaws.ts`, `src/components/home/BylawsView.tsx`, `src/app/bylaws/` |
| Step 4: vendors button | Built: the vendors shelf on the home (D-051) plus an open vendors list with history (D-016), grouped by type with a note per vendor (D-042) | `src/app/suppliers/`, `src/server/suppliers/` |

## 4. To do, with when

Written down on the owner's instruction. None of these has been done.

| When | To do |
|---|---|
| When building step 1 (schools and representatives) | Call Fable to design the animated schools and representatives feature: well designed, eye-catching (D-008). Give it the brief below. |
| ~~When creating step 3 (municipal committee bylaws)~~ | ~~Fetch the data from https://beeri.online/he/municipal-bylaws.~~ Done 2026-12-03 (D-020). |

**Brief for Fable (step 1).** It replaces the placeholder highlight in `uiux/mockups/design-c-ios27.html`.

- Show schools and their chosen representatives. Names and positions only; initials, no photos.
- Follow `design.md`: colours, type, glass only on floating controls, loading, empty, error and past-year states.
- Hebrew RTL, designed for 320px first. No sideways scrolling; nothing that needs a swipe, drag or hover.
- Animate only `transform` and `opacity` (D-004). It can be paused, and stops on hover, focus and a hidden tab.
- With reduced motion, show every school and representative as a plain static list. Nothing exists only inside
  the animation.
- Each school links to its profile. Targets 44px or more; works by keyboard; text contrast 4.5:1 or better.
- To settle with the owner first: what the animation shows (school and chairperson, or committee members too).

## 5. Decided

- **Live data on the information home: yes** (owner, 2026-12-01; logged as D-003 in `decision.md`). Upcoming
  events and open purchases appear on the information home, as in layers 3 and 4 of `page-layers.html`. Its
  layer 2, "needs attention", is dropped (owner, 2026-12-03; D-027).

## 6. Pending

- `PRD.md` §4, F08 and §9 now describe this flow and D-003 (updated 2026-12-01), and `uiux/README.md` has the
  matching acceptance line. Nothing is implemented as code, so there is nothing else to add yet.
- Placement of "open purchases" relative to the four flow sections is not decided.
  `page-layers.html` puts them before the topics.
- ~~Representative names on the home (step 1) are visible to whoever can open the site while D-002 stands.
  Contact details stay restricted (PRD §2). Confirm that names alone may be shown.~~ Answered by D-014: names
  and positions are public information. Contact details stay restricted.
- ~~Bylaws (step 3): copy the data from beeri.online or keep it as a link, and who is named as publisher.~~
  Copied (D-020). The publisher wording shown is a proposal, still to confirm.
- Reconcile `page-layers.html` with the flow above. The mock's order (intro, needs attention, events,
  purchases, topics, references, previous years, admin) differs from this flow (schools, events, bylaws,
  vendors). Layers 3 and 4 stay, per the decision above; layer 2 is dropped (D-027).
- Live data on the home is visible to whoever can open the site while D-002 (no user login) stands. The
  open questions in D-002 about who can read the site still need answers.

**Update 2026-12-02 (D-009, D-010).** The site is public and only the admin changes data, so the access
questions above are answered. Still to confirm: that representatives' names, supplier prices and reviews
may be public.

**Update 2026-12-02 (D-014–D-016).** The first slice is now in progress: the home with real leadership data
(section "הנהגת ההורים העירונית", right after the intro) and an open vendors list that anyone may edit, with
history in the database. Sections without data yet show their designed empty states. The bylaws section shows
an empty state until the beeri.online data is fetched (step 3).

**Update 2026-12-03 (D-028).** Events now come right after the leadership, before the schools, and the admin
enters them. Moved in the mock; not built in the app.

**Update 2026-12-03 (D-029, D-030).** Built, not committed: the admin sign-in (`/admin`, no editing screens yet) and
the retro design of `/bylaws`. Next: leadership and schools editing, events, protocols, then upload with Cloudflare
and GPT.

**Update 2026-12-03.** The admin can edit the citywide leadership (`/admin/leadership`). Built, not committed.

**Update 2026-12-03 (step 1).** Schools and chairpersons are built: admin editing at `/admin/schools` and the animated
home section (designed by Fable, D-008). Rows are not links yet. Not committed.

## 7. Format

This file is Markdown because people and agents both read it and Git shows its changes line by line. Move
the status table to JSON or XML only if a tool has to read it.
