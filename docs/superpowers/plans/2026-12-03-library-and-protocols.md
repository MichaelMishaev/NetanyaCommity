# File Library and Meeting Protocols Implementation Plan

> **For agentic workers:** many agents work in this tree AT THE SAME TIME. Edit only your task's files; in files
> marked shared, make small targeted edits and never rewrite the whole file. Never run `next build`, `pnpm build`
> or Playwright, never touch the dev database, never commit. Integration tests: always set your own database,
> `TEST_DATABASE_URL=postgres://netanya:netanya@localhost:5433/<yours> corepack pnpm vitest run <files>`.
> Test authors work from this contract only and do not read implementation files.

**Spec:** `docs/admin.md` §4.3, §4.8; decisions D-029, D-030, D-032; PRD F08; `docs/dev-rules.md`.
**Global:** admin-only writes, `requireAdmin()` before reading any input; municipality scope; nothing deleted; every
change audited in the same transaction (`src/server/admin/changes.ts`); Hebrew RTL, 320px, 44px targets, works
without JavaScript; hidden content never reaches a visitor (list, page, page data, direct address); existing tests
pass unchanged. Public sections and new tables stay empty until the admin adds something.

## Foundation (one agent, first)

`src/db/schema.ts` + ONE additive migration; types in `src/server/contracts.ts`; audit target types in
`changes.ts`; `.gitignore` `.data/`; `.env.example` R2 lines.

- `fileCategory` (id, municipalityId, name ≤60, nameKey, status 'active'|'archived', createdAt; unique
  (municipality_id,name_key), (id,municipality_id)).
- `storedFile` (id, municipalityId, storageKey unique, originalName ≤200, contentType, size int, sha256, createdAt):
  one uploaded blob, never overwritten.
- `libraryItem` (id, municipalityId, categoryId, academicYearId nullable, title ≤120, description ≤500 null,
  visible bool default false, status 'active'|'archived', createdAt, updatedAt); `libraryVersion` (id, itemId,
  fileId, version int, createdAt; unique (item_id,version)).
- `eventType.requiresProtocol` bool not null default false.
- `protocol` (id, municipalityId, eventId unique, body ≤50000 null, fileId null, visible bool default false,
  status 'active'|'archived', version int default 1, createdAt, updatedAt; check body or file present);
  `protocolRevision` (id, protocolId, revision, body, fileId, visible, status, createdAt; unique
  (protocol_id,revision)).
- Composite foreign keys keep every reference in one municipality where both sides have it.
- Contracts: `LIBRARY_LIMITS = { category: 60, title: 120, description: 500, fileName: 200, bytes: 25*1024*1024 }`,
  `PROTOCOL_LIMITS = { body: 50000 }`, `FileInfo = { id; name; contentType; size }`.

## Storage (library backend owns it; protocols backend uses it)

`src/server/files/storage.ts`: `type FileStorage = { put(key: string, bytes: Uint8Array, contentType: string): Promise<void>; get(key: string): Promise<Uint8Array | null> }`;
`getStorage(env = process.env): FileStorage | null`: Cloudflare R2 (S3 API, `aws4fetch`) when `R2_ACCOUNT_ID`,
`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` are all set; else a local folder (`FILE_STORAGE_DIR`,
default `.data/uploads`) when `NODE_ENV !== 'production'` or `FILE_STORAGE_DIR` is set; else null (uploads refused).
`src/server/files/check.ts`: `checkUpload(name: string, bytes: Uint8Array): { ok: true; name; contentType } | { ok: false; code: 'empty' | 'too_large' | 'type_not_allowed' | 'content_mismatch' | 'name_too_long' }`.
Allowed: pdf, doc, docx, xls, xlsx, ppt, pptx, odt, ods, odp, csv, txt, jpg, jpeg, png. Content must match the
extension (PDF/PNG/JPEG signatures; OLE header for old Office; ZIP header with the right internal entries for
OOXML/ODF; a `vbaProject.bin` entry is refused; csv/txt are valid UTF-8 without NUL). The content type comes from
the extension, never from the browser. The stored name drops path parts and control characters.
`src/server/files/store.ts`: `storeUpload(db, municipalityId, file: File): Promise<{ ok: true; fileId: string } | { ok: false; code }>` (checks, writes the blob under a random key, then the row; adds code `'no_storage'`).

