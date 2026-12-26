import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../app';
import { setupTestDb, clearTables, teardownTestDb } from './helpers';

beforeAll(async () => {
  await setupTestDb();
});

afterAll(async () => {
  await teardownTestDb();
});

beforeEach(async () => {
  await clearTables();
});

describe('GET /api/sessions/stats', () => {
  it('returns zeros when no sessions', async () => {
    const res = await request(app).get('/api/sessions/stats');
    expect(res.status).toBe(200);
    expect(res.body.streak_days).toBe(0);
    expect(res.body.week_minutes).toBe(0);
    expect(res.body.month_minutes).toBe(0);
  });

  it('counts week and month minutes correctly', async () => {
    const today = new Date().toISOString().split('T')[0];
    await request(app).post('/api/sessions').send({ date: today, duration_minutes: 30 });
    await request(app).post('/api/sessions').send({ date: today, duration_minutes: 20 });

    const res = await request(app).get('/api/sessions/stats');
    expect(res.body.week_minutes).toBeGreaterThanOrEqual(50);
    expect(res.body.month_minutes).toBeGreaterThanOrEqual(50);
  });

  it('returns a streak of 1 for a session today', async () => {
    const today = new Date().toISOString().split('T')[0];
    await request(app).post('/api/sessions').send({ date: today, duration_minutes: 30 });

    const res = await request(app).get('/api/sessions/stats');
    expect(res.body.streak_days).toBe(1);
  });

  it('returns a streak of 2 for sessions today and yesterday', async () => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);

    await request(app).post('/api/sessions').send({ date: today.toISOString().split('T')[0], duration_minutes: 30 });
    await request(app).post('/api/sessions').send({ date: yesterday.toISOString().split('T')[0], duration_minutes: 30 });

    const res = await request(app).get('/api/sessions/stats');
    expect(res.body.streak_days).toBe(2);
  });

  it('returns 0 streak when last session was 2+ days ago', async () => {
    const twoDaysAgo = new Date();
    twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
    await request(app).post('/api/sessions').send({ date: twoDaysAgo.toISOString().split('T')[0], duration_minutes: 30 });

    const res = await request(app).get('/api/sessions/stats');
    expect(res.body.streak_days).toBe(0);
  });

  it('does not count a broken streak', async () => {
    const today = new Date();
    const twoDaysAgo = new Date(today);
    twoDaysAgo.setDate(today.getDate() - 2);

    // gap on yesterday breaks the streak
    await request(app).post('/api/sessions').send({ date: today.toISOString().split('T')[0], duration_minutes: 30 });
    await request(app).post('/api/sessions').send({ date: twoDaysAgo.toISOString().split('T')[0], duration_minutes: 30 });

    const res = await request(app).get('/api/sessions/stats');
    expect(res.body.streak_days).toBe(1);
  });
});

describe('GET /api/sessions/stats?today=', () => {
  const stats = (today: string) => request(app).get('/api/sessions/stats').query({ today });

  it('counts the streak, week and month from the given day', async () => {
    // Monday 1 June 2026 starts both a week and a month
    await request(app).post('/api/sessions').send({ date: '2026-05-31', duration_minutes: 10 });
    await request(app).post('/api/sessions').send({ date: '2026-06-01', duration_minutes: 25 });

    expect((await stats('2026-06-01')).body).toEqual({ streak_days: 2, week_minutes: 25, month_minutes: 25 });
    expect((await stats('2026-05-31')).body).toMatchObject({ week_minutes: 35, month_minutes: 35 });
    expect((await stats('2026-06-03')).body.streak_days).toBe(0);
  });

  it.each(['nope', '2026-02-31', ''])('rejects %j', async today => {
    expect((await stats(today)).status).toBe(400);
  });
});

describe('session dates', () => {
  it('are returned as plain YYYY-MM-DD', async () => {
    const res = await request(app).post('/api/sessions').send({ date: '2026-04-17', duration_minutes: 30 });
    expect(res.body.date).toBe('2026-04-17');
  });
});

