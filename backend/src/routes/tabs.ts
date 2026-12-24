import { Router, Request, Response } from 'express';
import { pool } from '../db';

// Mounted at /api/songs/:songId/tabs
const router = Router({ mergeParams: true });

const COLUMNS = 'id, song_id, name, content, url, tuning, capo, notes, created_at';
const MAX_CAPO = 24;

type TabParams = { songId: string; tabId: string };

interface TabValues {
  name: string;
  content: string | null;
  url: string | null;
  tuning: string | null;
  capo: number | null;
  notes: string | null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function isHttpUrl(value: string): boolean {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

// Returns the values to store, or a message saying what is wrong with the request
function parseTab(body: Record<string, unknown> = {}): TabValues | string {
  const name = text(body.name);
  if (!name) return 'name is required';

  // Leading spaces line the strings up, so the text is stored untrimmed
  const content = text(body.content) ? (body.content as string).replace(/\r\n?/g, '\n') : null;
  const url = text(body.url);
  if ((content === null) === (url === null)) return 'exactly one of content or url is required';
  if (url && !isHttpUrl(url)) return 'url must start with http:// or https://';

  const capo = body.capo ?? null;
  if (capo !== null && !(Number.isInteger(capo) && Number(capo) >= 0 && Number(capo) <= MAX_CAPO)) {
    return `capo must be a whole number from 0 to ${MAX_CAPO}`;
  }

  return {
    name,
    content,
    url,
    tuning: text(body.tuning),
    capo: capo as number | null,
    notes: text(body.notes),
  };
}

// GET /api/songs/:songId/tabs
router.get('/', async (req: Request<TabParams>, res: Response) => {
  const song = await pool.query(
    'SELECT 1 FROM songs WHERE id = $1 AND deleted_at IS NULL',
    [req.params.songId]
  );
  if (song.rowCount === 0) {
    res.status(404).json({ error: 'Song not found' });
    return;
  }

  const { rows } = await pool.query(
    `SELECT ${COLUMNS} FROM song_tabs WHERE song_id = $1 ORDER BY id`,
    [req.params.songId]
  );
  res.json(rows);
});

// POST /api/songs/:songId/tabs
router.post('/', async (req: Request<TabParams>, res: Response) => {
  const tab = parseTab(req.body);
  if (typeof tab === 'string') {
    res.status(400).json({ error: tab });
    return;
  }

  const { rows } = await pool.query(
    `INSERT INTO song_tabs (song_id, name, content, url, tuning, capo, notes)
     SELECT id, $2, $3, $4, $5, $6, $7 FROM songs WHERE id = $1 AND deleted_at IS NULL
     RETURNING ${COLUMNS}`,
    [req.params.songId, tab.name, tab.content, tab.url, tab.tuning, tab.capo, tab.notes]
  );
  if (rows.length === 0) {
    res.status(404).json({ error: 'Song not found' });
    return;
  }
  res.status(201).json(rows[0]);
});

// PUT /api/songs/:songId/tabs/:tabId
router.put('/:tabId', async (req: Request<TabParams>, res: Response) => {
  const tab = parseTab(req.body);
  if (typeof tab === 'string') {
    res.status(400).json({ error: tab });
    return;
  }

  const { rows } = await pool.query(
    `UPDATE song_tabs
     SET name = $3, content = $4, url = $5, tuning = $6, capo = $7, notes = $8
     WHERE id = $2 AND song_id = (SELECT id FROM songs WHERE id = $1 AND deleted_at IS NULL)
     RETURNING ${COLUMNS}`,
    [req.params.songId, req.params.tabId, tab.name, tab.content, tab.url, tab.tuning, tab.capo, tab.notes]
  );
  if (rows.length === 0) {
    res.status(404).json({ error: 'Tab not found' });
    return;
  }
  res.json(rows[0]);
});

// DELETE /api/songs/:songId/tabs/:tabId
router.delete('/:tabId', async (req: Request<TabParams>, res: Response) => {
  const { rowCount } = await pool.query(
    `DELETE FROM song_tabs
     WHERE id = $2 AND song_id = (SELECT id FROM songs WHERE id = $1 AND deleted_at IS NULL)`,
    [req.params.songId, req.params.tabId]
  );
  if (rowCount === 0) {
    res.status(404).json({ error: 'Tab not found' });
    return;
  }
  res.status(204).send();
});

export default router;
