# orders-api-safe

A tiny Express orders API with its data in memory, used to test the Agniparikshe
sandbox. Two users (`alice`, `bob`) and two orders (101 belongs to alice, 102 belongs
to bob) are seeded at startup.

Routes:

- `GET /health` → `{ ok: true }`
- `POST /login` with `{ "username", "password" }` → `{ token }` or 401
- `GET /my-orders` with `Authorization: Bearer <token>` → the caller's orders, or 401
- `GET /orders/:id` with `Authorization: Bearer <token>` → one order, 401 without a
  token, 404 if missing, 403 `{ "error": "Not allowed" }` when the order is not the
  caller's

Unlike `orders-api-vulnerable`, this app checks that the order belongs to the caller
before returning it, so alice reading bob's order 102 gets 403.

Run it:

```bash
npm install
npm start
```

It listens on `process.env.PORT` or 3000 on `0.0.0.0`. Passwords are obviously fake
(`FAKE-alice-pass-0000`); nothing here talks to a real service.