describe('POST /api/sessions', () => {
  it('creates a session with required fields', async () => {
    const res = await request(app)
      .post('/api/sessions')
      .send({ duration_minutes: 30 });

    expect(res.status).toBe(201);
    expect(res.body.id).toBeDefined();
    expect(res.body.duration_minutes).toBe(30);
    expect(res.body.date).toBeDefined();
  });

  it('creates a session with all fields', async () => {
    const res = await request(app)
      .post('/api/sessions')
      .send({ date: '2026-01-15', duration_minutes: 45, notes: 'Good session', reference_url: 'https://example.com' });

    expect(res.status).toBe(201);
    expect(res.body.notes).toBe('Good session');
    expect(res.body.reference_url).toBe('https://example.com');
  });

  it('rejects missing duration_minutes', async () => {
    const res = await request(app)
      .post('/api/sessions')
      .send({ date: '2026-01-15' });

    expect(res.status).toBe(400);
  });

  it('rejects duration_minutes < 1', async () => {
    const res = await request(app)
      .post('/api/sessions')
      .send({ duration_minutes: 0 });

    expect(res.status).toBe(400);
  });
});

describe('GET /api/sessions', () => {
  it('returns empty list when no sessions', async () => {
    const res = await request(app).get('/api/sessions');

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.total).toBe(0);
  });

  it('returns sessions ordered by date descending', async () => {
    await request(app).post('/api/sessions').send({ date: '2026-01-01', duration_minutes: 10 });
    await request(app).post('/api/sessions').send({ date: '2026-01-03', duration_minutes: 20 });
    await request(app).post('/api/sessions').send({ date: '2026-01-02', duration_minutes: 30 });

    const res = await request(app).get('/api/sessions');

    expect(res.status).toBe(200);
    expect(res.body.data[0].duration_minutes).toBe(20);
    expect(res.body.data[1].duration_minutes).toBe(30);
    expect(res.body.data[2].duration_minutes).toBe(10);
  });

  it('respects limit and offset', async () => {
    for (let i = 1; i <= 5; i++) {
      await request(app).post('/api/sessions').send({ duration_minutes: i * 10 });
    }

    const res = await request(app).get('/api/sessions?limit=2&offset=2');

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(2);
    expect(res.body.total).toBe(5);
  });
});

describe('GET /api/sessions — linked songs and techniques', () => {
  const create = async (path: string, body: object) =>
    (await request(app).post(path).send(body)).body;
  const link = (sessionId: number, kind: 'songs' | 'techniques', id: number) =>
    request(app).post(`/api/sessions/${sessionId}/${kind}/${id}`);
  const names = (session: { songs: { title: string }[]; techniques: { name: string }[] }) => ({
    songs: session.songs.map(s => s.title),
    techniques: session.techniques.map(t => t.name),
  });

  it('returns each session in the page with its own links, soft-deleted ones included', async () => {
    const older = await create('/api/sessions', { date: '2026-01-01', duration_minutes: 10 });
    const bare = await create('/api/sessions', { date: '2026-01-02', duration_minutes: 20 });
    const newer = await create('/api/sessions', { date: '2026-01-03', duration_minutes: 30 });
    const wish = await create('/api/songs', { title: 'Wish You Were Here' });
    const blackbird = await create('/api/songs', { title: 'Blackbird', artist: 'The Beatles' });
    const bend = await create('/api/techniques', { name: 'Bending', category: 'left hand' });
    const slide = await create('/api/techniques', { name: 'Slide' });

    await link(newer.id, 'songs', wish.id);
    await link(newer.id, 'songs', blackbird.id);
    await link(newer.id, 'techniques', slide.id);
    await link(older.id, 'songs', blackbird.id);
    await link(older.id, 'techniques', bend.id);
    await request(app).delete(`/api/songs/${blackbird.id}`);
    await request(app).delete(`/api/techniques/${bend.id}`);

    const res = await request(app).get('/api/sessions');

    expect(res.body.data.map(names)).toEqual([
      { songs: ['Blackbird', 'Wish You Were Here'], techniques: ['Slide'] },
      { songs: [], techniques: [] },
      { songs: ['Blackbird'], techniques: ['Bending'] },
    ]);
    expect(res.body.data[2].songs[0]).toEqual({
      id: blackbird.id, title: 'Blackbird', artist: 'The Beatles', reference_url: null,
    });
    expect(res.body.data[2].techniques[0]).toEqual({
      id: bend.id, name: 'Bending', category: 'left hand', reference_url: null,
    });

    const page = await request(app).get('/api/sessions?limit=1&offset=2');
    expect(page.body.data.map((s: { id: number }) => s.id)).toEqual([older.id]);
    expect(page.body.data.map(names)).toEqual([{ songs: ['Blackbird'], techniques: ['Bending'] }]);
    expect(bare.id).toBe(res.body.data[1].id);
  });
});

