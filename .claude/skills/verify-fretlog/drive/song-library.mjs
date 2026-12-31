import { drive, api, sql, assert, today } from './lib.mjs';

// Calls the real iTunes Search API, so it needs the internet
await drive(async ({ page, shot, ok, visible, gone }) => {
  await page.goto('/songs');
  await page.getByRole('button', { name: '+ Add song' }).click();
  const add = page.locator('.library-add-form');
  await add.getByPlaceholder('Song title').fill('Wonderwall');
  await add.getByPlaceholder('Artist name').fill('Oasis');
  await add.getByRole('button', { name: 'Find cover art' }).click();
  const art = add.getByRole('button', { name: /^Use cover art from .* by Oasis$/ }).first();
  await visible(art);
  await shot('cover-art-results');
  await art.click();
  await visible(add.getByRole('img', { name: 'Selected cover art' }));
  await add.getByRole('button', { name: 'Add song' }).click();
  await page.waitForURL(/\/songs\/\d+$/);
  const [song] = (await api('/songs')).body;
  assert.equal(song.title, 'Wonderwall');
  assert.match(song.cover_art_url, /^https:\/\/.*600x600bb/);
  assert.ok(song.album, 'the picked album is saved');
  ok(`searched iTunes and added a song with cover art (album "${song.album}")`);

  await page.goto('/songs');
  const row = title => page.getByRole('article').filter({ hasText: title });
  await visible(row('Wonderwall').getByRole('img', { name: 'Cover art for Wonderwall' }));
  await shot('listed');
  await row('Wonderwall').getByRole('button', { name: 'Edit' }).click();
  const edit = page.locator('.library-edit-form');
  await edit.locator('input').first().fill('Wonderwall (acoustic)');
  await edit.getByPlaceholder('https://…').fill('https://example.com/wonderwall');
  await edit.getByRole('button', { name: 'Save' }).click();
  await visible(row('Wonderwall (acoustic)').getByRole('link', { name: 'reference ↗' }));
  const { body: renamed } = await api(`/songs/${song.id}`);
  assert.deepEqual([renamed.title, renamed.reference_url], ['Wonderwall (acoustic)', 'https://example.com/wonderwall']);
  ok('Edit renames the song and sets its reference URL');

  const { body: session } = await api('/sessions', 'POST', { date: today(), duration_minutes: 5, song_ids: [song.id] });
  await row('Wonderwall (acoustic)').getByRole('button', { name: 'Delete' }).click();
  await visible(page.getByText("Sessions using it won't be affected."));
  await page.getByRole('button', { name: 'Yes, delete' }).click();
  await gone(row('Wonderwall (acoustic)'));
  await shot('deleted');
  assert.equal((await api(`/songs/${song.id}`)).status, 404);
  assert.equal(sql(`SELECT deleted_at IS NOT NULL FROM songs WHERE id = ${song.id}`), 't');
  assert.equal((await api(`/sessions/${session.id}`)).body.songs[0].title, 'Wonderwall (acoustic)');
  ok('Delete soft-deletes: gone from the library, still on the old session');
});
