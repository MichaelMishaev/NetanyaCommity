# Before the first Railway deploy

Written 2026-12-02 from the first slice's final review and UI/UX critique. Railway is not connected yet (D-001,
`devops.md`). Nothing here blocks a commit; each item blocks the **first public deploy**. Tick an item only with
evidence (a command and its output, or a link to the deploy).

## Infrastructure

- [ ] **Migrations as a release step.** Add Railway config with a pre-deploy `db:migrate` step and one replica (the
  rate limit is in memory). `db:migrate` must fail loudly when the migrations folder is missing (done in code) and must
  have its runtime available in production (`tsx` is a dev dependency: compile the script or move `tsx`).
- [ ] **Node version** on Railway matches `engines.node` in `package.json`.
- [ ] **Seed once, before the site opens.** `db:seed` inserts the real public data (D-014) only into empty scopes;
  suppliers are seeded only while the municipality has none, so it must run before the first public write.
- [ ] **Hebrew collation.** Check that Railway's PostgreSQL has `he-IL-x-icu`
  (`select collname from pg_collation where collname = 'he-IL-x-icu'`); the vendor list sorts with it.
- [ ] **`X-Forwarded-For` shape.** On a Railway preview, log the header's *shape* once (never the IP) and confirm the
  right-most entry is the visitor. If Railway appends an internal hop, every visitor shares one rate-limit bucket;
  if it passes the visitor's header through unchanged, the limit can be forged. Make the trusted-proxy count
  configurable if needed.
- [ ] **Site address.** Set `SITE_URL` (or rely on `RAILWAY_PUBLIC_DOMAIN`) so link previews do not point at
  `localhost`.
- [ ] **Backups.** Railway PostgreSQL backups on, and one restore tried (`devops.md` "Backup and restore procedure").

## Open-edit safety (D-016)

- [ ] **Who removes or reverts a bad vendor entry**, and how, until the admin area exists. Write the procedure (SQL
  against production needs the owner's word and a verified backup each time).
- [ ] **One check on a real iPhone** (Safari, VoiceOver) of the home and the add/edit forms.

## Owner decisions still open

- The organisation's one official name across the site (the critic found four variants).
- Whether vendors get a "what they provide" field or categories (F04).
- Grammar of the chair's position title as stored ("יו״ר הנהגת הורים העירוני"), admin-editable data.
- Whether invalid submissions should count toward the edit rate limit (today they do).
