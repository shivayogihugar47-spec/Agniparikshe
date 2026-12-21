const express = require('express');
const crypto = require('crypto');

const app = express();
app.use(express.json());

const port = Number(process.env.PORT) || 3000;

// Data lives in memory only and is seeded at startup.
const users = {
  1: { id: 1, username: 'alice', password: 'FAKE-alice-pass-0000' },
  2: { id: 2, username: 'bob', password: 'FAKE-bob-pass-0000' },
};

const orders = {
  101: { id: 101, userId: 1, item: "Alice's laptop", address: '1 Alice Street' },
  102: { id: 102, userId: 2, item: "Bob's phone", address: '2 Bob Road' },
};

const tokens = new Map();

// A tiny in-memory "database" so the route code looks like a real data access.
const db = {
  findUser(username) {
    return Object.values(users).find((u) => u.username === username);
  },
  ordersForUser(userId) {
    return Object.values(orders).filter((o) => o.userId === userId);
  },
  orderById(id) {
    return orders[id];
  },
};

function currentUser(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const userId = tokens.get(token);
  return userId ? users[userId] : undefined;
}

app.get('/health', (req, res) => {
  res.json({ ok: true });
});

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = db.findUser(username);
  if (!user || user.password !== password) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const token = crypto.randomBytes(16).toString('hex');
  tokens.set(token, user.id);
  return res.json({ token });
});

app.get('/my-orders', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  return res.json(db.ordersForUser(user.id));
});

// SAFE: the order is only returned when it belongs to the logged-in user.
app.get('/orders/:id', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  const order = db.orderById(Number(req.params.id));
  if (!order) return res.status(404).json({ error: 'Not found' });
  if (order.userId !== user.id) return res.status(403).json({ error: 'Not allowed' });
  return res.json(order);
});

app.listen(port, '0.0.0.0', () => {
  console.log('orders-api-safe listening on ' + port);
});