describe('GET /api/sessions/:id', () => {
  it('returns a session with empty songs and techniques', async () => {
    const created = await request(app).post('/api/sessions').send({ duration_minutes: 60 });
    const res = await request(app).get(`/api/sessions/${created.body.id}`);

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(created.body.id);
    expect(res.body.songs).toEqual([]);
    expect(res.body.techniques).toEqual([]);
  });

  it('returns 404 for unknown id', async () => {
    const res = await request(app).get('/api/sessions/99999');
    expect(res.status).toBe(404);
  });
});

describe('GET /api/sessions/:id — soft-deleted library items', () => {
  it('still shows a soft-deleted song in session detail (preserves history)', async () => {
    const session = await request(app).post('/api/sessions').send({ duration_minutes: 30 });
    const song = await request(app).post('/api/songs').send({ title: 'Yesterday' });

    await request(app).post(`/api/sessions/${session.body.id}/songs/${song.body.id}`);
    await request(app).delete(`/api/songs/${song.body.id}`);

    const detail = await request(app).get(`/api/sessions/${session.body.id}`);
    expect(detail.body.songs).toHaveLength(1);
    expect(detail.body.songs[0].title).toBe('Yesterday');
  });

  it('still shows a soft-deleted technique in session detail (preserves history)', async () => {
    const session = await request(app).post('/api/sessions').send({ duration_minutes: 30 });
    const tech = await request(app).post('/api/techniques').send({ name: 'Hammer-on' });

    await request(app).post(`/api/sessions/${session.body.id}/techniques/${tech.body.id}`);
    await request(app).delete(`/api/techniques/${tech.body.id}`);

    const detail = await request(app).get(`/api/sessions/${session.body.id}`);
    expect(detail.body.techniques).toHaveLength(1);
    expect(detail.body.techniques[0].name).toBe('Hammer-on');
  });
});

describe('Session song links', () => {
  it('attaches and detaches a song', async () => {
    const session = await request(app).post('/api/sessions').send({ duration_minutes: 30 });
    const song = await request(app).post('/api/songs').send({ title: 'Blackbird' });

    const attach = await request(app).post(`/api/sessions/${session.body.id}/songs/${song.body.id}`);
    expect(attach.status).toBe(204);

    const detail = await request(app).get(`/api/sessions/${session.body.id}`);
    expect(detail.body.songs).toHaveLength(1);
    expect(detail.body.songs[0].title).toBe('Blackbird');

    const detach = await request(app).delete(`/api/sessions/${session.body.id}/songs/${song.body.id}`);
    expect(detach.status).toBe(204);

    const after = await request(app).get(`/api/sessions/${session.body.id}`);
    expect(after.body.songs).toHaveLength(0);
  });

  it('is idempotent on duplicate attach', async () => {
    const session = await request(app).post('/api/sessions').send({ duration_minutes: 30 });
    const song = await request(app).post('/api/songs').send({ title: 'Blackbird' });

    await request(app).post(`/api/sessions/${session.body.id}/songs/${song.body.id}`);
    const dup = await request(app).post(`/api/sessions/${session.body.id}/songs/${song.body.id}`);
    expect(dup.status).toBe(204);

    const detail = await request(app).get(`/api/sessions/${session.body.id}`);
    expect(detail.body.songs).toHaveLength(1);
  });

  it('returns 404 when attaching a non-existent song', async () => {
    const session = await request(app).post('/api/sessions').send({ duration_minutes: 30 });
    const res = await request(app).post(`/api/sessions/${session.body.id}/songs/99999`);
    expect(res.status).toBe(404);
  });

  it('returns 404 when attaching a soft-deleted song', async () => {
    const session = await request(app).post('/api/sessions').send({ duration_minutes: 30 });
    const song = await request(app).post('/api/songs').send({ title: 'Blackbird' });
    await request(app).delete(`/api/songs/${song.body.id}`);

    const res = await request(app).post(`/api/sessions/${session.body.id}/songs/${song.body.id}`);
    expect(res.status).toBe(404);
  });

  it('returns 404 when detaching a link that does not exist', async () => {
    const session = await request(app).post('/api/sessions').send({ duration_minutes: 30 });
    const song = await request(app).post('/api/songs').send({ title: 'Blackbird' });
    const res = await request(app).delete(`/api/sessions/${session.body.id}/songs/${song.body.id}`);
    expect(res.status).toBe(404);
  });
});

