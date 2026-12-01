# Decision Log

Newest first. A decision here overrides conflicting proposals in `PRD.md` and `tech-stack.md`.

## D-002 — No user login; admin uses a password only (2026-12-01)

**Decided by the owner.** There are no user accounts or user login. Only the admin area is protected,
by a password. This replaces the Google sign-in proposal in `tech-stack.md`.

**Open: these PRD requirements depend on knowing who is acting.** Do not implement the affected areas
until each is answered.

| PRD requirement | Question |
|---|---|
| Private platform, verified representatives only (§1, §2) | Who can read the site: anyone, or only people with a link or shared code? |
| Restricted contacts and financial documents (§2, F08) | Are they visible to the admin only? |
| Representative and chairperson actions: recommend, review, purchase, attendance, school editing (§2, F04–F07) | Does the admin enter everything, or can visitors write? |
| School-scoped permissions (§2, F06) | How is a school stopped from changing another school's data? |
| Review authorship, audit actor (F04, §5) | Is a typed, unverified name acceptable? |
| Expired memberships lose access (F02, F09) | No longer enforceable without identity. |
| Per-user notifications (§5) | Who receives them? |

Required whatever the answers: the password is stored only as a hash in server configuration, never in
Git; the login route is rate-limited; sessions use `httpOnly`, `Secure`, `SameSite=Lax` cookies.

## D-001 — Hosting on Railway (2026-12-01)

**Decided by the owner.** QA and production run on Railway under the model in `devops.md`. The region,
services, database, file storage and backup setup are not decided.
