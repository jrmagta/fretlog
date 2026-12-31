import { drive, api, sql, assert, today } from './lib.mjs';

await drive(async ({ page, shot, ok, visible, gone, pick }) => {
  await page.clock.install(); // lets the timer run for minutes in no time
  await page.goto('/');
  await page.getByRole('button', { name: 'Start Practice' }).click();
  await visible(page.getByText('Practicing'));
  await visible(page.locator('.timer-display', { hasText: /^00:0\d$/ }));
  ok('Start Practice starts the timer');

  const practice = page.getByRole('region', { name: 'Practice songs' });
  await pick(practice, 'Pick a song to see its tabs…', 'Little Wing', 'Add "Little Wing"');
  await visible(practice.getByText('No tabs yet'));
  await page.clock.fastForward('25:00');
  await visible(page.locator('.timer-display', { hasText: /^25:0\d$/ }));
  await shot('timer-running');
  ok('a song can be added while the timer runs; the timer shows 25 minutes');

  await page.reload();
  await visible(page.getByText('Practicing'));
  await visible(practice.getByRole('button', { name: 'Remove Little Wing' }));
  await visible(page.locator('.timer-display', { hasText: /^25:\d\d$/ }));
  ok('a reload keeps the running practice and its song');

  await page.getByRole('button', { name: 'End Session' }).click();
  const dialog = page.getByRole('dialog', { name: 'End session' });
  await visible(dialog.getByText('25m'));
  await pick(dialog, 'Add a technique…', 'Hybrid picking', 'Add "Hybrid picking"');
  await dialog.getByLabel('Notes').fill('Intro, slowly');
  await dialog.getByLabel('Reference URL').fill('https://example.com/little-wing');
  await shot('end-session');
  await dialog.getByRole('button', { name: 'Save Session' }).click();
  await gone(dialog);

  const card = page.getByRole('article').filter({ hasText: 'Intro, slowly' });
  for (const text of ['25m', 'Little Wing', 'Hybrid picking', 'reference ↗']) await visible(card.getByText(text));
  await shot('saved');
  const { body } = await api('/sessions');
  assert.equal(body.total, 1);
  const [s] = body.data;
  assert.deepEqual(
    [s.date, s.duration_minutes, s.notes, s.reference_url, s.songs.map(x => x.title), s.techniques.map(x => x.name)],
    [today(), 25, 'Intro, slowly', 'https://example.com/little-wing', ['Little Wing'], ['Hybrid picking']],
  );
  assert.equal(sql('SELECT count(*) FROM session_songs'), '1');
  ok('Save Session stores duration, date, song, technique, notes and URL');

  await page.getByRole('button', { name: 'Start Practice' }).click();
  await page.getByRole('button', { name: 'End Session' }).click();
  await dialog.getByRole('button', { name: 'Discard' }).click();
  await gone(dialog);
  await visible(page.getByRole('button', { name: 'Start Practice' }));
  assert.equal(sql('SELECT count(*) FROM sessions'), '1');
  ok('Discard saves nothing');
});
