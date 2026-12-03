#!/usr/bin/env node
// يولّد web/timetable/tt-vocab.js من المحرك المنسوخ (web/engine/vendor) ومن صفوف القالب (tools/tt_template_rows.json).
// المفردات (أنواع القيود ومواصفاتها، الأدوار، الفئات، المعجم) تؤخذ من المحرك نفسه فلا تُكتب باليد.
// التشغيل: node tools/tt_vocab.js   (ثم يُدفع الملف الناتج مع أي تحديث للمحرك)
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const V = path.join(ROOT, 'web', 'engine', 'vendor');
const core = require(path.join(V, 'core.js'));
const fake = require(path.join(V, 'fakesheet.js'));
const gas = core.GAS_FILES.map((f) => fs.readFileSync(path.join(V, 'gas', f), 'utf8'));
const E = core.engineWith(core.loaderFromSource(core.joinGas(gas)), fake.makeSpreadsheetAppFrom({ sheets: {} }));
const C = E.R('CONSTANTS'); const CS = C.CONSTRAINTS_SHEET;
const items = []; (function walk(x) { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { if (x.t && x.d) items.push(Object.assign({ t: x.t, d: x.d, n: x.n || '' }, Array.isArray(x.brk) ? { brk: x.brk } : {})); Object.values(x).forEach(walk); } })(E.R('GLOSSARY'));
const descOf = (name) => { const it = items.find((i) => i.t === name) || items.find((i) => i.t.includes(name)); return it ? it.d : ''; };
const tpl = JSON.parse(fs.readFileSync(path.join(__dirname, 'tt_template_rows.json'), 'utf8'));
const out = {
  ruleTypes: Object.entries(CS.RULE_TYPE_SPECS).map(([name, spec]) => ({ name, spec, desc: descOf(name) })),
  targetKeys: CS.TARGET_KEYS, roles: CS.ROLE_VOCAB, patterns: CS.PATTERN_VOCAB, levels: CS.ENFORCEMENT_LEVELS,
  consecLengths: CS.CONSEC_LENGTHS, rounding: CS.ROUNDING_VOCAB, freeAbsolute: CS.FREE_DAYS_ABSOLUTE,
  categories: Object.values(C.TEACHER_CATEGORIES).sort((a, b) => a.order - b.order).map((c) => c.name),
  weekDays: C.WEEK_DAYS, ordinals: [...C.PERIOD_ORDINALS, 'التاسعة', 'العاشرة'], yes: C.YES, no: C.NO,
  paramDesc: Object.fromEntries(tpl.params.filter((r) => r.length > 1).map((r) => [r[0], descOf(r[0])]).filter(([, d]) => d)),
  glossary: items, template: tpl,
};
const js = '// مولَّد بـ tools/tt_vocab.js من المحرك؛ لا يُعدَّل باليد.\n(function (root) { const V = ' + JSON.stringify(out) +
  ';\n if (typeof module === "object" && module.exports) module.exports = V; else root.TTV = V; })(typeof self !== "undefined" ? self : globalThis);\n';
const OUT = path.join(ROOT, 'web', 'timetable', 'tt-vocab.js');
if (process.argv.includes('--check')) { if (fs.readFileSync(OUT, 'utf8') !== js) { console.log('differs'); process.exit(1); } process.exit(0); }
fs.writeFileSync(OUT, js);
console.log('tt-vocab.js:', out.ruleTypes.length, 'rule types,', out.glossary.length, 'glossary items,', Object.keys(out.paramDesc).length, 'param descriptions,', js.length, 'bytes');
