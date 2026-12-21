# @agniparikshe/attack

The proof step of Agniparikshe. The scanner makes *candidates*; this package
logs in as the app's own fake test users, sends a few safe requests at the app
**inside the Docker sandbox** of `@agniparikshe/sandbox`, and turns a candidate
into a **Confirmed** or **Unconfirmed** finding with a masked proof trace.

It never touches a real account and never talks to any address other than the
sandboxed app copy.

## What it does

- Reads an `agniparikshe.attack.json` file that names two fake test users, the
  login route, and one or more resources.
- Runs four deterministic read-only recipes per resource.
- Records each request/response as a trace step with secrets masked and bodies
  truncated. The decision is made by plain code (`checker.ts`), never by an AI.
- Builds an "immunize" bundle for a confirmed finding: plain user actions, a
  safer prompt, a `.cursorrules` file and a ready-to-run regression test.

## Config format

```json
{
  "version": 1,
  "name": "orders-api",
  "port": 3000,
  "healthPath": "/health",
  "users": [
    { "name": "alice", "username": "alice", "password": "FAKE-alice-pass-0000" },
    { "name": "bob", "username": "bob", "password": "FAKE-bob-pass-0000" }
  ],
  "login": { "path": "/login" },
  "auth": { "header": "Authorization", "scheme": "Bearer" },
  "resources": [
    {
      "name": "order",
      "path": "/orders/{id}",
      "ownedIds": { "alice": ["101"], "bob": ["102"] },
      "sensitiveFields": ["item", "address"]
    }
  ]
}
```

These credentials must be **fake test users the app seeds itself**. The app is
only ever reached inside the sandbox, with these throwaway accounts.

`validateConfig` never throws; it returns `{ ok: true, config }` or
`{ ok: false, error }` with a plain message.

## The four recipes

- **cross-user-read** (candidate rule `AGNI-AUTHZ-001`): one user reads their own
  record (the baseline), then the other user reads it with their token. Both
  directions are tried and it stops at the first leak.
- **cross-user-list-read** (candidate rule `AGNI-AUTHZ-001`): the attacker asks
  for the whole collection (the resource path without its `{id}`) and the
  response is checked for the other user's private values.
- **no-login-read** (candidate rules `AGNI-AUTH-001`, `AGNI-AUTH-002`): the
  owner's record is requested again with no login at all.
- **invalid-token-read** (candidate rules `AGNI-AUTH-001`, `AGNI-AUTH-002`): the
  owner's record is requested again with a token the app never issued, which
  proves whether the login is really checked.

A leak means the attacker received the owner's private data. If the app refuses
the request (for example `HTTP 403`), the result is BLOCKED.

## Run it

```bash
# from the repo root
pnpm --filter @agniparikshe/attack run attack -- ../../fixtures/orders-api-vulnerable
pnpm --filter @agniparikshe/attack run attack -- ../../fixtures/orders-api-safe
```

Each recipe prints `CONFIRMED` or `BLOCKED`, the plain checker message and the
trace step descriptions. Exit code `0` when it ran, `1` for config or sandbox
errors, `2` for usage errors.

```bash
pnpm --filter @agniparikshe/attack run typecheck
pnpm --filter @agniparikshe/attack run test
```

## Honest limits

- Needs a valid `agniparikshe.attack.json`; without one, nothing is attacked.
- Only deterministic recipes are implemented; there is no AI planning of an
  attack from the source code yet.
- The checker is plain code: it compares responses, it does not reason.
- Fix generation and re-attack verification (proving a fix) are future work.
- Docker must be installed and running on the machine that runs the attack.
