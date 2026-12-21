# orders-api-vulnerable

DELIBERATELY VULNERABLE. This app is only used to test the Agniparikshe sandbox.
Do not copy this code into anything real.

A tiny Express orders API with its data in memory. Two users (`alice`, `bob`) and
two orders (101 belongs to alice, 102 belongs to bob) are seeded at startup.

Routes:

- `GET /health` → `{ ok: true }`
- `POST /login` with `{ "username", "password" }` → `{ token }` or 401
- `GET /my-orders` with `Authorization: Bearer <token>` → the caller's orders, or 401
- `GET /orders/:id` with `Authorization: Bearer <token>` → one order, or 401

The bug: `GET /orders/:id` returns **any** order to **any** logged-in user. There is
no check that the order belongs to the caller, so alice can read bob's order 102.

Run it:

```bash
npm install
npm start
```

It listens on `process.env.PORT` or 3000 on `0.0.0.0`. Passwords are obviously fake
(`FAKE-alice-pass-0000`); nothing here talks to a real service.
