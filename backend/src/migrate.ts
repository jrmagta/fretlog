import fs from 'fs';
import path from 'path';
import { pool } from './db';

// Any number will do, as long as nothing else uses it for an advisory lock
const MIGRATION_LOCK = 7310014;

// Runs each .sql file that this database hasn't had yet, in name order. They all
// share one transaction, so a failed upgrade leaves the database as it was.
export async function migrate(dir = path.join(__dirname, 'migrations')) {
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK]);
    await client.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         name       TEXT PRIMARY KEY,
         applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
       )`
    );
    const { rows } = await client.query('SELECT name FROM schema_migrations');
    const applied = new Set(rows.map(r => r.name));
    const pending = files.filter(f => !applied.has(f));

    for (const file of pending) {
      try {
        await client.query(fs.readFileSync(path.join(dir, file), 'utf8'));
      } catch (err) {
        throw new Error(`Migration ${file} failed: ${(err as Error).message}`);
      }
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
    }
    await client.query('COMMIT');
    console.log(pending.length > 0 ? `Migrations applied: ${pending.join(', ')}` : 'Database is up to date');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
