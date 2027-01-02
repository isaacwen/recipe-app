// Pure rules: amounts, units, portions, the combined shopping list, links and search.
// Nothing here touches the page, storage or the network, so it can all be unit tested.

export const AISLES = ['Produce', 'Meat and fish', 'Dairy and eggs', 'Bakery', 'Dry and canned goods',
  'Spices', 'Frozen', 'Drinks', 'Household', 'Other'];

const GLYPHS = { '¼': 1 / 4, '½': 1 / 2, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 };
const TO_TASTE = 'to taste';

// Volume is measured in teaspoons, weight in grams.
const ML = 1 / 4.92892;
const UNITS = {
  tsp: ['vol', 1], tbsp: ['vol', 3], 'fl oz': ['vol', 6], cup: ['vol', 48], pint: ['vol', 96], quart: ['vol', 192],
  gallon: ['vol', 768], ml: ['vol', ML], l: ['vol', 1000 * ML],
  g: ['wt', 1], kg: ['wt', 1000], oz: ['wt', 28.3495], lb: ['wt', 453.592],
};
const ALIASES = {
  teaspoon: 'tsp', t: 'tsp', tablespoon: 'tbsp', tbs: 'tbsp', tbl: 'tbsp', 'fluid ounce': 'fl oz', c: 'cup', pt: 'pint', qt: 'quart', gal: 'gallon',
  milliliter: 'ml', millilitre: 'ml', liter: 'l', litre: 'l', gram: 'g', gr: 'g', kilogram: 'kg', kilo: 'kg', ounce: 'oz', pound: 'lb', lbs: 'lb',
};
// Units you buy whole. No unit at all ("2 lemons") counts too.
const WHOLE = new Set(['', 'can', 'tin', 'clove', 'jar', 'bottle', 'package', 'packet', 'pack', 'bag', 'box', 'bunch', 'head', 'loaf', 'carton',
  'stalk', 'ear', 'fillet', 'slice', 'sprig', 'stick', 'piece', 'sheet']);
const PLURAL = { bunch: 'bunches', box: 'boxes', loaf: 'loaves' };

export const yes = (v) => v === true || /^(yes|true)$/i.test(String(v ?? '').trim());
export const yn = (v) => (v ? 'Yes' : 'No');
export const newId = (p) => p + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();

function singular(word) {
  if (word.length < 4 || /(ss|us|is)$/.test(word)) return word;
  if (/ies$/.test(word)) return word.length > 5 ? word.slice(0, -3) + 'y' : word.slice(0, -1);
  if (/(oes|ches|shes|xes|sses)$/.test(word)) return word.slice(0, -2);
  if (/leaves$/.test(word)) return word.slice(0, -3) + 'f';
  if (/loaves$/.test(word)) return word.slice(0, -3) + 'f';
  return word.endsWith('s') ? word.slice(0, -1) : word;
}

export function normName(name) {
  const words = String(name ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '')
    .replace(/[^a-z0-9.%]+/g, ' ').trim().split(' ');
  words.push(singular(words.pop() ?? ''));
  // "chickpeas 15 oz": the noun is not last, so make the word before a size singular as well.
  return words.map((w, i) => (/^\d/.test(words[i + 1] ?? '') ? singular(w) : w)).join(' ');
}

export function normUnit(unit) {
  const raw = String(unit ?? '').trim().replace(/\.$/, '');
  if (raw === 'T') return 'tbsp';
  const u = raw.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ');
  if (!u || u === TO_TASTE) return u;
  if (UNITS[u]) return u;
  const s = singular(u);
  return ALIASES[u] ?? ALIASES[s] ?? s;
}

function oneNumber(text) {
  const t = text.trim().replace(/[¼½¾⅓⅔⅛⅜⅝⅞]/g, (g) => ' ' + g + ' ').trim();
  if (!t) return null;
  let total = 0;
  for (const part of t.split(/\s+/)) {
    if (part in GLYPHS) total += GLYPHS[part];
    else if (/^\d+\/[1-9]\d*$/.test(part)) { const [a, b] = part.split('/'); total += a / b; }
    else if (/^\d*[.,]?\d+$/.test(part)) total += Number(part.replace(',', '.'));
    else return null;
  }
  return total;
}

