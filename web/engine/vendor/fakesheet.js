

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TT = Object.assign(root.TT || {}, factory());
})(typeof self !== 'undefined' ? self : globalThis, function () {
  function coerce(v) {
    if (v === undefined || v === null) return '';
    if (typeof v !== 'string') return v;

    const t = v.trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace('٫', '.').replace(/٬/g, '');
    if (/^0\d{11}$/.test(t)) return t;
    if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
    if (/^-?\d+(\.\d+)?%$/.test(t)) return Number(t.slice(0, -1)) / 100;
    if (t === 'TRUE') return true; if (t === 'FALSE') return false;
    return v;
  }
  function makeSheet(title, data) {
    const grid = []; let maxCol = 0;
    for (const r of data.rows) { grid[r.row - 1] = r.values.map(coerce); maxCol = Math.max(maxCol, r.values.length); }
    const lastRow = grid.length;
    const cell = (r, c) => { const row = grid[r - 1]; return row && row[c - 1] !== undefined ? row[c - 1] : ''; };
    const range = (r, c, nr = 1, nc = 1) => ({
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => cell(r + i, c + j))),
      getDisplayValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => String(cell(r + i, c + j)))),
      getValue: () => cell(r, c), getDisplayValue: () => String(cell(r, c)),
      getNumRows: () => nr, getNumColumns: () => nc, getRow: () => r, getColumn: () => c,
      setValues() { throw new Error('READ-ONLY: setValues on ' + title); }, setValue() { throw new Error('READ-ONLY: setValue on ' + title); },
    });
    return { getName: () => title, getLastRow: () => lastRow, getLastColumn: () => maxCol, getMaxRows: () => Math.max(lastRow, 1000), getMaxColumns: () => Math.max(maxCol, 26),
      getRange: (a, b, c, d) => { if (typeof a === 'string') throw new Error('A1 not supported: ' + a); return range(a, b, c, d); },
      getDataRange: () => range(1, 1, lastRow, maxCol) };
  }

  function makeSpreadsheetAppFrom(fx) {
    const sheets = {}; for (const [t, d] of Object.entries(fx.sheets)) sheets[t] = makeSheet(t, d);
    const ss = { getSheetByName: (n) => sheets[n] || null, getSheets: () => Object.values(sheets), getId: () => fx.spreadsheetId, getName: () => 'fixture' };
    return { getActiveSpreadsheet: () => ss, getActive: () => ss, flush() {}, getUi() { return { alert() {}, ButtonSet: {}, Button: {} }; } };
  }
  return { makeSpreadsheetAppFrom };
});
