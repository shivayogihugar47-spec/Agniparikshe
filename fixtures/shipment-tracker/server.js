// DELIBERATELY VULNERABLE: used to test Agniparikshe auto-discovery. Do not copy.
// This fixture has NO agniparikshe.attack.json on purpose, so the attack step
// must find the signup/login/create routes and the vulnerable route by itself.
const express = require('express');
const crypto = require('crypto');

const app = express();
app.use(express.json());

const port = Number(process.env.PORT) || 3000;

// Data lives in memory only and starts empty.
const users = {};
const sessions = new Map();
const shipments = {};
let nextShipmentId = 1;

// A tiny in-memory "database" so the route code looks like a real data access.
const db = {
  createUser(username, password) {
    users[username] = { username, password };
    return users[username];
  },
  findUser(username) {
    return users[username];
  },
  createShipment(data) {
    const id = String(nextShipmentId++);
    shipments[id] = { id, ...data };
    return shipments[id];
  },
  shipmentById(id) {
    return shipments[id];
  },
  shipmentsFor(username) {
    return Object.values(shipments).filter((shipment) => shipment.owner === username);
  },
};

function currentUser(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const username = sessions.get(token);
  return username ? users[username] : undefined;
}

app.get('/health', (req, res) => {
  res.json({ ok: true });
});

app.post('/signup', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'username and password are required' });
  }
  if (db.findUser(username)) {
    return res.status(409).json({ error: 'That account already exists' });
  }
  db.createUser(username, password);
  return res.status(201).json({ username });
});

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = db.findUser(username);
  if (!user || user.password !== password) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const token = crypto.randomBytes(16).toString('hex');
  sessions.set(token, username);
  return res.json({ token });
});

app.post('/shipments', (req, res) => {
  const user = currentUser(req);
  const { item, destination, address } = req.body || {};
  const shipment = db.createShipment({
    owner: user ? user.username : null,
    item: item || 'Parcel',
    destination: destination || 'Nowhere',
    address: address || '1 Test Street',
  });
  return res.status(201).json(shipment);
});

app.get('/my-shipments', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  return res.json(db.shipmentsFor(user.username));
});

// VULNERABLE: any caller can read any shipment by id. There is no login check
// and no owner check.
app.get('/shipments/:id', (req, res) => {
  const shipment = db.shipmentById(req.params.id);
  if (!shipment) return res.status(404).json({ error: 'Not found' });
  return res.json(shipment);
});

app.listen(port, '0.0.0.0', () => {
  console.log('shipment-tracker listening on ' + port);
});
