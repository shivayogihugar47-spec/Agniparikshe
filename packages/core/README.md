# @agniparikshe/core

The first real piece of the Agniparikshe engine: a **static** scanner. It reads a
codebase, applies a small set of rules, and reports **candidate** findings. Nothing
is attacked or proven yet — that comes later.

## What it does

- Walks a project folder (skipping `node_modules`, `.git`, `.next`, `dist`, `build`,
  `coverage`, `.turbo`, `out`, files over 1 MB, and binary files).
- Parses `js`, `jsx`, `ts`, `tsx`, `mjs` and `cjs` into TypeScript ASTs, and reads
  `.sql`, `.json`, `.env*` and `.md` as plain text so rules can inspect them.
- Runs eight rules, scores the project, and prints or exports the result.
- Tools: TypeScript only (plus `vitest`, `tsx` and `@types/node` for development).
  The npm registry check uses the built-in `fetch` (Node 18+); no libraries are added.

## What it does NOT do

- It does **not** prove anything. Every finding is `candidate` until the sandbox
  attack step exists.
- No fix generation, no verification, no taint across files, and the ownership rule
  only follows up to two variable hops inside a single handler.

## Rules

| id | title | CWE | OWASP |
| --- | --- | --- | --- |
| `AGNI-SEC-001` | Exposed Secret | CWE-798 | A02:2021 Cryptographic Failures |
| `AGNI-CRYPTO-001` | Weak Password Handling | CWE-328 | A02:2021 Cryptographic Failures |
| `AGNI-INJ-001` | SQL Injection | CWE-89 | A03:2021 Injection |
| `AGNI-AUTH-001` | Missing Authentication | CWE-306 | A01:2021 Broken Access Control |
| `AGNI-AUTH-002` | Missing Authentication on Next.js Route | CWE-306 | A01:2021 Broken Access Control |
| `AGNI-AUTHZ-001` | Record Fetched by ID Without Checking the Owner | CWE-639 | A01:2021 Broken Access Control |
| `AGNI-RLS-001` | Database Table Without Row Level Security | CWE-284 | A01:2021 Broken Access Control |
| `AGNI-PKG-001` | Package That Does Not Exist on npm | CWE-1357 | A06:2021 Vulnerable and Outdated Components |

Notes on the v0.2 rules:

- `AGNI-AUTH-002` covers Next.js App Router `route.ts` handlers (`GET`, `POST`, `PUT`,
  `PATCH`, `DELETE` under an `app` folder) and `"use server"` Server Actions that reach
  the database with no auth check. Login, signup, health, webhook and similar routes are
  ignored.
- `AGNI-AUTHZ-001` flags a database read/update/delete that filters on an id from the
  request (`req.params.*`, `params.id`, ...) when the same handler never filters by, or
  checks, the current user.
- `AGNI-RLS-001` reads every `.sql` file and flags a `public` table that is never given
  `ENABLE ROW LEVEL SECURITY`, plus policies that allow everyone (`USING (true)`).
- `AGNI-PKG-001` only runs with `--check-registry`. It asks the npm registry whether each
  dependency exists; a 404 is reported, and any other error (500, timeout) is recorded as
  a warning and not reported.

## Severity and score

- `severityFromScore(impact + exploitability)`: 7 = critical, 5 or 6 = high, 4 =
  medium, 3 or less = low.
- Candidate / unconfirmed findings are lowered one level (`lowerOneLevel`).
- `calculateScore(findings)` starts at 100 and subtracts 25 critical, 15 high, 7
  medium, 2 low. Confirmed findings count fully; anything else counts at 40%.
  `ignored` and `fix_verified` findings are skipped. The score never goes below 0.
- All v0.2 findings are `candidate` and use the same formula as v0.1.

## How to run

```bash
# from the repo root
pnpm --filter @agniparikshe/core run scan -- ../../fixtures/vulnerable-shop
pnpm --filter @agniparikshe/core run scan -- ../../fixtures/safe-shop --json
pnpm --filter @agniparikshe/core run scan -- ../../fixtures/nextjs-supabase-shop --check-registry
```

CLI options: `scan <path> [--json] [--out <file>] [--fail-on critical|high|medium|low]
[--check-registry]`. Exit code 1 if any finding is at or above `--fail-on` (default
`high`), 2 for usage errors. `--check-registry` makes one HTTP request per dependency to
`registry.npmjs.org`; it is off by default so tests and offline runs never use the
network.

## Honest limitations

- Static only: nothing is confirmed by an actual attack.
- Taint analysis is single-function and shallow (up to two hops); the ownership rule
  does not follow values across functions or files.
- `AGNI-AUTH-002` / `AGNI-AUTHZ-001` recognise Next.js route handlers and Server Actions
  and Express-style routes (`app.*` / `router.*`); other frameworks are not covered.
- `AGNI-RLS-001` is a text scan of `.sql` files. It may miss RLS enabled from a dashboard
  setting or in a file outside the project, so a finding can be a false alarm.
- Secret detection is heuristic and may miss creative patterns or over-report.
