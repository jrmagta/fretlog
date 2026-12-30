import { drive, api, assert } from './lib.mjs';

// Calls the real iTunes Search API, so it needs the internet
await drive(async ({ page, shot, ok, visible, gone }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Suggestions' }).click();
  await page.getByLabel('Favorite artists').fill('Oasis');
  await page.getByRole('checkbox', { name: 'Rock' }).check();
  await page.getByRole('button', { name: 'Save' }).click();
  const picks = page.getByRole('article');
  await picks.first().waitFor({ timeout: 45_000 });
  const count = await picks.count();
  assert.ok(count >= 2 && count <= 12, `2 to 12 suggestions, got ${count}`);
  const first = await picks.nth(0).getAttribute('aria-label');
  const second = await picks.nth(1).getAttribute('aria-label');
  assert.match(await picks.nth(0).innerText(), /Oasis is one of your favorite artists/);
  for (const pick of await picks.all()) {
    const reason = (await pick.locator('.suggestion-reason').textContent()).trim();
    assert.ok(reason, `no reason on "${await pick.getAttribute('aria-label')}"`);
  }
  await shot('suggestions');
  ok(`${count} suggestions, each with a reason; first is "${first}"`);

  const byName = name => page.getByRole('article', { name, exact: true });
  await byName(first).getByRole('button', { name: 'Add to library' }).click();
  await visible(page.getByText(/^Added .* to your library\.$/));
  await gone(byName(first));
  const songs = (await api('/songs')).body;
  assert.equal(songs.length, 1);
  assert.equal(`${songs[0].title} by ${songs[0].artist}`, first);
  assert.match(songs[0].cover_art_url, /^https:/);
  ok('Add to library saves the song with its cover art');

  await byName(second).getByRole('button', { name: 'Not for me' }).click();
  await gone(byName(second));
  await page.reload();
  await picks.first().waitFor({ timeout: 45_000 });
  const { body } = await api('/suggestions/context');
  assert.deepEqual(body.preferences, { artists: ['Oasis'], genres: ['Rock'] });
  assert.deepEqual(body.dismissed.map(s => `${s.title} by ${s.artist}`), [second]);
  assert.equal(await byName(first).count() + await byName(second).count(), 0);
  await shot('after-reload');
  ok('Not for me and the preferences survive a reload');
});
