import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pool } from '../db';
import { migrate } from '../migrate';
import { clearTables, setupTestDb, teardownTestDb } from './helpers';

async function appliedMigrations(): Promise<string[]> {
  const { rows } = await pool.query('SELECT name FROM schema_migrations ORDER BY name');
  return rows.map(r => r.name);
}

beforeEach(async () => {
  await setupTestDb();
  await clearTables();
});
afterAll(async () => { await teardownTestDb(); });

describe('migrate', () => {
  it('upgrades a v1.0.0 database and keeps its data', async () => {
    await pool.query('DROP TABLE song_tabs, suggestion_preferences, dismissed_suggestions, schema_migrations'); // v1.0.0 had none
    await pool.query('ALTER TABLE songs DROP COLUMN IF EXISTS album, DROP COLUMN IF EXISTS cover_art_url');
    await pool.query('ALTER TABLE sessions DROP COLUMN IF EXISTS retry_key');
    await pool.query("INSERT INTO songs (title) VALUES ('Practice Piece')");

    await migrate();

    const { rows } = await pool.query('SELECT title, album, cover_art_url FROM songs');
    expect(rows).toEqual([{ title: 'Practice Piece', album: null, cover_art_url: null }]);
    await pool.query("INSERT INTO song_tabs (song_id, name, content) SELECT id, 'Intro', 'e|--0--|' FROM songs");
    expect(await appliedMigrations()).toEqual([
      '001_initial.sql', '002_song_tabs.sql', '003_songs_album_cover.sql', '004_session_retry_key.sql',
      '005_suggestions.sql',
    ]);
  });

  it('does nothing when run again', async () => {
    const before = await appliedMigrations();
    await migrate();
    expect(await appliedMigrations()).toEqual(before);
  });

  it('undoes everything when a migration fails', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fretlog-migrations-'));
    try {
      fs.writeFileSync(path.join(dir, '900_good.sql'), 'CREATE TABLE half_done (id INTEGER);');
      fs.writeFileSync(path.join(dir, '901_bad.sql'), 'CREATE TABLE oops (');

      await expect(migrate(dir)).rejects.toThrow(/901_bad\.sql/);

      const { rows } = await pool.query("SELECT to_regclass('half_done') AS half_done");
      expect(rows[0].half_done).toBeNull();
      expect(await appliedMigrations()).not.toContain('900_good.sql');
    } finally {
      fs.rmSync(dir, { recursive: true });
    }
  });
});
