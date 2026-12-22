# Agniparikshe

Agniparikshe is a free, open-source security tool that scans AI-built web applications and reports candidate vulnerabilities honestly.

## Status

| Area | Status | Details |
| --- | --- | --- |
| Website screens | Built | Landing, sign-in, dashboard, scan report, finding details, score history, docs, and roadmap |
| GitHub sign-in | Built | Sign in with a GitHub account to start scans and view your own repositories |
| Scan API | Built | Clones public GitHub repositories and runs the static scanner on the server |
| Static scanner (26 rules) | Built | Exposed secrets, credentials in page content, weak and plaintext passwords, SQL/NoSQL/command injection, XSS, path traversal, SSRF, open redirect, missing login checks, missing admin/role checks, record ownership, mass assignment, CSRF, Supabase row level security, insecure randomness, permissive CORS, debug exposure, secret logging, vulnerable dependencies, and non-existent packages |
| Scoring | Built | Calculates a repository security score from finding severities |
| Docker attack sandbox | In progress | Runs an app on an isolated network with fake users so flaws can be proven |
| Attack runner | Planned | Turns candidate findings into Confirmed findings using sandbox proof |
| Fix generation and pull requests | Planned | Generates fixes for confirmed flaws and opens pull requests for review |
| Safer prompt, rules file, and regression tests | Planned | Helps prevent the same issue from coming back |
| VS Code extension | Planned | Shows security feedback directly inside the editor |
| GitHub App and pull request checks | Planned | Runs automated checks on pull requests |
| Evaluation experiment | Planned | Measures detection quality on AI-generated apps |
| Additional language support | Planned | Expands static analysis beyond current JavaScript and TypeScript rules |

Findings shown by the scanner today are **candidates** found by reading code. A finding becomes **Confirmed** only after an isolated sandbox attack proves it, and that step is still being built.

## How it works

1. **Scan** - reads the repository with the static scanner (built).
2. **Exploit** - attacks an isolated sandbox copy with fake users to prove flaws (planned).
3. **Fix** - prepares targeted code fixes and opens a pull request (planned).
4. **Verify** - re-runs the attack to confirm the fix blocks the flaw (planned).
5. **Immunize** - generates safer prompts, rules files, and regression tests (planned).
6. **Report** - presents the score, findings, and plain-language guidance (built for candidate findings).

## Repository layout

- `apps/web` - Next.js web app, API routes, GitHub sign-in, dashboard, reports, and documentation
- `packages/core` - static security scanner with 26 rules, scoring, and CLI
- `packages/ui` - shared UI components, types, and design tokens
- `fixtures/` - sample repositories used to test scanner rules
- `docs/` - project documentation and team profiles

## Run it locally

### Prerequisites

- Node.js 20 or newer
- `pnpm`
- `git`

### Steps

1. Install workspace dependencies:

   ```bash
   pnpm install
   ```

2. Create your local environment file by copying `apps/web/.env.example` to `apps/web/.env.local`.

3. Fill in these variable names in `apps/web/.env.local` (never commit this file):
   - `AUTH_SECRET` - random string generated locally (see the comment in `apps/web/.env.example`)
   - `AUTH_GITHUB_ID` - Client ID from your GitHub OAuth App
   - `AUTH_GITHUB_SECRET` - Client secret from your GitHub OAuth App

   To create a local GitHub OAuth App: go to GitHub **Settings** -> **Developer settings** -> **OAuth Apps** -> **New OAuth App**, set **Homepage URL** to `http://localhost:3000`, and set **Authorization callback URL** to `http://localhost:3000/api/auth/callback/github`.

4. Start the development server:

   ```bash
   pnpm -C apps/web run dev
   ```

   Do not run `pnpm build` while the dev server is running; they share the `.next` folder and can corrupt each other.

5. Optional checks (with the dev server stopped):

   ```bash
   pnpm -C apps/web run lint
   pnpm -C apps/web run build
   ```

## Run the scanner from the command line

```bash
pnpm --filter @agniparikshe/core run scan -- <folder>
```

## Tests

```bash
pnpm --filter @agniparikshe/core run test
```

## Contributing

- Create a new branch from `main` for your changes.
- Keep pull requests small and focused.
- Never commit `.env` files, secrets, or local lock artifacts.
- Make sure `git config user.email` matches the email verified on your GitHub account.

## Team

See the [docs/team](./docs/team) folder for contributor profiles.
