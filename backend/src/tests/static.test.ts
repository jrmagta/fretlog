import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { Express } from 'express';
import request from 'supertest';

let dir: string;
let app: Express;

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fretlog-static-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<title>Fretlog</title>');
  fs.writeFileSync(path.join(dir, 'app.js'), 'console.log(1)');
  process.env.STATIC_DIR = dir;
  app = (await import('../app')).default;
});

afterAll(() => {
  delete process.env.STATIC_DIR;
  fs.rmSync(dir, { recursive: true });
});

describe('with STATIC_DIR set', () => {
  it('serves built files', async () => {
    const res = await request(app).get('/app.js');
    expect(res.status).toBe(200);
    expect(res.text).toBe('console.log(1)');
  });

  it.each(['/', '/sessions/3/edit'])('serves the app for the page %s', async url => {
    const res = await request(app).get(url);
    expect(res.status).toBe(200);
    expect(res.text).toContain('<title>Fretlog</title>');
  });

  it('does not serve the app for unknown API routes', async () => {
    expect((await request(app).get('/api/nope')).status).toBe(404);
  });
});
