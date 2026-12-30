import { drive, api, assert } from './lib.mjs';

const TAB = 'e|---0---3---|\nB|---1---0---|';

await drive(async ({ page, shot, ok, visible, gone, pick }) => {
  const { body: song } = await api('/songs', 'POST', { title: 'Tab Song' });
  await page.goto(`/songs/${song.id}`);
  await visible(page.getByText('No tabs yet'));
  await page.getByRole('button', { name: '+ Add tab' }).click();
  await page.getByLabel('Name').fill('Intro');
  await page.getByLabel('Tab', { exact: true }).fill(TAB);
  await page.getByLabel('Capo').fill('2');
  await page.getByRole('button', { name: 'Save tab' }).click();
  await page.getByRole('button', { name: '+ Add tab' }).click();
  await page.getByLabel('Name').fill('Lesson');
  await page.getByRole('radio', { name: 'Link' }).check();
  await page.getByRole('textbox', { name: 'Link' }).fill('https://example.com/tab');
  await page.getByRole('button', { name: 'Save tab' }).click();
  await visible(page.getByRole('link', { name: /Lesson/ }));
  await shot('tabs');
  const tabs = (await api(`/songs/${song.id}/tabs`)).body;
  assert.deepEqual(tabs.map(t => [t.name, t.content, t.url, t.capo]),
    [['Intro', TAB, null, 2], ['Lesson', null, 'https://example.com/tab', null]]);
  ok('a pasted tab and a link tab are saved');

  await page.getByRole('button', { name: /^Intro/ }).click();
  const viewer = page.getByRole('dialog', { name: 'Tab Song: Intro' });
  assert.equal(await viewer.locator('pre').textContent(), TAB);
  const fontSize = () => viewer.locator('pre').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  const before = await fontSize();
  await viewer.getByRole('button', { name: 'Larger text' }).click();
  const after = await fontSize();
  assert.ok(after > before, `Larger text went from ${before}px to ${after}px`);
  await shot('viewer');
  await viewer.getByRole('button', { name: 'Close tab' }).click();
  await gone(viewer);
  ok('the viewer shows the tab as pasted, enlarges text and closes');

  await page.goto('/');
  await page.getByRole('button', { name: 'Start Practice' }).click();
  const practice = page.getByRole('region', { name: 'Practice songs' });
  await pick(practice, 'Pick a song to see its tabs…', 'Tab Song');
  await practice.getByRole('button', { name: 'Intro' }).click();
  await visible(viewer.locator('.tab-viewer-elapsed'));
  await shot('viewer-while-practising');
  await page.keyboard.press('Escape');
  await gone(viewer);
  ok('the tab opens from the running practice, with the elapsed time');

  await page.goto(`/songs/${song.id}`);
  await page.getByRole('button', { name: 'Edit Intro' }).click();
  await page.getByLabel('Name').fill('Intro riff');
  await page.getByRole('button', { name: 'Save tab' }).click();
  await visible(page.getByRole('button', { name: 'Delete Intro riff' }));
  await page.getByRole('button', { name: 'Delete Lesson' }).click();
  await page.getByRole('button', { name: 'Yes, delete' }).click();
  await gone(page.getByRole('link', { name: /Lesson/ }));
  assert.deepEqual((await api(`/songs/${song.id}/tabs`)).body.map(t => t.name), ['Intro riff']);
  ok('a tab can be renamed and deleted');
});
