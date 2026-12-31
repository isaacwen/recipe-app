// Runs sheet/Code.gs in Node against a small stand-in for Google Sheets.
import fs from 'node:fs';
import vm from 'node:vm';

class Range {
  constructor(s, r, c, h, w) {
    if (r < 1 || c < 1 || h < 1 || w < 1 || r + h - 1 > s.max || c + w - 1 > 26) throw new Error(`Range outside the sheet: ${r},${c},${h},${w}`);
    Object.assign(this, { s, r, c, h, w });
  }
  getDisplayValues() { return Array.from({ length: this.h }, (_, i) => Array.from({ length: this.w }, (_, j) => this.s.cells[this.r - 1 + i]?.[this.c - 1 + j] ?? '')); }
  setValues(v) {
    if (v.length !== this.h || v[0].length !== this.w) throw new Error('Wrong size');
    v.forEach((row, i) => row.forEach((x, j) => {
      const text = String(x);
      if (text.startsWith('=')) throw new Error('A formula was written: ' + text);
      (this.s.cells[this.r - 1 + i] ??= [])[this.c - 1 + j] = text.replace(/^'/, '');
    }));
    return this;
  }
  setNumberFormat() { return this; }
  setFontWeight() { return this; }
}
class Sheet {
  constructor() { this.cells = []; this.max = 1000; }
  getRange(r, c, h = 1, w = 1) { return new Range(this, r, c, h, w); }
  getLastRow() { return this.cells.findLastIndex((r) => r?.some((x) => x)) + 1; }
  getLastColumn() { return Math.max(0, ...this.cells.map((r) => (r ?? []).findLastIndex((x) => x) + 1)); }
  getMaxRows() { return this.max; }
  getMaxColumns() { return 26; }
  setFrozenRows() {}
  insertRowsAfter(_, n) { this.max += n; }
  deleteRow(n) { if (this.max <= 2) throw new Error('Cannot delete all non-frozen rows'); this.cells.splice(n - 1, 1); this.max--; }
}
export function fakeSheet() {
  const sheets = {}, props = {}, alerts = [];
  const book = { getSheetByName: (n) => sheets[n] ?? null, insertSheet: (n) => (sheets[n] = new Sheet()), getUrl: () => 'https://docs.google.com/spreadsheets/d/example' };
  const ctx = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => book, flush() {}, getUi: () => ({ alert: (...a) => alerts.push(a), ButtonSet: {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: { getUuid: () => crypto.randomUUID() },
    ContentService: { createTextOutput: (t) => ({ setMimeType: () => t }), MimeType: {} },
  });
  vm.runInContext(fs.readFileSync(new URL('../sheet/Code.gs', import.meta.url), 'utf8'), ctx);
  ctx.setUp();
  return { sheets, props, alerts, ctx, key: props.KEY, raw: (contents) => JSON.parse(ctx.doPost({ postData: { contents } })),
    post(ops = [], key = props.KEY) { return this.raw(JSON.stringify({ key, ops })); },
    fill(data) { for (const [tab, rows] of Object.entries(data)) { const s = sheets[tab]; rows.forEach((row) => { s.cells[s.getLastRow()] = s.cells[0].map((h) => String(row[h] ?? '')); }); } } };
}
