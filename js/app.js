import * as L from './logic.js';
import './keyboard.js';
import { morph } from './morph.js';
import { icon } from './icons.js';
import { store, onChange, open, change, connect, disconnect, sync } from './store.js';

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const now = () => new Date().toISOString();
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1));
const data = () => store.data;

// What the screen is in the middle of. The address after # says which screen is open.
const ui = { sheet: null, toast: null, q: '', tag: '', drafts: {}, scroll: {}, dishDraft: null, dishQ: '' };
const route = () => { const [name = '', ...id] = location.hash.replace(/^#\/?/, '').split('/'); return { name: name || 'recipes', id: decodeURIComponent(id.join('/')) }; };
const go = (hash, replace) => { if (replace) location.replace('#/' + hash); else location.hash = '/' + hash; };

function when(iso) {
  const d = new Date(iso);
  if (!iso || isNaN(d)) return 'Not yet';
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(new Date()) - day(d)) / 864e5);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return days === 0 ? `today at ${time}` : days === 1 ? `yesterday at ${time}` : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}
const Cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---- pieces --------------------------------------------------------------------------------
const btn = (label, act, { kind = '', ic = '', id = '', dis = false } = {}) => `<button type="button" class="btn ${kind}" data-act="${act}" data-id="${esc(id)}" ${dis ? 'disabled' : ''}>${ic ? icon(ic, 20) : ''}<span>${label}</span></button>`;
const linkBtn = (label, href, { kind = '', ic = '' } = {}) => `<a class="btn ${kind}" href="${esc(href)}">${ic ? icon(ic, 20) : ''}<span>${label}</span></a>`;
const ib = (ic, label, act, cls = '', id = '') => `<button type="button" class="ib ${cls}" aria-label="${esc(label)}" data-act="${act}" data-id="${esc(id)}">${icon(ic)}</button>`;
const chip = (t, k = '', ic = '') => `<span class="chip ${k}">${ic ? icon(ic, 15, 2.2) : ''}${esc(t)}</span>`;
const note = (kind, ic, html, extra = '') => `<div class="note ${kind}">${icon(ic, 20)}<div><span>${html}</span>${extra}</div></div>`;
const field = (key, label, val, { ph = '', hint = '', err = '', type = 'text', mode = '', area = '', on = 'draft', id = (on === 'sheet' ? 's-' : 'f-') + key } = {}) => {
  const about = err || hint ? ` aria-describedby="${id}-h"` : '';
  const common = `id="${id}" data-in="${on}" data-key="${key}" placeholder="${esc(ph)}"${about}${err ? ' aria-invalid="true"' : ''}`;
  return `<div class="field ${err ? 'err' : ''}"><label for="${id}">${label}</label>${area
    ? `<textarea class="${area}" ${common}>${esc(val)}</textarea>`
    : `<input type="${type}" ${mode ? `inputmode="${mode}"` : ''} ${type === 'password' || type === 'url' ? 'autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off"' : 'autocomplete="off"'} ${common} value="${esc(val)}">`}${err || hint ? `<small id="${id}-h">${esc(err || hint)}</small>` : ''}</div>`;
};
const stepper = (n, act, id, what = 'portions') => `<div class="step"><button type="button" aria-label="Fewer ${esc(what)}" data-act="${act}" data-id="${esc(id)}" data-by="-1">${icon('minus', 20, 2.4)}</button><output>${esc(n)}</output><button type="button" aria-label="More ${esc(what)}" data-act="${act}" data-id="${esc(id)}" data-by="1">${icon('plus', 20, 2.4)}</button></div>`;
const broken = new Set(); // photos that wouldn't load
function pic(r, cls = '') {
  const hue = [...String(r.recipe_id)].reduce((s, c) => s + c.charCodeAt(0), 0) % 6;
  const safe = L.safeUrl(r.photo_url), src = broken.has(safe) ? '' : safe;
  return `<div class="pic c${hue} ${cls}">${icon('bowl', cls === 'hero' ? 96 : cls === 'p48' || cls === 'p52' ? 26 : 38, 1.6)}${src ? `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}</div>`;
}
const box = `<span class="box">${icon('check', 18, 3)}</span>`;
const tabs = (on) => `<nav class="tabs" aria-label="Main">${[['Recipes', 'book', ''], ['Shopping', 'cart', 'shopping'], ['Pantry', 'jar', 'pantry']].map(([n, i, h]) => `<a href="#/${h}" ${n === on ? 'aria-current="page"' : ''}><span>${icon(i, 24)}</span>${n}</a>`).join('')}</nav>`;
const head = (title, right = '') => `<header class="head"><h1>${title}</h1>${right}</header>`;
const nav = (back, to, right = '') => `<header class="nav"><a class="back" href="#/${to}">${icon('left', 24)}${back}</a><span class="grow"></span>${right}</header>`;
const bar = (title, cancel, save, saveLabel = 'Save') => `<header class="bar"><button type="button" data-act="${cancel}">Cancel</button><h1>${title}</h1><button type="button" data-act="${save}">${saveLabel}</button></header>`;
const empty = (art, title, text, actions) => `<div class="empty">${art}<h2>${title}</h2><p class="sub">${text}</p><div class="stack">${actions}</div></div>`;
const gone = (what, back, to) => nav(back, to) + `<main>${empty('', `This ${what} isn’t here anymore`, 'It may have been deleted.', '')}</main>`;

const metaOf = (r) => [r.total_minutes && `${r.total_minutes} min`, r.servings && `Serves ${r.servings}`].filter(Boolean).join(' · ');
const byId = (id) => L.liveRecipes(data()).find((r) => r.recipe_id === id);
const review = (r) => { const n = L.missingCount(data(), r.recipe_id); return n ? `Check ${plural(n, 'amount')}` : 'Check this recipe'; };

const SCRIPT_HELP = 'https://github.com/isaacwen/recipe-app#if-you-change-sheetcodegs';
// The sheet's script is a copy someone pasted in, so it can be older than the app.
const oldScriptNote = () => (store.oldScript ? note('warn', 'alert', 'Ingredient names and Weee searches are kept on this phone only, until the script in your sheet is updated.', `<a href="${SCRIPT_HELP}" target="_blank" rel="noopener noreferrer">How to update it</a>`) : '');

function statusNote() {
  const n = store.queue.length;
  if (store.problem === 'offline') return note('', 'off', `You’re offline.${n ? ` ${plural(n, 'change')} ${n === 1 ? 'is' : 'are'} saved on this phone and will be sent when you’re back.` : ''}`);
  if (store.problem) return `<a href="#/settings" class="note bad">${icon('alert', 20)}<div><span>There’s a problem saving. Tap to see what to do.</span></div></a>`;
  return '';
}

// ---- recipes -------------------------------------------------------------------------------
const recipeRow = (r) => `<a class="recipe" href="#/recipe/${esc(r.recipe_id)}">${pic(r)}<div><strong>${esc(r.name)}</strong><span class="sub s15">${esc(metaOf(r))}</span>${L.yes(r.needs_review) ? chip(review(r), 'warn', 'alert') : r.opened === 'No' ? chip('New', 'yel') : ''}</div></a>`;

function linkCard() {
  const line = data().Links.filter((l) => /waiting|processing/.test(l.status)).length, bad = data().Links.filter((l) => l.status === 'failed').length;
  if (!line && !bad) return '';
  return `<a class="linkcard" href="#/links">${icon('link')}<div class="grow"><strong>${plural(line + bad, 'link')} to import</strong><span class="s15">${[line && `${line} in line`, bad && `${bad} couldn’t be read`].filter(Boolean).join(', ')}</span></div>${icon('right', 20)}</a>`;
}

const screens = {
  recipes() {
    const all = L.liveRecipes(data()).sort((a, b) => b.created_at.localeCompare(a.created_at) || a.name.localeCompare(b.name));
    const gear = `<a class="ib" href="#/settings" aria-label="Settings">${icon('gear')}</a>`;
    const plus = ib('plus', 'Add a recipe', 'addLink', 'main');
    if (!all.length) return head('Recipes', gear + (linkCard() ? plus : '')) + `<main class="list">${statusNote()}${linkCard()}${empty('<img src="icons/empty-recipes.svg" alt="">', 'Add your first recipe', 'Paste a link to any recipe page. Claude reads it and fills in the ingredients and steps.', btn('Add a link', 'addLink', { ic: 'link' }) + linkBtn('Type one in', '#/new', { kind: 'soft', ic: 'edit' }))}</main>` + tabs('Recipes');
    return head('Recipes', gear + plus) + `<main class="list">${statusNote()}<a class="searchbar" href="#/search">${icon('search', 20)}<span>Name, ingredient or tag</span></a>${linkCard()}<div>${all.map(recipeRow).join('')}</div></main>` + tabs('Recipes');
  },

  search() {
    const tagsAll = [...new Set(L.liveRecipes(data()).flatMap(L.tagsOf))].sort((a, b) => a.localeCompare(b));
    return `<div class="searchtop"><label>${icon('search', 20)}<input id="q" type="search" enterkeyhint="search" aria-label="Search recipes" placeholder="Name, ingredient or tag" data-in="q" value="${esc(ui.q)}" autocomplete="off"></label><a class="back" href="#/">Cancel</a></div>
      <div class="tagrow">${tagsAll.map((t) => `<button type="button" data-act="tag" data-id="${esc(t)}" aria-pressed="${t === ui.tag}">${esc(t)}</button>`).join('')}</div><main class="list" id="results">${results()}</main>` + tabs('Recipes');
  },

  links() {
    const row = (kind, ic, name, status, href) => `<${href ? `a href="${href}"` : 'div'} class="st ${kind}"><i>${icon(ic, 20)}</i><div><strong>${esc(name)}</strong><small>${esc(status)}</small></div>${href ? icon('right', 18) : ''}</${href ? 'a' : 'div'}>`;
    const L_ = data().Links, title = (l) => l.clean_url || l.url;
    const need = L_.filter((l) => l.status === 'failed').map((l) => row('bad', 'alert', title(l), 'Couldn’t be read: ' + (l.reason || 'no reason given'), '#/link/' + l.link_id))
      .concat(L.liveRecipes(data()).filter((r) => L.yes(r.needs_review)).map((r) => row('warn', 'alert', r.name, 'Needs review: ' + (L.missingCount(data(), r.recipe_id) ? plural(L.missingCount(data(), r.recipe_id), 'amount') + ' missing' : 'something was unclear'), '#/recipe/' + r.recipe_id)));
    const line = L_.filter((l) => /waiting|processing/.test(l.status)).map((l) => (l.status === 'processing' ? row('', 'retry', title(l), 'Being read now') : row('', 'clock', title(l), 'Waiting, added ' + when(l.added_at), '#/link/' + l.link_id)));
    const done = L_.filter((l) => l.recipe_id && byId(l.recipe_id) && !L.yes(byId(l.recipe_id).needs_review)).sort((a, b) => b.tried_at.localeCompare(a.tried_at))
      .map((l) => row('ok', 'check', byId(l.recipe_id).name, 'Ready, imported ' + when(l.tried_at || l.added_at), '#/recipe/' + l.recipe_id));
    const part = (t, rows) => (rows.length ? `<section><h2>${t}</h2><div>${rows.join('')}</div></section>` : '');
    const last = L_.map((l) => l.tried_at).filter(Boolean).sort().at(-1);
    return nav('Recipes', '', ib('plus', 'Add a link', 'addLink')) + `<main class="wide">${ui.added ? note('ok', 'check', 'Link added. It’s read at the next import.') : ''}<div class="stack t8"><h1 class="small">Links</h1><p class="sub s15">${last ? `Last import ${when(last)}. ` : ''}Links are read once a day, or whenever you run the recipe skill in Claude.</p></div>
      ${part('Needs you', need)}${part('In line', line)}${part('Imported', done)}${need.length + line.length + done.length ? '' : '<p class="sub">No links yet. Tap + to add one.</p>'}</main>` + tabs('Recipes');
  },

  link(id) {
    const l = data().Links.find((x) => x.link_id === id);
    if (!l || l.recipe_id) return gone('link', 'Links', 'links');
    const failed = l.status === 'failed';
    return nav('Links', 'links') + `<main><div class="stack t8"><h1 class="small">${failed ? 'This link couldn’t be read' : 'Waiting to be read'}</h1><a class="source" href="${esc(L.safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">${icon('out', 18)}${esc(l.clean_url || l.url)}</a></div>
      ${failed ? note('bad', 'alert', esc(l.reason || 'The recipe couldn’t be found on the page.')) : note('', 'clock', (l.pasted_text ? 'The text you pasted is' : 'It’s') + ' read at the next daily import, or sooner if you run the recipe skill in Claude.')}
      <p class="sub">Added ${when(l.added_at)}.${l.tried_at ? ` Last tried ${when(l.tried_at)}.` : ''}</p>
      <div class="stack">${failed ? linkBtn('Paste the recipe text', '#/paste/' + l.link_id, { ic: 'note' }) + btn('Try again at the next import', 'retry', { kind: 'soft', ic: 'retry', id }) : ''}${linkBtn('Type it in myself', '#/new/' + l.link_id, { kind: failed ? 'line' : 'soft', ic: 'edit' })}${btn('Delete link', 'deleteLink', { kind: 'bad', ic: 'trash', id })}</div></main>` + tabs('Recipes');
  },

  paste(id) {
    const l = data().Links.find((x) => x.link_id === id);
    if (!l) return gone('link', 'Links', 'links');
    const d = (ui.drafts.paste ??= { id, text: l.pasted_text });
    return bar('Paste recipe text', 'cancelPaste', 'savePaste') + `<main><p class="sub">Copy the recipe from the page and paste it here. It’s read at the next import.</p>${field('text', 'Recipe text', d.text, { area: 'tall', on: 'paste', ph: 'Name, servings, ingredients and steps', err: d.err })}<p class="sub s15">Linked to ${esc(l.clean_url || l.url)}</p></main>`;
  },

  recipe(id) {
    const r = byId(id);
    if (!r) return gone('recipe', 'Recipes', '');
    const ings = L.ingredientsOf(data(), id), steps = L.stepsOf(r), src = L.safeUrl(r.source_url), missing = ings.filter((i) => L.yes(i.uncertain));
    const line = (i) => (L.yes(i.uncertain)
      ? `<button type="button" data-act="fixAmount" data-id="${esc(i.ingredient_id)}"><strong>${esc(L.ingredientAmount(i) || 'Missing')}</strong><span>${esc(i.name)}</span><em>${L.ingredientAmount(i) ? 'Check' : 'Add amount'}</em></button>`
      : `<div><strong>${esc(L.ingredientAmount(i))}</strong><span>${esc(i.name)}${i.note ? `<span class="sub">, ${esc(i.note)}</span>` : ''}</span></div>`);
    const why = missing.length ? `The page didn’t give a clear amount for ${esc(list(missing.map((i) => i.name)))}. Add ${missing.length === 1 ? 'one' : 'them'}, or mark this recipe as fine.`
      : !(Number(r.servings) > 0) ? 'The page didn’t say how many this serves. Edit the recipe to add it, so portions work.' : 'Something on the page was unclear. Compare it with the original, then mark it as fine.';
    return `<main><div class="herobar">${`<a class="ib over" href="#/" aria-label="Back to recipes">${icon('left')}</a>`}<span class="gap"></span><a class="ib over" href="#/edit/${esc(id)}" aria-label="Edit recipe">${icon('edit')}</a>${ib('more', 'More actions', 'menu', 'over', id)}</div>
      <div class="herobox">${pic(r, 'hero')}</div>
      <div class="stack t8"><h1 class="small">${esc(r.name)}</h1>${metaOf(r) ? `<span class="sub">${esc(metaOf(r))}</span>` : ''}${src ? `<a class="source" href="${esc(src)}" target="_blank" rel="noopener noreferrer">${icon('out', 18)}${esc(L.hostOf(src))}</a>` : ''}${L.tagsOf(r).length ? `<div class="chips">${L.tagsOf(r).map((t) => chip(t)).join('')}</div>` : ''}</div>
      ${L.yes(r.needs_review) ? note('warn', 'alert', why, `<button type="button" data-act="fine" data-id="${esc(id)}">It’s fine as it is</button>`) : ''}
      ${btn('Add to shopping list', 'toList', { ic: 'cart', id })}
      <div class="between"><h2>Ingredients</h2>${r.servings ? `<span class="sub s15">for ${esc(plural(Number(r.servings) || r.servings, 'portion'))}</span>` : ''}</div>${ings.length ? `<div class="ing">${ings.map(line).join('')}</div>` : '<p class="sub">No ingredients yet.</p>'}
      <h2>Steps</h2>${steps.length ? `<ol class="steps">${steps.map((s, i) => `<li><strong>${i + 1}</strong><span>${esc(s)}</span></li>`).join('')}</ol>` : '<p class="sub">No steps yet.</p>'}
      <h2>Notes</h2><p class="${r.notes ? 'pre' : 'sub'}">${esc(r.notes || 'No notes yet.')}</p></main>` + tabs('Recipes');
  },

  edit: (id) => editor('edit', id),
  new: (id) => editor('new', id),

  // ---- shopping ----------------------------------------------------------------------------
  shopping() {
    const d = data(), v = L.shoppingView(d);
    const dishes = d.Dishes.filter((x) => byId(x.recipe_id));
    const plus = ib('plus', 'Add an item by hand', 'addItem', 'main');
    if (!dishes.length && !v.total && !v.have.length) return head('Shopping', plus) + `<main class="list">${statusNote()}${empty('<img src="icons/empty-shopping.svg" alt="">', 'What are you cooking?', 'Pick dishes and how many portions. Your shopping list is worked out from them.', linkBtn('Choose dishes', '#/dishes', { ic: 'plus' }))}</main>` + tabs('Shopping');
    const uses = (e) => (e.hand ? 'Added by you' : [...new Set((e.need?.uses ?? []).map((u) => u.recipe))].join(', ')) + (e.missing ? ' · amount missing in recipe' : '');
    const item = (e) => `<div class="item"><button type="button" class="tick" data-act="check" data-id="${esc(e.row.item_id)}" aria-pressed="${e.checked}">${box}<span class="what"><span class="name">${esc(e.row.name)}</span><small>${esc(uses(e))}</small></span>${e.missing && !e.shown ? chip('No amount', 'warn', 'alert') : `<span class="amt">${esc(e.shown)}</span>`}</button>${e.checked ? '' : `<a class="weee" href="${esc(e.weee)}" target="_blank" rel="noopener noreferrer" aria-label="Search Weee for ${esc(e.row.name)}"><span>Weee</span></a>`}<button type="button" class="more" aria-label="Details for ${esc(e.row.name)}" data-act="item" data-id="${esc(e.row.item_id)}">${icon('more', 20)}</button></div>`;
    return head('Shopping', plus) + `<main class="list wide">${statusNote()}<section class="dishes"><div class="between"><h2>Dishes</h2><span class="sub s15">portions</span></div>${dishes.map((x) => `<div class="dish">${pic(byId(x.recipe_id), 'p48')}<a href="#/recipe/${esc(x.recipe_id)}">${esc(byId(x.recipe_id).name)}</a>${stepper(x.portions, 'portion', x.dish_id, 'portions of ' + byId(x.recipe_id).name)}</div>`).join('')}<a class="textbtn" href="#/dishes">${icon('plus', 20, 2.4)}Add dishes</a></section>
      ${v.total ? `<p><strong>${v.left} left to buy</strong> <span class="sub">of ${v.total}</span></p>` : '<p class="sub">Nothing to buy.</p>'}
      ${v.aisles.map(([a, items]) => `<section><h2>${a}</h2>${items.map(item).join('')}</section>`).join('')}
      ${v.have.length ? `<section class="have"><h2>Check you have</h2><p class="sub s15">In your pantry, so not counted above.</p>${v.have.map((e) => `<div><span>${esc(e.row.name)}${e.exact ? ', ' + esc(e.exact) : ''}<small>${esc(uses(e))}</small></span><button type="button" data-act="needBuy" data-id="${esc(e.row.item_id)}">Need to buy</button></div>`).join('')}</section>` : ''}
      ${btn('Finish shopping', 'finish', { ic: 'check' })}</main>` + tabs('Shopping');
  },

  dishes() {
    ui.dishDraft ??= new Map(data().Dishes.filter((x) => byId(x.recipe_id)).map((x) => [x.recipe_id, Number(x.portions) || 1]));
    const n = ui.dishDraft.size;
    return bar('Choose dishes', 'cancelDishes', 'saveDishes', 'Done') + `<main><label class="inlinesearch">${icon('search', 20)}<input id="dq" type="search" aria-label="Search recipes" placeholder="Name, ingredient or tag" data-in="dq" value="${esc(ui.dishQ)}" autocomplete="off"></label><div id="picks">${picks()}</div></main><footer class="foot">${btn(n ? `Update list with ${plural(n, 'dish', 'dishes')}` : 'Clear all dishes', 'saveDishes', { dis: !n && !data().Dishes.length })}</footer>`;
  },

  // ---- pantry ------------------------------------------------------------------------------
  pantry() {
    const all = L.pantryItems(data()).sort((a, b) => a.name.localeCompare(b.name)), out = all.filter((p) => p.status !== 'have'), have = all.filter((p) => p.status === 'have');
    if (!all.length) return head('Pantry') + `<main class="list">${statusNote()}${empty(`<span class="art">${icon('jar', 76, 1.5)}</span>`, 'What do you always have?', 'Add things like salt, oil and rice. They’re left off your shopping list until you run out.', btn('Add an item', 'addPantry', { ic: 'plus' }))}</main>` + tabs('Pantry');
    const row = (p) => { const h = p.status === 'have'; return `<div class="pan"><button type="button" class="name" data-act="pantryItem" data-id="${esc(p.pantry_id)}">${esc(p.name)}</button><button type="button" class="sw" data-act="flip" data-id="${esc(p.pantry_id)}" aria-label="${esc(p.name)}: ${h ? 'have' : 'out'}. Tap to change"><span class="${h ? 'have-on' : ''}">Have</span><span class="${h ? '' : 'out-on'}">Out</span></button></div>`; };
    const part = (t, rows) => (rows.length ? `<section class="stack t8"><div class="between"><h2>${t}</h2><span class="sub s15">${rows.length}</span></div><div>${rows.map(row).join('')}</div></section>` : '');
    return head('Pantry', ib('plus', 'Add a pantry item', 'addPantry', 'main')) + `<main class="list wide">${statusNote()}<p class="sub">Things marked Have are left off your shopping list until you say you need them.</p>${part('Out', out)}${part('Have', have)}</main>` + tabs('Pantry');
  },

  settings() {
    const n = store.queue.length, kept = n ? ` ${plural(n, 'change')} ${n === 1 ? 'is' : 'are'} kept on this phone.` : '';
    const state = store.problem === 'bad_key' ? note('bad', 'alert', `Can’t reach your recipe sheet. The key may have changed.${kept}`, '<button type="button" data-act="rekey">Enter key again</button>')
      : store.problem === 'offline' ? note('', 'off', `Can’t reach your recipe sheet right now. You may be offline.${kept}`, '')
      : store.problem === 'phone_storage' ? note('bad', 'alert', 'This phone couldn’t save the offline copy. Keep the app open until your changes are sent, then free up some space.')
      : store.problem === 'busy' ? note('', 'clock', `Your recipe sheet is busy. The app will try again.${kept}`)
      : store.problem ? note('bad', 'alert', `${esc(store.detail || 'Your recipe sheet didn’t answer as expected.')}${kept}`, '<button type="button" data-act="rekey">Check the address and key</button>')
      : store.syncing || n ? note('', 'retry', n ? `Sending ${plural(n, 'change')}…` : 'Checking your recipe sheet…') : note('ok', 'check', 'Connected to your recipe sheet. Everything is saved.');
    const kv = (a, b) => `<div class="kv"><span>${a}</span><span>${b}</span></div>`;
    const last = data().Links.map((l) => l.tried_at).filter(Boolean).sort().at(-1), sheet = L.safeUrl(store.sheetUrl);
    return nav('Recipes', '') + `<main><h1 class="small">Settings</h1>${state}${oldScriptNote()}<div>${kv('Last saved to the sheet', Cap(when(store.lastSaved)))}${kv('Last recipe import', Cap(when(last)))}${kv('Changes waiting to be sent', n || 'None')}${kv('Light or dark', 'Follows your iPhone')}</div>
      <div class="stack">${btn('Save now', 'saveNow', { kind: 'soft', ic: 'retry', dis: store.syncing })}${sheet ? `<a class="btn soft" href="${esc(sheet)}" target="_blank" rel="noopener noreferrer">${icon('out', 20)}<span>Open the spreadsheet</span></a>` : ''}${linkBtn('Ingredient names and Weee searches', '#/names', { kind: 'soft', ic: 'search' })}${btn('Disconnect this phone', 'askDisconnect', { kind: 'line', ic: 'key' })}</div></main>` + tabs('Recipes');
  },

  names() {
    const all = L.nameGroups(data()).sort((a, b) => a.name.localeCompare(b.name));
    const row = (g) => `<button type="button" class="st" data-act="names" data-id="${esc(g.name)}"><div><strong>${esc(g.name)}</strong>${g.others.length ? `<small>Same as ${esc(g.others.join(', '))}</small>` : ''}${g.search ? `<small>Weee: “${esc(g.search)}”</small>` : ''}</div>${icon('right', 18)}</button>`;
    return nav('Settings', 'settings', ib('plus', 'Add an ingredient name', 'names')) + `<main class="wide"><h1 class="small">Ingredient names</h1><p class="sub">Names listed together count as one ingredient on your shopping list and in your pantry. Recipes keep their own wording.</p>${oldScriptNote()}<div>${all.map(row).join('') || '<p class="sub">Nothing here yet. Tap + to add one.</p>'}</div></main>` + tabs('Recipes');
  },
};

function results() {
  const found = L.searchRecipes(data(), ui.q, ui.tag), q = ui.q.trim();
  if (!q && !ui.tag) return found.map(recipeRow).join('');
  const what = [q && `“${esc(q)}”`, ui.tag && esc(ui.tag)].filter(Boolean).join(' in ');
  return found.length ? `<p class="sub">${plural(found.length, 'recipe')} ${found.length === 1 ? 'matches' : 'match'} ${what}</p><div>${found.map(recipeRow).join('')}</div>`
    : empty('', `No recipes match ${what}`, 'Try another ingredient, or add a recipe that uses it.', btn('Add a link', 'addLink', { kind: 'soft', ic: 'link' }));
}

function picks() {
  const found = L.searchRecipes(data(), ui.dishQ), draft = ui.dishDraft;
  if (!found.length) return `<p class="sub">${ui.dishQ ? 'No recipes match.' : 'Add a recipe first, then pick it here.'}</p>`;
  return found.map((r) => { const on = draft.has(r.recipe_id); return `<div class="pick"><button type="button" data-act="pick" data-id="${esc(r.recipe_id)}" aria-pressed="${on}">${box}${pic(r, 'p52')}<span class="grow">${esc(r.name)}<small>${r.servings ? 'Serves ' + esc(r.servings) : 'Servings missing'}</small></span></button>${on ? stepper(draft.get(r.recipe_id), 'pickBy', r.recipe_id, 'portions of ' + r.name) : ''}</div>`; }).join('');
}

// ---- editing a recipe ----------------------------------------------------------------------
function editDraft(mode, id) {
  const key = mode + '/' + id;
  if (ui.drafts.edit?.key === key) return ui.drafts.edit;
  const link = mode === 'new' && id ? data().Links.find((l) => l.link_id === id) : null;
  const r = mode === 'edit' ? byId(id) : { recipe_id: L.newId('R'), name: '', photo_url: '', source_url: link?.url ?? '', servings: '', servings_text: '', total_minutes: '', steps: '', notes: '', tags: '', needs_review: 'No', edited_by_me: 'Yes', opened: 'Yes', created_at: now(), updated_at: now(), deleted_at: '' };
  if (!r) return null;
  const steps = L.stepsOf(r);
  return (ui.drafts.edit = { key, mode, link: link?.link_id ?? '', recipe: { ...r }, steps: steps.length ? steps : [''], ings: mode === 'edit' ? L.ingredientsOf(data(), id).map((i) => ({ ...i })) : [], err: {}, dirty: false, photo: false });
}
function editor(mode, id) {
  const d = editDraft(mode, id);
  if (!d) return gone('recipe', 'Recipes', '');
  const r = d.recipe, f = (k, label, o) => field(k, label, r[k], { ...o, on: 'recipe', err: d.err[k] });
  return bar(mode === 'new' ? 'New recipe' : 'Edit recipe', 'cancelEdit', 'saveEdit') + `<main>
    <div class="rowx">${pic(r, 'p84')}${btn(r.photo_url ? 'Change photo link' : 'Add photo link', 'photo', { kind: 'soft fit' })}</div>
    ${d.photo ? f('photo_url', 'Photo link', { type: 'url', ph: 'https://' }) : ''}
    ${f('name', 'Name', { ph: 'What’s it called?' })}<div class="two">${f('servings', 'Servings', { ph: '4', mode: 'decimal' })}${f('total_minutes', 'Total minutes', { ph: '30', mode: 'numeric' })}</div>${f('source_url', 'Source link', { ph: 'Optional', type: 'url' })}
    <section class="stack t8"><h2>Ingredients</h2><div id="ings">${d.ings.map((i, k) => `<div class="eding" data-k="${k}"><button type="button" class="grip" aria-label="Move ${esc(i.name)}. Use the up and down arrow keys">${icon('grip', 20)}</button><button type="button" class="open" data-act="editIng" data-id="${k}"><strong>${esc(L.ingredientAmount(i) || (L.yes(i.uncertain) ? 'Missing' : ''))}</strong><span>${esc(i.name)}${i.note ? ', ' + esc(i.note) : ''}</span>${icon('right', 18)}</button></div>`).join('')}</div>${btn('Add ingredient', 'editIng', { kind: 'soft', ic: 'plus', id: 'new' })}</section>
    <section class="stack"><h2>Steps</h2>${d.steps.map((s, k) => field(String(k), `Step ${k + 1}`, s, { area: 'step', on: 'step', id: 'step-' + k, ph: k ? '' : 'What to do first' })).join('')}${btn('Add step', 'addStep', { kind: 'soft', ic: 'plus' })}</section>
    ${f('tags', 'Tags', { ph: 'Separate with commas' })}${f('notes', 'Notes', { area: 'notes', ph: 'Anything to remember' })}${mode === 'edit' ? btn('Delete recipe', 'deleteRecipe', { kind: 'bad', ic: 'trash', id }) : ''}</main>`;
}

// ---- sheets that slide up ------------------------------------------------------------------
const aisleBtn = (a) => `<button type="button" class="sel" data-act="pickAisle"><span>Aisle</span><strong>${esc(a)}${icon('right', 18)}</strong></button>`;
const UNIT_WORDS = { g: 'grams', kg: 'kilograms', lb: 'pounds', oz: 'ounces', cup: 'cups', tsp: 'teaspoons', tbsp: 'tablespoons', ml: 'milliliters', l: 'liters', '': 'whole ones' };
const namesBtn = (name) => btn('Names and Weee search', 'names', { kind: 'soft', ic: 'search', id: name });
const sheets = {
  names: (s) => [s.isNew ? 'Add an ingredient' : esc(s.name), (s.isNew ? field('name', 'Ingredient', s.name, { on: 'sheet', ph: 'Oil' }) : '')
    + field('others', 'Other names for it', s.others, { on: 'sheet', area: 'step', ph: 'One on each line', hint: 'They’re added together and shown as this ingredient.', err: s.err })
    + field('search', 'Search Weee for', s.search, { on: 'sheet', ph: L.plainSearch(s.name) || 'Same as the ingredient', hint: 'Leave empty to search for the ingredient’s name.' })
    + btn('Save', 'saveNames') + (s.saved ? btn('Remove this entry', 'removeNames', { kind: 'bad', ic: 'trash' }) : '')],
  addLink: (s) => ['Add a recipe', field('url', 'Recipe link', s.url, { type: 'url', ph: 'Paste a web address', on: 'sheet', err: s.err })
    + (s.dup?.recipe ? `<div class="portions">${pic(s.dup.recipe, 'p60')}<div class="grow"><strong>You already have this one</strong><small>${esc(s.dup.recipe.name)}</small></div></div>` + linkBtn('Open recipe', '#/recipe/' + s.dup.recipe.recipe_id)
      : s.dup?.link ? note('', 'clock', s.dup.link.status === 'failed' ? 'You added this link before, but it couldn’t be read.' : 'This link is already in line.') + linkBtn('Open link', '#/link/' + s.dup.link.link_id)
      : btn('Add link', 'saveLink') + `<a class="btn soft" href="#/new">${icon('edit', 20)}<span>Type a recipe in</span></a>`)],
  menu: (s) => [esc(byId(s.id)?.name), `<div class="menu"><button type="button" data-act="toList" data-id="${esc(s.id)}">${icon('cart')}Add to shopping list</button><a href="#/edit/${esc(s.id)}">${icon('edit')}Edit recipe</a>${L.safeUrl(byId(s.id)?.source_url) ? `<a href="${esc(byId(s.id).source_url)}" target="_blank" rel="noopener noreferrer">${icon('out')}Open the original page</a>` : ''}<button type="button" class="bad" data-act="deleteRecipe" data-id="${esc(s.id)}">${icon('trash')}Delete recipe</button></div>`],
  toList: (s) => {
    const r = byId(s.id), scale = L.scaleOf(r, s.n), known = Number(r.servings) > 0;
    const how = scale === 1 ? 'Amounts as written.' : scale === 2 ? 'Amounts are doubled.' : scale === 0.5 ? 'Amounts are halved.' : `Amounts are multiplied by ${L.fmtNumber(scale)}.`;
    const inPantry = L.ingredientsOf(data(), s.id).filter((i) => L.pantryStatus(data(), i.name) === 'have').map((i) => i.name);
    return ['Add to shopping list', (known ? '' : note('warn', 'alert', 'This recipe doesn’t say how many it serves, so the whole recipe is added once whatever you pick.'))
      + `<div class="portions"><div><strong>Portions</strong><small>${known ? `The recipe serves ${esc(r.servings)}. ${how}` : 'Servings missing.'}</small></div>${stepper(s.n, 'sheetBy', '')}</div>`
      + (inPantry.length ? `<p class="sub">${esc(Cap(list(inPantry)))} ${inPantry.length === 1 ? 'is' : 'are'} in your pantry, so ${inPantry.length === 1 ? 'it goes' : 'they go'} under “Check you have”.</p>` : '')
      + btn(s.dish ? `Update to ${plural(s.n, 'portion')}` : `Add ${plural(s.n, 'portion')}`, 'saveToList', { ic: 'cart' })];
  },
  ingredient: (s) => [s.isNew ? 'Add ingredient' : 'Edit ingredient', `<div class="two">${field('amount', 'Amount', s.amount, { on: 'sheet', ph: '1 ½ or 2–3', err: s.err?.amount })}${field('unit', 'Unit', s.unit, { on: 'sheet', ph: 'tsp, cup, g…' })}</div>${field('name', 'Ingredient', s.name, { on: 'sheet', ph: 'What is it?', err: s.err?.name })}${field('note', 'Note', s.note, { on: 'sheet', ph: 'Chopped, drained…' })}${s.original ? `<p class="sub s15">On the page: “${esc(s.original)}”</p>` : ''}${aisleBtn(s.aisle)}${btn('Save ingredient', 'saveIng')}${s.isNew ? '' : btn('Remove ingredient', 'removeIng', { kind: 'bad', ic: 'trash' })}`],
  aisle: (s) => [`Aisle${s.back.name ? ` for ${esc(s.back.name)}` : ''}`, `<div class="aisles">${L.AISLES.map((a) => `<button type="button" data-act="setAisle" data-id="${a}" aria-pressed="${a === s.back.aisle}">${a}${a === s.back.aisle ? icon('check', 20, 2.6) : ''}</button>`).join('')}</div>${s.back.name ? `<p class="sub s15">${esc(Cap(s.back.name))} goes here from now on.</p>` : ''}`],
  item: (s) => {
    const row = data()['Shopping list'].find((x) => x.item_id === s.id);
    if (!row) return ['Item', '<p class="sub">This item isn’t on the list anymore.</p>'];
    if (L.yes(row.added_by_hand)) return [esc(row.name), `<p class="sub">You added this yourself.</p>${field('amount', 'Amount to buy', s.amount, { on: 'sheet', ph: 'Optional' })}${aisleBtn(s.aisle)}${btn('Save', 'saveItem')}${namesBtn(row.name)}${btn('Remove from list', 'removeItem', { kind: 'bad', ic: 'trash' })}`];
    const need = L.neededItems(data()).get(L.nameLookup(data()).key(row.name)), groups = need?.groups ?? [], buy = L.buyText(groups);
    return [esc(row.name), `<div>${(need?.uses ?? []).map((u) => `<div class="kv tight"><span class="grow">${esc(u.recipe)}, ${esc(plural(Number(u.portions), 'portion'))}${u.as ? `, as ${esc(u.as)}` : ''}${u.note ? ` <span class="sub">(${esc(u.note)})</span>` : ''}</span><strong>${esc(u.text)}</strong></div>`).join('')}</div>`
      + (groups.length > 1 ? `<p class="sub s15">${esc(Cap(list(groups.map((g) => UNIT_WORDS[g.unit] ?? g.unit + 's'))))} can’t be added safely, so both are shown.</p>` : '')
      + (buy !== row.amount && buy ? `<p class="sub s15">Exactly ${esc(row.amount)}, rounded up to ${esc(buy)}.</p>` : '')
      + field('amount', 'Amount to buy', s.amount, { on: 'sheet', ph: 'Optional' }) + aisleBtn(s.aisle) + btn('Save', 'saveItem') + btn('I have this: add to pantry', 'haveItem', { kind: 'soft', ic: 'jar' }) + namesBtn(row.name)];
  },
  addItem: (s) => ['Add an item', field('name', 'Item', s.name, { on: 'sheet', ph: 'Paper towels', err: s.err }) + field('amount', 'Amount', s.amount, { on: 'sheet', ph: 'Optional' }) + aisleBtn(s.aisle) + btn('Add to list', 'saveNewItem')],
  finish: () => { const n = L.shoppingView(data()).left; return ['Finish shopping?', `<p class="sub">${n ? `${plural(n, 'item')} ${n === 1 ? 'isn’t' : 'aren’t'} checked off. ` : ''}Finishing clears the dishes and the whole list.</p>${btn('Finish and clear list', 'saveFinish')}${btn('Keep shopping', 'close', { kind: 'soft' })}`]; },
  addPantry: (s) => ['Add to pantry', field('name', 'Item', s.name, { on: 'sheet', ph: 'Olive oil', err: s.err }) + btn('Add item', 'savePantry')],
  pantryItem: (s) => ['Edit pantry item', field('name', 'Item', s.name, { on: 'sheet', err: s.err }) + btn('Save', 'savePantry') + btn('Remove from pantry', 'removePantry', { kind: 'bad', ic: 'trash' })],
  disconnect: () => { const n = store.queue.length; return ['Disconnect this phone?', `${n ? note('bad', 'alert', `${plural(n, 'change')} ${n === 1 ? 'hasn’t' : 'haven’t'} been sent yet and will be lost.`) : ''}<p class="sub">Your recipes stay in the spreadsheet. The copy on this phone is removed, and you’ll need the key to connect again.</p>${btn('Disconnect', 'saveDisconnect', { kind: 'bad' })}${btn('Keep connected', 'close', { kind: 'soft' })}`]; },
  discard: () => ['Leave without saving?', `<p class="sub">Your changes to this recipe will be lost.</p>${btn('Leave without saving', 'reallyCancel', { kind: 'bad' })}${btn('Keep editing', 'close', { kind: 'soft' })}`],
};

function connectScreen() {
  const d = (ui.drafts.connect ??= { address: store.address, key: '' });
  return `<main class="first"><img class="logo" src="icons/app.svg" alt=""><h1>Connect your recipe sheet</h1><p class="sub">Your recipes live in your own Google Sheet. Paste the two values from setup once, and this phone stays connected.</p>${field('address', 'Sheet address', d.address, { type: 'url', ph: 'Starts with https://', on: 'connect', err: d.errA })}${field('key', 'Private key', d.key, { type: 'password', ph: 'Paste your key', hint: 'Kept on this phone only.', on: 'connect', err: d.errK })}<span class="grow"></span>${btn(d.busy ? 'Connecting…' : 'Connect', 'connect', { dis: d.busy })}${store.address ? btn('Cancel', 'cancelRekey', { kind: 'soft' }) : ''}</main>`;
}

// ---- drawing -------------------------------------------------------------------------------
let shownRoute = '', lastSheet = null, returnTo = null;
function render() {
  if (!store.ready) return;
  const { name, id } = route(), here = location.hash, focused = document.activeElement?.id, old = $('main');
  if (old && shownRoute) ui.scroll[shownRoute] = old.scrollTop;
  const loading = store.address && !store.loaded;
  const page = !store.address || ui.rekey ? connectScreen()
    : loading ? head('Recipes') + `<main class="list"><p role="status" class="sub">Getting your recipes from the sheet…</p>${'<div class="recipe bones"><span></span><div><span></span><span></span></div></div>'.repeat(5)}</main>` + tabs('Recipes')
    : (screens[name] ?? screens.recipes)(id);
  if (shownRoute === here) morph($('#app'), page); else $('#app').innerHTML = page;
  shownRoute = here;
  const main = $('main');
  if (main) main.scrollTop = ui.scroll[here] ?? 0;
  fitText();
  drawSheet();
  drawToast();
  if (focused) { const el = document.getElementById(focused); if (el && document.activeElement !== el) el.focus({ preventScroll: true }); }
}
// Older iPhones can't grow a text box by themselves.
const grows = CSS.supports('field-sizing', 'content');
function fitText() { if (!grows) document.querySelectorAll('#app textarea').forEach((t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 3 + 'px'; }); }
function drawSheet() {
  const layer = $('#layer'), s = ui.sheet;
  $('#app').inert = !!s;
  if (!s) { layer.innerHTML = ''; if (lastSheet && returnTo) document.querySelector(returnTo)?.focus({ preventScroll: true }); lastSheet = null; return; }
  const [title, body] = sheets[s.type](s), fresh = lastSheet !== s.type, top = layer.firstElementChild?.scrollTop ?? 0, focused = document.activeElement?.id;
  const html = `<section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><header><h2 id="sheet-title" tabindex="-1">${title}</h2>${ib('x', 'Close', 'close')}</header>${body}</section>`;
  if (fresh) layer.innerHTML = html; else morph(layer, html);
  const typeFirst = s.focus !== false && layer.querySelector('input');
  if (!lastSheet) layer.firstElementChild.classList.add(typeFirst ? 'fade' : 'in');
  lastSheet = s.type;
  if (fresh) (typeFirst || $('#sheet-title')).focus({ preventScroll: true });
  else { layer.firstElementChild.scrollTop = top; if (focused) document.getElementById(focused)?.focus({ preventScroll: true }); }
}
function drawToast() { const t = ui.toast; $('#toast').innerHTML = t && !ui.sheet ? `<span>${esc(t.text)}</span>${t.undo ? '<button type="button" data-act="undo">Undo</button>' : ''}` : ''; }
let toastTimer;
function toast(text, undo) { ui.toast = { text, undo }; clearTimeout(toastTimer); toastTimer = setTimeout(() => { ui.toast = null; drawToast(); }, 7000); drawToast(); }
const sheet = (type, more = {}) => { ui.sheet = { type, ...more }; drawSheet(); };
const close = () => { ui.sheet = null; drawSheet(); drawToast(); };

// ---- actions -------------------------------------------------------------------------------
const saveRecipe = (recipe, ingredients) => ({ op: 'putRecipe', recipe: { ...recipe, edited_by_me: 'Yes', updated_at: now() }, ...(ingredients ? { ingredients } : {}) });
const shoppingOp = (fn) => ({ op: 'putShopping', rows: fn(data()['Shopping list']) });
const patchItem = (id, more) => shoppingOp((rows) => rows.map((r) => (r.item_id === id ? { ...r, ...more, updated_at: now() } : r)));
const aisleOp = (name, aisle) => {
  const look = L.nameLookup(data()), old = data().Aisles.find((a) => L.normName(a.name) === L.normName(look.name(name)));
  return { op: 'putAisle', row: { name: old?.name ?? look.name(name), aisle, updated_at: now() } };
};
const namesOp = (name, others, search) => {
  const old = data()[L.NAMES_TAB].find((r) => L.normName(r.name) === L.normName(name));
  return { op: 'putNames', row: { name: old?.name ?? Cap(name.trim()), other_names: others.join('\n'), weee_search: search, updated_at: now() } };
};
const pantryRow = (id) => data().Pantry.find((p) => p.pantry_id === id);
const pantryItem = (id) => L.pantryItems(data()).find((p) => p.rows.some((r) => r.pantry_id === id));
const setPortions = (dish, n) => ({ op: 'putDish', row: { ...dish, portions: String(n) } });
const dishFor = (id) => data().Dishes.find((x) => x.recipe_id === id);
const newDish = (recipe_id, n) => ({ op: 'putDish', row: { dish_id: L.newId('D'), recipe_id, portions: String(n), added_at: now() } });
function dropDish(dish) {
  const rows = data()['Shopping list'];
  change({ op: 'deleteDish', dish_id: dish.dish_id });
  toast(`${byId(dish.recipe_id)?.name ?? 'Dish'} removed`, () => change({ op: 'putDish', row: dish }, { op: 'putShopping', rows }));
}
function ingFrom(s, base) {
  const a = L.parseAmount(s.amount);
  return { ...base, amount: a.min === null ? '' : String(+a.min.toFixed(4)), amount_max: a.max === null ? '' : String(+a.max.toFixed(4)), unit: s.unit.trim(), name: s.name.trim(), note: s.note.trim(), aisle: s.aisle,
    uncertain: L.yn(L.yes(base.uncertain) && a.min === null && L.normUnit(s.unit) !== 'to taste') };
}
const ingSheet = (i, more) => sheet('ingredient', { amount: i.amount === '' ? '' : L.ingredientAmount({ ...i, unit: '' }), unit: i.unit, name: i.name, note: i.note, aisle: L.aisleFor(data(), i.name, i.aisle || 'Other'), wasAisle: L.aisleFor(data(), i.name, i.aisle || 'Other'), original: i.original_text, ...more });

const act = {
  close, undo() { const u = ui.toast?.undo; ui.toast = null; drawToast(); u?.(); },
  addLink: () => sheet('addLink', { url: '' }),
  saveLink() {
    const s = ui.sheet, p = L.parseLink(s.url);
    s.err = p.error; s.dup = p.error ? null : L.findDuplicate(data(), p.clean);
    if (s.err || s.dup) return drawSheet();
    change({ op: 'addLink', row: { link_id: L.newId('L'), url: p.url, clean_url: p.clean, status: 'waiting', reason: '', pasted_text: '', added_at: now(), tried_at: '', recipe_id: '' } });
    ui.sheet = null; ui.added = true;
    if (route().name === 'links') render(); else go('links');
  },
  retry(id) { change({ op: 'setLink', link_id: id, fields: { status: 'waiting', reason: '' } }); go('links'); },
  deleteLink(id) { const l = data().Links.find((x) => x.link_id === id); change({ op: 'deleteLink', link_id: id }); go('links', true); toast('Link deleted', () => change({ op: 'addLink', row: l })); },
  cancelPaste() { const id = ui.drafts.paste.id; delete ui.drafts.paste; go('link/' + id, true); },
  savePaste() {
    const d = ui.drafts.paste;
    if (!d.text.trim()) { d.err = 'Paste the recipe first.'; return render(); }
    change({ op: 'setLink', link_id: d.id, fields: { status: 'waiting', reason: '', pasted_text: d.text.trim() } });
    delete ui.drafts.paste; go('links', true);
  },
  tag(id) { ui.tag = ui.tag === id ? '' : id; render(); },
  menu: (id) => sheet('menu', { id, focus: false }),
  toList(id) { const dish = dishFor(id); sheet('toList', { id, dish: !!dish, n: Number(dish?.portions) || Math.round(Number(byId(id).servings)) || 1, focus: false }); },
  sheetBy(_, by) { ui.sheet.n = Math.min(99, Math.max(1, ui.sheet.n + by)); drawSheet(); },
  saveToList() {
    const { id, n } = ui.sheet, old = dishFor(id), rows = data()['Shopping list'], r = byId(id);
    const op = old ? setPortions(old, n) : newDish(id, n);
    ui.sheet = null; change(op); go('shopping');
    toast(`${r.name} ${old ? 'updated' : 'added'}, ${plural(n, 'portion')}`, () => change(old ? { op: 'putDish', row: old } : { op: 'deleteDish', dish_id: op.row.dish_id }, { op: 'putShopping', rows }));
  },
  fine(id) { change(saveRecipe({ ...byId(id), needs_review: 'No' }, L.ingredientsOf(data(), id).map((i) => ({ ...i, uncertain: 'No' })))); },
  fixAmount(id) { ingSheet(data().Ingredients.find((i) => i.ingredient_id === id), { direct: id }); },
  deleteRecipe(id) {
    const r = byId(id), dish = dishFor(id), rows = data()['Shopping list'];
    delete ui.drafts.edit; ui.sheet = null;
    change({ op: 'putRecipe', recipe: { ...r, deleted_at: now(), updated_at: now() } }, dish && { op: 'deleteDish', dish_id: dish.dish_id });
    go('', true);
    toast(`${r.name} deleted`, () => change({ op: 'putRecipe', recipe: { ...r, updated_at: now() } }, dish && { op: 'putDish', row: dish }, dish && { op: 'putShopping', rows }));
  },
  // editor
  photo() { ui.drafts.edit.photo = true; render(); $('#f-photo_url').focus(); },
  addStep() { const d = ui.drafts.edit; d.steps.push(''); d.dirty = true; render(); $('#step-' + (d.steps.length - 1)).focus(); },
  editIng(id) { if (id === 'new') sheet('ingredient', { isNew: true, k: -1, amount: '', unit: '', name: '', note: '', aisle: 'Other', wasAisle: '', original: '' }); else ingSheet(ui.drafts.edit.ings[id], { k: Number(id) }); },
  saveIng() {
    const s = ui.sheet; s.err = {};
    if (!s.name.trim()) s.err.name = 'Type the ingredient.';
    if (!L.parseAmount(s.amount)) s.err.amount = 'Use a number, like 1 ½ or 2–3.';
    if (s.err.name || s.err.amount) return drawSheet();
    if (s.isNew && !s.picked) s.aisle = L.aisleFor(data(), s.name);
    const moved = s.picked && s.aisle !== s.wasAisle && aisleOp(s.name, s.aisle);
    if (s.direct) {
      const base = data().Ingredients.find((i) => i.ingredient_id === s.direct), r = byId(base.recipe_id);
      const ings = L.ingredientsOf(data(), r.recipe_id).map((i) => (i === base ? ingFrom(s, base) : i));
      ui.sheet = null;
      return change(saveRecipe({ ...r, needs_review: L.yn(L.yes(r.needs_review) && (ings.some((i) => L.yes(i.uncertain)) || !(Number(r.servings) > 0))) }, ings), moved);
    }
    const d = ui.drafts.edit; d.dirty = true;
    if (s.isNew) d.ings.push(ingFrom(s, { ingredient_id: L.newId('I'), recipe_id: d.recipe.recipe_id, uncertain: 'No', original_text: '' }));
    else d.ings[s.k] = ingFrom(s, d.ings[s.k]);
    ui.sheet = null; if (moved) change(moved); else render();
  },
  removeIng() {
    const s = ui.sheet; ui.sheet = null;
    if (s.direct) { const base = data().Ingredients.find((i) => i.ingredient_id === s.direct), r = byId(base.recipe_id), ings = L.ingredientsOf(data(), r.recipe_id).filter((i) => i !== base); return change(saveRecipe({ ...r, needs_review: L.yn(L.yes(r.needs_review) && ings.some((i) => L.yes(i.uncertain))) }, ings)); }
    ui.drafts.edit.ings.splice(s.k, 1); ui.drafts.edit.dirty = true; render();
  },
  cancelEdit() { if (ui.drafts.edit?.dirty) sheet('discard', { focus: false }); else act.reallyCancel(); },
  reallyCancel() { const d = ui.drafts.edit; delete ui.drafts.edit; ui.sheet = null; go(d?.mode === 'edit' ? 'recipe/' + d.recipe.recipe_id : d?.link ? 'link/' + d.link : '', true); },
  saveEdit() {
    const d = ui.drafts.edit, r = d.recipe; d.err = {};
    const n = r.servings.trim() ? L.parseAmount(r.servings) : { min: 0 };
    if (!r.name.trim()) d.err.name = 'Give the recipe a name.';
    if (!n || (r.servings.trim() && !(n.min > 0))) d.err.servings = 'Use a number.';
    if (r.total_minutes.trim() && !/^\d+$/.test(r.total_minutes.trim())) d.err.total_minutes = 'Use whole minutes.';
    for (const k of ['source_url', 'photo_url']) if (r[k].trim() && !L.safeUrl(r[k].trim())) { d.err[k] = 'Start with https://'; if (k === 'photo_url') d.photo = true; }
    if (Object.keys(d.err).length) { render(); $('.err input')?.focus(); return; }
    const servings = r.servings.trim() ? String(+n.min.toFixed(2)) : '', was = d.mode === 'edit' ? byId(r.recipe_id) : null;
    const ings = d.ings.map((i, k) => ({ ...i, position: String(k + 1) }));
    const recipe = { ...r, name: r.name.trim(), servings, servings_text: servings === was?.servings ? r.servings_text : servings && `Serves ${servings}`, total_minutes: r.total_minutes.trim(), source_url: r.source_url.trim(), photo_url: r.photo_url.trim(), notes: r.notes.trim(),
      steps: d.steps.map((s) => s.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean).join('\n'), tags: L.tagsOf(r).join(', '), needs_review: L.yn(L.yes(r.needs_review) && (ings.some((i) => L.yes(i.uncertain)) || !servings)) };
    change(saveRecipe(recipe, ings), d.link && { op: 'setLink', link_id: d.link, fields: { status: 'ready', reason: '', recipe_id: r.recipe_id } });
    delete ui.drafts.edit; go('recipe/' + r.recipe_id, true);
  },
  // shopping
  check(id) { const r = data()['Shopping list'].find((x) => x.item_id === id); change(patchItem(id, { checked: L.yn(!L.yes(r.checked)) })); },
  needBuy: (id) => change(patchItem(id, { buy_anyway: 'Yes', checked: 'No' })),
  item(id) { const r = data()['Shopping list'].find((x) => x.item_id === id), v = L.shoppingView(data()), e = v.aisles.flatMap(([, x]) => x).concat(v.have).find((x) => x.row === r); sheet('item', { id, name: r.name, amount: e.shown, wasAmount: e.shown, aisle: r.aisle, wasAisle: r.aisle, focus: false }); },
  saveItem() {
    const s = ui.sheet, hand = L.yes(data()['Shopping list'].find((x) => x.item_id === s.id).added_by_hand), a = s.amount.trim(); ui.sheet = null;
    change(s.aisle !== s.wasAisle && aisleOp(s.name, s.aisle), patchItem(s.id, { aisle: s.aisle, ...(a === s.wasAmount ? {} : hand ? { amount: a } : { my_amount: a }) }));
  },
  haveItem() {
    const s = ui.sheet, key = L.nameLookup(data()).key(s.name), old = L.pantryItems(data()).find((p) => p.key === key); ui.sheet = null;
    change({ op: 'putPantry', row: { pantry_id: old?.pantry_id ?? L.newId('P'), name: old ? pantryRow(old.pantry_id).name : s.name, status: 'have', updated_at: now() } }, patchItem(s.id, { buy_anyway: 'No', checked: 'No' }));
    toast(`${s.name} is in your pantry`);
  },
  removeItem() { const { id, name } = ui.sheet, rows = data()['Shopping list']; ui.sheet = null; change(shoppingOp((x) => x.filter((r) => r.item_id !== id))); toast(`${name} removed`, () => change({ op: 'putShopping', rows })); },
  addItem: () => sheet('addItem', { name: '', amount: '', aisle: 'Other' }),
  saveNewItem() {
    const s = ui.sheet, name = s.name.trim();
    if (!name) { s.err = 'Type what you need.'; return drawSheet(); }
    const aisle = !s.picked ? L.aisleFor(data(), name) : s.aisle; ui.sheet = null;
    change(s.picked && aisleOp(name, aisle), shoppingOp((rows) => [...rows, { item_id: L.newId('S'), name: Cap(name), amount: s.amount.trim(), my_amount: '', aisle, recipes: '', added_by_hand: 'Yes', checked: 'No', buy_anyway: 'No', updated_at: now() }]));
  },
  finish: () => sheet('finish', { focus: false }),
  saveFinish() { ui.sheet = null; change({ op: 'finishShopping' }); toast('Shopping finished'); },
  portion(id, by) { const dish = data().Dishes.find((x) => x.dish_id === id), n = (Number(dish.portions) || 1) + by; if (n < 1) dropDish(dish); else change(setPortions(dish, Math.min(99, n))); },
  pick(id) { const m = ui.dishDraft; if (m.has(id)) m.delete(id); else m.set(id, Math.round(Number(byId(id).servings)) || 1); render(); },
  pickBy(id, by) { const m = ui.dishDraft, n = m.get(id) + by; if (n < 1) m.delete(id); else m.set(id, Math.min(99, n)); render(); },
  cancelDishes() { ui.dishDraft = null; ui.dishQ = ''; go('shopping', true); },
  saveDishes() {
    const m = ui.dishDraft, ops = data().Dishes.filter((x) => !m.has(x.recipe_id)).map((x) => ({ op: 'deleteDish', dish_id: x.dish_id }));
    for (const [id, n] of m) { const old = dishFor(id); if (!old) ops.push(newDish(id, n)); else if (Number(old.portions) !== n) ops.push(setPortions(old, n)); }
    if (ops.length) change(ops); act.cancelDishes();
  },
  // aisles
  pickAisle() { ui.sheet = { type: 'aisle', back: ui.sheet, focus: false }; drawSheet(); },
  setAisle(a) { ui.sheet = { ...ui.sheet.back, aisle: a, picked: true, focus: false }; drawSheet(); },
  // pantry
  addPantry: () => sheet('addPantry', { name: '' }),
  pantryItem(id) { const { name } = pantryItem(id); sheet('pantryItem', { id, name, was: name, focus: false }); },
  savePantry() {
    const s = ui.sheet, name = s.name.trim(), look = L.nameLookup(data()), item = s.id && pantryItem(s.id);
    const same = L.pantryItems(data(), look).find((p) => p.key === look.key(name) && p.key !== item?.key);
    s.err = !name ? 'Type a name.' : !same ? '' : L.normName(same.name) === L.normName(name) ? `${same.name} is already in your pantry.` : `${Cap(name)} counts as ${same.name}, which is already in your pantry.`;
    if (s.err) return drawSheet();
    ui.sheet = null;
    if (item && name === s.was) return render();
    change({ op: 'putPantry', row: { pantry_id: item?.pantry_id ?? L.newId('P'), name: Cap(name), status: item?.status ?? 'have', updated_at: now() } },
      item?.rows.filter((p) => p.pantry_id !== item.pantry_id).map((p) => ({ op: 'deletePantry', pantry_id: p.pantry_id })));
  },
  removePantry() {
    const { name, rows } = pantryItem(ui.sheet.id); ui.sheet = null;
    change(rows.map((p) => ({ op: 'deletePantry', pantry_id: p.pantry_id })));
    toast(`${name} removed`, () => change(rows.map((row) => ({ op: 'putPantry', row }))));
  },
  flip(id) { const p = pantryItem(id), status = p.status === 'have' ? 'out' : 'have', updated_at = now(); change(p.rows.map((row) => ({ op: 'putPantry', row: { ...row, status, updated_at } }))); },
  // ingredient names and Weee searches
  names(name) {
    const g = name ? L.nameLookup(data()).group(name) : undefined;
    sheet('names', { isNew: !name, name: g?.name ?? name ?? '', others: g?.others.join('\n') ?? '', search: g?.search ?? '', saved: !!g, ...(name ? { focus: false } : {}) });
  },
  saveNames() {
    const s = ui.sheet, name = s.name.trim(), seen = new Set([L.normName(name)]);
    const others = L.splitNames(s.others).filter((o) => { const k = L.normName(o); return k && !seen.has(k) && seen.add(k); });
    s.err = !L.normName(name) ? 'Type the ingredient first.' : s.isNew && L.nameGroups(data()).some((g) => g.key === L.normName(name)) ? `${Cap(name)} is already in the list.`
      : !others.length && !s.search.trim() && !s.saved ? 'Add another name or a Weee search.' : L.namesProblem(data(), name, others);
    if (s.err) return drawSheet();
    ui.sheet = null; change(namesOp(name, others, s.search.trim()));
  },
  removeNames() {
    const { name } = ui.sheet, g = L.nameLookup(data()).group(name); ui.sheet = null;
    change(namesOp(name, [], '')); toast(`${g.name} entry removed`, () => change(namesOp(name, g.others, g.search)));
  },
  // connection
  async connect() {
    const d = ui.drafts.connect; d.errA = d.errK = '';
    const address = d.address.trim(), key = d.key.trim(), local = location.hostname === 'localhost' && address.startsWith(location.origin);
    if (!local && !/^https:\/\/script\.google\.com\/.+\/exec$/.test(address)) d.errA = 'Use the web app address from setup. It starts with https://script.google.com and ends with /exec.';
    if (!key) d.errK = 'Paste your key.';
    if (d.errA || d.errK) return render();
    d.busy = true; render();
    const reply = await connect(address, key);
    d.busy = false;
    if (reply.ok) { delete ui.drafts.connect; ui.rekey = false; go('', true); }
    else if (reply.error === 'bad_key') d.errK = 'That key doesn’t match this sheet. Copy it again from setup.';
    else d.errA = reply.error === 'offline' ? 'Couldn’t reach that address. Check your connection, and that the script is shared with “Anyone”.' : reply.detail || 'That address didn’t answer as expected. Copy it again from setup.';
    render();
  },
  rekey() { ui.rekey = true; ui.drafts.connect = { address: store.address, key: '' }; render(); },
  cancelRekey() { ui.rekey = false; render(); },
  saveNow: () => sync(),
  askDisconnect: () => sheet('disconnect', { focus: false }),
  async saveDisconnect() { ui.sheet = null; ui.drafts = {}; await disconnect(); go('', true); render(); },
};

// ---- events --------------------------------------------------------------------------------
let pressed = null; // a tap that starts on a button and ends beside the sheet mustn't close it
document.addEventListener('pointerdown', (e) => { pressed = e.target; }, true);
document.addEventListener('click', (e) => {
  if (e.target.id === 'layer') return pressed === e.target ? close() : undefined;
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  if (!el.closest('#layer')) returnTo = `#app [data-act="${el.dataset.act}"][data-id="${CSS.escape(el.dataset.id ?? '')}"]`;
  acting = true;
  try { act[el.dataset.act](el.dataset.id, Number(el.dataset.by)); } finally { acting = false; }
});
const inputs = {
  q(v) { ui.q = v; $('#results').innerHTML = results(); },
  dq(v) { ui.dishQ = v; $('#picks').innerHTML = picks(); },
  sheet(v, k) { ui.sheet[k] = v; if (ui.sheet.dup) { ui.sheet.dup = null; drawSheet(); } },
  paste(v) { ui.drafts.paste.text = v; },
  connect(v, k) { ui.drafts.connect[k] = v; },
  recipe(v, k) { ui.drafts.edit.recipe[k] = v; ui.drafts.edit.dirty = true; },
  step(v, k) { ui.drafts.edit.steps[k] = v; ui.drafts.edit.dirty = true; },
};
document.addEventListener('input', (e) => { const { in: kind, key } = e.target.dataset; if (kind) inputs[kind]?.(e.target.value, key); if (e.target.matches('textarea')) fitText(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && ui.sheet) return close();
  if (e.key === 'Enter' && e.target.matches('.sheet input, .first input')) { e.preventDefault(); e.target.closest('.sheet, .first').querySelector('button.btn')?.click(); }
  const grip = e.target.closest?.('.grip');
  if (grip && /^Arrow(Up|Down)$/.test(e.key)) {
    e.preventDefault();
    const k = Number(grip.parentElement.dataset.k), to = k + (e.key === 'ArrowUp' ? -1 : 1);
    if (moveIng(k, to)) { render(); document.querySelectorAll('.grip')[to].focus(); }
  }
});
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG' && e.target.closest('.pic')) { broken.add(e.target.getAttribute('src')); e.target.remove(); }; }, true);

