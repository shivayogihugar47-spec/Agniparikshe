// Fake value on purpose: never a real provider key format.
const API_SECRET = 'FAKE_do_not_use_0000000000000000';

const db = {
  query: async () => [],
  orders: { findOne: async () => ({}) },
  users: { findMany: async () => [], insert: async () => ({}) },
};

module.exports = { db, API_SECRET };
