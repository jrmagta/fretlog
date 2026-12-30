import { drive, api, assert, today } from './lib.mjs';

await drive(async ({ page, shot, ok, visible }) => {
  const now = new Date();
  // Days since Monday and since the 1st: what falls in this week and this month
  const sinceMonday = (now.getDay() + 6) % 7;
  const sinceFirst = now.getDate() - 1;
  const entries = [[0, 20], [1, 30], [2, 40], [10, 60], [40, 500]];
  for (const [ago, mins] of entries) await api('/sessions', 'POST', { date: today(ago), duration_minutes: mins });
  const sum = since => entries.filter(([ago]) => ago <= since).reduce((t, [, m]) => t + m, 0);
  const format = m => m < 60 ? `${m}m` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`;
  const expected = { streak_days: 3, week_minutes: sum(sinceMonday), month_minutes: sum(sinceFirst) };

  assert.deepEqual((await api(`/sessions/stats?today=${today()}`)).body, expected);
  await page.goto('/');
  const stat = label => page.locator('.stat-item', { hasText: label }).locator('.stat-value');
  await visible(page.getByRole('article').first());
  assert.equal((await stat('day streak').innerText()).replace('●', '').trim(), '3');
  assert.equal(await stat('this week').innerText(), format(expected.week_minutes));
  assert.equal(await stat('this month').innerText(), format(expected.month_minutes));
  await shot('totals');
  ok(`streak 3, week ${format(expected.week_minutes)}, month ${format(expected.month_minutes)}`);
});