// "1 ½" -> {min: 1.5, max: null}; "2–3" -> {min: 2, max: 3}; "" -> empty; anything else -> null.
export function parseAmount(text) {
  const t = String(text ?? '').trim();
  if (!t) return { min: null, max: null };
  const parts = t.split(/\s*(?:–|—|-|\bto\b)\s*/i);
  if (parts.length > 2) return null;
  const [min, max] = parts.map(oneNumber);
  if (min === null || (parts.length === 2 && max === null)) return null;
  return parts.length === 2 && max > min ? { min, max } : { min, max: null };
}

export function fmtNumber(n, unit = '') {
  if (['g', 'ml'].includes(unit)) return String(n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);
  if (['kg', 'l'].includes(unit)) return String(Math.round(n * 100) / 100);
  const whole = Math.floor(n + 0.02);
  const rest = n - whole;
  if (Math.abs(rest) <= 0.02) return String(whole);
  for (const [g, v] of Object.entries(GLYPHS)) if (Math.abs(rest - v) <= 0.02) return whole ? `${whole} ${g}` : g;
  return String(Math.round(n * 100) / 100);
}

export function fmtQty(n, unit) {
  const invariant = UNITS[unit] && !['cup', 'pint', 'quart', 'gallon'].includes(unit);
  const label = !unit || invariant || n <= 1.0001 ? unit : PLURAL[unit] ?? unit + 's';
  return (fmtNumber(n, unit) + ' ' + label).trim();
}

const num = (v) => { const n = parseFloat(v); return String(v ?? '').trim() !== '' && Number.isFinite(n) ? n : null; };

// How one ingredient line reads on a recipe page.
export function ingredientAmount(i) {
  const unit = normUnit(i.unit);
  if (unit === TO_TASTE) return 'To taste';
  const min = num(i.amount), max = num(i.amount_max);
  if (min === null) return '';
  return max ? `${fmtNumber(min, unit)}–${fmtQty(max, unit)}` : fmtQty(min, unit);
}

const kindOf = (unit) => (UNITS[unit] ? UNITS[unit][0] : 'count:' + unit);
const baseOf = (qty, unit) => (UNITS[unit] ? qty * UNITS[unit][1] : qty);

// Adds quantities that can be added safely. Returns one group for each kind of unit.
export function combine(list) {
  const kinds = new Map();
  for (const { qty, unit } of list) {
    const k = kindOf(unit);
    if (!kinds.has(k)) kinds.set(k, []);
    kinds.get(k).push({ qty, unit, base: baseOf(qty, unit) });
  }
  return [...kinds.values()].map((parts) => {
    const biggest = parts.reduce((a, b) => (b.base > a.base ? b : a));
    const base = parts.reduce((s, p) => s + p.base, 0);
    return { unit: biggest.unit, qty: UNITS[biggest.unit] ? base / UNITS[biggest.unit][1] : base };
  });
}

export const groupsText = (groups) => groups.map((g) => fmtQty(g.qty, g.unit)).join(' + ');

// The amount to show on the list: things bought whole are rounded up.
export const buyText = (groups) => groups.map((g) => fmtQty(WHOLE.has(g.unit) ? Math.ceil(g.qty - 0.02) : g.qty, g.unit)).join(' + ');

export function parseGroups(text) {
  return String(text ?? '').split(' + ').map((p) => {
    const m = p.trim().match(/^([\d.,/\s¼½¾⅓⅔⅛⅜⅝⅞]+)(.*)$/);
    const qty = m && oneNumber(m[1]);
    return qty === null || !m ? null : { qty, unit: normUnit(m[2]) };
  }).filter(Boolean);
}

