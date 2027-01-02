import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';
import { fixture } from './fixture.js';

const now = '2026-01-06T09:00:00.000Z';
const built = (d = fixture()) => { d['Shopping list'] = L.rebuildShopping(d, now); return d; };
const find = (d, name) => d['Shopping list'].find((r) => r.name === name);

test('reads amounts as people type them', () => {
  for (const [t, min, max] of [['1 ½', 1.5, null], ['1½', 1.5, null], ['1 1/2', 1.5, null], ['2–3', 2, 3], ['2 to 3', 2, 3], ['0,5', 0.5, null], ['', null, null]])
    assert.deepEqual(L.parseAmount(t), { min, max }, t);
  for (const bad of ['some', '1/0', '1-2-3']) assert.equal(L.parseAmount(bad), null, bad);
});

test('formats amounts', () => {
  assert.equal(L.fmtQty(13.5, 'clove'), '13 ½ cloves');
  assert.equal(L.fmtQty(0.75, 'cup'), '¾ cup');
  assert.equal(L.fmtQty(2, 'cup'), '2 cups');
  assert.equal(L.fmtQty(1 / 3, 'cup'), '⅓ cup');
  assert.equal(L.fmtQty(2.999, 'tsp'), '3 tsp');
  assert.equal(L.fmtQty(400, 'g'), '400 g');
  assert.equal(L.ingredientAmount({ amount: '2', amount_max: '3', unit: 'tbsp' }), '2–3 tbsp');
});

test('matches names and units written differently', () => {
  assert.equal(L.normName('Tomatoes'), L.normName('tomato'));
  assert.equal(L.normName('Lemons'), L.normName('lemon'));
  assert.equal(L.normName('Berries, fresh'), L.normName('berries fresh'));
  assert.notEqual(L.normName('red onion'), L.normName('onion'));
  assert.equal(L.normName('hummus'), 'hummus');
  assert.equal(L.normUnit('Tablespoons'), 'tbsp');
  assert.equal(L.normUnit('T'), 'tbsp');
  assert.equal(L.normUnit('lbs.'), 'lb');
  assert.equal(L.normUnit('cloves'), 'clove');
});

test('the combined list matches the approved mock', () => {
  const d = built();
  const amounts = Object.fromEntries(d['Shopping list'].map((r) => [r.name, r.amount]));
  assert.deepEqual(amounts, { Spaghetti: '400 g', Garlic: '13 ½ cloves', Lemon: '2 ½', Parmesan: '100 g + ¾ cup', 'Olive oil': '10 tbsp', Parsley: '½ cup', Salt: 'to taste',
    'Chickpeas, 15 oz': '3 cans', 'Crushed tomatoes, 28 oz': '1 ½ cans', Onion: '1 ½', Spinach: '7 ½ oz', Cumin: '3 tsp', 'Smoked paprika': '', 'Chicken thighs': '1 lb', 'Bell peppers': '1 ½', 'Red onion': '½', Oregano: '1 tsp' });
});

test('whole things round up on the list and keep the exact amount', () => {
  const v = L.shoppingView(built());
  const all = v.aisles.flatMap(([, l]) => l);
  const e = (n) => all.find((x) => x.row.name === n);
  assert.equal(e('Lemon').shown, '3'); assert.equal(e('Lemon').exact, '2 ½');
  assert.equal(e('Garlic').shown, '14 cloves');
  assert.equal(e('Crushed tomatoes, 28 oz').shown, '2 cans');
  assert.equal(e('Spinach').shown, '7 ½ oz');
  assert.equal(e('Parmesan').shown, '100 g + ¾ cup');
});

test('pantry items go under Check you have; out items are bought; Need to buy moves them', () => {
  const d = built();
  let v = L.shoppingView(d);
  assert.deepEqual(v.have.map((x) => x.row.name).sort(), ['Cumin', 'Olive oil', 'Oregano', 'Salt']);
  assert.equal(v.total, 13);
  assert.ok(v.aisles.flatMap(([, l]) => l).find((x) => x.row.name === 'Smoked paprika').missing);
  find(d, 'Cumin').buy_anyway = 'Yes';
  v = L.shoppingView(d);
  assert.equal(v.total, 14); assert.equal(v.have.length, 3);
});

