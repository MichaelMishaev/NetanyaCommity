# Admin Login and Retro Bylaws Page Implementation Plan

> **For agentic workers:** executed natively in one session (chosen by Claude under D-030). Steps use checkbox syntax.

**Goal:** a password-only admin area that fails closed, and the `/bylaws` page restyled as the approved retro mock.

**Architecture:** pure functions in `src/server/admin/` (config, password hash, signed session token, login attempt)
take time and config as inputs; a thin server layer (cookie guard, server actions, two pages) calls them. The bylaws
page keeps its data and components and gains a CSS module.

**Tech Stack:** Next.js 16 App Router, Node `crypto` (scrypt, HMAC), Vitest, Playwright. No new dependency.

**Spec:** `docs/admin.md` (§4.1, §4.6 retro page), `docs/decision.md` D-002, D-010, D-029, D-030.

## Global Constraints

- Password stored only as a hash in server configuration, never in Git (D-002).
- Session cookie `httpOnly`, `Secure`, `SameSite=Lax` (D-002). Login rate-limited.
- Fail closed: missing or malformed configuration means nobody can sign in and no session is accepted.
- All user-facing strings in `src/locales/he/`. Hebrew, RTL, 320px first. Targets 44px or more.
- No `any`, no `console.*`. Auth is critical (`dev-rules.md`): a separate agent writes the failing tests, which are
  then frozen, and a separate agent reviews.
- Another session is editing this repository: do not touch the home page, leadership code, mocks or `globals.css`.
- Nothing is committed, pushed or deployed.
- Existing tests, including `tests/e2e/bylaws.spec.ts`, pass unchanged.

## Review Focus

- `$` in an env value is expanded by Next: the stored hash must not contain `$` (test in Task 1).
- A token that is malformed, empty, expired, tampered with, or signed before a password change is refused (Task 1).
- A very long password (10 000 characters) is refused without hashing it (Task 1).
- A visitor who requests `/admin` without a session sees no admin content, also with JavaScript off (Task 2).
- At 320px the retro page does not scroll sideways, including the long blank lines of the declarations (Task 3).

---

### Task 1: Admin core (critical)

**Files:** create `src/server/admin/{config,password,session,login}.ts` and their `*.test.ts`; modify
`src/server/rate-limit.ts` (optional third argument).

**Interfaces (Produces):**
- `config.ts`: `type AdminConfig = { passwordHash: string; sessionSecret: string }`;
  `readAdminConfig(env: Record<string, string | undefined>): AdminConfig | null`. Reads `ADMIN_PASSWORD_HASH` and
  `ADMIN_SESSION_SECRET`; null unless the hash has the stored format and the secret has at least 32 characters.
- `password.ts`: `MIN_PASSWORD_LENGTH = 6` (12 until D-031); `MAX_PASSWORD_LENGTH = 200`;
  `hashPassword(password: string): Promise<string>` returning `scrypt:<salt base64url>:<64-byte key base64url>`
  (random 16-byte salt; throws outside the length limits);
  `isPasswordHash(value: string): boolean`; `verifyPassword(password: string, stored: string): Promise<boolean>`
  (constant-time compare; false for any malformed input or a password over the maximum; a failure of scrypt
  itself is thrown, not reported as a wrong password).
- `session.ts`: `SESSION_COOKIE = 'admin_session'`; `SESSION_MS = 12 * 60 * 60 * 1000`;
  `createSessionToken(config: AdminConfig, nowMs: number): string`;
  `verifySessionToken(token: string | undefined, config: AdminConfig, nowMs: number): boolean`. The token carries its
  expiry and an HMAC-SHA256 whose key depends on both the secret and the password hash, so changing the password ends
  every session. Valid while `nowMs < expiry`.
- `login.ts`: `LOGIN_MAX_ATTEMPTS = 5`;
  `type LoginResult = { kind: 'ok'; token: string; expiresAtMs: number } | { kind: 'wrong' } | { kind: 'rate_limited' } | { kind: 'unconfigured' }`;
  `attemptLogin(input: { password: string; clientKey: string; nowMs: number; config: AdminConfig | null }): Promise<LoginResult>`.
  At most 5 attempts per client in the 10-minute window of `rateLimit`, right or wrong; the sixth is `rate_limited`
  even with the right password. `unconfigured` when config is null. Login attempts do not use up vendor-save writes.
