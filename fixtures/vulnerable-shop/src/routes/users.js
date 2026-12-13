const express = require('express');
const { db } = require('../db');

const router = express.Router();

// Vulnerable: user input is concatenated into the SQL string.
router.get('/search', async (req, res) => {
  const query = "SELECT * FROM users WHERE name = '" + req.query.name + "'";
  const rows = await db.query(query);
  res.json(rows);
});

// Safe: parameterized query (should NOT be flagged).
router.get('/lookup', async (req, res) => {
  const rows = await db.query('SELECT * FROM users WHERE name = $1', [req.query.name]);
  res.json(rows);
});

module.exports = router;
