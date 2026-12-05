# DevOps and Release Rules

Adapted from `~/Desktop/devRules/devOps.md` (2026-12-01, re-synced 2026-12-02). For this project,
`~/Desktop/devRules` is the source of truth (D-011), **except the branch model**: the owner set one branch,
`main` (D-013, 2026-12-02), which replaces the branch and environment model of devRules and of the global
`devops` skill. Agents still use the skill for its no-loss checks; where it describes any other branch,
environment, promotion step or worktree, this file wins.

## Project facts

**If a row is TBD, ask; never assume.** Hosting rows were checked read-only on Railway on 2026-12-04.

| Fact | Value |
|---|---|
| Git remote | `origin` = https://github.com/MichaelMishaev/NetanyaCommity (**public**) |
| Branches | `main` only, locally and on GitHub (D-013) |
| Hosting platform | Railway ([decision D-001](decision.md)), connected and live: project `NetanyaCommity`, environment `production`, one app service and PostgreSQL 18 |
| Production service and site | Service `NetanyaCommity`, https://hanhaga.netanya.club. Deploys from `main`; build `pnpm run build`, **pre-deploy `pnpm run db:migrate`**, start `pnpm run start`. No CI on GitHub (D-050) |
| Smoke check | Over HTTPS: home, vendors, add form, events, library, protocols and bylaws show their content (a status code alone is not enough); signed-out `/admin` goes to sign-in |
| Watch patterns | None: every push to `main` deploys, documentation included |
| Pre-push gate | Critical changes, see "Pre-push gate"; tooling not installed |
| Release records | [`pre-deploy.md`](pre-deploy.md): deployment ID, revision, checks, waivers, what stayed open |
| Bug tracking | TBD |
| Backup and restore procedure | Daily Railway backups, one restore tried before launch (`pre-deploy.md`). A written restore procedure is TBD |

## Release model

| Branch | Deploys to | Moves when |
|---|---|---|
| `main` | Production (Railway) | The owner says "push" (or "ship it", "deploy"). |

- `main` is the only branch and production is the only deployed environment. Every commit goes on `main`,
  and it is verified locally before a push.
- **Every push to `main` is a production deploy, and it runs pending migrations on the production database.**
  "Push" from the owner is the production approval that PRD §7.7 requires. Never push without it.

## Public repository

Everything committed is public, **history included**: a file removed later can still be read in old commits.

- Never commit secrets, keys, `.env*`, real personal data, contact details, financial documents or live
  production data. The only exception is the public information the owner approved (D-014): committee
  officeholders' names and positions, and the vendors list (business name, address, phone). Sample data for
  tests stays synthetic and is labelled as such.
- Commit author names and emails are public.
- If something sensitive is committed, do not push. If it was pushed, tell the owner at once: rotate the
  secret first, then decide about rewriting history (which needs the owner's explicit approval).

## Rules for every agent

1. Commit on `main`. Do not create other branches or worktrees, locally or on GitHub. Push only when asked.
2. Stage by explicit path, never `git add .` or `-A`. Show the file list before committing.
3. Never commit secrets, `.env*`, keys, build output, dependencies, logs, archives, test reports or
   editor/OS files (`.gitignore` covers the usual ones).
4. Commit as `<type>(<scope>): <desc>` plus the attribution line of the model making the commit.
5. Never `--force`, never rewrite pushed history, never `git reset --hard` over someone's work.
6. Shared checkout: other agents may have uncommitted files. Never stage, stash, reset or clean files you did
   not write.
7. Run focused local checks for each commit and before each push: the related tests, lint on touched files
   and typecheck. They must pass. Do not run the full `pnpm run ci`, and do not add CI on GitHub (D-050).
8. Verify every deploy: success for the pushed SHA, smoke check, and the real affected flow.
9. Never delete or reset production data. Any database deletion needs explicit permission and a verified
   backup.
10. Delegated helpers (Grok, GLM, Jev) are read-only: no commit, push or deploy.
11. **Project (PRD §7.7):** no production deploy, external notification or live personal data without
    approval.

## Push

1. Remove debug output and orphaned imports. Commit.
2. Code changes: run the focused local checks (rule 7); critical changes also pass the pre-push gate.
3. `git fetch origin`. If `origin/main` moved, `git pull --rebase origin main` (this rewrites only your
   unpushed commits), then rerun the checks the rebase touched.
4. If the push deletes files or removes code, run the no-loss check (below) first.
5. `git push origin main`. Fast-forward only. Rejected means `main` moved: go back to step 3. Never
   `--force`.
6. Wait for the deploy of the pushed SHA, run the smoke check and read-only production checks, exercise the
   changed flow, and record SHA and deployment IDs in `pre-deploy.md`.
7. Report: SHA, checks and results, deploy state.

## Pre-push gate

Mandatory when a push touches money, tenant isolation, auth/RBAC, concurrency or migrations, or another
critical area in [`dev-rules.md`](dev-rules.md).

1. Run scoped verification and record commands and results.
2. Independent read-only adversarial review. Any finding, or a failed or unusable review, means **red**: do
   not push.
3. Waiving a finding is the owner's decision, recorded. Never commit review output folders.

## Deletion and no-loss check

Applies to deleting tracked files or folders, a commit or push that removes files or code, and discarding
uncommitted or untracked work.

1. Produce the exact plan: the files and changes that will go away.
2. A separate read-only verifier on the strongest model checks that each one has an identical or newer
   copy in a commit, and answers `NO LOSS`, `LOSS FOUND` or `COULD NOT VERIFY`. Proceed only on `NO LOSS`.
3. Uncommitted work is committed before it is deleted, so history keeps it (as done for D-012).

## Incidents and rollback

1. Get the real error first (logs, stack trace, route, first timestamp) and compare with deploy history.
2. Reproduce locally with a failing test. Production data is read-only.
3. Clear small cause: fix with a test. Migration: compensating migration. Unclear: **revert first**
   (`git revert <sha>`, never a history rewrite). Data corruption: assess scope and escalate.
4. Push the fix or revert to `main` (the owner's go is still required), verify the deploy, and watch logs
   for 5 minutes.
5. Record the bug and any monitoring gap.