describe('Session technique links', () => {
  it('attaches and detaches a technique', async () => {
    const session = await request(app).post('/api/sessions').send({ duration_minutes: 30 });
    const tech = await request(app).post('/api/techniques').send({ name: 'Fingerpicking' });

    const attach = await request(app).post(`/api/sessions/${session.body.id}/techniques/${tech.body.id}`);
    expect(attach.status).toBe(204);

    const detail = await request(app).get(`/api/sessions/${session.body.id}`);
    expect(detail.body.techniques).toHaveLength(1);
    expect(detail.body.techniques[0].name).toBe('Fingerpicking');

    const detach = await request(app).delete(`/api/sessions/${session.body.id}/techniques/${tech.body.id}`);
    expect(detach.status).toBe(204);

    const after = await request(app).get(`/api/sessions/${session.body.id}`);
    expect(after.body.techniques).toHaveLength(0);
  });

  it('is idempotent on duplicate attach', async () => {
    const session = await request(app).post('/api/sessions').send({ duration_minutes: 30 });
    const tech = await request(app).post('/api/techniques').send({ name: 'Fingerpicking' });

    await request(app).post(`/api/sessions/${session.body.id}/techniques/${tech.body.id}`);
    const dup = await request(app).post(`/api/sessions/${session.body.id}/techniques/${tech.body.id}`);
    expect(dup.status).toBe(204);

    const detail = await request(app).get(`/api/sessions/${session.body.id}`);
    expect(detail.body.techniques).toHaveLength(1);
  });

  it('returns 404 when attaching a non-existent technique', async () => {
    const session = await request(app).post('/api/sessions').send({ duration_minutes: 30 });
    const res = await request(app).post(`/api/sessions/${session.body.id}/techniques/99999`);
    expect(res.status).toBe(404);
  });

  it('returns 404 when attaching a soft-deleted technique', async () => {
    const session = await request(app).post('/api/sessions').send({ duration_minutes: 30 });
    const tech = await request(app).post('/api/techniques').send({ name: 'Fingerpicking' });
    await request(app).delete(`/api/techniques/${tech.body.id}`);

    const res = await request(app).post(`/api/sessions/${session.body.id}/techniques/${tech.body.id}`);
    expect(res.status).toBe(404);
  });

  it('returns 404 when detaching a link that does not exist', async () => {
    const session = await request(app).post('/api/sessions').send({ duration_minutes: 30 });
    const tech = await request(app).post('/api/techniques').send({ name: 'Fingerpicking' });
    const res = await request(app).delete(`/api/sessions/${session.body.id}/techniques/${tech.body.id}`);
    expect(res.status).toBe(404);
  });
});

describe('PUT /api/sessions/:id', () => {
  it('updates a session', async () => {
    const created = await request(app).post('/api/sessions').send({ duration_minutes: 30 });

    const res = await request(app)
      .put(`/api/sessions/${created.body.id}`)
      .send({ date: created.body.date, duration_minutes: 60, notes: 'Updated' });

    expect(res.status).toBe(200);
    expect(res.body.duration_minutes).toBe(60);
    expect(res.body.notes).toBe('Updated');
  });

  it('returns 404 for unknown id', async () => {
    const res = await request(app)
      .put('/api/sessions/99999')
      .send({ date: '2026-01-01', duration_minutes: 30 });

    expect(res.status).toBe(404);
  });

  it('rejects missing duration_minutes', async () => {
    const created = await request(app).post('/api/sessions').send({ duration_minutes: 30 });

    const res = await request(app)
      .put(`/api/sessions/${created.body.id}`)
      .send({ date: created.body.date });

    expect(res.status).toBe(400);
  });

  it('rejects duration_minutes < 1', async () => {
    const created = await request(app).post('/api/sessions').send({ duration_minutes: 30 });

    const res = await request(app)
      .put(`/api/sessions/${created.body.id}`)
      .send({ date: created.body.date, duration_minutes: 0 });

    expect(res.status).toBe(400);
  });
});