test('units: adds what is safe, keeps the rest apart', () => {
  assert.equal(L.groupsText(L.combine([{ qty: 2, unit: 'tbsp' }, { qty: 3, unit: 'tsp' }])), '3 tbsp');
  assert.equal(L.groupsText(L.combine([{ qty: 1, unit: 'kg' }, { qty: 250, unit: 'g' }])), '1.25 kg');
  assert.equal(L.groupsText(L.combine([{ qty: 1, unit: 'can' }, { qty: 200, unit: 'g' }])), '1 can + 200 g');
});

test('a range uses the higher number', () => {
  const d = fixture(); d.Dishes = [{ dish_id: 'D', recipe_id: 'R4', portions: '2' }];
  assert.equal(find(built(d), 'Miso').amount, '3 tbsp');
});

test('changing portions keeps checks unless you need more', () => {
  const d = built();
  for (const n of ['Garlic', 'Chicken thighs']) find(d, n).checked = 'Yes';
  d.Dishes[2].portions = '1'; built(d);
  assert.equal(find(d, 'Garlic').checked, 'Yes'); assert.equal(find(d, 'Chicken thighs').checked, 'Yes');
  d.Dishes[0].portions = '6'; built(d);
  assert.equal(find(d, 'Garlic').checked, 'No'); assert.equal(find(d, 'Chicken thighs').checked, 'Yes');
});

test('hand-added items stay and a removed dish takes its items away', () => {
  const d = built();
  d['Shopping list'].push({ item_id: 'S', name: 'Paper towels', amount: '', my_amount: '', aisle: 'Household', recipes: '', added_by_hand: 'Yes', checked: 'Yes', buy_anyway: 'No', updated_at: now });
  d.Dishes = []; built(d);
  assert.deepEqual(d['Shopping list'].map((r) => [r.name, r.checked]), [['Paper towels', 'Yes']]);
});

test('rebuilding with nothing changed leaves rows alone', () => {
  const d = built(); const before = JSON.stringify(d['Shopping list']);
  d['Shopping list'] = L.rebuildShopping(d, 'later');
  assert.equal(JSON.stringify(d['Shopping list']), before);
});

test('remembers a moved aisle', () => {
  const d = fixture(); d.Aisles.push({ name: 'Parmesan', aisle: 'Other', updated_at: now }); built(d);
  assert.equal(find(d, 'Parmesan').aisle, 'Other');
});

test('links: cleans, spots duplicates, refuses what cannot work', () => {
  assert.equal(L.parseLink('www.Lemonandsalt.example/spaghetti/?utm_source=x#top').clean, 'lemonandsalt.example/spaghetti');
  assert.equal(L.parseLink('https://a.example/r?id=2&b=1').clean, 'a.example/r?b=1&id=2');
  for (const bad of ['', 'hello', 'javascript:alert(1)', 'https://youtu.be/abc', 'not a link.com']) assert.ok(L.parseLink(bad).error, bad);
  const d = fixture();
  assert.equal(L.findDuplicate(d, 'lemonandsalt.example/spaghetti').recipe.recipe_id, 'R1');
  assert.equal(L.findDuplicate(d, 'oventales.example/focaccia').link.link_id, 'L1');
  d.Recipes[1].deleted_at = now;
  assert.equal(L.findDuplicate(d, 'weeknightpot.example/stew'), null);
});

test('search covers name, ingredient and tag', () => {
  const d = fixture(); const ids = (q, t) => L.searchRecipes(d, q, t).map((r) => r.recipe_id);
  assert.deepEqual(ids('garlic'), ['R1', 'R3', 'R2']);
  assert.deepEqual(ids('freezes'), ['R2']);
  assert.deepEqual(ids('', 'Quick'), ['R1', 'R4']);
  assert.deepEqual(ids('rhubarb'), []);
});

