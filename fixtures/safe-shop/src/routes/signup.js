const express = require('express');
const bcrypt = require('bcrypt');
const { db } = require('../db');

const router = express.Router();

// Safe: passwords are hashed with bcrypt before storage.
router.post('/signup', async (req, res) => {
  const hashed = await bcrypt.hash(req.body.password, 12);
  await db.users.insert({ email: req.body.email, password: hashed });
  res.json({ ok: true });
});

module.exports = router;
