import { test, expect } from '@playwright/test';
import { resetDb } from '../helpers/reset-db';

test.beforeEach(async () => {
  await resetDb();
});

test('start timer, end session via overlay, see it in recent sessions', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('No sessions yet')).toBeVisible();

  await page.getByRole('button', { name: 'Start Practice' }).click();
  await expect(page.locator('.timer-display')).toHaveText(/^00:0[1-9]$/);

  await page.getByRole('button', { name: 'End Session' }).click();

  const dialog = page.getByRole('dialog', { name: 'End session' });
  await dialog.getByLabel('Notes').fill('Timer smoke test');
  await dialog.getByRole('button', { name: 'Save Session' }).click();
  await expect(dialog).not.toBeVisible();

  const card = page.getByRole('article').filter({ hasText: 'Timer smoke test' });
  await expect(card).toBeVisible();
  await expect(card.locator('.session-duration')).toHaveText('1m');
});
