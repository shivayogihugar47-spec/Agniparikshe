# @agniparikshe/core

The first real piece of the Agniparikshe engine: a **static** scanner. It reads a
codebase, applies a small set of rules, and reports **candidate** findings. Nothing
is attacked or proven yet — that comes later.

## What v0.1 does

- Walks a project folder (skipping `node_modules`, `.git`, `.next`, `dist`, `build`,
  `coverage`, `.turbo`, `out`, files over 1 MB, and binary files).
- Parses `js`, `jsx`, `ts`, `tsx`, `mjs` and `cjs` into TypeScript ASTs.
- Runs four rules, scores the project, and prints or exports the result.
- Tools: TypeScript only (plus `vitest`, `tsx` and `@types/node` for development).

## What v0.1 does NOT do

- It does **not** prove anything. Every finding is `candidate` until the sandbox
  attack step exists.
- No fix generation, no verification, no Next.js route handlers, no taint across
  functions or files.

## Rules

| id | title | CWE | OWASP |
| --- | --- | --- | --- |
| `AGNI-SEC-001` | Exposed Secret | CWE-798 | A02:2021 Cryptographic Failures |
| `AGNI-CRYPTO-001` | Weak Password Handling | CWE-328 | A02:2021 Cryptographic Failures |
| `AGNI-INJ-001` | SQL Injection | CWE-89 | A03:2021 Injection |
| `AGNI-AUTH-001` | Missing Authentication | CWE-306 | A01:2021 Broken Access Control |

## Severity and score

- `severityFromScore(impact + exploitability)`: 7 = critical, 5 or 6 = high, 4 =
  medium, 3 or less = low.
- Candidate / unconfirmed findings are lowered one level (`lowerOneLevel`).
- `calculateScore(findings)` starts at 100 and subtracts 25 critical, 15 high, 7
  medium, 2 low. Confirmed findings count fully; anything else counts at 40%.
  `ignored` and `fix_verified` findings are skipped. The score never goes below 0.

## How to run

```bash
# from the repo root
pnpm --filter @agniparikshe/core run scan -- ../../fixtures/vulnerable-shop
pnpm --filter @agniparikshe/core run scan -- ../../fixtures/safe-shop --json
```

CLI options: `scan <path> [--json] [--out <file>] [--fail-on critical|high|medium|low]`.
Exit code 1 if any finding is at or above `--fail-on` (default `high`), 2 for usage
errors.

## Honest limitations

- Static only: nothing is confirmed by an actual attack.
- Taint analysis is single-function and shallow (up to two hops).
- Only Express-style routes (`app.*` / `router.*`) are checked; Next.js route
  handlers are not covered yet.
- Secret detection is heuristic and may miss creative patterns or over-report.
