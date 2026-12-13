const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { db } = require('../db');

const router = express.Router();

// Safe: parameterized query behind auth.
router.get('/search', requireAuth, async (req, res) => {
  const rows = await db.query('SELECT * FROM users WHERE name = $1', [req.query.name]);
  res.json(rows);
});

module.exports = router;
