import { test, expect } from '@playwright/test';
import { resetDb } from '../helpers/reset-db';

test.beforeEach(async () => {
  await resetDb();
});

test('manually log a session via the quick-log form', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('No sessions yet')).toBeVisible();

  const form = page.locator('form').filter({ hasText: 'Log Session' });
  await form.getByLabel('Date').fill('2026-03-14');
  await form.getByLabel('Minutes').fill('25');
  await form.getByLabel('Notes').fill('Manual quick log');
  await form.getByRole('button', { name: 'Log Session' }).click();

  const card = page.getByRole('article').filter({ hasText: 'Manual quick log' });
  await expect(card).toBeVisible();
  await expect(card.locator('.session-duration')).toHaveText('25m');
  await expect(card.locator('.session-month')).toHaveText(/^mar$/i);
  await expect(card.locator('.session-day')).toHaveText('14');
});
