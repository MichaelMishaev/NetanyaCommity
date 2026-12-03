# Before the first Railway deploy

Written 2026-12-02 from the first slice's final review and UI/UX critique. Each item blocks the **first
public deploy**. Record evidence when checking an item.

## Infrastructure

- [ ] **Migrations as a release step.** Add Railway config with a pre-deploy `db:migrate` step and one replica (the
  rate limit is in memory). `db:migrate` must fail loudly when the migrations folder is missing (done in code) and must
  have its runtime available in production (`tsx` is a dev dependency: compile the script or move `tsx`).
- [ ] **Node version** on Railway matches `engines.node` in `package.json`.
- [ ] **Seed once, before the site opens.** `db:seed` inserts the real public data (D-014) only into empty scopes;
  suppliers are seeded only while the municipality has none, so it must run before the first public write.
- [x] **Hebrew collation.** A read-only Railway query on 2026-12-03 confirmed PostgreSQL 18.7 and
  the `he-IL-x-icu` collation.
- [ ] **`X-Forwarded-For` shape.** On a Railway preview, log the header's *shape* once (never the IP) and confirm the
  right-most entry is the visitor. If Railway appends an internal hop, every visitor shares one rate-limit bucket;
  if it passes the visitor's header through unchanged, the limit can be forged. Make the trusted-proxy count
  configurable if needed.
  **This also guards the admin sign-in** (5 attempts per address): in a shared bucket, one stranger's five wrong
  passwords every 10 minutes keep the admin out; with an address that changes per request, the limit does nothing.
  Reports on Railway's header differ, so measure it, and check `X-Real-IP` too.
- [ ] **Admin secrets.** Make fresh values with `pnpm admin:hash` on your own machine (the password is the owner's
  choice, 6 characters or more, D-031; a long one is much harder to guess), and set `ADMIN_PASSWORD_HASH` and `ADMIN_SESSION_SECRET` in Railway. Never copy the values in
  `playwright.config.ts`: they are public.
- [x] **Site address.** Railway service settings include `SITE_URL=https://hanhaga.netanya.club`. Cloudflare
  publishes the DNS-only CNAME and ownership TXT. Railway verified ownership and issued a valid TLS certificate.
- [x] **Backups.** Daily backups are enabled. Railway restored snapshot `acf1831d-226f-498a-8326-a1b9bd726525`
  before app data was added. Deployment `e5d5894f-2e71-484e-a51c-fe6fcc801520` succeeded on the restored volume.
  A read-only query confirmed PostgreSQL 18.7 and zero public tables. Daily backups remained enabled.

## Open-edit safety (D-016)

- [x] **Retention and deletion.** The owner approved the release policy on 2026-12-03. Retain committee,
  school and audit records. Archive referenced records in place. Permanent deletion requires explicit
  owner approval and a verified backup. Under D-016, vendor revision history is private to admins and is
  retained until the owner explicitly approves deletion. Public HTML privacy passed in Chromium and WebKit.
- [ ] **Vendor moderation.** The admin-only archive, revert and hide actions in the
  [launch specification](superpowers/specs/2026-12-02-first-slice-home-and-vendors-design.md#vendor-moderation-for-launch-f04)
  passed local integration and browser checks. The independent re-review found no code blocker in
  the vendor changes. Production validation is pending.
- [ ] **One check on a real iPhone** (Safari, VoiceOver) of the home and the add/edit forms.

## Release candidate reviewed on 2026-12-03

- Local `6107c5e` passed `pnpm run ci` (930 tests and a production build). Focused browser checks passed on
  mobile WebKit (30 tests, four skipped) and Chromium (11 admin tests).
- An isolated Linux amd64 container ran Node 24.22.2 and pnpm 11.29.0 against a clean archive of `6107c5e`.
  The frozen install and production build completed, and `pnpm exec tsx --version` confirmed the
  migration runner was installed. This check ran locally with Docker.
- A fresh local PostgreSQL 18 database accepted `pnpm run db:migrate`. The first `pnpm run db:seed` inserted
  six leadership memberships and six vendors. Repeating it inserted zero rows. The production build
  served all six leaders and vendors, the bylaws, and the signed-out redirect to admin login.
- After the Railway seed, verify that the HTTPS home and vendor list render all six initial rows in each
  section, `/bylaws` loads, and a signed-out request to `/admin` redirects to `/admin/login`. A status check
  alone cannot verify database-backed content.
- Railway is configured for one app replica and Node 24.22.2. Its first-release pre-deploy command is
  `pnpm run db:migrate && pnpm run db:seed`. After the first successful deployment and seeded-data smoke
  check, set the command to `pnpm run db:migrate` for subsequent releases. Runtime validation on Railway
  is pending.
- The independent pre-push review held the release for vendor moderation, retention policy, database
  safeguards, and the remaining first-deploy checks above.

## Vendor privacy release follow-up on 2026-12-03

- Independently authored Codex tests reproduced public revision exposure, archived duplicate links,
  unsafe repeated snapshots, unsafe conflict-base reads, and shared rate-limit storage before their fixes.
- The isolated candidate passed `pnpm run ci` (957 tests, lint, type check and production build).
  The supplier browser suite passed 55 cases across Chromium 320px, Chromium 375px and mobile WebKit.
  Two signed-in cases were skipped on local HTTP WebKit because it could not set the Secure cookie.
- Railway has the generated `ADMIN_SESSION_SECRET`. The owner-chosen `ADMIN_PASSWORD_HASH` and
  live checks are pending.

## Owner decisions still open

- The organisation's one official name across the site (the critic found four variants).
- Whether vendors get a "what they provide" field or categories (F04).
- Grammar of the chair's position title as stored ("יו״ר הנהגת הורים העירוני"), admin-editable data.
- Whether invalid submissions should count toward the edit rate limit (today they do).
