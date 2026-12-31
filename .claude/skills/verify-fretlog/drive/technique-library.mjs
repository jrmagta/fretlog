import { drive, api, sql, assert, today } from './lib.mjs';

await drive(async ({ page, shot, ok, visible, gone }) => {
  await page.goto('/techniques');
  await visible(page.getByText('No techniques yet'));
  const row = name => page.getByRole('article').filter({ hasText: name });
  for (const [name, category] of [['Sweep picking', 'Picking'], ['Bends', 'Fretting']]) {
    await page.getByRole('button', { name: '+ Add technique' }).click();
    const add = page.locator('.library-add-form');
    await add.getByPlaceholder('Technique name').fill(name);
    await add.getByPlaceholder('e.g. Picking, Fretting…').fill(category);
    await add.getByPlaceholder('https://…').fill('https://example.com/lesson');
    await add.getByRole('button', { name: 'Add technique' }).click();
    await visible(row(name));
  }
  await visible(page.getByText('2 techniques'));
  await shot('added');
  assert.match((await page.getByRole('article').allInnerTexts()).join('|'), /^Bends[^|]*\|Sweep picking[^|]*$/);
  assert.deepEqual((await api('/techniques')).body.map(t => [t.name, t.category]),
    [['Bends', 'Fretting'], ['Sweep picking', 'Picking']]);
  ok('two techniques added, listed by name');

  await row('Bends').getByRole('button', { name: 'Edit' }).click();
  const edit = page.locator('.library-edit-form');
  await edit.locator('input').first().fill('Unison bends');
  await edit.getByRole('button', { name: 'Save' }).click();
  await visible(row('Unison bends'));
  const [, bends] = (await api('/techniques')).body;
  assert.equal(bends.name, 'Unison bends');
  ok('Edit renames a technique');

  const { body: session } = await api('/sessions', 'POST', { date: today(), duration_minutes: 5, technique_ids: [bends.id] });
  await row('Unison bends').getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Yes, delete' }).click();
  await gone(row('Unison bends'));
  await shot('deleted');
  assert.deepEqual((await api('/techniques')).body.map(t => t.name), ['Sweep picking']);
  assert.equal(sql(`SELECT deleted_at IS NOT NULL FROM techniques WHERE id = ${bends.id}`), 't');
  assert.equal((await api(`/sessions/${session.id}`)).body.techniques[0].name, 'Unison bends');
  ok('Delete soft-deletes: gone from the library, still on the old session');
});