// True when the new amount needs more than the old one, allowing for rounding in the text.
export function rose(oldText, newGroups) {
  const old = new Map(parseGroups(oldText).map((g) => [kindOf(g.unit), baseOf(g.qty, g.unit)]));
  return newGroups.some((g) => baseOf(g.qty, g.unit) > (old.get(kindOf(g.unit)) ?? 0) * 1.03 + 0.001);
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---- different names for the same ingredient ----
export const NAMES_TAB = 'Ingredient names';
// Names that count as the same thing from the start. An entry in the sheet with the same main name replaces one of these.
const START_NAMES = {
  Oil: ['vegetable oil', 'neutral oil', 'canola oil', 'cooking oil'],
  Sugar: ['brown sugar', 'light brown sugar', 'dark brown sugar', 'white sugar', 'granulated sugar'],
  Salt: ['sea salt', 'fine sea salt', 'kosher salt', 'table salt'],
  'Black pepper': ['pepper', 'ground black pepper', 'freshly ground black pepper'],
  'White pepper': ['white pepper powder', 'ground white pepper'],
  'Sichuan pepper': ['Sichuan peppercorns'],
  'Sesame oil': ['toasted sesame oil'],
  'Green onion': ['scallion', 'spring onion'],
  Cornstarch: ['corn starch'],
};
export const splitNames = (text) => String(text ?? '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);

// Every entry in use: the sheet's own first, then the starting ones it doesn't replace. An emptied entry is switched off.
export function nameGroups(d) {
  const rows = d[NAMES_TAB] ?? [], taken = new Set(rows.map((r) => normName(r.name)));
  return rows.filter((r) => normName(r.name) && (splitNames(r.other_names).length || String(r.weee_search ?? '').trim()))
    .map((r) => ({ key: normName(r.name), name: cap(r.name.trim()), others: splitNames(r.other_names), search: String(r.weee_search ?? '').trim() }))
    .concat(Object.entries(START_NAMES).filter(([n]) => !taken.has(normName(n))).map(([name, others]) => ({ key: normName(name), name, others, search: '' })));
}

// Looks up the entry a name belongs to. Build it once for a whole list.
export function nameLookup(d) {
  const groups = nameGroups(d), map = new Map();
  for (const g of groups) if (!map.has(g.key)) map.set(g.key, g);
  for (const g of groups) for (const o of g.others) if (!map.has(normName(o))) map.set(normName(o), g);
  const group = (name) => map.get(normName(name));
  return { group, key: (name) => group(name)?.key ?? normName(name), name: (name) => group(name)?.name ?? cap(String(name).trim()) };
}

// Why an entry can't be saved, or ''.
export function namesProblem(d, name, others) {
  const key = normName(name), groups = nameGroups(d).filter((g) => g.key !== key);
  for (const o of [name, ...others]) {
    const k = normName(o), g = groups.find((x) => x.key === k || x.others.some((y) => normName(y) === k));
    if (!g) continue;
    return g.key === k ? `${g.name} has its own entry. Remove that entry first.` : `${cap(o)} already counts as ${g.name}. Remove it there first.`;
  }
  return '';
}

// "Chickpeas, 15 oz" and "rice cooking wine (mijiu)" find more without the extra part.
export const plainSearch = (name) => String(name ?? '').replace(/\([^)]*\)/g, ' ').replace(/,.*$/s, '').replace(/\s+/g, ' ').trim() || String(name ?? '').trim();
export const weeeUrl = (d, name, look = nameLookup(d)) => 'https://www.weee.com/en/search?keyword=' + encodeURIComponent(look.group(name)?.search || plainSearch(name));

export const liveRecipes = (d) => d.Recipes.filter((r) => !r.deleted_at);
export const ingredientsOf = (d, id) => d.Ingredients.filter((i) => i.recipe_id === id).sort((a, b) => a.position - b.position);

// One entry per ingredient. If it's in the pantry under two names, the one changed last counts.
export function pantryItems(d, look = nameLookup(d)) {
  const items = new Map();
  for (const p of d.Pantry) {
    const key = look.key(p.name), had = items.get(key);
    const last = had && String(had.updated_at) >= String(p.updated_at) ? had : p;
    items.set(key, { ...last, name: look.name(p.name), key, rows: [...(had?.rows ?? []), p] });
  }
  return [...items.values()];
}
export const pantryStatus = (d, name, look = nameLookup(d), items = pantryItems(d, look)) => items.find((p) => p.key === look.key(name))?.status ?? '';

export function aisleFor(d, name, fallback = 'Other', look = nameLookup(d)) {
  const key = look.key(name);
  const remembered = d.Aisles.filter((a) => look.key(a.name) === key).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))[0]?.aisle;
  const known = remembered || d.Ingredients.find((i) => look.key(i.name) === key && i.aisle)?.aisle || fallback;
  return AISLES.includes(known) ? known : 'Other';
}