function moveIng(from, to) {
  const d = ui.drafts.edit;
  if (to < 0 || to >= d.ings.length || from === to) return false;
  d.ings.splice(to, 0, ...d.ings.splice(from, 1)); d.dirty = true;
  return true;
}
document.addEventListener('pointerdown', (e) => {
  const grip = e.target.closest('.grip');
  if (!grip) return;
  const row = grip.parentElement, from = Number(row.dataset.k);
  e.preventDefault(); grip.focus({ preventScroll: true }); row.classList.add('drag');
  const move = (ev) => {
    const before = [...row.parentElement.children].find((r) => r !== row && ev.clientY < r.getBoundingClientRect().top + r.offsetHeight / 2);
    if (row.nextElementSibling !== (before ?? null)) row.parentElement.insertBefore(row, before ?? null);
  };
  const end = () => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
    moveIng(from, [...row.parentElement.children].indexOf(row)); render();
  };
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
});

function arrive() {
  const { name, id } = route();
  ui.sheet = null; ui.rekey = false;
  // Lists keep their place. A recipe opens at the top, unless you're coming back from editing it.
  if (/^(edit|new|paste|link|dishes|settings|names)$/.test(name) || (name === 'recipe' && !shownRoute.startsWith('#/edit/'))) delete ui.scroll[location.hash];
  if (name !== 'links') ui.added = false;
  if (name !== 'edit' && name !== 'new') delete ui.drafts.edit;
  if (name !== 'paste' || ui.drafts.paste?.id !== id) delete ui.drafts.paste;
  if (name !== 'dishes') { ui.dishDraft = null; ui.dishQ = ''; }
  if (!['search', 'recipe', 'edit'].includes(name)) { ui.q = ''; ui.tag = ''; delete ui.scroll['#/search']; }
  if (name === 'recipe' && byId(id)?.opened === 'No') change({ op: 'openRecipe', recipe_id: id });
  render();
  if (name === 'search') $('#q')?.focus();
}
addEventListener('hashchange', arrive);

// Don't redraw under someone who is typing or dragging: wait until they're done.
// Tapping a button is different: Safari leaves the cursor in the field, but the result has to show.
let waiting = false, acting = false;
const typing = () => document.activeElement?.matches('input,textarea') || $('.drag');
onChange(() => { if (typing() && !acting) waiting = true; else render(); });
document.addEventListener('focusout', () => setTimeout(() => { if (waiting && !typing()) { waiting = false; render(); } }, 150));

open();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
