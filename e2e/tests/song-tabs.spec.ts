import { test, expect } from '@playwright/test';
import { resetDb } from '../helpers/reset-db';
import { createSong, createTab } from '../helpers/seed';

// Made up for this test, and wider than a phone screen
const TAB = [
  '      Am              C',
  ...['e', 'B', 'G', 'D', 'A', 'E'].map(string => `${string}|${'--0--1--2--3--'.repeat(8)}|`),
].join('\n');

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test.beforeEach(async () => {
  await resetDb();
});

test('add a song and a tab from the library and read it', async ({ page }) => {
  await page.goto('/songs');
  await page.getByRole('button', { name: '+ Add song' }).click();
  await page.getByPlaceholder('Song title').fill('Practice Piece');
  await page.getByRole('button', { name: 'Add song', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Practice Piece' })).toBeVisible();

  await page.getByRole('link', { name: '← Songs' }).click();
  await page.getByRole('link', { name: 'Practice Piece' }).click();

  await page.getByRole('button', { name: '+ Add tab' }).click();
  await page.getByLabel('Name').fill('Intro');
  await page.getByLabel('Tab', { exact: true }).fill(TAB);
  await page.getByLabel('Tuning').fill('Drop D');
  await page.getByRole('button', { name: 'Save tab' }).click();
  await page.getByRole('button', { name: /^Intro/ }).click();

  const viewer = page.getByRole('dialog', { name: 'Practice Piece: Intro' });
  const content = viewer.locator('pre');
  await expect(viewer).toContainText('Drop D');
  expect(await content.textContent()).toBe(TAB);

  // Long lines scroll sideways inside the viewer instead of wrapping
  expect(await content.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.goBack();
  await expect(viewer).not.toBeVisible();
  await expect(page.getByRole('heading', { name: 'Practice Piece' })).toBeVisible();
});

test('read a tab while the timer runs, reload, and save the session with its song', async ({ page }) => {
  const song = await createSong({ title: 'Practice Piece' });
  await createTab(song.id, { name: 'Intro', content: TAB });
  await createTab(song.id, { name: 'Lesson', url: 'https://example.com/lesson' });
  await page.goto('/');

  await page.getByRole('button', { name: 'Start Practice' }).click();
  await page.getByPlaceholder('Pick a song').click();
  await page.getByRole('option', { name: 'Practice Piece' }).click();
  await expect(page.getByRole('link', { name: /Lesson/ })).toHaveAttribute('target', '_blank');

  await page.getByRole('button', { name: 'Intro' }).click();
  const viewer = page.getByRole('dialog', { name: 'Practice Piece: Intro' });
  await expect(viewer.locator('.tab-viewer-elapsed')).toHaveText(/^00:0[2-9]$/);

  await page.reload();
  await expect(viewer.locator('.tab-viewer-elapsed')).toHaveText(/^00:(0[3-9]|1\d)$/);
  await viewer.getByRole('button', { name: 'Close tab' }).click();
  await expect(viewer).not.toBeVisible();

  await page.getByRole('button', { name: 'End Session' }).click();
  await page.getByRole('button', { name: 'Save Session' }).click();
  await expect(page.getByRole('article').filter({ hasText: '1m' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('button', { name: 'Start Practice' })).toBeVisible();

  await page.goto('/sessions');
  await page.getByRole('article').first().click();
  await expect(page.locator('.history-detail').getByText('Practice Piece')).toBeVisible();
});

test('add the first tab during practice without losing the timer', async ({ page }) => {
  await createSong({ title: 'Practice Piece' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Start Practice' }).click();
  await page.getByPlaceholder('Pick a song').click();
  await page.getByRole('option', { name: 'Practice Piece' }).click();
  await page.getByRole('link', { name: '+ Add tab' }).click();

  await page.getByLabel('Name').fill('Intro');
  await page.getByLabel('Tab', { exact: true }).fill(TAB);
  await page.getByRole('button', { name: 'Save tab' }).click();
  await expect(page.getByRole('button', { name: /^Intro/ })).toBeVisible();

  await page.goto('/');
  await expect(page.getByRole('button', { name: 'End Session' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Intro' })).toBeVisible();
});

test('keep the screen awake while a tab is open', async ({ page, context }) => {
  await context.grantPermissions(['screen-wake-lock']); // headless Chromium refuses it by default
  await page.addInitScript(() => {
    const locks: WakeLockSentinel[] = [];
    Object.assign(window, { locks });
    const request = navigator.wakeLock.request.bind(navigator.wakeLock);
    navigator.wakeLock.request = async type => {
      const lock = await request(type);
      locks.push(lock);
      return lock;
    };
  });
  const held = () => page.evaluate(
    () => (window as unknown as { locks: WakeLockSentinel[] }).locks.filter(l => !l.released).length
  );

  const song = await createSong({ title: 'Practice Piece' });
  await createTab(song.id, { name: 'Intro', content: TAB });
  await page.goto(`/songs/${song.id}`);
  await page.getByRole('button', { name: /^Intro/ }).click();
  await expect.poll(held).toBe(1);

  await page.getByRole('button', { name: 'Close tab' }).click();
  await expect.poll(held).toBe(0);
});
