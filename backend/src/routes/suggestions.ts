import { Router, Request, Response } from 'express';
import { pool } from '../db';

const router = Router();

const MAX_NAMES = 20;
const MAX_LENGTH = 100;

// Trimmed, without blanks or repeats. Null when the value is not an acceptable list.
function cleanList(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every(v => typeof v === 'string')) return null;
  const unique = new Map<string, string>();
  for (const name of value.map(v => v.trim()).filter(Boolean)) {
    if (!unique.has(name.toLowerCase())) unique.set(name.toLowerCase(), name);
  }
  const names = [...unique.values()];
  return names.length <= MAX_NAMES && names.every(n => n.length <= MAX_LENGTH) ? names : null;
}

// GET /api/suggestions/context: what the app needs, beside the library, to pick songs
router.get('/context', async (_req: Request, res: Response) => {
  const [preferences, history, dismissed] = await Promise.all([
    pool.query('SELECT artists, genres FROM suggestion_preferences'),
    // Deleted songs count: they were still practiced. Each artist takes the
    // spelling of the song practiced last.
    pool.query(
      `SELECT artist, last_practiced FROM (
         SELECT DISTINCT ON (lower(trim(songs.artist)))
                trim(songs.artist) AS artist, sessions.date AS last_practiced
         FROM session_songs
         JOIN songs ON songs.id = session_songs.song_id
         JOIN sessions ON sessions.id = session_songs.session_id
         WHERE trim(songs.artist) <> ''
         ORDER BY lower(trim(songs.artist)), sessions.date DESC, sessions.created_at DESC
       ) AS latest
       ORDER BY last_practiced DESC, artist`
    ),
    pool.query('SELECT title, artist FROM dismissed_suggestions ORDER BY id'),
  ]);
  res.json({
    preferences: preferences.rows[0] ?? null,
    history_artists: history.rows,
    dismissed: dismissed.rows,
  });
});

// PUT /api/suggestions/preferences. Empty lists record that the questions were skipped.
router.put('/preferences', async (req: Request, res: Response) => {
  const artists = cleanList(req.body?.artists);
  const genres = cleanList(req.body?.genres);
  if (!artists || !genres) {
    res.status(400).json({
      error: `artists and genres must each be a list of up to ${MAX_NAMES} names of up to ${MAX_LENGTH} characters`,
    });
    return;
  }

  const { rows } = await pool.query(
    `INSERT INTO suggestion_preferences (artists, genres) VALUES ($1, $2)
     ON CONFLICT (id) DO UPDATE SET artists = EXCLUDED.artists, genres = EXCLUDED.genres
     RETURNING artists, genres`,
    [artists, genres]
  );
  res.json(rows[0]);
});

// POST /api/suggestions/dismissed
router.post('/dismissed', async (req: Request, res: Response) => {
  const { title, artist } = req.body ?? {};
  if (typeof title !== 'string' || typeof artist !== 'string' || !title.trim() || !artist.trim()) {
    res.status(400).json({ error: 'title and artist are required' });
    return;
  }

  await pool.query(
    'INSERT INTO dismissed_suggestions (title, artist) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [title.trim(), artist.trim()]
  );
  res.status(204).send();
});

export default router;
