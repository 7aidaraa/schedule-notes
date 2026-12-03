#!/usr/bin/env node
// اختبار «منصة الجداول» بلا متصفح: المدرسة التجريبية تُولَّد كاملة بلا تعارض، والتقييم يطابق ناتج التوليد،
// والذهاب والعودة (النموذج ← أوراق المحرك ← النموذج) لا يغيّر شيئًا. وإن وُجدت لقطة منصة المدرسة
// (TT_FIXTURE، أوراق بلا أسماء) فاستيرادها يعطي المحرك البيانات نفسها.
const fs = require('fs'), path = require('path'), assert = require('assert');
const W = path.join(__dirname, '..', 'web');
const M = require(path.join(W, 'timetable', 'tt-model.js'));
const R = require(path.join(W, 'timetable', 'tt-run.js'));
R.init(R.GAS_FILES.map((f) => fs.readFileSync(path.join(W, 'engine', 'vendor', 'gas', f), 'utf8')));
let fails = 0;
const ok = (name, fn) => { const t = Date.now(); try { fn(); console.log('ok', name, ((Date.now() - t) / 1000).toFixed(1) + 's'); } catch (e) { fails++; console.log('FAIL', name, '—', e.message); } };
const strip = (m) => { const x = JSON.parse(JSON.stringify(m)); delete x.result; delete x.log; return x; };

function noClash(cells) {
  const t = new Set(), c = new Set();
  for (const x of cells) { const kt = x.t + '|' + x.d + '|' + x.p; assert(!t.has(kt), 'معلم في حصتين: ' + kt); t.add(kt);
    if (x.k === 'L') { const kc = x.c + '|' + x.d + '|' + x.p; assert(!c.has(kc), 'فصل في حصتين: ' + kc); c.add(kc); } }
}

const demo = M.demoSchool();
ok('المدرسة التجريبية سليمة', () => { const v = M.validate(demo); assert(v.ok, v.err.join('؛ ')); });
let gen;
ok('التوليد: كل الحصص بلا تعارض، وفي حدود الأيام والحصص', () => {
  gen = R.generate(demo, { seed: 1 });
  assert(gen.ok, 'الجدوى أوقفت التوليد');
  const need = demo.classes.reduce((a, c) => a + Object.values(c.periods).reduce((x, y) => x + y, 0), 0);
  const L = gen.cells.filter((x) => x.k === 'L');
  assert.strictEqual(L.length, need);
  noClash(gen.cells);
  assert(L.every((x) => x.d < demo.school.days.length && x.p < demo.school.periods));
  for (const x of L) assert.strictEqual(demo.assign[x.c + '|' + x.s], x.t, 'خانة بغير معلمها: ' + JSON.stringify(x));
});
ok('التوليد حتمي بالبذرة', () => { const g2 = R.generate(demo, { seed: 1 }); assert.strictEqual(JSON.stringify(g2.cells), JSON.stringify(gen.cells)); });
ok('التقييم يطابق ثمن التوليد', () => { const e = R.evaluate(demo, gen.cells); assert.strictEqual(e.total, gen.total); });
ok('التبديل اليدوي: يرفض التعارض، ويُقاس الصحيح بالمحرك', () => {
  const L = gen.cells.filter((x) => x.k === 'L' && x.c === '6/1');
  let good = null, bad = null;
  for (const a of L) for (const b of L) { if (a === b) continue; const r = M.swapCheck(gen.cells, a, b, demo); if (r.ok && !good) good = [a, b]; if (!r.ok && !bad) bad = [a, b]; }
  assert(good, 'لا تبديل صالح'); 
  const cells = M.swapApply(gen.cells, good[0], good[1]); noClash(cells);
  const e = R.evaluate(demo, cells); assert(Number.isFinite(e.total));
  if (bad) assert.throws(() => R.evaluate(demo, M.swapApply(gen.cells, bad[0], bad[1])));
});
ok('الذهاب والعودة: النموذج ← الأوراق ← النموذج', () => {
  const sh = M.toSheets(demo).sheets; const arr = {};
  for (const [k, v] of Object.entries(sh)) arr[k] = v.rows.map((r) => r.values);
  arr['المواد والأقسام'] = [['المادة', 'القسم', 'سعة المختبر', 'نشاط'], ...demo.subjects.map((s) => [s.name, s.dept, String(s.lab || ''), s.tail ? 'نعم' : 'لا'])];
  const back = M.fromSheets(arr).model;
  const a = strip(demo), b = strip(back);
  for (const k of ['subjects', 'depts', 'classes', 'assign', 'rules', 'params']) assert.deepStrictEqual(b[k], a[k], k);
  assert.deepStrictEqual(b.teachers.map((t) => [t.short, t.subject, t.dept, t.category]), a.teachers.map((t) => [t.short, t.subject, t.dept, t.category]));
  assert.strictEqual(b.school.periods, a.school.periods);
});
ok('مدرسة بستة أيام وثماني حصص', () => {
  const m = M.demoSchool(); m.school.days = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس']; m.school.periods = 8; m.school.break2 = 6;
  for (const c of m.classes) c.periods['اللغة العربية'] = 8;
  const g = R.generate(m, { seed: 2 }); assert(g.ok);
  noClash(g.cells); assert(g.cells.some((x) => x.d === 5)); assert(g.cells.every((x) => x.p < 8));
});
const FX = process.env.TT_FIXTURE;
if (FX && fs.existsSync(FX)) ok('استيراد أوراق منصة المدرسة: المحرك يقرأ البيانات نفسها', () => {
  const fx = JSON.parse(fs.readFileSync(FX, 'utf8')); const arr = {};
  for (const [k, v] of Object.entries(fx.sheets)) { const rows = []; for (const r of v.rows) rows[r.row - 1] = r.values; arr[k] = Array.from(rows, (x) => x || []); }
  const { model, notes } = M.fromSheets(arr);
  assert(M.validate(model).ok, M.validate(model).err.slice(0, 5).join('؛ '));
  const c = R.check(model);
  assert(c.feas.summary.canProceed, JSON.stringify(c.feas.summary));
  console.log('   ', model.teachers.length, 'معلما،', model.classes.length, 'فصلا،', model.rules.length, 'قيدا،', notes.length, 'ملاحظة');
});
if (fails) { console.log(fails + ' failed'); process.exit(1); }
console.log('tt_test: all pass');
