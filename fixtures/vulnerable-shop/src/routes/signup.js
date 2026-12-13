const express = require('express');
const crypto = require('crypto');
const { db } = require('../db');

const router = express.Router();

// Weak: passwords are hashed with md5.
function legacyHashPassword(password) {
  return crypto.createHash('md5').update(password).digest('hex');
}

// Vulnerable: the raw password is stored directly, with no hashing.
router.post('/signup', async (req, res) => {
  await db.users.insert({ email: req.body.email, password: req.body.password });
  res.json({ ok: true });
});

// Uses the weak md5 helper (still a finding).
router.post('/legacy-signup', async (req, res) => {
  const hashed = legacyHashPassword(req.body.password);
  await db.users.insert({ email: req.body.email, password: hashed });
  res.json({ ok: true });
});

module.exports = router;
