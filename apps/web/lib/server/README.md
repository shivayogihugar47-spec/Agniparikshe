# Real scanner (server side)

This folder connects the website to the real `@agniparikshe/core` scanner and the
`@agniparikshe/attack` attack engine. This is the default; sample data is used
only when `NEXT_PUBLIC_USE_MOCK=true`.

## How the flow works

1. `POST /api/scans` validates the GitHub URL (`repo-url.ts`) and the ownership
   confirmation, then creates a scan with status `queued` and returns it.
2. `runner.ts` starts the scan in the background so the HTTP response returns
   immediately. It sets the status to `scanning`, makes a temporary folder under
   the OS temp directory, clones the repository (`clone.ts`), runs
   `scanProject`, then runs the attack phase (`attack-phase.ts`) and finally
   deletes the temporary folder.
3. The result is stored by `store.ts` and read back by the other routes
   (`/api/scans`, `/api/scans/[id]`, `/api/scans/[id]/findings`,
   `/api/findings/[id]/ignore`, `/api/repos/[slug]/history`, `/api/health`).

## The attack phase

`attack-phase.ts` runs after the static scan and before the clone is deleted.
It looks for up to 3 `agniparikshe.attack.json` files inside the clone (skipping
`node_modules`, `.git` and files over 100 KB) and, when Docker is available, runs
`@agniparikshe/attack` for each one **inside the Docker sandbox only**. Attack
results are mapped back to the static findings:

- An exploit that succeeded turns the matching finding into `confirmed`, with a
  masked proof trace and an immunize patch (safer prompt, rules file and a
  regression test).
- An exploit that was blocked turns it into `unconfirmed`, with the trace.
- A finding with no attack stays a `candidate`.

When a repo has **no** valid config, the phase tries auto-discovery instead: for
each auth-related finding (`AGNI-AUTHZ-001`, `AGNI-AUTH-001`, `AGNI-AUTH-002`) it
starts one sandbox for that finding's app, finds the signup/login/create routes in
the source, creates two fake accounts with random usernames and passwords, and
runs the same recipes. Findings are grouped by app (monorepo aware) and discovery
runs at most once per app, with a 90 second cap per app. A finding that could not
be checked automatically stays a `candidate` and gets one short, honest line added
to its `whyDangerous` field. Invalid configs are only reported as a plain warning
(never with a path). After the phase the counts and the score are recomputed, and
the scan status returns to `completed`. No server path, container log or raw
Docker output is ever stored.

## The temporary file store

Scans are JSON files in `.data/scans/` (git-ignored). Writes are atomic: the
file is written to a temporary name and then renamed. Scan ids look like
`scan-<timestamp>-<8 hex>` and are validated before any disk access. A scan
still in `scanning` or `queued` after 15 minutes is reported as failed
("This scan was interrupted. Please start it again.") because a restart loses
running work.

## Limits

- Clone: `execFile` (no shell), `--depth 1`, 60 second timeout, at most 200 MB
  and 20000 files (the `.git` folder is not counted). Different limits give
  plain error messages; raw git output is never shown to the user.
- Concurrency: at most 2 scans running at once and 1 per owner; extra requests
  get HTTP 429.
- Attack phase: only one attack runs at a time on the server. A second scan
  skips the attack with a plain warning (findings stay candidates).
- No temporary path is ever stored: finding file paths are relative.

## Honest limitations

- Background work is lost when the server restarts.
- Public repositories only (no credentials are used).
- Attacks run with an app's `agniparikshe.attack.json` when present, or by
  auto-discovery when it is not, and only the deterministic recipes are run. AI
  planning, fix generation and re-attack verification of a fix are not built yet.
- Docker must be running on the server; without it the attack phase is skipped.
- This design needs git, Docker and a writable disk, so it cannot run on a
  serverless host.