describe('saving a session with its songs and techniques', () => {
  const create = async (path: string, body: object) =>
    (await request(app).post(path).send(body)).body;
  const list = async () => (await request(app).get('/api/sessions')).body.data;
  const linked = (session: { songs: { id: number }[]; techniques: { id: number }[] }) => ({
    songs: session.songs.map(s => s.id),
    techniques: session.techniques.map(t => t.id),
  });

  async function library() {
    return {
      blackbird: await create('/api/songs', { title: 'Blackbird' }),
      yesterday: await create('/api/songs', { title: 'Yesterday' }),
      bend: await create('/api/techniques', { name: 'Bending' }),
      slide: await create('/api/techniques', { name: 'Slide' }),
    };
  }

  it('creates the session and its links in one request', async () => {
    const { blackbird, bend } = await library();

    const res = await request(app).post('/api/sessions').send({
      duration_minutes: 30, song_ids: [blackbird.id, blackbird.id], technique_ids: [bend.id],
    });

    expect(res.status).toBe(201);
    expect((await list()).map(linked)).toEqual([{ songs: [blackbird.id], techniques: [bend.id] }]);
  });

  it('replaces the links on update, and keeps them when the lists are left out', async () => {
    const { blackbird, yesterday, bend, slide } = await library();
    const session = await create('/api/sessions', {
      duration_minutes: 30, song_ids: [blackbird.id], technique_ids: [bend.id],
    });
    const put = (body: object) =>
      request(app).put(`/api/sessions/${session.id}`).send({ date: session.date, duration_minutes: 40, ...body });

    expect((await put({ song_ids: [yesterday.id], technique_ids: [slide.id] })).status).toBe(200);
    expect((await list()).map(linked)).toEqual([{ songs: [yesterday.id], techniques: [slide.id] }]);

    expect((await put({})).status).toBe(200);
    expect((await list()).map(linked)).toEqual([{ songs: [yesterday.id], techniques: [slide.id] }]);

    expect((await put({ song_ids: [], technique_ids: [] })).status).toBe(200);
    expect((await list()).map(linked)).toEqual([{ songs: [], techniques: [] }]);
  });

  it('keeps a linked song and technique that were since deleted from the library', async () => {
    const { blackbird, bend } = await library();
    const links = { song_ids: [blackbird.id], technique_ids: [bend.id] };
    const session = await create('/api/sessions', { duration_minutes: 30, ...links });
    await request(app).delete(`/api/songs/${blackbird.id}`);
    await request(app).delete(`/api/techniques/${bend.id}`);

    const res = await request(app)
      .put(`/api/sessions/${session.id}`)
      .send({ date: session.date, duration_minutes: 40, ...links });

    expect(res.status).toBe(200);
    expect((await list()).map(linked)).toEqual([{ songs: [blackbird.id], techniques: [bend.id] }]);
  });

  it.each([
    ['an unknown song id', { song_ids: [99999] }],
    ['an unknown technique id', { technique_ids: [99999] }],
    ['an id too large for the column', { song_ids: [3000000000] }],
    ['an id that is not a number', { song_ids: ['abc'] }],
    ['a list that is not an array', { technique_ids: 1 }],
  ])('rejects %s without creating or changing a session', async (_name, bad) => {
    const { blackbird, bend } = await library();
    const good = { song_ids: [blackbird.id], technique_ids: [bend.id] };
    const session = await create('/api/sessions', { duration_minutes: 30, notes: 'Before', ...good });
    const before = await list();

    const post = await request(app).post('/api/sessions').send({ duration_minutes: 20, ...good, ...bad });
    const put = await request(app)
      .put(`/api/sessions/${session.id}`)
      .send({ date: '2026-01-01', duration_minutes: 99, notes: 'After', song_ids: [], technique_ids: [], ...bad });

    expect(post.status).toBe(400);
    expect(put.status).toBe(400);
    expect(await list()).toEqual(before);
  });

  it('rejects a deleted song or technique that is newly added', async () => {
    const { blackbird, bend } = await library();
    await request(app).delete(`/api/songs/${blackbird.id}`);
    await request(app).delete(`/api/techniques/${bend.id}`);

    for (const links of [{ song_ids: [blackbird.id] }, { technique_ids: [bend.id] }]) {
      const res = await request(app).post('/api/sessions').send({ duration_minutes: 30, ...links });
      expect(res.status).toBe(400);
    }
    expect(await list()).toEqual([]);
  });
});

