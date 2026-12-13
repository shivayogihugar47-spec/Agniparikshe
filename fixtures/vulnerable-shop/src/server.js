const express = require('express');
const { db } = require('./db');
const userRoutes = require('./routes/users');
const signupRoutes = require('./routes/signup');

const app = express();
app.use(express.json());

// No auth middleware: anyone can read any order.
app.get('/orders/:id', async (req, res) => {
  const order = await db.orders.findOne({ id: req.params.id });
  res.json(order);
});

// No auth middleware: admin data is public.
app.get('/admin/users', async (req, res) => {
  const users = await db.users.findMany({});
  res.json(users);
});

app.use('/users', userRoutes);
app.use('/auth', signupRoutes);

app.listen(3000);

module.exports = app;
