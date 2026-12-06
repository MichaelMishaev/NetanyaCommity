# Decision Log

Newest first. A decision here overrides conflicting proposals in `PRD.md` and `tech-stack.md`.

## D-052 — Protocols stand on their own: a file with a short title and a date (2026-12-06)

**Decided by the owner**, seeing `/admin/events` and `/admin/protocols` list the same events: "its a bug! protocols used
for file storage with short text what is it and date". Replaces "a protocol belongs to exactly one event" (D-039, D-044).

- A protocol has a title (1 to 120 characters), a day, and text, a file or both; visibility, archive and history as
  before. It is chosen and edited on `/admin/protocols` ("פרוטוקול חדש" opens `/admin/protocols/new`; each opens
  `/admin/protocols/[id]`, by the protocol's own id).
- The event's admin page has no protocol section; "חסר פרוטוקול" and the cancelled-meeting rule are gone.
- **Migration `0009`:** `protocol` and `protocol_revision` get `title` and `held_on`; `protocol.event_id` is nullable
  and stays (nothing is dropped). Existing protocols take their event's title and its day in Asia/Jerusalem.
- The public list and pages show the protocol's own title and day. Their addresses (`/protocols/[id]`) are unchanged.
- **Tests changed with the requirement:** the admin service tests (`service`, `rulings`, `visibility`) were rewritten
  as one `service.int.test.ts` for protocols without events; the e2e spec adds protocols from `/admin/protocols/new`.

## D-051 — The home shows the vendors as a shelf of types (2026-12-05)

**Decided by the owner**, who asked for a better design for the blue vendors card and chose option א
("המדף") from `uiux/mockups/vendors-card-options.html` ("Build א").

- A section "ספקים" with the number of vendors; a white card with the biggest types as coloured tiles, each opening
  its type; "עוד N סוגים" for the rest; then "לכל הספקים" (blue) and "הוספת ספק" (gray).
- All numbers are counted from the live list on each request.
- Replaces the blue "Suppliers button" (D-019). The home no longer has one solid surface: this amends design.md
  principle 5.
- The card is much taller (about 410px at 375px with today's list, from 94px) and the home now reads the vendors list.

## D-050 — Focused local checks only, no CI (2026-12-05)

**Decided by the owner**: "do not run ci for this project, never on git, run local onlu", then agreed to change the
written rules to match.

- Before a commit and a push: the related tests, lint on touched files and typecheck, run locally.
- The full `pnpm run ci` is not run, and no CI is added on GitHub.
- Overrides the "full CI first" line of D-013. The pre-push gate for critical changes stays (`devops.md`).
- Consequence: nothing runs the whole test suite or a production build before a push. Railway builds each push,
  so after one, check that the deploy succeeded.

## D-049 — The leadership section is a certificate of honour (2026-12-04)

**Decided by the owner**, who asked for the section to be redesigned ("it's a very important table"), then for it to
be "more formal because those are cities representatives. They must be showed honorably", and chose option ג
("תעודת כבוד") from `uiux/mockups/leadership-redesign-round2.html`.

- A cream card in a double gold frame: a simple drawing of the logo, the first member in the admin's order in a
  medallion with a gold ring, the logo's waves, then the others centred, each under a shield with the icon of their
  role. From four members after the first they stand two to a row; an odd count ends with three on a row (the
  owner, on seeing the last one alone: "this badge should be same row as" the two above it).
- **A second font:** Frank Ruhl Libre (Google Fonts through `next/font`, not preloaded), for the names in this section
  only. The option said it adds a font; choosing it amends D-007 for these names alone.
- The icon comes from words in the position, which is free text; an unknown position gets a neutral icon.
- Replaces the layout of D-033 and D-036: the section is no longer short (about 690px with six members at 375px,
  from about 360px) and is no longer built from the shared `List`. Every name still shows whole and never fades while
  scrolling.
- *Claude's call, open to change:* the light round the medallion turns twice, not the mock's three times, so it is
  done within five seconds and needs no pause control.

---

## D-048 — The installed app can share itself (2026-12-04)

**Asked for by the owner** ("add options to share the web app when it installed as PWA"). **The placement, options
and wording are Claude's, waiting for the owner's look.**

- The installed app has no address bar, so no browser share button. Inside it only, the home's top bar holds a
  "שיתוף" capsule where the install capsule sits in a browser.
- It opens the same glass bottom sheet as the install steps, with: "שליחה בוואטסאפ", "העתקת הקישור", and
  "אפשרויות נוספות" (the device's share menu, only where the browser has one).
- What is shared is only the link, the home's address, with no text around it (owner: "remove the word of parent,
  just share the link"). The sheet's lead says "שולחים את הקישור לאפליקציה." If copying fails, the
  sheet shows the address to copy by hand.
- **Not verified:** on a real installed iPhone or Android app.

## D-047 — Review findings on D-046: no false "saved" (2026-12-04)

**The owner:** fix the four review findings. The behaviour below is Claude's design for them.

- **A withheld file** (saved in a category archived before D-046): its admin edit page has no visibility control and no
  new-version upload, and keeps the explanation. Title and description can still be edited. On the server, asking to
  make it visible (`updateItem` with `visible: true`, or `setItemVisible(..., true)`) is refused as
  `invalid` with `errors.visible = 'invalid_choice'` and changes and audits nothing. Hiding it is allowed. The admin
  list shows it as "לא גלוי".
- **A duplicate upload** (same title and content as an active file) still adds nothing. If the visibility chosen is the
  same as the existing file's, it answers as saved, as before (a double submit). If it differs, the upload answers 303
  to `/admin/library/<existing id>?error=duplicate`, with no saved message, and the page says the file already exists,
  was not added, and that its visibility is unchanged. Among several matches the oldest is taken.
- **Duplicate with another description** (added after the review of the above): the duplicate answer
  (`?error=duplicate`, no saved message, nothing changed) also applies when the description, as it would be stored,
  differs from the existing file's, even with the same visibility. The message says the file was not added and its
  details were not changed.
- **No new version of a withheld file:** `addVersion` refuses it as `invalid` with `errors.visible =
  'invalid_choice'`, changing and auditing nothing. `/admin/library/upload/<id>` then answers 303 to
  `/admin/library/<id>?error=withheld` with no saved message, and the page says no version was saved.
- **Waived by the owner** (2026-12-04), from the same review: (a) with several identical files only the oldest is
  compared, so an upload chosen as hidden can answer saved while a newer copy is public; (b) a refused visibility
  request (stale or hand-made) shows no field message, and `setItemVisibleAction` answers not found.
- **Rollback** of D-046: see the note under it.

## D-046 — The library has no categories (2026-12-04)

**Decided by the owner,** on the "קטגוריה" field of the new-file form: "No need for categories, so remove it."
Replaces the category in D-032's build (`admin.md` §4.8) and the configurable categories of PRD F08 for the library.
Vendor types (D-042) are a different feature and stay.

- No category on a file's forms, no category screen or actions, and no grouping: the public library and the home's
  card count one list of files, by title.
- A second upload of the same title and content as an active file adds nothing (before, the category counted too).
- Nothing is dropped. The `file_category` table, its rows and `library_item.category_id` stay; migration
  `0008_vengeful_mandrill` only makes the column nullable. New files have none, and editing leaves an old value alone.
- Claude's call, open to change: a file whose category had been archived was not public, and stays not public. The
  admin's page of such a file says so; uploading it again as a new file publishes it. There is no way left to restore
  the old category.

**Rollback note.** The code from before D-046 does not show a file that has no category (public list, download and
admin). Before reverting it, back up the database and, with the owner's approval, run this once. Keep the `drizzle/`
files of `0008` in the revert: the database keeps the migration.

- **Run it twice:** before the revert, and again once the reverted build is live. The D-046 code keeps saving files
  without a category until then. Running it again is safe.
- First check that no *archived* category already has the key `כללי שחזור`; the files would be moved into it and hidden.
- After the revert, visitors see `כללי שחזור` as a category heading.
- The next `pnpm db:generate` after the revert will propose `SET NOT NULL` again; review it before applying.

```sql
BEGIN;
INSERT INTO file_category (municipality_id, name, name_key)
SELECT DISTINCT municipality_id, 'כללי שחזור', 'כללי שחזור' FROM library_item WHERE category_id IS NULL
ON CONFLICT (municipality_id, name_key) DO NOTHING;
UPDATE library_item i SET category_id = c.id FROM file_category c
WHERE i.category_id IS NULL AND c.municipality_id = i.municipality_id AND c.name_key = 'כללי שחזור';
COMMIT;
```

## D-045 — The home shows a calendar of all the events (2026-12-04)

**Decided by the owner:** "on the main page must see a calendar with all those events", then option ב of
`uiux/mockups/home-calendar-options.html`. Replaces the home's list of the next three upcoming events (design.md §7).

- One month grid, Sunday first, September to August (widened if an event falls outside), days with events marked;
  under it the events of the selected day, past and cancelled ones included. "לכל האירועים" stays.
- It opens on today if today has an event, else on the next event's day (a cancelled one included, so it is seen). Changing month selects that month's first
  day with an event.
- Unchanged: with no events at all the section is not shown (D-018).
- Without JavaScript the opening month and day are shown; the full list is at `/events`.

## D-044 — "פרוטוקול חדש" on the admin protocols page (2026-12-04)

**Decided by the owner:** "Must be able to create a new protocol. I don't see the option." Claude chose the build.

- A "פרוטוקול חדש" button at the top of `/admin/protocols` opens a list of the listed events that have no protocol and
  are not cancelled. Choosing one opens its existing form, `/admin/protocols/[eventId]`.
- Under it, a link to "אירוע חדש". A protocol still belongs to exactly one event (D-039): for a meeting that is not on
  the list, the admin adds the event and comes back. Saving the event leads to the events list, as before.
- An event whose protocol is archived is not offered; it is restored on its own page.
- No server, data model or migration change.
- **Test changed with the requirement,** by a separate test author under this ruling: "groups the admin list by year" in
  `protocols/rulings.int.test.ts` now checks the grouped list without the chooser, which names events again.

## D-043 — An event's place is required (2026-12-04)

**Decided by the owner**, on the new-event form: "Must add a location." Replaces "optional" for "מקום" in D-040.

- Adding or editing an event without a place is refused on the server with `place: 'required'` and the form's existing
  "צריך למלא את השדה." A value of only spaces or invisible characters counts as empty. The 120-character limit stays.
- No migration: `event.place` stays nullable, so events already saved without a place are still shown without one.
  Editing such an event requires a place before it can be saved. Cancelling and restoring it do not.
- **Tests changed with the requirement,** by a separate test author under this ruling.

## D-042 — Vendors have types; anyone may add a type after being asked again (2026-12-04)

**Decided by the owner:** the vendors page shows types first (design א of
`uiux/mockups/suppliers-categories-options.html`). "Everybody can create type, re ask, if sure that type does not
exists." From the committee's spreadsheet, "use only what good".

- This answers D-016's open point about types: a vendor's types and a short note are part of the open list.
  Recommendations, reviews and prices stay open; no recommender names are shown.
- A new type is saved only after the visitor confirms it; a name equal to an existing one joins it. The server
  enforces both.
- Import (local database only): 20 of 24 vendors; four that share a phone number with another entry are held back.
  The numbers stay out of the public repository. Production needs the owner's approval.
- **Not built:** admin tools to rename, merge or hide a *type*. Until then a junk type is removed in the database.
- Spec: `superpowers/specs/2026-12-03-vendor-types-design.md`.

## D-041 — The bylaws card on the home is two rows: read and download (2026-12-03)

The owner: simplify the card; whoever wants the bylaws just clicks and goes to them, and can download them.

- **The card** has two rows only: "קריאת התקנון המלא" (opens `/bylaws`) and "הורדת התקנון" (opens the original PDF on
  beeri.online in a new tab). The four numbers, the chapter list, the publisher line and the header's "התקנון המלא"
  link are removed from the home. This replaces the bylaws card of D-020; `/bylaws` itself does not change.
- **Not a forced download:** the PDF is on another site, so the browser opens it and the reader saves it from there.
  A one-tap save would need a copy of the PDF served by this site. Not done; the owner has not asked for it.
- **Left in the code, unused by any screen:** `BYLAWS_FACTS`, `factChapterTitles` and `clauseCount` in
  `content/bylaws-digest.ts`, with their tests.

## D-040 — A short event form: title, one date-and-time field, place, description (2026-12-03)

The owner: remove the end time; one control for date and time instead of two; instead of the hosting school, a
free-text place; remove the contact person, the citywide representative and the type.

- **Fields:** title (required), "מועד" (required, one `datetime-local` control named `startsAt`, Israel time), "מקום"
  (free text, optional), description (optional). The phone's own picker is used: it works without JavaScript. Mobbin
  references show the start as one date-and-time row (Insight Timer, LinkedIn, Snapchat).
- **Removed from the product:** event types (their admin screen, the per-type calendars `/events/[typeId]` and their
  links), end time, hosting school, contact, citywide representative, and with them the overlap and "no
  representative" labels. This drops F07's per-type calendars and representative tracking on the owner's word.
- **`/events`** is the one list of the year's events.
- **Protocols** no longer show a type name; an event's protocol does not depend on any type.
- **Database:** `event.type_id` becomes nullable (a new migration). Nothing else is dropped: the `event_type` table and
  the `type_id`, `ends_at`, `school_id`, `contact` and `representative` columns stay, unused. Saving an event clears
  `ends_at`.
- **Past:** an event is past once its day in Israel is over.
- **Tests changed with the requirement,** by a separate test author under this ruling.

## D-039 — Every event can have a protocol; showing it is one checkbox (2026-12-03)

The owner, on seeing the "דורש פרוטוקול" setting: remove it; events are events that will happen, and each must have a
protocol section where a protocol is uploaded and saved, with a checkbox to show or hide it from the public; the public
protocols section shows only those marked to show.

- **No type setting.** The "דורש פרוטוקול" checkbox, its action and its service functions are removed. Every event of
  the municipality may have a protocol; there is no longer a difference between a "meeting" and another event. The
  `event_type.requires_protocol` column stays in the database, unused (nothing is dropped).
- **Missing:** every past event that is not cancelled and has no active protocol is flagged "חסר פרוטוקול" to the admin.
- **Where:** each event's admin page has a "פרוטוקול" section with its state and a link to
  `/admin/protocols/[eventId]`. `/admin/protocols` lists all events.
- **Visibility:** one checkbox "להציג לציבור" (field `visible`, value `true`) replaces the two radio buttons. It is
  unchecked by default. A submitted form without it saves the protocol as hidden.
- **Public pages** are unchanged: only visible, active protocols.
- **Tests changed with the requirement:** tests that relied on the type setting or on the radio buttons were updated
  by a separate test author under this ruling.

## D-038 — Every admin save shows a toast (2026-12-03)

**Decided by the owner** ("when save, show toaster"). Claude chose the scope and the build:

- "השינוי נשמר" floats above the tab bar for 3.5 seconds after any successful admin save or upload. The vendor
  pages keep their own notice.
- Saves end in a redirect, so success travels in a 60-second cookie (`admin_saved`) that the toast expires.
- Without JavaScript there is no toast.

**Ruling on a frozen test** (dev-rules, Tests): the review found that Back into the admin area showed the toast
again. The test author, not the implementer, added the regression tests to `SavedToast.test.tsx`, gave each test
its own flash values without loosening an assertion, and the file was re-frozen.

## D-037 — The bylaws page's chapters become a typed office file (2026-12-03)

**Decided by the owner** ("must be more retro style, check mobbin"), who chose "Typed office file" over "Old official
gazette" and "80s computer" from a text sketch. Amends D-029's retro page.

- Each chapter's sheet is typed: the clauses and the chapter's heading in the typewriter face, the heading and a
  clause's opening words underlined, ink that bleeds a little, some clause markers struck off the line.
- Every sheet is punched for a binder and creased; chapter sheets have a red margin line, a typed page number and a
  small round "העתק" stamp with the chapter's number. Every third chapter has a cup's ring.
- The cover and the contents keep their look, with the holes and, on the contents, a page number.

*Claude's calls, not the owner's words:* the holes and the margin line are both on the right, the binding edge of a
Hebrew file (the sketch had the holes on the left); the stamp says "העתק", never "נבדק" or "מאושר", because nobody
checked or approved this copy; the typed text is 15px and drawn in a little so a phone's line holds enough words; the
stamp is pressed on while it scrolls into view, where the browser supports it. Built in the app and in
`uiux/mockups/bylaws-retro.html`, waiting for the owner's look. Mobbin had little of this kind: Poolsuite FM's
"Newsroom" (typewriter face on cream, hard rules) was the nearest.

## D-036 — The leadership is built from the shared list, with a monogram on every member (2026-12-03)

**Decided by the owner** ("#leadership … ul must use shared elements, but they must be more modern style"), choosing
"compact two to a row, with monograms" over one row per member.

- The section uses the shared `List`, `ListRow` and `Avatar` instead of its own markup. The shared list gains a
  two-column layout (`List columns={2}`, hairlines drawn by the grid's gaps), a compact tile (`ListRow size="compact"`),
  a featured row (`featured`: the action colour's soft band, a bold title, the detail in its ink) and a full-row span.
  Lists that do not ask for these look as before.
- The first member stays the featured row with the 44px crest monogram. Every other member is a compact tile, two to a
  row, with a 32px soft monogram in the logo's colours in turn; this replaces D-033's colour dot. Everything else in
  D-033 holds: the section stays short, a long name wraps and is never cut, a lone last tile takes the whole row, and
  the members never fade while scrolling.

---

## D-035 — The way to the admin sign-in moves into the top bar's "⋯" menu (2026-12-03)

**Decided by the owner** ("the #main > a must be oin header as dots").

- The `כניסת מנהל` link at the foot of the home is gone. The home's top bar has a "⋯" button at its end, beside the
  install control, and its menu holds that one row (`כניסת מנהל`, `באמצעות סיסמה`). The menu's other rows in the mock
  wait for their destinations.
- Claude's calls, open to change: home only, as the old link was; "⋯" is its own round button, not one capsule with
  the install control as the mock draws it.
- The menu needs JavaScript, which the old link did not.

---

## D-034 — "מהכיתה ועד העיר" is hidden from the home (2026-12-03)

**Decided by the owner** ("#structure hide it").

- The summary section "מהכיתה ועד העיר" (`#structure`) no longer shows on the information home.
- Hidden, not deleted: `StructureView` and its test stay in the code, so the section can return by putting it back in
  `src/app/page.tsx`. The bylaws themselves, on the home and on `/bylaws`, are unchanged.

## D-033 — The leadership section: a compact chair row and colour-dot tiles (2026-12-03)

**Decided by the owner**, choosing option ה from `docs/uiux/mockups/leadership-options.html`, after asking for a
shorter section in which every full name stays visible ("the #leadership takes to musvertikal space … whole names
must be seen").

- The first member in the admin's order keeps a full-width row, smaller than before: a 44px crest monogram, the name
  in bold, the position in the action colour's ink.
- Every other member is a tile, two to a row: a small dot in one of the logo's colours in turn, the name, then the
  position. No monogram in the tiles. When the count leaves the last tile alone, it takes the whole row.
- A long name or position wraps onto a second line; it is never cut or truncated.
- The members never fade: the rows here do not rise while scrolling, as other lists do, because near the screen's
  bottom edge that left a member half-faded ("must see all"). The card's one-time entrance stays.
- With the six current members the section is about 31% shorter at 375px (311px instead of 452px in the mock).

## D-032 — A file library (2026-12-03)

**Decided by the owner** ("need add option to upload files, it will be used as a library. pdf, presentations, word,
excel etc...").

- The site gets a library of uploaded files: PDF, presentations, Word, Excel and similar (F08).
- Files are stored in Cloudflare (D-029).

*Claude's proposals, not the owner's words:* `admin.md` §4.8.

## D-031 — The admin password may be as short as 6 characters (2026-12-03)

**Decided by the owner** ("set this password, update rules"), after being told the chosen password is easy to guess.

- The minimum drops from 12 to 6 characters. Replaces the 12 in D-030's build.
- The owner chooses the password, and no longer has to use a long generated one in production. The password itself
  is never written in this repository (D-002, D-013).
- **The risk, as told to the owner:** the sign-in is on a public site, and a short common password can be guessed
  within the 5 attempts per 10 minutes allowed to each address, more so from several addresses.

## D-030 — Claude settles the open points of the admin design (2026-12-03)

**Delegated by the owner** ("you have the permission to decide"). **Everything below is Claude's decision and can be
overturned.** It settles `admin.md` §5; it does not cover commits, pushes, deploys or spending.

- The retro bylaws mock is the design to build; it keeps its own colours and fonts, apart from `design.md`.
- Protocols: typed text with an optional file; hidden by default; a hidden protocol's meeting still shows in the
  events list; citywide committee only; election protocols are not included.
- Bylaws upload: Cloudflare R2; GPT returns structured data; the admin previews and publishes; the original may be
  downloaded; GPT is used for the bylaws only.
- Admin sign-in: one password kept as a scrypt hash, a signed session cookie that lasts 12 hours, 5 attempts per
  10 minutes per address. Changing the password ends every session. Signing out clears the cookie on that device.
- Build order: admin sign-in and the retro page first; then leadership and schools, events, protocols, upload.

## D-029 — What the admin updates; document upload, Cloudflare storage, GPT; a retro bylaws page (2026-12-03)

**Decided by the owner** ("admin can update: #leadership, [events], [schools card] ... make it retro style designed
page when user click it. (when admin sends new file, must update the html, use ai API of gpt: i will provide one),
altho if document were uploaded, must save it, we will use claudflair service").

- The admin updates the leadership, the events and the schools card.
- Clicking the bylaws opens a page designed in a retro style.
- When the admin uploads a new file, the page's content is updated from it, using OpenAI's GPT API. The owner
  supplies the key. This replaces "copy them again from the source" (D-020) once built.
- Every uploaded document is saved, in a Cloudflare service.

*Claude's reading and proposals, not the owner's words:* "the documents data" means the bylaws; the Cloudflare
service is R2; the safeguards and the rest of the design are in `admin.md`. The retro page is a mock
(`uiux/mockups/bylaws-retro.html`), waiting for the owner's look.

## D-028 — The admin adds events; events follow the leadership on the home (2026-12-03)

**Decided by the owner** ("admin altho insert [the mock's events list] events, this should be after #leadership").

- The admin enters the events shown in the home's events section.
- The events section comes right after the leadership section, ahead of "מהכיתה ועד העיר" and the schools.
  Replaces the order in PRD §4 (schools, then events).
- Done in the mock. The app has no events section yet (only a row in the "בקרוב באתר" card, D-018).

## D-027 — No "needs attention" section; pages show what the admin entered (2026-12-03)

**Decided by the owner** ("the section #attn not relevent, cos we have no schedular that running, pages purpose to
show data that admin insert").

- The home has no "דורש תשומת לב" section, now or later. It is removed from the mock. The app never showed it
  (D-018).
- Pages show data the admin entered (and the open vendors list, D-016). No scheduled job runs.
- Amends D-003: the home's live data is upcoming events and open group purchases.
- Not settled by this: PRD F07 still asks the calendars to mark events with no confirmed citywide representative
  and to flag time overlaps.

## D-026 — No notifications bell; a download icon in its place (2026-12-03)

**Decided by the owner** ("no nee for bell notification, get download icon").

- The top bar has no notifications bell and no unread badge. In the mock, a download icon takes the bell's place,
  beside "⋯". The app never had a bell; its home already shows the install control with the same icon (D-021).
- This settles the top bar only. Whether the site sends or lists notifications anywhere else stays open.

## D-026 — The logo mark is lightly animated (2026-12-03)

**Asked for by the owner** ("make the logo animated too, light animated"). **The motion itself is Claude's, built in
the app and the mock and waiting for the owner's look.** Amends D-024, where the arcs were the one continuous motion.

- **Motion:** the mark's five figures and its waves are separate layers (`public/logo-mark-layers.webp`, one file).
  On load they unfold in turn; then every 6s each figure leans out a couple of pixels, in step with its arc in the
  masthead, and the waves sway. `transform` only, CSS only.
- **Stops** under a pointer or focus, in a hidden tab, and entirely with reduced motion.
- **Open:** like the arcs, it has no pause button for touch screens. WCAG 2.2.2 asks for one on motion that runs
  past five seconds.

## D-025 — The top bar shows the logo's mark; a smaller install button (2026-12-03)

**Asked for by the owner** ("the logo not seen, solve this ux problem, install button make smaller"). **The solution
and the sizes are Claude's, built in the app and the mock and waiting for the owner's look.** Amends D-021's control.

- **Mark in place of the full logo.** The whole logo in 36px left its name a few pixels high. The top bar now shows
  the figures and waves alone (cut from `logo.png` without redrawing), filling a 52px circle;
  the shapes are about twice as wide as before. The name stays in live text: the masthead's organisation line and the
  button's accessible name. The full logo is unchanged everywhere else (app icons, link image, offline page).
- **Install control:** 32px tall with 13px text, and an unseen margin that keeps the touch target 44px.
- The bar stays 64px high.

## D-024 — The masthead's arcs keep moving (2026-12-03)

**Asked for by the owner** ("the picture must be animated, use code to animate it"), about the arcs in the masthead's
corner, which until now only opened once on load. **The motion itself is Fable's, built in the app and the mock and
waiting for the owner's look.** Amends D-019 ("one entrance on load"); the rest of it stands.

- **On load:** the five rings open one after another, innermost first, instead of all at once.
- **Always:** every 6s a swell runs outward through the rings, each growing to 1.06 and settling. It is the page's one
  continuous motion, kept to the corner where no text sits, and moves only `transform`.
- **Unchanged:** the rings drift up as the masthead scrolls away; with reduced motion nothing moves. Values:
  `design.md` §6.

## D-023 — The action colour is the logo's blue, not teal (2026-12-03)

**Decided by the owner**, who said "i dont like the dominating green color now" after D-022 and chose "Logo blue" from
four proposals (blue; orange and red; black and white; teal but less of it). **The exact blues are Fable's.** Amends
D-004 and D-006, where the one action colour was teal, and D-022.

- **Site-wide:** `tint` `#0a6f96`, `tint-deep` `#095f82`, `tint-ink` `#084f6d`, `tint-soft` `#dff0f8`, `on-tint-2`
  `#e3f2fa`. So links, buttons, the selected tab, the vendors card and highlights are blue on every page, the vendors
  pages included. White on `tint` is 5.6:1; `tint-ink` on white is 8.9:1. The schools category takes the same blue.
- **Home:** the title is black. The shortcuts are sky, sun and amber, and the number tiles sky, sun, amber and
  coral: no large green or lime surface. Green and lime stay as small accents (monograms, ladder nodes, the arcs).
- **Unchanged:** the green that means "confirmed" (`ok`) and the documents category's green.
- The offline page (D-021) hardcodes its button colour, so that value was changed with the token.
- The mock and artboard E were recoloured to match.

## D-022 — Home colours come from the logo (2026-12-03)

**Asked for by the owner** ("i dont like the colors, use colors similar to logo"), about D-019's deep teal masthead.
**The palette and where it is used are Fable's, built in the app and waiting for the owner's look.** Amends D-019 and
D-020; nothing else in them changes.

- **Six hues taken from the logo:** its five figures (`sky`, `leaf`, `lime`, `sun`, `amber`) and its red (`coral`).
  Each has a bright colour, for decoration only, and a soft fill with an ink for text (6.3:1 or better). Values:
  `design.md` §2.
- **Masthead:** white instead of deep teal. The five colours as arcs in its corner and as the ribbon; the title in
  the logo's teal; in the organisation line the organisation is teal and "נתניה" red, as the logo writes them. The
  band of light is gone (it does not show on white).
- **Carried through:** the three shortcuts (sky, lime, amber), the monograms (the six hues in turn; D-019 had made
  them one teal family), the five ladder nodes in the logo's order, the four number tiles.
- **Vendors card:** stays the page's one solid colour, in the action colour (`tint`) instead of the masthead's deep
  teal. *(The action colour itself became blue in D-023.)*
- **Principle 5 again:** teal on a control still means "you can act here". The logo's colours decorate and tell
  neighbours apart; they carry no meaning, and nothing is told by colour alone.
- The mock and artboard E were redrawn again to match.

## D-021 — The site installs as an app, with the logo; an install control on the home (2026-12-03)

**Asked for by the owner** ("make pwa, must be able to install as app, use logo when share and when install").
The owner chose the top-bar control and the offline page from two proposals; **the wording, the look and the
service worker's rules are Fable's, built in the app and waiting for the owner's look.**

- **Already in place, kept:** the manifest (`src/app/manifest.ts`) with the logo as 192px, 512px and maskable
  512px icons, the iPhone home-screen icon, and the 1200×630 logo image every page sends when its link is shared
  (`src/app/opengraph-image.jpg`). The manifest gains `id` and `scope`.
- **Install control.** On the home only, a glass capsule "התקנה" at the end of the top bar. Where the browser hands
  over its install dialog (Chrome, Edge, Samsung Internet on Android and desktop) it opens that dialog. On iPhone and
  iPad, which have none, it opens a sheet with three steps. It is absent inside the installed app and in browsers
  that offer neither (Firefox, Safari on a Mac). Once the page's title scrolls away it shrinks to a round icon, so
  the compact title keeps its room.
- **The iPhone steps describe the menu items instead of quoting them** ("בחרו בהוספה למסך הבית"): Apple's Hebrew
  wording could not be confirmed and differs between iOS versions. To confirm on a real iPhone.
- **Offline page.** A service worker (`/sw.js`, built by `src/pwa/service-worker.ts`) leaves every request to the
  network. Only when a page cannot load for lack of a connection does it show a Hebrew page with the logo,
  "טעינה מחדש", and a reload when the connection returns. **It never shows a saved copy of a page**, since the site
  shows live data (D-003). It keeps one file, the logo. The page is written into the script, so changing it
  installs a new worker without a version to bump.
- **No new dependency.** The worker is about 70 lines, written here; Serwist, which the Next.js guide mentions, was
  not needed for one offline page.
- **Not verified:** installing on a real iPhone or Android phone (checked in Playwright's Chromium and WebKit only,
  where neither installs); the glass blur of the sheet in Safari (Playwright's WebKit draws no blur).
- **Not done:** iPhone launch screens (`apple-touch-startup-image`), so the installed app opens on a plain screen
  for a moment; app screenshots in the manifest, which Chrome would show in a larger install dialog.

## D-020 — The bylaws are copied from beeri.online; the home gains them and "מהכיתה ועד העיר" (2026-12-03)

**Asked for by the owner** ("the page too short and boring, the תקנון ועד עירוני take from
https://beeri.online/he/municipal-bylaws"). Answers the PRD §9 question "copied or kept as a link": **copied**.
**The choices below are Fable's, built in the app and waiting for the owner's look.**

- **The text.** `src/content/bylaws.ts` is a copy of "תקנון ועד הורים עירוני נתניה ומוסדותיה", made by a script and
  checked against the live page on 2026-12-03: 8 chapters and 145 points, every sentence found on the page. Nothing
  was retyped or corrected, including the source's straight quotes (`יו"ר`). To update it, copy it again.
- **Where it shows.** A new page, `/bylaws`, holds the full text with a chip per chapter. On the home, the section
  `#bylaws` names the document, shows four of its numbers and lists its chapters as links into that page. The bylaws
  row left the "בקרוב באתר" card, as D-018 said a row would once its data exists.
- **"מהכיתה ועד העיר".** A new home section: the five institutions of the bylaws, from the class committee to the
  citywide committee, **in the home's own words**. It says it is a summary. Each line, and each of the four numbers,
  names the clause it rests on in `src/content/bylaws-digest.ts`, and a test fails if the clause stops saying it.
- **Publisher (PRD §4).** Shown as "התקנון של מועצת ההורים העירונית בנתניה" (the source page's own line), with
  "מתוך אתר בית ספר בארי נתניה" and a link to the original PDF. *The wording is a proposal.*
  The owner removed the "העתק נוח לקריאה…" line under the home chapters (2026-12-03); the link to the PDF stays there.
- **The original PDF is linked, not copied.** It stays on beeri.online: this repository is public (D-013) and the PDF
  holds signature forms. If that address changes, the link breaks.
- **Page order.** Masthead, leadership, "מהכיתה ועד העיר", bylaws, vendors card, "בקרוב באתר": the owner's flow
  order (bylaws, then the vendors button). From 1024px: leadership and the structure in the first column; bylaws,
  vendors card and "בקרוב באתר" in the second. This replaces the column split in `design.md` §4.
- **Limits.** The text is a file in the repository, so the admin cannot edit it and it is Netanya's only (D-015
  expects admin-editable data). It moves to the database when documents (F08) are built.
- **To confirm with the owner:** the summary lines and the choice of the four numbers; the publisher wording; whether
  the PDF should be hosted here.
- **Tests changed with the requirement:** "בקרוב באתר" has three rows; three topic shortcuts; the home's section
  list, reading order and 1024px column check. New: the content and digest tests, three component tests and
  `tests/e2e/bylaws.spec.ts`.

## D-019 — Home: a teal masthead, a lead member, and motion (2026-12-02)

**Asked for by the owner** ("better ux, more formal, more animated, more 'catch the eye'", more representative,
"specially top elements", using elements of the Queue and Fixtured iOS apps on Mobbin). **The specifics below are
Fable's reading of that request, built in the app and waiting for the owner's look.** Amends D-006 for three
components of the home; the rest of `design.md` stands.

- **Masthead.** The page head sits on a deep teal surface (`hero` to `hero-deep`) with tone-on-tone rings, the logo's
  five colours as a short ribbon, white title and lead. Up to 440px it runs edge to edge under the top bar; wider, it
  is a card. The topic shortcuts are white controls resting on its lower edge. *From Fixtured: a saturated surface
  with a ring texture that owns the top of the screen. From Queue: calm large type and white floating controls.*
- **Leadership.** The first member in the admin's order is drawn larger (56px monogram with a halo, name as a
  headline). Monograms are one teal family; the four rotating avatar colours are gone. *Assumption: the admin puts
  the chairperson first. The data has no "chair" field, so the page does not claim one; it only follows the order.*
- **Vendors button.** A card on the same teal surface instead of a capsule.
- **Motion.** One entrance on load, list rows that rise as they scroll into view, rings that drift. All of it is CSS
  (no JavaScript), moves only opacity and transform, and is off with reduced motion. The page reads the same without
  it.
- **Principle 5 ("one action colour") is narrowed:** teal on a *control* still means "you can act here"; the masthead
  uses a deeper teal as the organisation's surface.
- **The mock was redrawn on 2026-12-03** (`uiux/mockups/design-c-ios27.html`, and artboard E on the design canvas) to
  match this decision and D-020. It keeps its sample sections (needs attention, schools, events, purchase) and gains
  the leadership card and the ladder. With all topics live it has six shortcuts, in two rows, where the app has three.
  The redrawn parts are not approved yet: D-006 approved the mock as it was before.
- No content, data, link or anchor changed; the existing unit and browser tests pass unchanged except `Avatar`'s,
  which lost the `index` prop.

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

**Launch policy approved by the owner (2026-12-03):**

- Anyone can add or edit an active vendor. Only a signed-in admin can archive an entry, revert it to a
  safe revision, or hide a harmful revision.
- Vendor history, including editor names and hidden revisions, is accessible only to admins. Public
  pages show the current fields of active vendors.
- Retain private history until the owner explicitly approves deletion. There is no automatic purge
  or permanent-delete action in the launch scope.
- The [vendor moderation specification](superpowers/specs/2026-12-02-first-slice-home-and-vendors-design.md#vendor-moderation-for-launch-f04)
  defines how these actions behave and how to verify them.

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
