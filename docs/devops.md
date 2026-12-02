# DevOps and Release Rules

Adapted from `~/Desktop/devRules/devOps.md` (2026-12-01, re-synced 2026-12-02). For this project,
`~/Desktop/devRules` is the source of truth (owner, 2026-12-02). Agents also follow the global `devops` skill
(`~/.agents/skills/devops/`) for its steps and cleanup scripts. Where the skill disagrees with `devRules` or
this file, this project follows `devRules`. Known difference: the skill runs full CI only on request; here it
is required before `main` moves. This file records the project's facts and summarises the model.

## Project facts

Fill these in before the first push. **If a row is TBD, ask; never assume.**

| Fact | Value |
|---|---|
| Git remote that deploys | TBD (local repository only, no remote) |
| QA branch | `develop` (proposed) |
| Production branch | `main` (proposed) |
| Hosting platform | Railway ([decision D-001](decision.md)) |
| QA services and site | TBD |
| Production services and site | TBD |
| Smoke check | TBD |
| Watch patterns | TBD |
| Merge gate | Critical changes, see "Merge gate"; tooling not installed |
| Release records | TBD |
| Bug tracking | TBD |
| Backup and restore procedure | TBD |

## Release model

| Branch | Deploys to | Moves when |
|---|---|---|
| `develop` | QA | The user says "push" or "ship it". Production is untouched. |
| `main` | Production | Only on explicit production words ("release to prod", "merge to main"). Fast-forward to the QA-verified commit. |

Anything that doesn't clearly name production means `develop` only; ask before touching `main`.

## Rules for every agent

1. Work on a feature branch, ideally in a worktree. Never commit directly on `develop` or `main`. Push
   only when asked.
2. Stage by explicit path, never `git add .` or `-A`. Show the file list before committing.
3. Never commit secrets, `.env*`, keys, build output, dependencies, logs, archives, test reports or
   editor/OS files. Create `.gitignore` with the first commit.
4. Commit as `<type>(<scope>): <desc>` plus the attribution line of the model making the commit.
5. Fast-forward only. Never `--force`, never rewrite `develop` or `main`, no merge commits on `main`.
6. Production gets exactly what QA verified, including everything else in `main..<sha>`.
7. Run focused checks only. Full CI runs when promoting `develop` to `main`; commits, pushes and QA deploys
   do not run it.
8. Verify every deploy: success for the pushed SHA, smoke check, and the real affected flow.
9. Never delete or reset QA or production data as part of a release. Any database deletion needs explicit
   permission; production also needs a verified backup.
10. Delegated helpers (Grok, GLM, Jev) are read-only: no commit, push, merge or deploy.
11. **Project (PRD §7.7):** no production deploy, external notification or live personal data without
    approval.

## Environments

- QA and production build from the same repository; services track their branch with auto-deploy.
- QA is permanent and isolated: its own database and file storage, synthetic data only.
- Keep QA build/start settings identical to production unless the user decides otherwise.
- Create `develop` and wire environments only with the user's approval.

## Push to QA

1. Remove debug output and orphaned imports. Run focused tests, lint and typecheck.
2. Commit.
3. `git fetch <remote>`; if `develop` moved, rebase your own feature branch and rerun affected checks.
4. If the diff deletes files or removes code, run the no-loss check first.
5. `git push <remote> HEAD:develop`.
6. Wait for each service: `SUCCESS` or `SKIPPED` (unwatched files only). Investigate `FAILED`.
7. Smoke check, then exercise the changed flow with synthetic data.
8. Report SHA, deployment IDs and states, checks and results, and that production is unchanged.

## Promote to production

Only on the user's explicit words.

1. Record the QA-verified SHA.
2. List `git log --oneline <remote>/main..<sha>`. If any commit wasn't verified on QA, stop and ask.
3. Run full CI on that SHA; it must pass. Critical commits also need a green merge gate.
4. Check `git merge-base --is-ancestor <remote>/main <sha>`, then `git push <remote> <sha>:main`.
5. Watch deploys, run read-only production checks, record SHA and deployment IDs.
6. Clean up the worktree.

**Emergency fix** (explicit go only, recorded): branch from `<remote>/main`, fix or revert, run focused
checks (plus the gate if critical), push to `main`, verify, then merge `main` back into `develop` and
verify on QA.

## Merge gate

Mandatory when the diff or release range touches money, tenant isolation, auth/RBAC, concurrency or
migrations; also any other critical area in [`dev-rules.md`](dev-rules.md).

1. Fetch; never run on `main`; rebase if `main` isn't an ancestor (never auto-rebase a money path).
2. Run scoped verification and record commands and results.
3. Independent read-only adversarial review. Any finding, or a failed or unusable review, means **red**.
4. The gate never merges; it prints the commands. Waiving a finding is a human decision, recorded. Never
   commit review output folders.

## Deletion and cleanup

Applies to removing worktrees, branches, tracked files or uncommitted work.

1. Produce the exact plan (dry run).
2. A separate read-only verifier on the strongest model answers `NO LOSS`, `LOSS FOUND` or
   `COULD NOT VERIFY`. Proceed only on `NO LOSS`.
3. Clean up only a worktree you created or used. If the dry run lists uncommitted files you did not
   write, stop.
4. Use the skill's scripts, never `git worktree remove` (it deletes ignored files such as `.env.local`)
   or `git branch -D`:

```bash
bash ~/.agents/skills/devops/scripts/cleanup-worktree.sh <worktree-path> <remote>/develop   # add --apply after NO LOSS
bash ~/.agents/skills/devops/scripts/cleanup-branch.sh <branch> <remote>/develop           # add --apply after NO LOSS
```

Remote branches are deleted only when the user asks. Restore steps are in the skill.

## Incidents and rollback

1. Get the real error first (logs, stack trace, route, first timestamp) and compare with deploy history.
2. Reproduce locally with a failing test. Production data is read-only.
3. Clear small cause: hotfix with a test. Migration: compensating migration. Unclear: **revert first**.
   Data corruption: assess scope and escalate.
4. Ship through the emergency path (production) or the QA path. Watch logs for 5 minutes.
5. Record the bug and any monitoring gap.