- `rate-limit.ts`: `rateLimit(key: string, nowMs: number, max?: number): boolean`; default unchanged.

- [ ] A separate agent writes the failing tests from this block and the spec; run them, expect failure.
- [ ] Implement; `corepack pnpm test:unit` passes with the new tests unchanged.

### Task 2: Admin screens (critical)

**Files:** create `src/server/admin/{guard,actions,hash-cli}.ts`, `src/locales/he/admin.ts`,
`src/components/admin/LoginForm.tsx`, `src/app/admin/page.tsx`, `src/app/admin/login/page.tsx`,
`tests/e2e/admin.spec.ts`; modify `package.json` (`admin:hash` script), `.env.example`, `playwright.config.ts`
(test-only password hash and secret in `webServer.env`), `CLAUDE.md` (critical glob `src/server/admin/**`).

**Interfaces:**
- Consumes: Task 1; `clientKey(headers)` from `src/server/rate-limit.ts`.
- Produces: `isAdmin(): Promise<boolean>` and `requireAdmin(): Promise<void>` (redirects to `/admin/login`) in
  `guard.ts`; every later admin page **and every write action** calls `requireAdmin()` itself.
  `signInAction(prev: LoginState, formData: FormData): Promise<LoginState>`, `signOutAction(): Promise<void>`;
  `type LoginState = { status: 'idle' | 'wrong' | 'rate_limited' | 'unconfigured' }`. The password is never returned
  in the state. Success sets the cookie (`path: '/'`, expiry = token expiry, `secure` in production) and redirects to
  `/admin`.

Copy (`src/locales/he/admin.ts`): title "כניסת מנהל"; field "סיסמה"; submit "כניסה"; wrong "הסיסמה שגויה.";
rate_limited "יותר מדי ניסיונות. נסו שוב בעוד כמה דקות."; unconfigured "הכניסה לניהול עדיין לא הוגדרה בשרת.";
admin title "ניהול"; admin note "מסכי העריכה יתווספו כאן."; sign out "יציאה". Both pages are `noindex`.

- [ ] Browser tests: `/admin` redirects to the login; a wrong password shows the message and sets no cookie; the right
  one opens "ניהול"; "יציאה" ends the session; the redirect holds with JavaScript off; no sideways scroll. The
  signed-in journey skips WebKit, which refuses a `Secure` cookie on `http://localhost`. Each test sends its own
  `X-Forwarded-For` so the limit does not leak between tests.
- [ ] Implement; `corepack pnpm playwright test tests/e2e/admin.spec.ts` passes.
- [ ] A separate agent reviews the critical diff; fix what it confirms, each with a test.

### Task 3: Retro bylaws page (standard)

**Files:** create `src/app/bylaws/retro.module.css`; modify `src/app/bylaws/page.tsx`.

Follow `docs/uiux/mockups/bylaws-retro.html`: desk, paper sheets, Frank Ruhl Libre and Cousine via
`next/font/google`, cover with the "העתק לקריאה" stamp (string in `src/locales/he/bylaws.ts`), table of contents with
dot leaders in place of the chips, red chapter kicker and clause markers, reduced-motion off. Keep what the existing
browser tests read: the nav "פרקי התקנון" whose links are exactly the chapter titles, `section#bylaws-<id>` with one
`h2`, the footer links, the top bar's back link.

- [ ] `corepack pnpm playwright test tests/e2e/bylaws.spec.ts` passes unchanged; screenshot at 320 and 375px.

### Final

- [ ] `corepack pnpm ci`; `corepack pnpm test:e2e` (report any failure outside this plan's files).
- [ ] Update `docs/admin.md` §2 and `docs/flow.md` with what is built.

## Not in this plan

Editing screens (leadership, schools, events, protocols) and upload with R2 and GPT: each gets its own plan, and the
last needs the owner's keys.
