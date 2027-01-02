// Made-up recipes, the same ones as in the design mocks.
const at = '2026-01-05T12:00:00.000Z';
let n = 0;
const ing = (recipe_id, list) => list.map(([amount, amount_max, unit, name, note, aisle, uncertain], k) => ({
  ingredient_id: 'I' + ++n, recipe_id, position: String(k + 1), amount, amount_max, unit, name, note, aisle, uncertain: uncertain ? 'Yes' : 'No', original_text: `${amount} ${unit} ${name}`.trim() }));
const rec = (recipe_id, name, servings, total_minutes, tags, more = {}) => ({ recipe_id, name, photo_url: '', source_url: '', servings, servings_text: 'Serves ' + servings, total_minutes,
  steps: 'Get everything ready.\nCook it.', notes: '', tags, needs_review: 'No', edited_by_me: 'No', opened: 'Yes', created_at: at, updated_at: at, deleted_at: '', ...more });
export const fixture = () => (n = 0, {
  Links: [
    { link_id: 'L1', url: 'https://oventales.example/focaccia', clean_url: 'oventales.example/focaccia', status: 'waiting', reason: '', pasted_text: '', added_at: at, tried_at: '', recipe_id: '' },
    { link_id: 'L2', url: 'https://supperclub.example/short-ribs', clean_url: 'supperclub.example/short-ribs', status: 'failed', reason: 'The page asks you to log in before it shows the recipe.', pasted_text: '', added_at: at, tried_at: at, recipe_id: '' },
    { link_id: 'L3', url: 'https://weeknightpot.example/stew', clean_url: 'weeknightpot.example/stew', status: 'needs review', reason: '1 amount missing', pasted_text: '', added_at: at, tried_at: at, recipe_id: 'R2' },
  ],
  Recipes: [
    rec('R1', 'Lemon garlic spaghetti', '2', '25', 'Quick, Pasta', { source_url: 'https://lemonandsalt.example/spaghetti', notes: 'Good with a green salad.' }),
    rec('R2', 'Smoky chickpea tomato stew', '4', '40', 'Vegetarian, Freezes well', { source_url: 'https://weeknightpot.example/stew', needs_review: 'Yes' }),
    rec('R3', 'Sheet-pan chicken and peppers', '4', '45', 'Oven', { servings_text: 'Serves 4 to 6' }),
    rec('R4', 'Miso mushroom ramen', '2', '35', 'Quick', { opened: 'No' }),
  ],
  Ingredients: [
    ...ing('R1', [['200', '', 'g', 'spaghetti', '', 'Dry and canned goods'], ['4', '', 'cloves', 'garlic', 'thinly sliced', 'Produce'], ['1', '', '', 'lemon', 'zest and juice', 'Produce'],
      ['50', '', 'g', 'Parmesan', 'finely grated', 'Dairy and eggs'], ['3', '', 'tbsp', 'olive oil', '', 'Dry and canned goods'], ['0.25', '', 'cup', 'parsley', 'chopped', 'Produce'], ['', '', 'to taste', 'salt', '', 'Spices']]),
    ...ing('R2', [['2', '', 'cans', 'chickpeas, 15 oz', 'drained', 'Dry and canned goods'], ['1', '', 'can', 'crushed tomatoes, 28 oz', '', 'Dry and canned goods'], ['1', '', '', 'onion', 'diced', 'Produce'],
      ['3', '', 'cloves', 'garlic', 'minced', 'Produce'], ['5', '', 'oz', 'spinach', '', 'Produce'], ['2', '', 'tbsp', 'olive oil', '', 'Dry and canned goods'], ['2', '', 'tsp', 'cumin', '', 'Spices'],
      ['', '', '', 'smoked paprika', '', 'Spices', 1], ['0.5', '', 'cup', 'Parmesan', 'grated, to serve', 'Dairy and eggs']]),
    ...ing('R3', [['2', '', 'lb', 'chicken thighs', '', 'Meat and fish'], ['3', '', '', 'bell peppers', '', 'Produce'], ['1', '', '', 'red onion', '', 'Produce'], ['2', '', 'tbsp', 'olive oil', '', 'Dry and canned goods'],
      ['1', '', '', 'lemons', '', 'Produce'], ['2', '', 'cloves', 'garlic', '', 'Produce'], ['2', '', 'tsp', 'oregano', '', 'Spices']]),
    ...ing('R4', [['2', '3', 'tbsp', 'miso', '', 'Other'], ['8', '', 'oz', 'mushrooms', '', 'Produce']]),
  ],
  Dishes: [['D1', 'R1', '4'], ['D2', 'R2', '6'], ['D3', 'R3', '2']].map(([dish_id, recipe_id, portions]) => ({ dish_id, recipe_id, portions, added_at: at })),
  'Shopping list': [],
  Pantry: [['P1', 'Olive oil', 'have'], ['P2', 'Cumin', 'have'], ['P3', 'Oregano', 'have'], ['P4', 'Salt', 'have'], ['P5', 'Smoked paprika', 'out']].map(([pantry_id, name, status]) => ({ pantry_id, name, status, updated_at: at })),
  Aisles: [],
  'Ingredient names': [],
});
