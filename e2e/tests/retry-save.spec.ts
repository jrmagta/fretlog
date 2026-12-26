import { test, expect, type Page } from '@playwright/test';
import { resetDb } from '../helpers/reset-db';

// A hostname other than localhost over plain HTTP is not a secure context, as on a home server.
// Chromium sends this one to the local machine, and Vite allows .ts.net hosts.
const HOST = 'fretlog.ts.net';
test.use({ launchOptions: { args: [`--host-resolver-rules=MAP ${HOST} 127.0.0.1`] } });

test.beforeEach(async () => {
  await resetDb();
});

async function openOverPlainHttp(page: Page, baseURL: string, path = '/') {
  const url = new URL(path, baseURL);
  url.hostname = HOST;
  await page.goto(url.href);
  expect(await page.evaluate(() => window.isSecureContext)).toBe(false);
}

// Lets the server handle the first save, then drops its reply
async function loseFirstReply(page: Page) {
  let lost = false;
  await page.route('**/api/sessions', async route => {
    if (lost || route.request().method() !== 'POST') return route.continue();
    lost = true;
    expect((await route.fetch({ url: route.request().url().replace(HOST, 'localhost') })).status()).toBe(201);
    await route.abort();
  });
}

async function expectOneSession(page: Page, notes: string) {
  const res = await page.request.get('/api/sessions');
  const { total, data } = await res.json();
  expect(total).toBe(1);
  expect(data[0].notes).toBe(notes);
}

test('quick log: a retry after a lost reply saves one session with the latest values', async ({ page, baseURL }) => {
  await openOverPlainHttp(page, baseURL!);
  await loseFirstReply(page);

  const form = page.locator('form').filter({ hasText: 'Log Session' });
  await form.getByLabel('Minutes').fill('25');
  await form.getByLabel('Notes').fill('First try');
  await form.getByRole('button', { name: 'Log Session' }).click();
  await expect(form.getByRole('alert')).toBeVisible();

  await form.getByLabel('Notes').fill('Second try');
  await form.getByRole('button', { name: 'Log Session' }).click();
  await expect(page.getByRole('article').filter({ hasText: 'Second try' })).toBeVisible();

  await expectOneSession(page, 'Second try');
});

test('end session: a retry after a lost reply and a reload saves one session', async ({ page, baseURL }) => {
  await openOverPlainHttp(page, baseURL!);
  await loseFirstReply(page);

  await page.getByRole('button', { name: 'Start Practice' }).click();
  await page.getByRole('button', { name: 'End Session' }).click();
  const overlay = page.getByRole('dialog', { name: 'End session' });
  await overlay.getByRole('button', { name: 'Save Session' }).click();
  await expect(overlay.getByRole('alert')).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'End Session' }).click();
  await overlay.getByLabel('Notes').fill('After reload');
  await overlay.getByRole('button', { name: 'Save Session' }).click();
  await expect(overlay).toBeHidden();

  await expectOneSession(page, 'After reload');
});

test('session form: a retry after a lost reply saves one session', async ({ page, baseURL }) => {
  await openOverPlainHttp(page, baseURL!, '/sessions/new');
  await loseFirstReply(page);

  await page.getByLabel('Duration (min)').fill('30');
  await page.getByLabel('Notes').fill('From the form');
  await page.getByRole('button', { name: 'Log Session' }).click();
  await expect(page.getByRole('alert')).toBeVisible();

  await page.getByRole('button', { name: 'Log Session' }).click();
  await expect(page.getByRole('article').filter({ hasText: 'From the form' })).toBeVisible();

  await expectOneSession(page, 'From the form');
});
