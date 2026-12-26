import { test, expect } from '@playwright/test';
import { resetDb } from '../helpers/reset-db';

const ART = 'https://art.example/cover/600x600bb.png';
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

test.beforeEach(async ({ page }) => {
  await resetDb();
  // iTunes is faked so that the test does not depend on it
  await page.route('https://itunes.apple.com/**', route => route.fulfill({
    headers: { 'Access-Control-Allow-Origin': '*' },
    json: {
      results: [{
        artworkUrl100: 'https://art.example/cover/100x100bb.png',
        collectionName: 'Practice Album',
        artistName: 'Nobody',
      }],
    },
  }));
  await page.route('https://art.example/**', route => route.fulfill({ contentType: 'image/png', body: PIXEL }));
});

test('choose cover art for a new song, then clear it', async ({ page }) => {
  await page.goto('/songs');
  await page.getByRole('button', { name: '+ Add song' }).click();
  await page.getByPlaceholder('Song title').fill('Practice Piece');
  await page.getByRole('button', { name: 'Find cover art' }).click();
  await page.getByRole('button', { name: 'Use cover art from Practice Album by Nobody' }).click();
  await expect(page.getByRole('img', { name: 'Selected cover art' })).toHaveAttribute('src', ART);
  await page.getByRole('button', { name: 'Add song', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Practice Piece' })).toBeVisible();

  await page.goto('/songs');
  await expect(page.getByRole('img', { name: 'Cover art for Practice Piece' })).toHaveAttribute('src', ART);

  await page.getByRole('button', { name: 'Edit' }).click();
  await expect(page.getByPlaceholder('Album name')).toHaveValue('Practice Album');
  await expect(page.getByPlaceholder('Artist name')).toHaveValue('Nobody');
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('img', { name: 'No cover art for Practice Piece' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('img', { name: 'No cover art for Practice Piece' })).toBeVisible();
});
