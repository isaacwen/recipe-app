// Keeps a full copy of the sheet on the phone, and a queue of changes that haven't been sent yet.
// What you see is always: the last copy from the sheet + the queued changes.
import { rebuildShopping, normName, NAMES_TAB } from './logic.js';

const TABS = ['Links', 'Recipes', 'Ingredients', 'Dishes', 'Shopping list', 'Pantry', 'Aisles'];
const emptyData = () => Object.fromEntries([...TABS, NAMES_TAB].map((t) => [t, []]));
const blank = () => ({ address: '', key: '', sheetUrl: '', lastSaved: '', loaded: false, oldScript: false, data: emptyData(), queue: [] });

export const store = { ...blank(), ready: false, syncing: false, problem: '', detail: '' };
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((fn) => fn());

// ---- on this phone -------------------------------------------------------------------------
let dbPromise;
const db = () => (dbPromise ??= new Promise((ok, no) => {
  const r = indexedDB.open('recipe-app', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
}));
async function kv(mode, run) {
  const d = await db();
  return new Promise((ok, no) => {
    const t = d.transaction('kv', mode), r = run(t.objectStore('kv'));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => no(t.error);
  });
}
const keep = () => {
  const { address, key, sheetUrl, lastSaved, loaded, oldScript, data, queue } = store;
  return kv('readwrite', (s) => s.put({ address, key, sheetUrl, lastSaved, loaded, oldScript, data, queue }, 'state')).catch((e) => {
    store.problem = 'phone_storage'; store.detail = String(e?.message ?? e); emit();
  });
};

export async function open() {
  try { Object.assign(store, await kv('readonly', (s) => s.get('state')) ?? {}); } catch { /* first run, or storage is blocked */ }
  store.data[NAMES_TAB] ??= []; // a copy saved before this tab existed
  if (store.loaded) refreshList();
  store.ready = true;
  emit();
  navigator.storage?.persist?.().catch(() => {});
  addEventListener('online', () => sync());
  addEventListener('offline', () => { store.problem = 'offline'; emit(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  setInterval(() => { if (store.queue.length && !document.hidden) sync(); }, 30000);
  sync();
}

// ---- changes -------------------------------------------------------------------------------
const put = (list, id, row) => { const i = list.findIndex((r) => r[id] === row[id]); if (i < 0) list.push(row); else list[i] = row; };

// The same steps the sheet's script takes, applied to the copy on the phone.
export function applyOp(d, op) {
  switch (op.op) {
    case 'addLink': if (!d.Links.some((l) => l.link_id === op.row.link_id)) d.Links.push(op.row); break;
    case 'setLink': d.Links = d.Links.map((l) => (l.link_id === op.link_id && !l.recipe_id ? { ...l, ...op.fields } : l)); break;
    case 'deleteLink': d.Links = d.Links.filter((l) => l.link_id !== op.link_id); break;
    case 'putRecipe': {
      const old = d.Recipes.find((r) => r.recipe_id === op.recipe.recipe_id);
      if (old && old.updated_at > op.recipe.updated_at) break;
      put(d.Recipes, 'recipe_id', op.recipe);
      if (op.ingredients) d.Ingredients = d.Ingredients.filter((i) => i.recipe_id !== op.recipe.recipe_id).concat(op.ingredients);
      break;
    }
    case 'openRecipe': d.Recipes = d.Recipes.map((r) => (r.recipe_id === op.recipe_id ? { ...r, opened: 'Yes' } : r)); break;
    case 'putDish': put(d.Dishes, 'dish_id', op.row); break;
    case 'deleteDish': d.Dishes = d.Dishes.filter((x) => x.dish_id !== op.dish_id); break;
    case 'putShopping': d['Shopping list'] = op.rows; break;
    case 'finishShopping': d.Dishes = []; d['Shopping list'] = []; break;
    case 'putPantry': put(d.Pantry, 'pantry_id', op.row); break;
    case 'deletePantry': d.Pantry = d.Pantry.filter((p) => p.pantry_id !== op.pantry_id); break;
    case 'putAisle': put(d.Aisles, 'name', op.row); break;
    case 'putNames': put(d[NAMES_TAB], 'name', op.row); break;
  }
}

let counter = 0;
function enqueue(op) {
  applyOp(store.data, op);
  // The whole list is sent each time, so only the newest copy needs to wait.
  if (op.op === 'putShopping') store.queue = store.queue.filter((q) => q.op !== 'putShopping');
  store.queue.push({ ...op, qid: `${Date.now()}-${++counter}` });
}

function refreshList() {
  const before = store.data['Shopping list'];
  const rows = rebuildShopping(store.data, new Date().toISOString());
  if (rows.length !== before.length || rows.some((r, i) => r !== before[i])) enqueue({ op: 'putShopping', rows });
}

let timer;
export function change(...ops) {
  ops.flat().filter(Boolean).forEach(enqueue);
  refreshList();
  keep();
  emit();
  clearTimeout(timer);
  timer = setTimeout(sync, 600);
}

// ---- the sheet -----------------------------------------------------------------------------
async function call(address, key, ops) {
  let res, body;
  try {
    // Plain text avoids a preflight request, which Google's script service doesn't answer.
    res = await fetch(address, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key, ops }), signal: AbortSignal.timeout(45000), credentials: 'omit', referrerPolicy: 'no-referrer' });
  } catch { return { ok: false, error: 'offline' }; }
  try { body = await res.json(); } catch { return { ok: false, error: 'sheet_problem', detail: 'The sheet address didn’t answer as expected.' }; }
  if (body.ok && !TABS.every((t) => Array.isArray(body.data?.[t]))) return { ok: false, error: 'sheet_problem', detail: 'That address isn’t a recipe sheet.' };
  return body;
}

function take(reply) {
  // A sheet whose script is from before ingredient names existed ignores them, so they stay on this phone until it's updated.
  const mine = store.data[NAMES_TAB] ?? [], theirs = reply.data[NAMES_TAB], wasOld = store.oldScript;
  store.oldScript = !theirs;
  store.data = { ...reply.data, [NAMES_TAB]: theirs ?? mine };
  store.queue.forEach((op) => applyOp(store.data, op));
  if (theirs && wasOld) for (const row of mine) {
    const old = store.data[NAMES_TAB].find((r) => normName(r.name) === normName(row.name));
    if (!old || old.updated_at < row.updated_at) enqueue({ op: 'putNames', row: { ...row, name: old?.name ?? row.name } });
  }
  Object.assign(store, { sheetUrl: reply.sheet_url ?? '', lastSaved: new Date().toISOString(), loaded: true, problem: '', detail: '' });
  refreshList();
}

let again = false;
export async function sync() {
  if (!store.address) return;
  if (store.syncing) { again = true; return; }
  store.syncing = true;
  emit();
  const { address, key } = store;
  const sent = new Set(store.queue.map((q) => q.qid));
  const reply = await call(address, key, store.queue.map(({ qid, ...op }) => op));
  store.syncing = false;
  if (store.address !== address || store.key !== key) return; // disconnected while waiting
  if (reply.ok) {
    store.queue = store.queue.filter((q) => !sent.has(q.qid));
    take(reply);
  } else {
    store.problem = reply.error;
    store.detail = reply.detail ?? '';
  }
  await keep();
  emit();
  if (again || (reply.ok && store.queue.length)) { again = false; sync(); }
}

export async function connect(address, key) {
  const reply = await call(address, key, store.address ? store.queue.map(({ qid, ...op }) => op) : []);
  if (!reply.ok) return reply;
  Object.assign(store, { address, key, queue: [] });
  take(reply);
  await keep();
  emit();
  if (store.queue.length) sync();
  return reply;
}

export async function disconnect() {
  Object.assign(store, blank(), { problem: '', detail: '' });
  await kv('readwrite', (s) => s.clear()).catch(() => {});
  emit();
}
