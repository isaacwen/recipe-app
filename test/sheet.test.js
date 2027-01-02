import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeSheet } from './fake-sheet.js';
import { fixture } from './fixture.js';

const start = () => { const s = fakeSheet(); s.fill(fixture()); return s; };

test('set up makes eight tabs and a key, and can run again without losing anything', () => {
  const s = start(); const before = s.post().data;
  assert.equal(Object.keys(s.sheets).length, 8); assert.equal(s.key.length, 40);
  s.ctx.setUp();
  assert.equal(s.props.KEY, s.key); assert.deepEqual(s.post().data, before);
});

test('refuses a wrong or missing key and broken requests', () => {
  const s = start();
  assert.deepEqual(s.post([], 'nope'), { ok: false, error: 'bad_key' });
  assert.equal(s.raw('null').error, 'bad_key'); assert.equal(s.raw('{').error, 'bad_request');
  delete s.props.KEY; assert.equal(s.raw('{}').error, 'bad_key');
});

test('reads back exactly what was stored', () => {
  const d = start().post().data, f = fixture();
  for (const tab of Object.keys(f)) assert.deepEqual(d[tab], f[tab], tab);
});

test('latest recipe edit wins, with its ingredients', () => {
  const s = start(), f = fixture();
  const recipe = { ...f.Recipes[0], name: 'New name', updated_at: '2026-02-01T00:00:00.000Z' };
  const two = f.Ingredients.slice(0, 2);
  let d = s.post([{ op: 'putRecipe', recipe, ingredients: two }]).data;
  assert.equal(d.Recipes[0].name, 'New name'); assert.equal(d.Ingredients.filter((i) => i.recipe_id === 'R1').length, 2);
  assert.equal(d.Ingredients.filter((i) => i.recipe_id === 'R2').length, 9);
  d = s.post([{ op: 'putRecipe', recipe: { ...recipe, name: 'Older', updated_at: '2026-01-20T00:00:00.000Z' }, ingredients: [] }]).data;
  assert.equal(d.Recipes[0].name, 'New name'); assert.equal(d.Ingredients.filter((i) => i.recipe_id === 'R1').length, 2);
});

test('repeating a request changes nothing more', () => {
  const s = start(), f = fixture();
  const ops = [{ op: 'addLink', row: { ...f.Links[0], link_id: 'L9' } }, { op: 'deleteDish', dish_id: 'D1' }, { op: 'putShopping', rows: [{ item_id: 'S1', name: 'Milk' }] }];
  const once = s.post(ops).data; assert.deepEqual(s.post(ops).data, once);
  assert.equal(once.Links.length, 4); assert.equal(once.Dishes.length, 2);
});

test('retry works on a failed link but not on one that is already a recipe', () => {
  const d = start().post([{ op: 'setLink', link_id: 'L2', fields: { status: 'waiting', reason: '' } }, { op: 'setLink', link_id: 'L3', fields: { status: 'waiting' } }]).data;
  assert.equal(d.Links[1].status, 'waiting'); assert.equal(d.Links[1].url, fixture().Links[1].url); assert.equal(d.Links[2].status, 'needs review');
});

test('formulas from a web page are stored as text', () => {
  const s = start();
  const d = s.post([{ op: 'putPantry', row: { pantry_id: 'P9', name: '=IMPORTXML("https://x.example")', status: 'have', updated_at: '2026' } }]).data;
  assert.equal(d.Pantry.at(-1).name, '=IMPORTXML("https://x.example")');
});

test('finishing clears dishes and the list, even when the tab is nearly full or tiny', () => {
  const s = start(); s.sheets.Dishes.max = 4;
  const d = s.post([{ op: 'putShopping', rows: [{ item_id: 'S1', name: 'Milk' }] }, { op: 'finishShopping' }]).data;
  assert.deepEqual([d.Dishes, d['Shopping list']], [[], []]);
  s.sheets.Pantry.max = 6;
  assert.equal(s.post([{ op: 'putPantry', row: { pantry_id: 'P9', name: 'Rice', status: 'have', updated_at: '1' } }]).data.Pantry.length, 6);
});

test('works when columns are moved and says what to do when a tab is missing', () => {
  const s = start(); s.sheets.Pantry.cells = s.sheets.Pantry.cells.map((r) => [r[2], 'my note', r[0], r[1], r[3]]); s.sheets.Pantry.cells[0][1] = 'mine';
  const d = s.post([{ op: 'putPantry', row: { ...fixture().Pantry[0], status: 'out', updated_at: '2027' } }]).data;
  assert.equal(d.Pantry[0].status, 'out'); assert.equal(s.sheets.Pantry.cells[1][1], 'my note');
  delete s.sheets.Aisles; assert.match(s.post().detail, /Aisles.*Set up/);
});

test('ingredient names: a sheet from before they existed gets the tab, and the latest edit wins', () => {
  const s = start(); delete s.sheets['Ingredient names'];
  const row = { name: 'Oil', other_names: 'vegetable oil\nneutral oil', weee_search: 'avocado oil', updated_at: '2026-02' };
  assert.deepEqual(s.post([{ op: 'putNames', row }]).data['Ingredient names'], [row]);
  assert.deepEqual(s.post([{ op: 'putNames', row: { ...row, weee_search: 'old', updated_at: '2026-01' } }]).data['Ingredient names'], [row]);
});
