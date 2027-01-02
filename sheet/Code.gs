/**
 * Connects the recipe app to this Google Sheet.
 *
 * Paste this whole file into Extensions > Apps Script in your own sheet, then follow README.md.
 * It holds no recipes, no addresses and no key. The key is made by "Set up" and kept in this script's private properties.
 */

var TABS = {
  'Links': ['link_id', 'url', 'clean_url', 'status', 'reason', 'pasted_text', 'added_at', 'tried_at', 'recipe_id'],
  'Recipes': ['recipe_id', 'name', 'photo_url', 'source_url', 'servings', 'servings_text', 'total_minutes', 'steps', 'notes', 'tags',
    'needs_review', 'edited_by_me', 'opened', 'created_at', 'updated_at', 'deleted_at'],
  'Ingredients': ['ingredient_id', 'recipe_id', 'position', 'amount', 'amount_max', 'unit', 'name', 'note', 'aisle', 'uncertain', 'original_text'],
  'Dishes': ['dish_id', 'recipe_id', 'portions', 'added_at'],
  'Shopping list': ['item_id', 'name', 'amount', 'my_amount', 'aisle', 'recipes', 'added_by_hand', 'checked', 'buy_anyway', 'updated_at'],
  'Pantry': ['pantry_id', 'name', 'status', 'updated_at'],
  'Aisles': ['name', 'aisle', 'updated_at'],
  'Ingredient names': ['name', 'other_names', 'weee_search', 'updated_at']
};

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Recipe app')
    .addItem('Set up', 'setUp')
    .addItem('Show private key', 'showKey')
    .addItem('Make a new private key', 'newKey')
    .addToUi();
}

/** Adds any missing tabs and columns, and makes a key the first time. Safe to run again. */
function setUp() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABS).forEach(function (name) { addTab_(book, name); });
  if (!props_().getProperty('KEY')) makeKey_();
  showKey();
}

function addTab_(book, name) {
  var sheet = book.getSheetByName(name) || book.insertSheet(name);
  var width = Math.max(sheet.getLastColumn(), 1);
  var have = sheet.getRange(1, 1, 1, width).getDisplayValues()[0].filter(String);
  var missing = TABS[name].filter(function (c) { return have.indexOf(c) < 0; });
  // Plain text everywhere, so "1/2" isn't turned into a date.
  sheet.getRange(1, 1, sheet.getMaxRows(), sheet.getMaxColumns()).setNumberFormat('@');
  if (missing.length) sheet.getRange(1, have.length + 1, 1, missing.length).setValues([missing]);
  sheet.getRange(1, 1, 1, have.length + missing.length).setFontWeight('bold');
  sheet.setFrozenRows(1);
}

function showKey() {
  var key = props_().getProperty('KEY');
  SpreadsheetApp.getUi().alert(key ? 'Your private key' : 'Run "Set up" first',
    key ? key + '\n\nPaste it into the app once. Anyone with this key and the web app address can read and change this sheet, so keep it to yourself.' : '',
    SpreadsheetApp.getUi().ButtonSet.OK);
}

function newKey() {
  makeKey_();
  showKey();
}

function props_() { return PropertiesService.getScriptProperties(); }
function makeKey_() { props_().setProperty('KEY', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40)); }

function doGet() { return reply_({ ok: true, message: 'The recipe sheet connection is running.' }); }

