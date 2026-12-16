# Real scanner (server side)

This folder connects the website to the real `@agniparikshe/core` scanner. It is
used only when `NEXT_PUBLIC_USE_MOCK=false`; sample data stays the default.

## How the flow works

1. `POST /api/scans` validates the GitHub URL (`repo-url.ts`) and the ownership
   confirmation, then creates a scan with status `queued` and returns it.
2. `runner.ts` starts the scan in the background so the HTTP response returns
   immediately. It sets the status to `scanning`, makes a temporary folder under
   the OS temp directory, clones the repository (`clone.ts`), runs
   `scanProject`, and finally deletes the temporary folder.
3. The result is stored by `store.ts` and read back by the other routes
   (`/api/scans`, `/api/scans/[id]`, `/api/scans/[id]/findings`,
   `/api/findings/[id]/ignore`, `/api/repos/[slug]/history`, `/api/health`).

## The temporary file store

Scans are JSON files in `.data/scans/` (git-ignored). Writes are atomic: the
file is written to a temporary name and then renamed. Scan ids look like
`scan-<timestamp>-<8 hex>` and are validated before any disk access. A scan
still in `scanning` or `queued` after 10 minutes is reported as failed
("This scan was interrupted. Please start it again.") because a restart loses
running work.

## Limits

- Clone: `execFile` (no shell), `--depth 1`, 60 second timeout, at most 200 MB
  and 20000 files (the `.git` folder is not counted). Different limits give
  plain error messages; raw git output is never shown to the user.
- Concurrency: at most 2 scans running at once and 1 per owner; extra requests
  get HTTP 429.
- No temporary path is ever stored: finding file paths are relative.

## Honest limitations

- Background work is lost when the server restarts.
- Public repositories only (no credentials are used).
- Attack verification and automatic fixes are not built yet.
- This design needs git and a writable disk, so it cannot run on a serverless
  host.
