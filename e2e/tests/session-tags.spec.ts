import { test, expect, type Page } from '@playwright/test';
import { resetDb } from '../helpers/reset-db';

test.beforeEach(async () => {
  await resetDb();
});

async function expectTags(page: Page) {
  const card = page.getByRole('article').filter({ hasText: 'Tagged session' });
  await expect(card.locator('.tag-song')).toHaveText(['Blackbird']);
  await expect(card.locator('.tag-technique')).toHaveText(['Fingerpicking']);
}

test('song and technique tags show without expanding, even after deletion from the library', async ({ page }) => {
  await page.goto('/');
  const form = page.locator('form').filter({ hasText: 'Log Session' });
  await form.getByLabel('Minutes').fill('25');
  await form.getByLabel('Notes').fill('Tagged session');
  await form.getByPlaceholder('Add a song…').fill('Blackbird');
  await form.getByRole('option', { name: 'Add "Blackbird"' }).click();
  await form.getByPlaceholder('Add a technique…').fill('Fingerpicking');
  await form.getByRole('option', { name: 'Add "Fingerpicking"' }).click();
  await expect(form.getByRole('button', { name: 'Remove Blackbird' })).toBeVisible();
  await expect(form.getByRole('button', { name: 'Remove Fingerpicking' })).toBeVisible();
  await form.getByRole('button', { name: 'Log Session' }).click();

  await expectTags(page);
  await page.goto('/sessions');
  await expectTags(page);

  await page.getByRole('button', { name: /Tagged session/ }).click();
  await expect(page.locator('.history-detail .tag')).toHaveCount(2);
  await expectTags(page);

  for (const kind of ['songs', 'techniques']) {
    const items: { id: number }[] = await (await page.request.get(`/api/${kind}`)).json();
    expect(items).toHaveLength(1);
    expect((await page.request.delete(`/api/${kind}/${items[0].id}`)).status()).toBe(204);
  }

  await page.goto('/sessions');
  await expectTags(page);
  await page.goto('/');
  await expectTags(page);
});
