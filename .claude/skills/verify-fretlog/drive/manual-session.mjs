import { drive, api, assert, today } from './lib.mjs';

await drive(async ({ page, shot, ok, visible, pick }) => {
  await page.goto('/');
  const quick = page.locator('.quicklog-form');
  await quick.getByLabel('Minutes').fill('45');
  await pick(quick, 'Add a song…', 'Blackbird', 'Add "Blackbird"');
  await pick(quick, 'Add a technique…', 'Fingerpicking', 'Add "Fingerpicking"');
  await quick.getByLabel('Notes').fill('Quick log entry');
  await quick.getByLabel('Reference URL').fill('https://example.com/blackbird');
  await quick.getByRole('button', { name: 'Log Session' }).click();
  await visible(page.getByRole('article').filter({ hasText: 'Quick log entry' }));
  await shot('quick-log');
  ok('Log manually on the dashboard saves and lists the session');

  await page.getByRole('link', { name: '+ New' }).click();
  await visible(page.getByRole('heading', { name: 'New Session' }));
  await page.getByLabel('Date').fill(today(1));
  await page.getByLabel('Duration (min)').fill('90');
  const form = page.locator('.session-form');
  await pick(form, 'Add a song…', 'Blackbird');
  await pick(form, 'Add a technique…', 'Fingerpicking');
  await page.getByLabel('Notes').fill('Full form entry');
  await shot('new-session-form');
  await page.getByRole('button', { name: 'Log Session' }).click();
  const card = page.getByRole('article').filter({ hasText: 'Full form entry' });
  await visible(card.getByText('1h 30m'));
  await shot('both-listed');
  ok('+ New saves a past-dated session using library items');

  const { body } = await api('/sessions');
  assert.deepEqual(
    body.data.map(s => [s.date, s.duration_minutes, s.notes, s.songs.map(x => x.title), s.techniques.map(x => x.name)]),
    [[today(), 45, 'Quick log entry', ['Blackbird'], ['Fingerpicking']],
     [today(1), 90, 'Full form entry', ['Blackbird'], ['Fingerpicking']]],
  );
  assert.equal((await api('/songs')).body.length, 1);
  assert.equal((await api('/techniques')).body.length, 1);
  assert.equal((await api('/sessions', 'POST', { date: today() })).status, 400);
  ok('API holds both, one shared song and technique; a session without minutes is refused with 400');
});