export function scaleOf(recipe, portions) {
  const servings = num(recipe.servings);
  return servings > 0 ? portions / servings : 1;
}

// What the current dishes need, one entry per ingredient.
export function neededItems(d, look = nameLookup(d)) {
  const items = new Map();
  for (const dish of d.Dishes) {
    const recipe = d.Recipes.find((r) => r.recipe_id === dish.recipe_id && !r.deleted_at);
    if (!recipe) continue;
    const scale = scaleOf(recipe, num(dish.portions) ?? 1);
    for (const i of ingredientsOf(d, recipe.recipe_id)) {
      const key = look.key(i.name);
      if (!key) continue;
      if (!items.has(key)) items.set(key, { key, name: look.name(i.name), aisle: aisleFor(d, i.name, i.aisle || 'Other', look), uses: [], quantities: [], missing: [] });
      const item = items.get(key);
      const unit = normUnit(i.unit);
      const amount = num(i.amount_max) ?? num(i.amount);
      let text = '';
      if (unit === TO_TASTE) text = TO_TASTE;
      else if (amount !== null) {
        item.quantities.push({ qty: amount * scale, unit });
        text = fmtQty(amount * scale, unit);
      } else if (yes(i.uncertain)) { item.missing.push(recipe.name); text = 'amount missing'; }
      item.uses.push({ recipe_id: recipe.recipe_id, recipe: recipe.name, portions: dish.portions, text, note: i.note, as: normName(i.name) === key ? '' : String(i.name).trim(), toTaste: unit === TO_TASTE });
    }
  }
  for (const item of items.values()) {
    item.groups = combine(item.quantities);
    item.amount = groupsText(item.groups) || (item.uses.some((u) => u.toTaste) ? TO_TASTE : '');
  }
  return items;
}

// Rebuilds the Shopping list rows after dishes or recipes change.
// Checked items stay checked unless you now need more. Items added by hand always stay.
export function rebuildShopping(d, now) {
  const look = nameLookup(d), needed = neededItems(d, look);
  const byKey = new Map();
  for (const r of d['Shopping list'].filter((x) => !yes(x.added_by_hand))) {
    const key = look.key(r.name), had = byKey.get(key);
    // Two lines that now count as one ingredient become one line, checked only if both were.
    byKey.set(key, had ? { ...had, my_amount: '', amount: groupsText(combine([...parseGroups(had.amount), ...parseGroups(r.amount)])),
      checked: yn(yes(had.checked) && yes(r.checked)), buy_anyway: yn(yes(had.buy_anyway) || yes(r.buy_anyway)), merged: true } : r);
  }
  const rows = [];
  for (const item of needed.values()) {
    const recipes = [...new Set(item.uses.map((u) => u.recipe_id))].join(', ');
    const old = byKey.get(item.key);
    if (!old) {
      rows.push({ item_id: newId('S'), name: item.name, amount: item.amount, my_amount: '', aisle: item.aisle, recipes, added_by_hand: 'No', checked: 'No', buy_anyway: 'No', updated_at: now });
      continue;
    }
    const name = normName(old.name) === normName(item.name) ? old.name : item.name;
    const same = !old.merged && old.name === name && old.amount === item.amount && old.recipes === recipes && old.aisle === item.aisle;
    const { merged, ...kept } = old;
    rows.push(same ? old : { ...kept, name, amount: item.amount, recipes, aisle: item.aisle, my_amount: old.amount === item.amount ? old.my_amount : '',
      checked: yn(yes(old.checked) && !rose(old.amount, item.groups)), updated_at: now });
  }
  return rows.concat(d['Shopping list'].filter((r) => yes(r.added_by_hand)));
}

