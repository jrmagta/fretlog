import { test, expect } from '@playwright/test';
import { resetDb } from '../helpers/reset-db';
import { createSong } from '../helpers/seed';

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

const track = (trackName: string) => ({
  trackName,
  artistName: 'Nobody',
  primaryGenreName: 'Rock',
  collectionName: 'Practice Album',
  artworkUrl100: `https://art.example/${encodeURIComponent(trackName)}/100x100bb.png`,
});

test.beforeEach(async ({ page }) => {
  await resetDb();
  // iTunes is faked so that the test does not depend on it
  await page.route('https://itunes.apple.com/**', route => route.fulfill({
    headers: { 'Access-Control-Allow-Origin': '*' },
    json: { results: [track('Owned'), track('Wanted'), track('Unwanted'), track('Spare')] },
  }));
  await page.route('https://art.example/**', route => route.fulfill({ contentType: 'image/png', body: PIXEL }));
});

test('answer the questions, add a pick, dismiss one, and reload', async ({ page }) => {
  await createSong({ title: 'Owned', artist: 'Nobody' });
  const pick = (title: string) => page.getByRole('article', { name: `${title} by Nobody`, exact: true });

  await page.goto('/');
  await page.getByRole('link', { name: 'Suggestions' }).click();
  await page.getByLabel('Favorite artists').fill('Nobody');
  await page.getByRole('checkbox', { name: 'Rock' }).check();
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(pick('Wanted')).toContainText('Nobody is one of your favorite artists; matches your genre Rock');
  await expect(pick('Owned')).toHaveCount(0);

  await pick('Wanted').getByRole('button', { name: 'Add to library' }).click();
  await expect(page.getByText('Added Wanted to your library.')).toBeVisible();
  await pick('Unwanted').getByRole('button', { name: 'Not for me' }).click();
  await expect(pick('Unwanted')).toHaveCount(0);

  await page.reload();
  await expect(pick('Spare')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.getByRole('button', { name: 'Edit preferences' }).click();
  await expect(page.getByLabel('Favorite artists')).toHaveValue('Nobody');
  await expect(page.getByRole('checkbox', { name: 'Rock' })).toBeChecked();

  await page.goto('/songs');
  await expect(page.getByRole('img', { name: 'Cover art for Wanted' }))
    .toHaveAttribute('src', 'https://art.example/Wanted/600x600bb.png');
  await expect(page.getByText('Nobody')).toHaveCount(2);
});

test('text buttons do not get the light browser default box', async ({ page }) => {
  await createSong({ title: 'Owned', artist: 'Nobody' });
  const expectPlain = async (name: string) => {
    const button = page.getByRole('button', { name, exact: true }).first();
    await button.hover();
    await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(button).toHaveCSS('border-top-width', '0px');
  };

  await page.goto('/suggestions');
  await expectPlain('Skip');
  await page.getByLabel('Favorite artists').fill('Nobody');
  await page.getByRole('button', { name: 'Save' }).click();
  await expectPlain('Not for me');
  await page.getByRole('button', { name: 'Edit preferences' }).click();
  await expectPlain('Cancel');

  await page.goto('/songs');
  await page.getByRole('button', { name: 'Edit' }).click();
  await expectPlain('Cancel');
  await page.getByRole('button', { name: 'Find cover art' }).click();
  await page.getByRole('button', { name: 'Use cover art from Practice Album by Nobody' }).first().click();
  await expectPlain('Clear');
});
