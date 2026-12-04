# Vendor types (F04) — design

Status: approved 2026-12-03, built 2026-12-04 (D-042). Mockup: `docs/uiux/mockups/suppliers-categories-options.html`, design א.

## Why

The committee keeps vendors in a spreadsheet with one tab per type. The vendors page is one flat list, so it
cannot show them. A parent arrives needing "someone for X" and wants to call.

## Decided by the owner (2026-12-03)

- Design א: types first.
- Anyone may create a new type. Before it is created, they are asked again whether it really does not exist.
- From the spreadsheet, use only what is good (see Import).

## Approaches

- **א. Types first (chosen).** Tiles per type, then that type's list. All types visible at once; one extra tap.
- **ב. One grouped list.** Nothing hidden; the page keeps growing and the index fills a phone screen.
- **ג. Search and filter.** Shortest page; the types are hidden behind a button.

## Goals and non-goals

- Goal: find a vendor of a given type on a 320px phone and call or WhatsApp from the list.
- Goal: one vendor can have several types, and is stored once.
- Not now: recommender names, reviews, prices, admin tools for vendors or types.
- Never: two types with the same name; invented phone numbers, addresses or notes.

## Screens

- `/suppliers`: search, then two-across type tiles with vendor counts. A type with no active vendor has no tile.
  From 1024px: types as a side list with the vendors beside it.
- A type: its own address (back, reload and sharing work), vendors by Hebrew alphabet, "גם ב:" for other types,
  "הוספת ספק ל…" with that type pre-ticked.
- Row: name, note, address when known, call button with the number, WhatsApp for mobile numbers only,
  "לא צוין טלפון" when there is none.
- Search covers name, note, address and type name, ignoring quote marks, hyphens and final letters.
- Vendor page and history snapshot also show the types and the note.
- Empty, no-result, load-error and validation states as in the mockup.

## Add and edit

- New optional field "מה הספק נותן", up to 140 characters.
- At least one type is required; up to 5 (my call).
- "סוג שלא ברשימה" takes a new name, up to 40 characters (my call).
  - Same name as an existing type after `nameKey`: the vendor joins that type. No question, no second type.
  - Otherwise the form asks "בטוחים שהסוג לא קיים?", listing all types, similar ones first. Choosing one ticks
    it and returns to the form. "כן, זה סוג חדש" saves.
- The server enforces the question: a new name without the confirmation saves nothing and returns that state.
  It also works without JavaScript.
- A type is created only inside the vendor's save transaction, so a failed save leaves no stray type.
  Two people creating the same name at once end up on one type.
- The existing honeypot, rate limit, optimistic lock and duplicate-vendor check stay.

## Data

- `supplier_category`: municipality, name, name key (unique per municipality), icon, colour, sort order,
  status, created at. Seeded types keep the spreadsheet order and their icons; new ones go last with the
  vendors icon.
- `supplier_category_link`: vendor and type, both held to the same municipality by composite keys.
- `supplier.note`; `supplier_revision.note` and `supplier_revision.category_ids`, so history stays a full
  snapshot. Changing only the types is a change and writes a revision.
- Additive migration only. Nothing is deleted. Existing vendors without a type are listed under "עוד ספקים"
  until someone gives them one (my call).

## Import

Types: מתנ״סים ואולמות, צלמים ומגנטים, הגברה, תאורה, ספר מחזור, הפנינג ומתנפחים, אוכל וקייטרינג,
סופגניות, ספקי תל״ן.

20 of the 24 vendors. Left out: the four that share a phone number with another entry. The photographer is
kept without the recommendation (it is from their spouse). No recommender names at all. The cake school moves
to אוכל וקייטרינג. A dropped leading 0 is restored. A vendor in two tabs is one vendor with two types.
The six already on the site are matched by name and given their types; none is added twice.

The repository is public, so private people's numbers are not committed (my call): the import reads a local,
git-ignored file. They are still visible on the site. It runs against the local database only; production
needs the owner's approval.

## Risk to accept

Anyone can create a type, it appears on the vendors front screen, and **there are no admin tools for vendors
or types yet**. Until they are built, removing a rude or junk type means editing the database by hand.
Proposal: make admin rename and hide for types and vendors the next slice, before the site is announced.

## Constraints

- Critical paths (`src/db/**`, `drizzle/**`, `src/server/suppliers/**`): test-first, with unit and integration
  tests. The browser suite runs only when the owner asks.
- Other uncommitted work holds migrations 0003–0005; this migration comes after them and must not rewrite them.
- Record the owner's decision in `docs/decision.md` (it answers D-016's open point about types) and update
  `docs/design.md` and `docs/flow.md`.

## Left to the builder

Component split, query shape, the address format for a type page, and the similarity rule used to order the
question's list.
