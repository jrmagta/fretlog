import { drive, api, sql, assert, today } from './lib.mjs';

await drive(async ({ page, shot, ok, visible, gone, pick }) => {
  const song = (await api('/songs', 'POST', { title: 'Old Song' })).body;
  for (let i = 21; i >= 1; i--) {
    await api('/sessions', 'POST', { date: today(i), duration_minutes: 10, notes: `filler ${i}` });
  }
  const { body: target } = await api('/sessions', 'POST', {
    date: today(), duration_minutes: 30, notes: 'Before edit', song_ids: [song.id],
  });

  await page.goto('/');
  await page.getByRole('link', { name: 'View all sessions →' }).click();
  await visible(page.getByText('22 sessions'));
  await visible(page.getByText('1 / 2'));
  assert.equal(await page.getByRole('article').count(), 20);
  await page.getByRole('button', { name: 'Next →' }).click();
  await visible(page.getByText('filler 21', { exact: true }));
  assert.equal(await page.getByRole('article').count(), 2);
  await page.getByRole('button', { name: '← Prev' }).click();
  ok('history lists 22 sessions on 2 pages of 20');

  const row = text => page.getByRole('article').filter({ has: page.getByText(text, { exact: true }) });
  await row('Before edit').locator('.history-expand-area').click();
  await visible(row('Before edit').locator('.history-detail').getByText('Old Song'));
  await shot('expanded');
  ok('a row expands to its detail');

  await row('Before edit').getByRole('link', { name: 'Edit' }).click();
  await visible(page.getByRole('heading', { name: 'Edit Session' }));
  assert.equal(await page.getByLabel('Duration (min)').inputValue(), '30');
  await page.getByLabel('Duration (min)').fill('55');
  await page.getByLabel('Notes').fill('After edit');
  await page.getByLabel('Reference URL').fill('https://example.com/edited');
  await page.getByRole('button', { name: 'Remove Old Song' }).click();
  await pick(page.locator('.session-form'), 'Add a song…', 'New Song', 'Add "New Song"');
  await pick(page.locator('.session-form'), 'Add a technique…', 'Vibrato', 'Add "Vibrato"');
  await shot('edit-form');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await visible(page.getByRole('article').filter({ hasText: 'After edit' }));
  const { body: edited } = await api(`/sessions/${target.id}`);
  assert.deepEqual(
    [edited.duration_minutes, edited.notes, edited.reference_url, edited.songs.map(x => x.title), edited.techniques.map(x => x.name)],
    [55, 'After edit', 'https://example.com/edited', ['New Song'], ['Vibrato']],
  );
  ok('Edit changes duration, notes, URL, songs and techniques');

  await page.goto('/sessions');
  await row('After edit').getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await gone(page.getByText('Delete this session?'));
  assert.equal((await api(`/sessions/${target.id}`)).status, 200);
  ok('Cancel keeps the session');

  await row('After edit').getByRole('button', { name: 'Delete' }).click();
  await shot('confirm-delete');
  await page.getByRole('button', { name: 'Yes, delete' }).click();
  await visible(page.getByText('21 sessions'));
  await gone(row('After edit'));
  await shot('deleted');
  assert.equal((await api(`/sessions/${target.id}`)).status, 404);
  assert.equal(sql(`SELECT count(*) FROM session_songs WHERE session_id = ${target.id}`), '0');
  assert.equal(sql(`SELECT count(*) FROM session_techniques WHERE session_id = ${target.id}`), '0');
  assert.equal((await api('/songs')).body.length, 2);
  ok('Yes, delete removes the session and its links, not the songs');
});
