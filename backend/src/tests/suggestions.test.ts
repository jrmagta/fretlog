import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../app';
import { setupTestDb, clearTables, teardownTestDb } from './helpers';

beforeAll(async () => { await setupTestDb(); });
afterAll(async () => { await teardownTestDb(); });
beforeEach(async () => { await clearTables(); });

const context = async () => (await request(app).get('/api/suggestions/context')).body;
const savePreferences = (body: object) => request(app).put('/api/suggestions/preferences').send(body);
const dismiss = (body: object) => request(app).post('/api/suggestions/dismissed').send(body);

async function practice(date: string, artists: (string | undefined)[]) {
  const ids = [];
  for (const artist of artists) {
    const res = await request(app).post('/api/songs').send({ title: `Song ${date}`, artist });
    ids.push(res.body.id);
  }
  await request(app).post('/api/sessions').send({ date, duration_minutes: 10, song_ids: ids });
  return ids as number[];
}

describe('GET /api/suggestions/context', () => {
  it('starts with unanswered preferences and nothing else', async () => {
    expect(await context()).toEqual({ preferences: null, history_artists: [], dismissed: [] });
  });

  it('lists practised artists once each, most recently practised first', async () => {
    await practice('2026-03-01', ['Nirvana', 'Muse']);
    await practice('2026-05-01', ['muse ']);
    await practice('2026-04-01', ['Blur', undefined, '  ']);
    await request(app).post('/api/songs').send({ title: 'Unplayed', artist: 'Oasis' });

    const { history_artists } = await context();

    expect(history_artists).toEqual([
      { artist: 'muse', last_practiced: '2026-05-01' },
      { artist: 'Blur', last_practiced: '2026-04-01' },
      { artist: 'Nirvana', last_practiced: '2026-03-01' },
    ]);
  });

  it('keeps the artist of a practised song that was deleted from the library', async () => {
    const [id] = await practice('2026-03-01', ['Nirvana']);
    await request(app).delete(`/api/songs/${id}`);

    expect((await context()).history_artists).toEqual([{ artist: 'Nirvana', last_practiced: '2026-03-01' }]);
  });
});

describe('PUT /api/suggestions/preferences', () => {
  it('saves trimmed, unique answers and replaces them on the next save', async () => {
    const res = await savePreferences({ artists: [' Muse ', 'muse', '', 'Blur'], genres: ['Rock'] });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ artists: ['Muse', 'Blur'], genres: ['Rock'] });
    expect((await context()).preferences).toEqual({ artists: ['Muse', 'Blur'], genres: ['Rock'] });

    await savePreferences({ artists: [], genres: ['Jazz'] });
    expect((await context()).preferences).toEqual({ artists: [], genres: ['Jazz'] });
  });

  it('records a skip as empty answers', async () => {
    await savePreferences({ artists: [], genres: [] });
    expect((await context()).preferences).toEqual({ artists: [], genres: [] });
  });

  it.each([
    ['no genres', { artists: [] }],
    ['a string for a list', { artists: 'Muse', genres: [] }],
    ['a number in a list', { artists: [1], genres: [] }],
    ['an overlong name', { artists: ['a'.repeat(101)], genres: [] }],
    ['too many names', { artists: Array.from({ length: 21 }, (_, i) => `A${i}`), genres: [] }],
  ])('rejects %s', async (_label, body) => {
    expect((await savePreferences(body)).status).toBe(400);
    expect((await context()).preferences).toBeNull();
  });
});

describe('POST /api/suggestions/dismissed', () => {
  it('remembers a dismissed song once, however often it is sent', async () => {
    expect((await dismiss({ title: 'Creep', artist: 'Radiohead' })).status).toBe(204);
    expect((await dismiss({ title: 'creep', artist: 'RADIOHEAD' })).status).toBe(204);

    expect((await context()).dismissed).toEqual([{ title: 'Creep', artist: 'Radiohead' }]);
  });

  it('rejects a missing title or artist', async () => {
    expect((await dismiss({ title: 'Creep' })).status).toBe(400);
    expect((await dismiss({ artist: 'Radiohead', title: ' ' })).status).toBe(400);
  });
});
