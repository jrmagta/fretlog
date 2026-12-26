import { Router, Request, Response } from 'express';
import type { PoolClient } from 'pg';
import { pool, inTransaction } from '../db';

const router = Router();

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

// Adds each session's songs and techniques with one query per kind, however many sessions there are.
// Soft-deleted library items are included so that past sessions keep them.
async function withLinks<S extends { id: number }>(sessions: S[]) {
  const ids = sessions.map(session => session.id);
  const [songs, techniques] = await Promise.all([
    pool.query(
      `SELECT ss.session_id, s.id, s.title, s.artist, s.reference_url
       FROM songs s
       JOIN session_songs ss ON ss.song_id = s.id
       WHERE ss.session_id = ANY($1::int[])
       ORDER BY s.title ASC`,
      [ids]
    ),
    pool.query(
      `SELECT st.session_id, t.id, t.name, t.category, t.reference_url
       FROM techniques t
       JOIN session_techniques st ON st.technique_id = t.id
       WHERE st.session_id = ANY($1::int[])
       ORDER BY t.name ASC`,
      [ids]
    ),
  ]);

  const linkedTo = (rows: { session_id: number }[], sessionId: number) =>
    rows
      .filter(row => row.session_id === sessionId)
      .map(({ session_id, ...item }) => item);

  return sessions.map(session => ({
    ...session,
    songs: linkedTo(songs.rows, session.id),
    techniques: linkedTo(techniques.rows, session.id),
  }));
}

const LINKS = [
  { field: 'song_ids', label: 'Song', library: 'songs', table: 'session_songs', column: 'song_id' },
  { field: 'technique_ids', label: 'Technique', library: 'techniques', table: 'session_techniques', column: 'technique_id' },
] as const;

// The ids to save for one kind of link. Left out of the request means "don't touch them".
type Link = { kind: (typeof LINKS)[number]; ids: number[] };

class InvalidLink extends Error {
  status = 400;
}

function parseLinks(body: Record<string, unknown>): Link[] {
  return LINKS.filter(kind => body[kind.field] !== undefined).map(kind => {
    const ids = body[kind.field];
    if (!Array.isArray(ids) || !ids.every(id => Number.isInteger(id) && id > 0)) {
      throw new InvalidLink(`${kind.field} must be an array of ids`);
    }
    return { kind, ids: [...new Set<number>(ids)] };
  });
}

// Makes the session's links exactly the given ones. A song or technique deleted from
// the library can stay on a session that already has it, but cannot be newly added.
async function saveLinks(client: PoolClient, sessionId: number, links: Link[]) {
  for (const { kind: { label, library, table, column }, ids } of links) {
    const { rows } = await client.query(
      `SELECT id FROM ${library}
       WHERE id = ANY($1::int[])
         AND (deleted_at IS NULL OR id IN (SELECT ${column} FROM ${table} WHERE session_id = $2))`,
      [ids, sessionId]
    );
    const missing = ids.find(id => !rows.some(row => row.id === id));
    if (missing !== undefined) throw new InvalidLink(`${label} ${missing} not found`);

    await client.query(`DELETE FROM ${table} WHERE session_id = $1`, [sessionId]);
    await client.query(
      `INSERT INTO ${table} (session_id, ${column}) SELECT $1, unnest($2::int[])`,
      [sessionId, ids]
    );
  }
}

// GET /api/sessions/stats?today=YYYY-MM-DD
router.get('/stats', async (req: Request, res: Response) => {
  const today = req.query.today ?? new Date().toISOString().split('T')[0];
  if (!isDate(today)) {
    res.status(400).json({ error: 'today must be a valid YYYY-MM-DD date' });
    return;
  }

  const { rows } = await pool.query(`
    WITH practice_days AS (
      SELECT DISTINCT date FROM sessions
    ),
    with_gaps AS (
      SELECT
        date,
        date - LAG(date) OVER (ORDER BY date) AS gap
      FROM practice_days
    ),
    streak_groups AS (
      SELECT
        date,
        SUM(CASE WHEN gap > 1 OR gap IS NULL THEN 1 ELSE 0 END)
          OVER (ORDER BY date) AS grp
      FROM with_gaps
    ),
    current_streak AS (
      SELECT
        CASE WHEN $1::date - MAX(date) <= 1 THEN COUNT(*) ELSE 0 END AS streak_days
      FROM streak_groups
      WHERE grp = (SELECT grp FROM streak_groups ORDER BY date DESC LIMIT 1)
    )
    SELECT
      (SELECT streak_days FROM current_streak)          AS streak_days,
      COALESCE(SUM(CASE
        WHEN date >= date_trunc('week', $1::date)
        THEN duration_minutes END), 0)                  AS week_minutes,
      COALESCE(SUM(CASE
        WHEN date >= date_trunc('month', $1::date)
        THEN duration_minutes END), 0)                  AS month_minutes
    FROM sessions
  `, [today]);

  const row = rows[0];
  res.json({
    streak_days: parseInt(row.streak_days ?? '0'),
    week_minutes: parseInt(row.week_minutes),
    month_minutes: parseInt(row.month_minutes),
  });
});

// GET /api/sessions?limit=20&offset=0
router.get('/', async (req: Request, res: Response) => {
  const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
  const offset = parseInt(req.query.offset as string) || 0;

  const { rows } = await pool.query(
    `SELECT id, date, duration_minutes, notes, reference_url, created_at
     FROM sessions
     ORDER BY date DESC, created_at DESC
     LIMIT $1 OFFSET $2`,
    [limit, offset]
  );

  const total = await pool.query('SELECT COUNT(*) FROM sessions');

  res.json({ data: await withLinks(rows), total: parseInt(total.rows[0].count), limit, offset });
});