/** The app sends {key, ops: [...]} and gets the whole sheet back. Every op can be repeated safely. */
function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return reply_({ ok: false, error: 'bad_request' }); }
  var key = props_().getProperty('KEY');
  if (!key || !body || body.key !== key) return reply_({ ok: false, error: 'bad_key' });
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return reply_({ ok: false, error: 'busy' });
  try {
    var book = SpreadsheetApp.getActiveSpreadsheet();
    // Added after the first version, so a sheet that was set up earlier doesn't need "Set up" again.
    if (!book.getSheetByName('Ingredient names')) addTab_(book, 'Ingredient names');
    (body.ops || []).forEach(function (op) { if (OPS[op.op]) OPS[op.op](book, op); });
    SpreadsheetApp.flush();
    var data = {};
    Object.keys(TABS).forEach(function (name) {
      data[name] = table_(book, name).rows.map(function (r) { return r.values; });
    });
    return reply_({ ok: true, data: data, sheet_url: book.getUrl() });
  } catch (err) {
    return reply_({ ok: false, error: 'sheet_problem', detail: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

var OPS = {
  addLink: function (book, op) { upsert_(table_(book, 'Links'), 'link_id', op.row, function () { return false; }); },
  // A link that already became a recipe is left alone.
  setLink: function (book, op) {
    var t = table_(book, 'Links'), row = find_(t, 'link_id', op.link_id);
    if (row && !row.values.recipe_id) write_(t, row.number, merge_(row.values, op.fields));
  },
  deleteLink: function (book, op) { remove_(table_(book, 'Links'), function (v) { return v.link_id === op.link_id; }); },
  // The latest edit wins, for the recipe and its ingredients together.
  putRecipe: function (book, op) {
    if (!upsert_(table_(book, 'Recipes'), 'recipe_id', op.recipe, newer_(op.recipe))) return;
    if (op.ingredients) replace_(table_(book, 'Ingredients'), function (v) { return v.recipe_id === op.recipe.recipe_id; }, op.ingredients);
  },
  openRecipe: function (book, op) {
    var t = table_(book, 'Recipes'), row = find_(t, 'recipe_id', op.recipe_id);
    if (row) write_(t, row.number, merge_(row.values, { opened: 'Yes' }));
  },
  putDish: function (book, op) { upsert_(table_(book, 'Dishes'), 'dish_id', op.row, function () { return true; }); },
  deleteDish: function (book, op) { remove_(table_(book, 'Dishes'), function (v) { return v.dish_id === op.dish_id; }); },
  putShopping: function (book, op) { replace_(table_(book, 'Shopping list'), function () { return true; }, op.rows); },
  finishShopping: function (book) {
    remove_(table_(book, 'Dishes'), function () { return true; });
    remove_(table_(book, 'Shopping list'), function () { return true; });
  },
  putPantry: function (book, op) { upsert_(table_(book, 'Pantry'), 'pantry_id', op.row, newer_(op.row)); },
  deletePantry: function (book, op) { remove_(table_(book, 'Pantry'), function (v) { return v.pantry_id === op.pantry_id; }); },
  putAisle: function (book, op) { upsert_(table_(book, 'Aisles'), 'name', op.row, newer_(op.row)); },
  putNames: function (book, op) { upsert_(table_(book, 'Ingredient names'), 'name', op.row, newer_(op.row)); }
};

function newer_(row) { return function (old) { return String(row.updated_at) >= String(old.updated_at); }; }

function merge_(a, b) {
  var out = {};
  Object.keys(a).forEach(function (k) { out[k] = a[k]; });
  Object.keys(b || {}).forEach(function (k) { out[k] = b[k]; });
  return out;
}

/** Reads a tab by its header names, so columns can be moved around by hand. */
function table_(book, name) {
  var sheet = book.getSheetByName(name);
  if (!sheet) throw new Error('The "' + name + '" tab is missing. Run Recipe app > Set up.');
  var all = sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), Math.max(sheet.getLastColumn(), 1)).getDisplayValues();
  var head = all[0];
  TABS[name].forEach(function (c) { if (head.indexOf(c) < 0) throw new Error('"' + name + '" has no ' + c + ' column. Run Recipe app > Set up.'); });
  var rows = [];
  for (var i = 1; i < all.length; i++) {
    if (!all[i].join('')) continue;
    var values = {};
    TABS[name].forEach(function (c) { values[c] = all[i][head.indexOf(c)].replace(/^'('*=)/, '$1'); });
    rows.push({ number: i + 1, values: values });
  }
  return { sheet: sheet, name: name, head: head, rows: rows };
}

function find_(t, column, value) {
  return t.rows.filter(function (r) { return r.values[column] === value; })[0];
}

/** Writes only the app's own columns. A leading = is kept as text, so a web page can't put a formula in the sheet. */
function write_(t, number, values) {
  TABS[t.name].reduce(function (runs, c) {
    var col = t.head.indexOf(c) + 1, last = runs[runs.length - 1];
    var v = values[c] === undefined || values[c] === null ? '' : String(values[c]).slice(0, 49000);
    if (/^'*=/.test(v)) v = "'" + v;
    if (last && last.col + last.cells.length === col) last.cells.push(v); else runs.push({ col: col, cells: [v] });
    return runs;
  }, []).forEach(function (run) {
    t.sheet.getRange(number, run.col, 1, run.cells.length).setNumberFormat('@').setValues([run.cells]);
  });
}

function append_(t, values) {
  var sheet = t.sheet, number = sheet.getLastRow() + 1;
  if (number > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 50);
  write_(t, number, values);
}

function upsert_(t, column, row, mayReplace) {
  if (!row || !row[column]) return false;
  var old = find_(t, column, String(row[column]));
  if (!old) { append_(t, row); return true; }
  if (!mayReplace(old.values)) return false;
  write_(t, old.number, row);
  return true;
}

function remove_(t, test) {
  t.rows.filter(function (r) { return test(r.values); }).reverse().forEach(function (r) { deleteRow_(t.sheet, r.number); });
}

/** Google Sheets refuses to delete the last row that isn't frozen, so there is always a spare one. */
function deleteRow_(sheet, number) {
  if (sheet.getMaxRows() <= 2) sheet.insertRowsAfter(sheet.getMaxRows(), 1);
  sheet.deleteRow(number);
}

/** Replaces the matching rows with new ones, reusing their places. */
function replace_(t, test, rows) {
  var old = t.rows.filter(function (r) { return test(r.values); });
  rows.forEach(function (row, i) { if (old[i]) write_(t, old[i].number, row); else append_(t, row); });
  old.slice(rows.length).reverse().forEach(function (r) { deleteRow_(t.sheet, r.number); });
}
