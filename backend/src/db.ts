import { Pool, types, type PoolClient } from 'pg';

// Keep DATE columns as YYYY-MM-DD. The default parser makes them midnight in the
// server's timezone, which can serialize to the previous day.
types.setTypeParser(types.builtins.DATE, value => value);

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// Commits what work() does, or rolls all of it back if it throws
export async function inTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    // A connection that cannot roll back is discarded, not returned to the pool
    await client.query('ROLLBACK').catch(() => { broken = true; });
    throw err;
  } finally {
    client.release(broken);
  }
}
