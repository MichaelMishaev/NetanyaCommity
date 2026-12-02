# Proposed Architecture and Tech Stack

Status **Proposed for approval**. Scope is F01–F09 in the [PRD](PRD.md).

> **Decided since this proposal** ([decision log](decision.md)): hosting is Railway (D-001), and there is no user login, only an admin password (D-002), and styling and components are Tailwind CSS v4 with shadcn/ui, written mobile-first (D-004). The Identity row and the identity and membership design below are superseded and need rework. The site is public and only the admin changes data (D-010). TypeScript, pnpm, ESLint and Vitest are approved for the first slice (D-009). The Data row (PostgreSQL with Drizzle ORM and reviewed migrations, Docker Compose locally) is approved (D-015). The vendors list is open for anyone to edit, with stored history (D-016).

## Architecture and stack

Use a modular monolith with one repository, one deployable application, and PostgreSQL. Netanya starts as the first municipality. A shared application and database let membership changes, business actions, and their audit entries commit together. Modules own their business rules and expose services to pages and API handlers.

| Layer | Recommendation |
| --- | --- |
| Web | Node.js LTS, pnpm, strict TypeScript, Next.js App Router, React, Tailwind CSS v4 and shadcn/ui with RTL enabled, written mobile-first with logical utilities (D-004). Use server-rendered pages with client components for interactive features. Set `lang="he"` and `dir="rtl"` at the root and keep Hebrew copy in locale files. [Next.js route handlers](https://nextjs.org/docs/app/getting-started/route-handlers) |
| API | Same-origin `/api/v1` route handlers, Zod input validation, and a versioned OpenAPI contract. Server-rendered pages call the same authorized service layer directly. |
| Data | PostgreSQL with Drizzle ORM and reviewed SQL migrations. Run migrations as a release step using separate credentials from the application. [Drizzle migrations](https://orm.drizzle.team/docs/migrations) |
| Identity | Better Auth with Google OpenID Connect, database-backed sessions, and secure HTTP-only cookies. Propose invited accounts and committee verification, subject to confirmation that representatives can use Google. [Better Auth OAuth](https://better-auth.com/docs/concepts/oauth) |
| Files | Private S3-compatible storage with a PostgreSQL metadata catalog, version history, and an authorized download endpoint. |
| Development and QA | Docker Compose for local PostgreSQL and S3-compatible storage. ESLint and TypeScript for static checks, Vitest for unit and real-PostgreSQL integration tests, and Playwright for browser journeys. Deploy a Node container with separate QA and production databases, buckets, and credentials. Hosting provider and region require approval. |

## Access and historical records

- **Identity and membership.** An administrator approves a representative and issues a single-use invitation. Validate the verified provider email against the invitation, then bind the account to the provider's stable subject ID. Grant application access from current, effective-dated memberships or an explicit system role. Resolve privileges on each request so expiry or revocation takes effect during an existing session.
- **Tenant and school isolation.** Put `municipality_id` on tenant-owned records and include it in composite foreign keys for scoped relationships. Apply action, school, and record visibility checks in the server service layer. Use scoped database queries for list results, counts, dashboards, and exports. Authorize downloads again at the point of access. Keep authenticated responses out of shared caches.
- **Audit and retention.** Commit significant domain changes with their audit records. Store the actor, action, target, timestamp, and safe change metadata. Preserve election results and record dated membership changes separately. Store document versions under distinct private object keys and expose downloads only after upload validation. Define retention and verify database and object recovery before launch.

## Feature boundaries and data rules

| PRD scope | Design |
| --- | --- |
| F01–F03 Schools, committees, elections | Model municipality, school, academic year, committee, membership, and election separately. Close outgoing memberships by effective date and preserve the recorded results. |
| F04–F05 Suppliers and engagements | Create a supplier and its first school recommendation in one transaction. Check likely duplicates within the municipality. Store exact decimal amounts with currency, quantity, service date, and tax status. Preserve quoted and paid amounts separately and allow missing values. |
| F06 Group purchasing | Enforce one participation per school per purchase with a unique constraint. Serialize changes on the purchase row so deadlines, status changes, confirmations, and quantities stay consistent under concurrent requests. |
| F07 Event calendars | Use a data-driven route such as `/calendars/[eventTypeId]` for each municipality's event type. Store date-only events as local dates and timed events as UTC instants. Render in Asia/Jerusalem and use stable event identifiers in ICS. Enforce one attendance record per event and user. Flag overlaps when the timing is known and surface events without confirmed coverage. |
| F08 Documents | Use typed link tables with tenant-scoped foreign keys. Authorize both metadata and file delivery through the document service. |
| F09 Annual handover | Create the next academic year transactionally and preserve prior records. Continue an open purchase through the same purchase ID so its commitments carry forward without duplication. |

Use permission-filtered PostgreSQL search across schools, representatives, suppliers, and document metadata. Evaluate Hebrew matching with representative synthetic examples before choosing index and normalization rules. PostgreSQL's `pg_trgm` supports indexed similarity matching. Derive Excel/CSV and PDF exports and dashboard metrics from authorized queries. For proposed in-app notifications, write notification or outbox rows with the originating change and use idempotent scheduled jobs for reminders. [PostgreSQL trigram search](https://www.postgresql.org/docs/current/pgtrgm.html)

## Approval and delivery

Before scaffolding, approve the core stack and application boundaries. Before implementing identity, confirm sign-in options, who verifies representatives, how roles may be delegated, and how users recover access. Confirm document visibility, hosting region, backup and retention requirements, and approved notification channels before implementing or provisioning the affected areas. Apply the remaining PRD §9 decisions to their feature slices.

After approval, start with identity, scoped access, and academic years. Then deliver schools and elections, suppliers and engagement history, purchasing, typed calendars and attendance, documents and handover, and finally dashboard, search, notifications, and exports. Early features may use the protected upload flow before the full document repository is available.

Verify the PRD §7.6 journeys with synthetic data. Include negative tests for another municipality, another school, expired memberships and restricted downloads, and run concurrent participation and attendance tests against PostgreSQL. Check Hebrew RTL, keyboard navigation, and mobile flows in Playwright.