describe('DELETE /api/sessions/:id', () => {
  it('deletes a session', async () => {
    const created = await request(app).post('/api/sessions').send({ duration_minutes: 30 });

    const del = await request(app).delete(`/api/sessions/${created.body.id}`);
    expect(del.status).toBe(204);

    const get = await request(app).get(`/api/sessions/${created.body.id}`);
    expect(get.status).toBe(404);
  });

  it('returns 404 for unknown id', async () => {
    const res = await request(app).delete('/api/sessions/99999');
    expect(res.status).toBe(404);
  });
});

describe('invalid input', () => {
  it('returns 400 for an id that is not a number', async () => {
    expect((await request(app).get('/api/sessions/abc')).status).toBe(400);
  });

  it('returns 400 for an impossible date', async () => {
    const res = await request(app).post('/api/sessions').send({ date: '2026-02-31', duration_minutes: 30 });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/sessions with a retry key', () => {
  const create = (body: object) => request(app).post('/api/sessions').send(body);
  const entry = { date: '2026-04-17', duration_minutes: 30, retry_key: 'key-one' };

  async function makeSongs() {
    const first = await request(app).post('/api/songs').send({ title: 'First' });
    const second = await request(app).post('/api/songs').send({ title: 'Second' });
    return [first.body.id as number, second.body.id as number];
  }

  const saved = async () => (await request(app).get('/api/sessions')).body;

  it('creates one session when the same request is sent twice', async () => {
    const [song] = await makeSongs();
    const first = await create({ ...entry, song_ids: [song] });
    const second = await create({ ...entry, song_ids: [song] });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body).toEqual(first.body);
    const list = await saved();
    expect(list.total).toBe(1);
    expect(list.data[0].songs.map((s: { id: number }) => s.id)).toEqual([song]);
  });

  it('creates one session when the same requests arrive together', async () => {
    const [song] = await makeSongs();
    const responses = await Promise.all(
      Array.from({ length: 8 }, () => create({ ...entry, song_ids: [song] }))
    );

    expect(responses.map(r => r.status)).toEqual(Array(8).fill(201));
    expect(new Set(responses.map(r => r.body.id)).size).toBe(1);
    const list = await saved();
    expect(list.total).toBe(1);
    expect(list.data[0].songs.map((s: { id: number }) => s.id)).toEqual([song]);
  });

  it('saves the latest values when the entry changed before the retry', async () => {
    const [before, after] = await makeSongs();
    const first = await create({ ...entry, notes: 'Old', reference_url: 'https://example.com', song_ids: [before] });
    const second = await create({ ...entry, date: '2026-04-18', duration_minutes: 45, notes: 'New', song_ids: [after] });

    expect(second.body.id).toBe(first.body.id);
    const list = await saved();
    expect(list.total).toBe(1);
    expect(list.data[0]).toMatchObject({ date: '2026-04-18', duration_minutes: 45, notes: 'New', reference_url: null });
    expect(list.data[0].songs.map((s: { id: number }) => s.id)).toEqual([after]);
  });

  it('keeps the saved date when a retry leaves the date out', async () => {
    await create(entry);
    const res = await create({ duration_minutes: 30, retry_key: 'key-one' });
    expect(res.body.date).toBe('2026-04-17');
  });

  it('leaves the saved session unchanged when a retry is rejected', async () => {
    await create({ ...entry, notes: 'Kept' });
    const res = await create({ ...entry, notes: 'Lost', song_ids: [999] });

    expect(res.status).toBe(400);
    expect((await saved()).data[0].notes).toBe('Kept');
  });

  it('creates separate sessions for different keys, and for no key', async () => {
    await create(entry);
    await create({ ...entry, retry_key: 'key-two' });
    await create({ date: '2026-04-17', duration_minutes: 30 });
    await create({ date: '2026-04-17', duration_minutes: 30 });
    expect((await saved()).total).toBe(4);
  });

  it.each(['', 5, 'x'.repeat(101)])('rejects the retry key %j', async retry_key => {
    expect((await create({ ...entry, retry_key })).status).toBe(400);
    expect((await saved()).total).toBe(0);
  });
});
