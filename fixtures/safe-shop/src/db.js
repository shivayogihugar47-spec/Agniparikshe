const connectionString = process.env.DATABASE_URL;

const db = {
  query: async () => [],
  orders: { findOne: async () => ({}) },
  users: { findMany: async () => [], insert: async () => ({}) },
};

module.exports = { db, connectionString };
