const express = require('express');
const { requireAuth, requireAdmin } = require('./middleware/auth');
const { db } = require('./db');
const userRoutes = require('./routes/users');
const signupRoutes = require('./routes/signup');

const app = express();
app.use(express.json());

// Auth middleware protects every data route, and lookups are scoped to the user.
app.get('/orders/:id', requireAuth, async (req, res) => {
  const order = await db.orders.findOne({ id: req.params.id, userId: req.user.id });
  res.json(order);
});

// Admin route is protected by both authentication and a role check.
app.get('/admin/users', requireAuth, requireAdmin, async (req, res) => {
  const users = await db.users.findMany({});
  res.json(users);
});

app.use('/users', requireAuth, userRoutes);
app.use('/auth', signupRoutes);

module.exports = app;
