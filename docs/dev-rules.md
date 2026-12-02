# Development Rules

Adapted from the personal baseline `~/Desktop/devRules/devRules.md` for this project (2026-12-01, re-synced
2026-12-02).
`PRD.md` wins over this file. Release, push and deploy rules are in [`devops.md`](devops.md).
UI work also follows [`uiux/`](uiux/README.md).

> **Bias: ship.** These rules exist to stop real bugs. If a rule costs more than the bug it prevents,
> say so and change it here.
>
> **Two speeds.** Standard changes ride the fast path. **Critical sections** get a reviewer-authored
> failing test and an adversarial merge gate. Classify first, then work.

**Tags:** [auto] = a tool enforces it · [judgment] = you decide, with a default.
Prefer [auto] when adding a rule. [auto] rules take effect only once the tooling is set up.

## Judgment

- **Think before coding.** State assumptions. If two readings are plausible, ask. If a simpler approach
  exists, say so first.
- **Simplicity first.** The minimum code that solves the actual problem. No speculative features, no
  abstractions for one call site, no configurability nobody asked for.
- **Surgical changes.** Touch only what the task requires. Match the surrounding style. Clean up orphans
  your change created; mention pre-existing dead code, don't delete it.

## Critical sections [judgment]

A change is **critical** if the diff touches any of these. One critical file makes the whole change
critical. **Unsure means critical** (fail closed).

| Area | In this project |
|---|---|
| Auth | Authentication, verification, sessions, roles, membership effective dates |
| Data isolation | Municipality and school scoping, personal contacts, restricted documents; **search, exports, API and file downloads** |
| Money | Prices, quotes, totals, tax status, price comparison, purchase aggregation |
| Races | Joining or changing a group purchase, deadlines, status transitions, attendance uniqueness |
| Irreversibles | DB migrations and schema, deletes, external sends, academic-year rollover |

**Critical path globs:** not defined yet. Pin them in the repo `CLAUDE.md` when the code layout is
decided, before the first feature.

| | Standard (default) | Critical |
|---|---|---|
| Failing test first | Where practical [judgment] | **Mandatory**, authored by a separate Claude agent (not the implementer), then frozen |
| Review before merge | Self-review + green checks | **Independent adversarial review** by a separate Claude agent; green tests are not the merge gate |
| Concurrency | — | N-parallel-attempt tests: the invariant holds (e.g. one participation per school) |
| Idempotency | — | External side effects take an idempotency key; webhooks dedupe by provider event ID |
| Audit | See "Audit" below | Every state transition leaves an audit trail |
| QA artifacts | The test is the artifact | Story/spec updated in the same session |

Independence (D-017): the agent that writes a critical change's failing tests, and the agent that reviews
it, are separate Claude agents from the implementer, each given the requirements and the code, not the
implementer's conclusions. Codex is not used in this project.

## TypeScript [auto]

TypeScript is approved for the first slice (D-009).

- Enable `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`,
  `noFallthroughCasesInSwitch`. No `@ts-nocheck`.
- No `any`. Wrap a library that returns `any` in one typed adapter.
- No non-null `!` in domain code.
- No unhandled promises: await, return or `.catch()`.

## Tests

- **A failing test is frozen.** Fix the implementation, never the test. The only exception: a separate test author
  (not the implementer) may strengthen a frozen test or fix a test bug, under a recorded ruling, and the file is
  re-frozen (as done once in the first slice, D-017).
- **Every bug gets a regression test.** It isn't fixed until that test is merged and green.
- **Test what's worth testing** [judgment]: domain logic, state transitions, concurrency, anything
  scary to change. Skip glue code, trivial getters and markup snapshots.
- **Required by PRD §7.5:** unit rules, database constraints, API authorization, cross-school and
  cross-municipality isolation, file security, end-to-end journeys (§7.6), Hebrew RTL/mobile checks and
  negative cases. Tests use synthetic data only; the seed may hold the public information approved in
  D-014 (D-015).
- **Run what changed.** While developing and at push: smallest relevant tests, lint on touched files,
  typecheck of the affected package.
- **Full CI** (lint, typecheck, all tests) runs before every push that changes code, and must pass. There is
  one branch, `main`, and a push can be a production deploy (D-013). Otherwise only when the user asks.
- **Design for unit tests.** Business logic is pure functions/services that receive time, randomness, IO
  and DB as inputs. Controllers, handlers and UI stay thin. If a rule can't be tested with plain objects,
  move the logic; don't mock the framework.
- No coverage percentage gates.
- A feature is complete only when its PRD acceptance criteria and relevant tests pass.

## Errors and logging [auto]

- **Fail closed.** A guard that can't determine permission denies.
- **Typed domain errors**, mapped to 4xx in one place.
- **Never swallow an error** to return partial success.
- **No `console.*` in production code.** Use the structured logger.

## Security

- **No secrets in source.** `.env*` git-ignored, secret scanner on every push. A committed secret is an
  immediate hotfix.
- **Parameterised queries only.**
- **Authorization is server-side** on every route, export, search and file download.
- **Session tokens** live in `httpOnly`, `Secure`, `SameSite=Lax` cookies, never localStorage.
- **Escape user-supplied strings** before HTML output. Validate all input on the server.
- **Protected file storage:** no direct unauthorized access to private files.
- **Rate-limit public endpoints**, unauthenticated and auth routes especially.
- **High/critical CVEs block deploy.** Moderate ones become bugs.
- **No student personal information.** Keep sensitive data out of logs.

## Data and correctness

- **No magic constants in business logic.** A business rule change touches exactly one place. Admin-configurable data (event types, supplier categories,
  document categories) is stored data, never a code enum.
- **All user-facing strings live in locale files** (Hebrew). A missing key is a build error.
- **No N+1.** No service or query calls in a loop.
- **A new query on a non-PK column gets its index** in the same migration.
- **Timestamps stored in UTC**, rendered server-side in Asia/Jerusalem (handle DST; no fixed offset). Never trust
  the client clock for a business rule such as a purchase deadline.
- **Database constraints** back the invariants: referential integrity, uniqueness, transactions.
- **Archive, don't delete** referenced records.

## Audit

PRD §5 requires auditing important changes in **all** tiers: actor, action, target, timestamp and
relevant before/after metadata, without copying sensitive data unnecessarily. This overrides the
baseline, which leaves before/after metadata to each project.

## Git

- **Conventional commits** with scope: `feat` `fix` `refactor` `style` `docs` `chore` `i18n` `test`.
- One logical change per commit, on `main`; no other branches (D-013). Branch model: [`devops.md`](devops.md).
- **Green before push** [auto]: lint, typecheck and tests for what changed. No green by skipping.
- **Migrations run on an empty database before tests** [auto]. Schema drift fails.
- Keep the API contract (OpenAPI where applicable) updated with the implementation (PRD §7.4).

## Deliberately not adopted

Don't re-add these by reflex: blanket TDD, coverage gates, symmetric tests for every function, a bug
document before every fix, QA ceremony on standard changes, per-PR SOLID JSDoc, deprecation cycles,
blanket feature flags, single-implementation interfaces, circular-dependency analysis, blocking Core Web
Vitals gates before launch (advisory now, blocking after), Page Object Model for tiny flows, mandatory
plan approval for any task over two files.

Changed from the baseline for this project: trunk-based flow and "full CI at push" are replaced by the
model in [`devops.md`](devops.md).
