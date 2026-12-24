import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../app';
import { setupTestDb, clearTables, teardownTestDb } from './helpers';

const TAB = '    Am\ne|--0--1--|\nB|--1--1--|';

let songId: number;
let tabs: string;

async function createSong(title: string): Promise<number> {
  const res = await request(app).post('/api/songs').send({ title });
  return res.body.id;
}

beforeAll(async () => { await setupTestDb(); });
afterAll(async () => { await teardownTestDb(); });
beforeEach(async () => {
  await clearTables();
  songId = await createSong('Practice Piece');
  tabs = `/api/songs/${songId}/tabs`;
});

describe('POST /api/songs/:songId/tabs', () => {
  it('stores pasted text with its leading spaces', async () => {
    const res = await request(app).post(tabs).send({
      name: ' Intro ', content: TAB, tuning: 'Drop D', capo: 2, notes: 'Slowly',
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      song_id: songId, name: 'Intro', content: TAB, url: null, tuning: 'Drop D', capo: 2, notes: 'Slowly',
    });
  });

  it('stores a link', async () => {
    const res = await request(app).post(tabs).send({ name: 'Solo', url: 'https://example.com/solo' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      content: null, url: 'https://example.com/solo', tuning: null, capo: null, notes: null,
    });
  });

  it('converts Windows line endings', async () => {
    const res = await request(app).post(tabs).send({ name: 'Intro', content: 'e|--0--|\r\nB|--1--|' });
    expect(res.body.content).toBe('e|--0--|\nB|--1--|');
  });

  it('accepts a tab longer than 100 kB', async () => {
    const res = await request(app).post(tabs).send({ name: 'Full', content: 'e|--0--|\n'.repeat(20_000) });
    expect(res.status).toBe(201);
  });

  it.each([
    ['a missing name', { content: TAB }],
    ['a blank name', { name: '  ', content: TAB }],
    ['neither text nor link', { name: 'Intro' }],
    ['blank text', { name: 'Intro', content: ' \n ' }],
    ['both text and link', { name: 'Intro', content: TAB, url: 'https://example.com' }],
    ['a javascript link', { name: 'Intro', url: 'javascript:alert(1)' }],
    ['a link without a scheme', { name: 'Intro', url: 'example.com/tab' }],
    ['a negative capo', { name: 'Intro', content: TAB, capo: -1 }],
    ['a fractional capo', { name: 'Intro', content: TAB, capo: 1.5 }],
    ['a capo sent as text', { name: 'Intro', content: TAB, capo: '2' }],
  ])('rejects %s', async (_case, body) => {
    const res = await request(app).post(tabs).send(body);
    expect(res.status).toBe(400);
  });

  it('rejects an empty request', async () => {
    const res = await request(app).post(tabs);
    expect(res.status).toBe(400);
  });

  it('returns 404 for an unknown song', async () => {
    const res = await request(app).post('/api/songs/99999/tabs').send({ name: 'Intro', content: TAB });
    expect(res.status).toBe(404);
  });
});

describe('GET /api/songs/:songId/tabs', () => {
  it('lists only that song\'s tabs, oldest first', async () => {
    const otherId = await createSong('Another Piece');
    await request(app).post(tabs).send({ name: 'Verse', content: TAB });
    await request(app).post(`/api/songs/${otherId}/tabs`).send({ name: 'Other', content: TAB });
    await request(app).post(tabs).send({ name: 'Intro', content: TAB });

    const res = await request(app).get(tabs);

    expect(res.status).toBe(200);
    expect(res.body.map((t: { name: string }) => t.name)).toEqual(['Verse', 'Intro']);
  });

  it('returns 404 for an unknown or deleted song', async () => {
    expect((await request(app).get('/api/songs/99999/tabs')).status).toBe(404);

    await request(app).delete(`/api/songs/${songId}`);
    expect((await request(app).get(tabs)).status).toBe(404);
  });
});

describe('PUT /api/songs/:songId/tabs/:tabId', () => {
  it('replaces every field, so a text tab can become a link', async () => {
    const { body } = await request(app).post(tabs).send({ name: 'Intro', content: TAB, capo: 2 });
    const res = await request(app).put(`${tabs}/${body.id}`).send({ name: 'Riff', url: 'https://example.com' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'Riff', content: null, url: 'https://example.com', capo: null });
  });

  it('rejects an invalid tab', async () => {
    const { body } = await request(app).post(tabs).send({ name: 'Intro', content: TAB });
    const res = await request(app).put(`${tabs}/${body.id}`).send({ name: 'Intro' });
    expect(res.status).toBe(400);
  });

  it('returns 404 for a tab of another song', async () => {
    const otherId = await createSong('Another Piece');
    const { body } = await request(app).post(tabs).send({ name: 'Intro', content: TAB });
    const res = await request(app).put(`/api/songs/${otherId}/tabs/${body.id}`).send({ name: 'X', content: TAB });
    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/songs/:songId/tabs/:tabId', () => {
  it('removes the tab', async () => {
    const { body } = await request(app).post(tabs).send({ name: 'Intro', content: TAB });

    expect((await request(app).delete(`${tabs}/${body.id}`)).status).toBe(204);
    expect((await request(app).get(tabs)).body).toEqual([]);
    expect((await request(app).delete(`${tabs}/${body.id}`)).status).toBe(404);
  });

  it('returns 404 for a tab of another song', async () => {
    const otherId = await createSong('Another Piece');
    const { body } = await request(app).post(tabs).send({ name: 'Intro', content: TAB });

    expect((await request(app).delete(`/api/songs/${otherId}/tabs/${body.id}`)).status).toBe(404);
    expect((await request(app).get(tabs)).body).toHaveLength(1);
  });
});