// GET /api/sessions/:id
router.get('/:id', async (req: Request, res: Response) => {
  const { rows } = await pool.query(
    `SELECT id, date, duration_minutes, notes, reference_url, created_at
     FROM sessions WHERE id = $1`,
    [req.params.id]
  );

  if (rows.length === 0) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }

  const [session] = await withLinks(rows);
  res.json(session);
});

// POST /api/sessions/:id/songs/:songId
router.post('/:id/songs/:songId', async (req: Request, res: Response) => {
  const sessionCheck = await pool.query('SELECT id FROM sessions WHERE id = $1', [req.params.id]);
  if (sessionCheck.rows.length === 0) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }

  const songCheck = await pool.query('SELECT id FROM songs WHERE id = $1 AND deleted_at IS NULL', [req.params.songId]);
  if (songCheck.rows.length === 0) {
    res.status(404).json({ error: 'Song not found' });
    return;
  }

  await pool.query(
    `INSERT INTO session_songs (session_id, song_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [req.params.id, req.params.songId]
  );

  res.status(204).send();
});

// DELETE /api/sessions/:id/songs/:songId
router.delete('/:id/songs/:songId', async (req: Request, res: Response) => {
  const { rowCount } = await pool.query(
    'DELETE FROM session_songs WHERE session_id = $1 AND song_id = $2',
    [req.params.id, req.params.songId]
  );

  if (rowCount === 0) {
    res.status(404).json({ error: 'Session/song link not found' });
    return;
  }

  res.status(204).send();
});

// POST /api/sessions/:id/techniques/:techId
router.post('/:id/techniques/:techId', async (req: Request, res: Response) => {
  const sessionCheck = await pool.query('SELECT id FROM sessions WHERE id = $1', [req.params.id]);
  if (sessionCheck.rows.length === 0) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }

  const techCheck = await pool.query('SELECT id FROM techniques WHERE id = $1 AND deleted_at IS NULL', [req.params.techId]);
  if (techCheck.rows.length === 0) {
    res.status(404).json({ error: 'Technique not found' });
    return;
  }

  await pool.query(
    `INSERT INTO session_techniques (session_id, technique_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [req.params.id, req.params.techId]
  );

  res.status(204).send();
});

// DELETE /api/sessions/:id/techniques/:techId
router.delete('/:id/techniques/:techId', async (req: Request, res: Response) => {
  const { rowCount } = await pool.query(
    'DELETE FROM session_techniques WHERE session_id = $1 AND technique_id = $2',
    [req.params.id, req.params.techId]
  );

  if (rowCount === 0) {
    res.status(404).json({ error: 'Session/technique link not found' });
    return;
  }

  res.status(204).send();
});

// POST /api/sessions
// A client that lost the reply sends the same retry_key again. That updates the session
// the first request created, so the retry saves the latest values without adding another.
router.post('/', async (req: Request, res: Response) => {
  const { date, duration_minutes, notes, reference_url, retry_key } = req.body;

  if (!duration_minutes || duration_minutes < 1) {
    res.status(400).json({ error: 'duration_minutes is required and must be >= 1' });
    return;
  }

  if (retry_key !== undefined && (typeof retry_key !== 'string' || retry_key.length < 1 || retry_key.length > 100)) {
    res.status(400).json({ error: 'retry_key must be a string of 1 to 100 characters' });
    return;
  }

  const links = parseLinks(req.body);
  const session = await inTransaction(async client => {
    // The unique key makes a concurrent request wait for this transaction, then update
    const { rows } = await client.query(
      `INSERT INTO sessions (date, duration_minutes, notes, reference_url, retry_key)
       VALUES (COALESCE($1::date, $6::date), $2, $3, $4, $5)
       ON CONFLICT (retry_key) DO UPDATE
       SET date = COALESCE($1::date, sessions.date), duration_minutes = EXCLUDED.duration_minutes,
           notes = EXCLUDED.notes, reference_url = EXCLUDED.reference_url
       RETURNING id, date, duration_minutes, notes, reference_url, created_at`,
      [date ?? null, duration_minutes, notes ?? null, reference_url ?? null, retry_key ?? null,
        new Date().toISOString().split('T')[0]]
    );
    await saveLinks(client, rows[0].id, links);
    return rows[0];
  });

  res.status(201).json(session);
});

// PUT /api/sessions/:id
router.put('/:id', async (req: Request, res: Response) => {
  const { date, duration_minutes, notes, reference_url } = req.body;

  if (!duration_minutes || duration_minutes < 1) {
    res.status(400).json({ error: 'duration_minutes is required and must be >= 1' });
    return;
  }

  const links = parseLinks(req.body);
  const session = await inTransaction(async client => {
    // Updating the row first locks it, so two saves of one session cannot mix their links
    const { rows } = await client.query(
      `UPDATE sessions
       SET date = $1, duration_minutes = $2, notes = $3, reference_url = $4
       WHERE id = $5
       RETURNING id, date, duration_minutes, notes, reference_url, created_at`,
      [date, duration_minutes, notes ?? null, reference_url ?? null, req.params.id]
    );
    if (rows.length > 0) await saveLinks(client, rows[0].id, links);
    return rows[0];
  });

  if (!session) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }

  res.json(session);
});

// DELETE /api/sessions/:id
router.delete('/:id', async (req: Request, res: Response) => {
  const { rowCount } = await pool.query(
    'DELETE FROM sessions WHERE id = $1',
    [req.params.id]
  );

  if (rowCount === 0) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }

  res.status(204).send();
});

export default router;
