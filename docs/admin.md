# Admin area: content, documents and meeting protocols

**Status:** approved for building under the owner's delegation (D-030), 2026-12-03. A decision goes in
[`decision.md`](decision.md); [`PRD.md`](PRD.md) stays the product source of truth.

**Traceability:** F01–F03 (schools, committees, leadership), F07 (event calendars), F08 (documents: bylaws, meeting
protocols).

## 1. The owner's request (verbatim)

> add section of protocols (for each meeting must have protocol), when admin create protocol, he marks if
> visible to all or not.

> admin altho insert `#events > div.card > div.s.s-ok > div` events, this should be after #leadership

> admin can update: #leadership , [events] #bylaws ---> this section should open the documents data i sent about
> the commity, make it retro style designed page when user click it. (when admin sends new file, must update the
> html, use ai API of gpt: i will provide one), altho if document were uploaded, must save it, we will use
> claudflair service. -) admin can update the: #schools > div.card

Decided: D-028 (the admin adds events; they follow the leadership) and D-029 (what else the admin updates, the
retro bylaws page, GPT for new files, Cloudflare for uploaded documents). Everything else here is a proposal.

## 2. What exists today

Built 2026-12-03, not committed (plan: `superpowers/plans/2026-12-03-admin-login-and-retro-bylaws.md`):

- **Sign-in:** `/admin/login` and `/admin`, with sign-out (`src/server/admin/`). No link to it from the site: type
  the address. Every later admin page and write action must call `requireAdmin()` itself.
- **Retro bylaws page:** `/bylaws`, from the text in `src/content/bylaws.ts`.
- **Leadership editing:** `/admin/leadership`: add, correct, order, end and restore members of the current year's
  citywide committee. Every change is a row in `audit_log` (migration `0001`). Correcting the name of a person who
  also appears elsewhere (a past year) leaves the other appearance as it was.

To switch the sign-in on, run `pnpm admin:hash` and put its two lines in `.env.local` (and later in Railway). Until
then nobody can sign in.

Not built:

- **Schools and chairpersons:** `/admin/schools` adds, renames and archives schools, and adds, corrects, replaces
  or ends each school's parents-committee chairperson for the current year (migration `0002`). The home page shows
  them with an animated highlight once there is at least one. Not yet: undoing a chairperson ended by mistake,
  school profile pages, and the "בתי ספר" tab.
- **No other editing screens.** Events (F07) are only in the mock (`uiux/mockups/design-c-ios27.html`, `#events`).
- **No protocols, upload or file storage.** No Cloudflare or OpenAI setup. The bylaws are still a repository file.

## 3. Already decided

| Rule | Source |
|---|---|
| No user accounts. Only the admin area is protected, by a password. | D-002 |
| The site is public. Visitors read; only the admin changes data (the vendors list is the exception). | D-010, D-016 |
| The password is stored only as a hash in server configuration, never in Git. | D-002 |
| The login route is rate-limited. Sessions use `httpOnly`, `Secure`, `SameSite=Lax` cookies. | D-002 |
| Authorization is server-side on every route, search, export and file download. | `dev-rules.md` |
| Authentication and sessions are critical changes: a separate agent writes the failing tests first. | `dev-rules.md` |

## 4. Proposal

### 4.1 Admin area (needed first)

- A password screen, a signed-in admin area and a sign-out button.
- One admin password. The server checks the session on every admin page and every write, not only in the
  interface.
- A wrong password and too many attempts each get a clear Hebrew message.

### 4.2 Events

The admin adds, edits and cancels events. Visitors read them. (D-040)

- **Event fields:** title, date and start time (one control), place (free text), description, academic year, status
  (scheduled, changed, cancelled). Times are shown in Asia/Jerusalem.
- **No** event types, end time, hosting school, contact person or citywide representative.
- **Home section:** right after the leadership: the next upcoming events, and a link to all of them (`/events`).

### 4.3 Protocols

- **Protocol (D-052):** a stored file with a short title saying what it is and a date. It stands on its own: it
  belongs to no event, and the events list and the protocols list are separate. Text, a file, or both; one of them is
  required. Old protocols that belonged to an event kept that event's title and day.
- **Adding:** "פרוטוקול חדש" on `/admin/protocols` opens the form (`/admin/protocols/new`); the list shows each
  protocol's title, day and state, newest day first. There is no "missing protocol" flag.
- **Visibility:** one checkbox, "להציג לציבור", chosen when creating the protocol and changeable later. It is
  unchecked by default, so nothing is published by accident.
- **Not visible** means admin only. The server filters it out of lists, pages and direct links. A visitor
  who opens its address gets "not found", which does not reveal that it exists.
- **History:** edits and visibility changes are kept as revisions. A protocol is archived, never deleted.

### 4.4 Leadership

- Add a member, change a name or position, set the order (the first is drawn larger), and mark a member as
  former with an end date. Nothing is deleted.

### 4.5 Schools and chairpersons

