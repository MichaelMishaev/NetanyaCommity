# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project state

`docs/PRD.md` is the product source of truth (section numbers below refer to it). The app is scaffolded (December 2026): Next.js 16 App Router, React 19, Tailwind CSS v4, shadcn/ui (Base UI, RTL), Drizzle ORM on PostgreSQL, Vitest and Playwright. The first slice (information home and vendors) is built on top of this scaffold per `docs/superpowers/plans/2026-12-02-first-slice-home-and-vendors.md`.

Commands (pnpm 11, pinned by `packageManager`). If a global `pnpm` shim fails, run commands as `corepack pnpm …`:

- Setup: `pnpm install`, copy `.env.example` to `.env.local`, then `pnpm db:up` (Postgres 18 in Docker on port 5433, with `netanya_test` and `netanya_e2e` databases) and `pnpm db:migrate`.
- Run: `pnpm dev`, `pnpm build`, `pnpm start`. Both serve on port **4310** by default (3000 is taken by another app on the owner's machine); a `PORT` variable overrides it, as Railway sets one.
- Check: `pnpm lint`, `pnpm typecheck`, `pnpm test` (all Vitest projects), `pnpm test:unit`, `pnpm test:int` (needs the database), `pnpm test:e2e` (builds and serves on port 3100 against `netanya_e2e`), `pnpm run ci` (lint, typecheck, test, build). Agents do not run the full `ci` script: focused local checks only, and no CI on GitHub (D-050).
- Database: `pnpm db:generate` (new migration from `src/db/schema.ts`), `pnpm db:migrate`, `pnpm db:seed`.
- One unit test: `pnpm vitest run src/lib/phone.test.ts`. One integration test: `pnpm vitest run --project int src/server/suppliers/service.int.test.ts`. One browser test: `pnpm playwright test tests/e2e/home.spec.ts --project=chromium-320`.

The product is a public, Hebrew-first platform (D-010) for Netanya's citywide parents committee (הנהגת ההורים העירונית) and the school parents committees. Its purpose is to keep organizational knowledge across academic years. It is not a social network or a WhatsApp replacement.

## Rule documents (read before the matching work)

- Writing code: `docs/dev-rules.md` (includes which changes are critical)
- Commit, push, deploy, cleanup: `docs/devops.md`
- UI: `docs/design.md` (look and components), `docs/uiux/README.md` and `docs/uiux/ux-checklist.md`

Critical path globs: `src/db/**`, `drizzle/**`, `src/server/suppliers/**`, `src/server/admin/**`.

## Decisions that override the PRD

Read `docs/decision.md` first. Hosting is Railway. The site is public and read-only for visitors; there is no user login, and only the admin area, behind a password, can add or edit (D-002, D-010). This replaces the "private" and "verified representatives" rules below. The site is intended to provide public information (D-014). The first slice uses PostgreSQL and Drizzle with real public seed data (D-015). The vendors list is open: anyone may add and edit, with every change stored as history (D-016). Contacts and financial documents stay admin-only until the owner says otherwise. Events have only a title, date and time, place and description: event types, per-type calendars and representative tracking are removed, which overrides the F07 and attendance lines below (D-040). The information home shows live data (D-003). The interface stack is Tailwind CSS v4 and shadcn/ui, mobile-first (D-004).

## Working rules from the PRD (§7)

- Approved stack: the interface (D-004: Next.js App Router, React, Tailwind CSS v4, shadcn/ui with RTL, mobile-first) and, for the first slice, TypeScript, pnpm, ESLint and Vitest (D-009). The rest of `docs/tech-stack.md` is still a proposal. Propose and document any other stack decision before implementing.
- Supporting docs: `tech-stack.md`, `decision.md`, `flow.md` and `design.md` (the interface specification, D-006) exist. Still to create: `QA.md` and an API contract (OpenAPI where applicable).
- Keep work traceable to feature IDs F01–F09. All nine are core scope; do not drop or expand features silently.
- Proposed delivery order: foundation/auth/permissions/academic years → schools/committees/elections → suppliers/recommendations/engagements/reviews → group purchasing → typed event calendars/attendance → documents/handover → dashboard/search/notifications/exports.
- Build small vertical slices (migration, server-side validation, UI, authorization, tests), test-first where practical. Update API contracts and migrations with the implementation.
- A feature is complete only when its acceptance criteria and tests pass. Report assumptions and unresolved issues.
- No production deploys, external notifications, or live personal data without approval. Tests use synthetic data; the seed may contain the public information approved in D-014 (officeholders' names and positions, the vendors list).

§7.6 lists the critical end-to-end scenarios.

## Cross-feature invariants

These span several PRD sections and shape the data model and authorization layer.

**Tenancy and access**
- Netanya only at first, but municipality is a real scope boundary: enforce it on all applicable relationships, and do not hardcode Netanya in ways that block other municipalities.
- Authorization is server-side, scoped by municipality and school. The same rules apply to screens, API, global search, exports, document metadata, and file downloads.
- The site is public and only the admin changes data (D-010), except the vendors list (D-016). Memberships keep effective start/end dates as history; they grant no access, because representatives have no accounts.
- PRD §2 lists four roles. Under D-010 only two exist in the app: visitor and admin.
- Do not collect student personal information.

**History is append-only in effect**
- Academic years scope committees, elections, engagements, events, and documents. Opening a new year deletes nothing, and unfinished group purchases carry over without being duplicated.
- Midyear resignations and replacements are recorded as dated changes; original election results stay intact.
- Use archive/status instead of destructive deletion for referenced records. Audit important changes (actor, action, target, time, safe before/after metadata).

**Domain rules**
- Event types are admin-managed data, never a code enum. Each type has its own directly addressable citywide calendar; a combined calendar with labels does not satisfy F07.
- Attendance states are distinct: intended, assigned, confirmed, declined, cancelled. Surface events with no confirmed citywide representative, and flag time overlaps when timing data is sufficient.
- Display times in Asia/Jerusalem; events export to ICS.
- The vendors list is open (D-016): anyone may add and edit a vendor without a school-linked recommendation, and every change is kept as a revision. Whether recommendations, reviews, categories and prices join the open list is still open. Prevent duplicate listings (names are compared after normalization). A negative review never auto-removes a supplier.
- Prices keep quote vs. paid distinct and record tax as included, excluded, or unknown. Currency defaults to ILS. Never infer missing prices or tax status; mark them as missing.
- Group purchase status: Draft → Open for participation → Negotiation → Awaiting confirmation → Confirmed → Completed, with cancellation requiring a reason. One participation per school per purchase; estimated and negotiated prices are separate fields; no payments or binding contracts.
- One attendance record per user per event.
- Dashboard metrics are computed from authorized real data; never seed production with invented statistics.

## UI baseline

Hebrew-only, RTL, mobile-first, keyboard-accessible, with clear Hebrew messages for empty, loading, error, validation, and permission-denied states.

- Mobile-first means the phone layout is designed, mocked and built first (320 and 375px), then adapted for tablet and desktop. Review phone mocks before wider ones.
- The first page is the information home (PRD §4): one page that explains the workspace in plain Hebrew and holds the topic summaries and references in its reading flow, with no menu needed to reach them. The operational dashboard is a secondary destination linked from it. Per D-003 the home also shows live data: upcoming events and open group purchases. There is no "needs attention" section and no scheduled job; pages show what the admin entered (D-027). The page flow and what is done are tracked in `docs/flow.md`.

## Open decisions

PRD §9 lists what needs user confirmation: authentication and representative verification, role delegation, supplier moderation and conflicts of interest, document visibility, rating scale, notification channels (in-app is only the proposed baseline), annual rollover, export scope, data retention, hosting, and stack. It also marks attendance assignment, conflict detection, dashboard metrics, export formats, and the proposed security/workflow details as unapproved proposals. Ask before treating any of these as settled.

## Out of scope

Social feed, public parent accounts, student records, online voting, payment processing, supplier self-registration, WhatsApp replacement. Brainstormed extras (equipment sharing, budget benchmarking, AI search, project and problem-solving libraries) are backlog only.