// The list as the screen shows it.
export function shoppingView(d) {
  const look = nameLookup(d), needed = neededItems(d, look), pantry = pantryItems(d, look);
  const aisles = new Map(AISLES.map((a) => [a, []]));
  const have = [];
  let total = 0, left = 0;
  for (const row of d['Shopping list']) {
    const hand = yes(row.added_by_hand);
    const need = hand ? null : needed.get(look.key(row.name));
    const entry = { row, need, hand, checked: yes(row.checked), missing: need?.missing.length > 0, weee: weeeUrl(d, row.name, look),
      shown: row.my_amount || (need?.groups.length ? buyText(need.groups) : row.amount), exact: row.amount };
    if (!hand && !yes(row.buy_anyway) && pantryStatus(d, row.name, look, pantry) === 'have') { have.push(entry); continue; }
    aisles.get(AISLES.includes(row.aisle) ? row.aisle : 'Other').push(entry);
    total++;
    if (!entry.checked) left++;
  }
  return { aisles: [...aisles].filter(([, list]) => list.length), have, total, left };
}

export function parseLink(text) {
  let t = String(text ?? '').trim();
  if (!t) return { error: 'Paste a web address first.' };
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = 'https://' + t;
  let u;
  try { u = new URL(t); } catch { return { error: 'That doesn’t look like a web address.' }; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.') || /\s/.test(t)) return { error: 'That doesn’t look like a web address.' };
  if (/(^|\.)(youtube\.com|youtu\.be)$/i.test(u.hostname)) return { error: 'YouTube videos can’t be read yet. Paste a recipe page instead.' };
  return { url: u.href, clean: cleanUrl(u.href) };
}

export function cleanUrl(url) {
  try {
    const u = new URL(url);
    const keep = [...u.searchParams].filter(([k]) => !/^(utm_.*|fbclid|gclid|msclkid|igshid|mc_[a-z]+|ref|ref_src|source|share|smid|cmpid)$/i.test(k)).sort();
    const query = keep.length ? '?' + new URLSearchParams(keep) : '';
    return u.hostname.replace(/^www\./, '').toLowerCase() + u.pathname.replace(/\/+$/, '') + query;
  } catch { return ''; }
}

export const safeUrl = (u) => (/^https?:\/\//i.test(String(u ?? '')) ? String(u) : '');
export const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

export function findDuplicate(d, clean) {
  const recipe = liveRecipes(d).find((r) => r.source_url && cleanUrl(r.source_url) === clean);
  if (recipe) return { recipe };
  const link = d.Links.find((l) => (l.clean_url || cleanUrl(l.url)) === clean && !(l.recipe_id && !liveRecipes(d).some((r) => r.recipe_id === l.recipe_id)));
  if (!link) return null;
  const done = liveRecipes(d).find((r) => r.recipe_id === link.recipe_id);
  return done ? { recipe: done } : { link };
}

export const tagsOf = (r) => String(r.tags ?? '').split(',').map((t) => t.trim()).filter(Boolean);

export function searchRecipes(d, query, tag = '') {
  const q = String(query ?? '').trim().toLowerCase();
  return liveRecipes(d).filter((r) => {
    if (tag && !tagsOf(r).includes(tag)) return false;
    if (!q) return true;
    return r.name.toLowerCase().includes(q) || tagsOf(r).some((t) => t.toLowerCase().includes(q))
      || d.Ingredients.some((i) => i.recipe_id === r.recipe_id && String(i.name).toLowerCase().includes(q));
  }).sort((a, b) => a.name.localeCompare(b.name));
}

export const missingCount = (d, id) => ingredientsOf(d, id).filter((i) => yes(i.uncertain)).length;
export const stepsOf = (r) => String(r.steps ?? '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