- Add and edit a school's name, and its parents-committee chairperson (name and position) for the academic year.
- The schools page accepts a table of new schools, each with an optional representative and role for the current
  academic year. Start with one row and use the plus button to add more. Saving multiple schools opens a review
  dialog with an option to return to editing. Leaving the role blank for a named representative uses the chairperson
  title. The batch saves as one transaction and returns to `/admin`.
- The representative table at `/admin/schools/representatives` assigns one chairperson per eligible school for
  the current academic year. The batch saves only when every completed row is valid. A successful school
  creation or chairperson addition returns to `/admin`.
- A replacement during the year is a dated change. Contact details stay admin only.

### 4.6 Bylaws and uploaded documents

- **Upload:** PDF or Word. The original is saved first, in Cloudflare R2, so it is kept even if reading it fails.
  Every version is kept; a new file never overwrites an old one.
- **Reading the file:** the server sends it to GPT, which returns structured data (chapters, clauses, markers),
  not HTML. The site's own retro template draws the page, so the design cannot drift and no generated code runs.
- **Check before publishing:** this is legal text, and a model can drop, reword or invent a clause. The server
  checks each returned sentence against the file's text and reports what does not match or is missing. The
  admin sees a preview and presses "פרסום". Until then the previous version stays public.
- **If it fails** (bad file, scanned pages, GPT unavailable): the file stays saved, the page does not change, and
  the admin sees why.
- **Storage moves to the database:** the published text leaves the repository file, with its version history.
- **Home figures:** the home's four bylaws numbers rest on named clauses (`src/content/bylaws-digest.ts`). A new
  version can make them wrong, so the admin confirms or edits them when publishing. The section "מהכיתה ועד העיר" is
  removed from the home and is no part of the admin.
- **Retro page:** mock in `uiux/mockups/bylaws-retro.html`, generated from the current text.
- **Keys:** the OpenAI and Cloudflare keys live in server configuration (`.env.local`, Railway variables), never
  in the browser or Git. Only files the admin uploads for publishing are sent to OpenAI.

### 4.8 File library (D-032; proposal, built after events)

- **Who:** only the admin uploads, edits and archives. Nothing is deleted.
- **Each file:** title, school year, a short description (no category, D-046), and
  "גלוי לכולם" or "לא גלוי" (preselected: לא גלוי), as with protocols.
- **Types:** PDF; Word, Excel and PowerPoint (`.docx .xlsx .pptx` and the older `.doc .xls .ppt`); OpenDocument;
  CSV, TXT; JPG and PNG. Not accepted: programs, HTML, SVG, archives, and Office files with macros. The server
  checks the content, not only the name. Up to 25 MB a file.
- **Replacing a file** keeps the earlier versions.
- **Visitors:** a "ספרייה" page with the visible files by title, search by title, and download. A hidden file's
  address answers "not found". Downloads go through the site, never a public storage address.
- **Storage:** Cloudflare R2. Until the keys exist, files stay on the local machine for development; in production
  an upload without R2 is refused, since Railway's disk does not keep files.
- **Care:** the library is public. No student details, personal contacts or financial documents in visible files.

### 4.7 Screens

- Public: a "פרוטוקולים" section on the home page, linking to a list of visible protocols, newest first, and a
  page for each one.
- Admin: the list of all events, with a create or edit form; meetings also show the visibility and
  missing-protocol marks and their protocol form.
- Hebrew, RTL, designed for 320px first, with empty, loading, error and validation messages.

## 5. Settled questions (Claude's calls, D-030)

| Question | Decided |
|---|---|
| Is a protocol typed or pasted as text, or uploaded as a PDF or Word file? | Both: typed text, with an optional file saved in R2. No GPT for protocols. |
| May visitors download an uploaded original? | The bylaws: yes. Other files follow their own visibility. |
| Does "the documents data" mean only the bylaws, or other documents too? | Bylaws only, for now. |
| Which meetings: only the citywide committee, or school committees too? | Citywide only at first; there are no schools in the app yet. |
| When a protocol is hidden, does its meeting still show in the public events list? | Yes: the event is public, only the protocol is hidden. |
| Build order | Admin login; then leadership and schools; events; protocols; upload, R2 and GPT. The retro page needs none of these and can come first. |
| Are election protocols (F03) part of this? | No; they come with elections. |

**Sign-in approaches considered:** a signed cookie with no server record (chosen: no new table or dependency; one
stolen cookie lasts until it expires), sessions stored in the database (can be revoked one by one, but needs a
migration and cleanup for a single user), or an auth library (built for accounts, which this site does not have).

## 6. Needed from the owner

- An OpenAI API key (for the upload step).
- A Cloudflare account with an R2 bucket and its access keys.

Put them in `.env.local` and in Railway's variables, not in a chat message.

## 7. Care

- Protocols must not name students (no student personal information, PRD).
- This repository is public (D-013): real protocol text and the admin password are never committed. Tests use
  invented data.
