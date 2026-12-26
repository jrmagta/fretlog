import path from 'path';
import express, { type ErrorRequestHandler } from 'express';
import cors from 'cors';
import { pool } from './db';
import sessionsRouter from './routes/sessions';
import songsRouter from './routes/songs';
import suggestionsRouter from './routes/suggestions';
import tabsRouter from './routes/tabs';
import techniquesRouter from './routes/techniques';
import testRouter from './routes/test';

const app = express();

app.use(cors());
app.use(express.json({ limit: '1mb' })); // the default of 100 kB is small for a long tab

app.use('/api/sessions', sessionsRouter);
app.use('/api/songs', songsRouter);
app.use('/api/songs/:songId/tabs', tabsRouter);
app.use('/api/techniques', techniquesRouter);
app.use('/api/suggestions', suggestionsRouter);

if (process.env.NODE_ENV === 'test') {
  app.use('/api/test', testRouter);
}

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true });
  } catch (err) {
    res.status(503).json({ ok: false, error: String(err) });
  }
});

// Set in the production image. In development Vite serves the frontend.
const staticDir = process.env.STATIC_DIR;
if (staticDir) {
  app.use(express.static(staticDir));
  app.get(/^\/(?!api(\/|$))/, (_req, res) => {
    res.sendFile(path.resolve(staticDir, 'index.html'));
  });
}

const handleError: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  // Postgres class 22: the value doesn't fit the column type, such as an id of "abc"
  if (typeof err.code === 'string' && err.code.startsWith('22')) {
    res.status(400).json({ error: 'Invalid value in request' });
    return;
  }
  if (err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
};
app.use(handleError);

export default app;
