# Repository Guidelines

## Project Structure

Netanya Parents Committee Platform is a public, Hebrew-first site for citywide and school parent committees. This checkout contains planning documents. Source, test, and asset directories will be defined during scaffolding.

- [docs/decision.md](docs/decision.md): read first; it overrides the PRD. The site is public, visitors only read, and only the password-protected admin changes data (D-010).
- [docs/design.md](docs/design.md) is the interface specification.
- [docs/PRD.md](docs/PRD.md) defines scope, feature IDs F01–F09, and acceptance criteria. Use §9 to identify decisions that still need confirmation.
- [docs/dev-rules.md](docs/dev-rules.md) defines implementation, security, and testing rules. [docs/devops.md](docs/devops.md) covers Git and releases.
- [docs/uiux/README.md](docs/uiux/README.md) and the [UX checklist](docs/uiux/ux-checklist.md) guide screen design and verification.

## Build, Test, and Development Commands

The interface stack (D-004) and, for the first slice, TypeScript, pnpm, ESLint and Vitest (D-009) are approved. Propose other stack choices before using them. Once tooling is in place, record the exact commands for local startup, builds, lint, type checking, and running a single test.

## Coding and UI Conventions

Follow the chosen formatter and match surrounding code. Keep business rules in testable services and keep handlers and UI thin. Trace changes to a PRD feature ID and update migrations and API contracts with the implementation.

Build Hebrew, RTL, mobile-first screens with keyboard access. Enforce municipality and school scopes on the server, including for search, exports, and file downloads. Preserve academic-year history and archive referenced records. Tests use synthetic data; the seed may hold the D-014 public information, and keep credentials and sensitive data out of source and logs.

## Testing

Add regression tests for bugs. Cover domain rules, database constraints, authorization and isolation, protected files, and the end-to-end journeys in PRD §7.6. Include denied-access cases and Hebrew RTL checks on mobile. Run focused tests, lint, and type checks for the affected area. Vitest and Playwright are the test tools; naming conventions are pending scaffolding. There is no coverage percentage gate. Critical changes require a reviewer-authored failing test and independent review under the development rules.

## Commits and Pull Requests

Commit on `main`, the only branch (D-013); do not create other branches. Use scoped Conventional Commits such as `docs(guidelines): add contributor guide`. The repository is public: never commit secrets or real personal data. The only exception is the public information approved in D-014 (officeholders' names and positions, the vendors list). Push only when the owner says so, because a push to `main` can deploy production; follow [`docs/devops.md`](docs/devops.md).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