Uploads are `POST` route handlers (not server actions): refuse without an admin session (401) and with a foreign
`Origin` (403) before reading the body; refuse a `Content-Length` over the limit before reading; multipart field
`file`; then redirect (303) back to the admin page, with `?error=<code>` on refusal.
Downloads: `GET /files/<fileId>`: served only if it belongs to the municipality and is the current version of a
visible active library item, or the file of a visible active protocol — or the caller is the admin (any file of the
municipality). Otherwise 404. Headers: the stored content type, `Content-Disposition: attachment` with the UTF-8
name, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`.

## Library

- `src/server/library.ts`: `listPublicLibrary(db, m, search?: string): Promise<{ id; name; items: { id; title; description; yearLabel; file: FileInfo; updatedAt }[] }[]>` (active categories with at least one visible active item, by name; search on title, case-insensitive).
- `src/server/admin/library/{validation,service,actions}.ts`: categories add/rename/archive (duplicate by
  `nameKey`); items add (title, categoryId, description, visible, uploaded file), edit, set visibility, archive/
  restore, add a new version. Repeats are `changed: false`. Audit targets `'file_category' | 'library_item'`.
- Admin: `/admin` link "ספרייה"; `/admin/library` (h1 "ספרייה": the items with "גלוי לכולם"/"לא גלוי", link "קובץ
  חדש", link "קטגוריות"); `/admin/library/categories`; `/admin/library/new` (h1 "קובץ חדש": "כותרת", "קטגוריה",
  "תיאור", "קובץ", "נראות" radio "לא גלוי" (preselected) / "גלוי לכולם", button "העלאה"; one upload request holds the
  fields and the file); `/admin/library/[id]` (edit fields, "שמירה"; "גרסה חדשה" upload; version list with
  downloads; `<details>` "העברה לארכיון").
- Public: `/library` (h1 "ספרייה", GET search field "חיפוש", items grouped by category with type, size and a download
  link). Home: a card linking to it, only when there is something visible.
- Errors in Hebrew for every upload code.

## Protocols

- A meeting is an event whose type has `requiresProtocol`. The event types screen gets, per type, the checkbox
  "דורש פרוטוקול" (action in the protocols backend, audit `event_type.protocol`).
- `src/server/protocols.ts`: `listPublicProtocols(db, m): Promise<{ id; eventId; title; typeName; date; hasFile }[]>`
  newest meeting first, current and past years; `getPublicProtocol(db, m, id)` (with body, file) or null. Only
  visible, active protocols.
- `src/server/admin/protocols/{validation,service,actions}.ts`: `listMeetings(db, m, now)` (current year meetings
  with protocol state and `missing` = past meeting without an active protocol); `saveProtocol(db, m, eventId,
  { body, visible, fileId? }, expectedVersion | null)` creates (version 1, **hidden unless chosen**) or updates, each
  change a revision; a stale `expectedVersion` is `conflict`; cancelled events accept none; `setProtocolArchived`.
  Body text is cleaned, keeps line breaks. Audit target `'protocol'`, never the body text (record `bodyChanged`).
- Admin: `/admin` link "פרוטוקולים"; `/admin/protocols` (h1 "פרוטוקולים": meetings with "חסר פרוטוקול", "לא גלוי" or
  "גלוי לכולם"); `/admin/protocols/[eventId]` (text area "תוכן הפרוטוקול", "קובץ מצורף (לא חובה)" upload, "נראות"
  radio as above, button "שמירה"; archive/restore).
- Public: `/protocols` (h1 "פרוטוקולים") and `/protocols/[id]` (title, date, text with line breaks, download when
  there is a file; unknown or hidden: 404). The event stays public either way and never says a hidden protocol
  exists. Home: a card linking to the list, only when there is a visible protocol.

## Tasks (parallel after Foundation)

| Task | Files | Test database |
|---|---|---|
| LT library tests | `src/server/files/*.test.ts`, `src/server/library*.test.ts`, `src/server/admin/library/*.test.ts`, `tests/e2e/library.spec.ts` | netanya_a_test |
| LB library backend + storage + upload/download routes | `src/server/files/**`, `src/server/library.ts`, `src/server/admin/library/**`, `src/app/files/**`, `src/app/admin/library/upload/**`, `package.json`+lockfile (shared) | netanya_b_test |
| LU library screens | `src/app/admin/library/**` (not `upload/`), `src/app/library/**`, `src/components/library/**`, `src/locales/he/library.ts` | none |
| PT protocol tests | `src/server/protocols*.test.ts`, `src/server/admin/protocols/*.test.ts`, `tests/e2e/protocols.spec.ts` | netanya_c_test |
| PB protocol backend | `src/server/protocols.ts`, `src/server/admin/protocols/**`, `src/app/admin/protocols/upload/**` | netanya_d_test |
| PU protocol screens | `src/app/admin/protocols/**` (not `upload/`), `src/app/protocols/**`, `src/components/protocols/**`, `src/locales/he/protocols.ts`, the checkbox in the event types screen (shared) | none |
| Coordinator | `src/app/page.tsx`, `src/app/admin/page.tsx`, home cards, builds, gates, migrate | netanya_test |

Browser specs sign in like `tests/e2e/admin-events` specs do, reset the seed before and after, and use a temporary
upload folder: the coordinator sets `FILE_STORAGE_DIR` in `playwright.config.ts`.

## Library rulings after review (binding)

1. Downloads stream: `FileStorage` gains `stream(key: string): Promise<ReadableStream<Uint8Array> | null>` (R2 body,
   or a file read stream); `get` stays. `GET /files/<id>` streams, sends `Content-Length` from `stored_file.size`,
   answers `HEAD` without opening the blob, and is rate limited for visitors: 60 downloads per client per 10 minutes
   (`rateLimit(`download:<clientKey>`, now, 60)`), over it 429. The admin is not limited.
2. `.xls` and `.ppt` are no longer accepted (`type_not_allowed`).
3. OOXML/ODF macro check: `[Content_Types].xml` is decoded by its byte-order mark (UTF-8 or UTF-16), and any `&` in a
   `ContentType` value is refused (`content_mismatch`).
4. A double submit adds nothing: `addVersion` with the same sha256 as the current version, and `addItem` with the
   same title, category and sha256 as an existing active item, return `{ ok: true, changed: false }` with that id.

## Protocol rulings after review (binding)

1. After a `conflict`, only the typed text is restored; the visibility radio shows the STORED value, and the page
   states the stored visibility ("כרגע: לא גלוי" / "כרגע: גלוי לכולם") beside the saved text.
2. A draft is deleted only on proof of success: the upload route redirects a successful save to
   `/admin/protocols/<eventId>?saved=<new version>`. Opening the page without `saved` and without `error` while a
   draft differs from the stored text offers "שחזור הטקסט שלא נשמר" (never applied by itself; visibility is not
   taken from an offered draft).
3. `listMeetings` also returns earlier years' meetings that have a protocol or are missing one; each entry gains
   `yearLabel: string`, and the admin list groups by year, current first.
4. The protocol form is keyed by the stored version, and archive/restore take `version` (the version shown): a stale
   one changes nothing and returns to the page with `?error=conflict`. `setProtocolArchived(db, m, eventId,
   archived, expectedVersion?)`.
5. `missing` uses the public calendar's rule for past: with an end, `endsAt < now`; without, the Israel date is
   before today's.
6. A failed archive or restore never lets query parameters (the protocol text) reach a thrown message or log.
