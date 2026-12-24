import { Pool, types } from 'pg';

// Keep DATE columns as YYYY-MM-DD. The default parser makes them midnight in the
// server's timezone, which can serialize to the previous day.
types.setTypeParser(types.builtins.DATE, value => value);

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});