const add = (d, ...names) => { names.forEach((name, k) => d.Ingredients.push({ ingredient_id: 'X' + k + name, recipe_id: 'R4', position: String(9 + k), amount: '1', amount_max: '', unit: 'tbsp', name, note: '', aisle: 'Other', uncertain: 'No', original_text: name })); d.Dishes = [{ dish_id: 'D', recipe_id: 'R4', portions: '2' }]; return d; };
const names = (name, other_names, weee_search = '') => ({ name, other_names, weee_search, updated_at: now });

test('different names for one ingredient become one line', () => {
  const d = built(add(fixture(), 'vegetable oil', 'oil', 'olive oil', 'brown sugar'));
  assert.equal(find(d, 'Oil').amount, '2 tbsp'); assert.equal(find(d, 'Olive oil').amount, '1 tbsp'); assert.equal(find(d, 'Sugar').amount, '1 tbsp');
  assert.deepEqual(L.neededItems(d).get('oil').uses.map((u) => u.as), ['vegetable oil', '']);
  assert.equal(d.Ingredients.at(-1).name, 'brown sugar');
});

test('your own entry replaces a starting one, and an emptied entry switches it off', () => {
  const d = add(fixture(), 'vegetable oil', 'sunflower oil', 'sea salt');
  d['Ingredient names'] = [names('oil', 'Sunflower oil'), names('Salt', '')]; built(d);
  assert.deepEqual(d['Shopping list'].map((r) => r.name), ['Miso', 'Mushrooms', 'Vegetable oil', 'Oil', 'Sea salt']);
});

test('lines already on the list merge, and stay checked only if both were', () => {
  for (const [a, b, out] of [['Yes', 'Yes', 'Yes'], ['Yes', 'No', 'No']]) {
    const d = add(fixture(), 'butter', 'ghee'); built(d);
    find(d, 'Butter').checked = a; find(d, 'Ghee').checked = b;
    d['Ingredient names'] = [names('Butter', 'ghee')]; built(d);
    assert.equal(d['Shopping list'].filter((r) => /butter|ghee/i.test(r.name)).length, 1);
    assert.equal(find(d, 'Butter').checked, out); assert.equal(find(d, 'Butter').amount, '2 tbsp'); assert.ok(!('merged' in find(d, 'Butter')));
    const before = JSON.stringify(d['Shopping list']); assert.equal(JSON.stringify(L.rebuildShopping(d, 'later')), before);
  }
});

test('the pantry matches other names, and the last change counts', () => {
  const d = add(fixture(), 'sea salt');
  assert.equal(L.pantryStatus(d, 'sea salt'), 'have');
  d.Pantry.push({ pantry_id: 'P9', name: 'Kosher salt', status: 'out', updated_at: now });
  assert.equal(L.pantryStatus(d, 'sea salt'), 'out'); assert.equal(L.pantryItems(d).filter((p) => p.name === 'Salt').length, 1);
});

test('Weee searches use your words, or the plain name', () => {
  const d = fixture(), q = (n) => new URL(L.weeeUrl(d, n)).searchParams.get('keyword');
  assert.equal(q('Chickpeas, 15 oz'), 'Chickpeas'); assert.equal(q('rice cooking wine (mijiu)'), 'rice cooking wine');
  d['Ingredient names'] = [names('Oil', 'vegetable oil', 'avocado oil & spray')];
  assert.equal(q('Oil'), 'avocado oil & spray'); assert.equal(q('Vegetable oil'), 'avocado oil & spray');
});

test('a name can only belong to one entry', () => {
  const d = fixture();
  assert.match(L.namesProblem(d, 'Fat', ['vegetable oil']), /already counts as Oil/); assert.match(L.namesProblem(d, 'Fat', ['oil']), /own entry/);
  assert.equal(L.namesProblem(d, 'Oil', ['vegetable oil', 'sunflower oil']), '');
});
