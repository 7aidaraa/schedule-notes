// اختبار متصفح لأرشيف الجداول (web/timetable/tt-archive.js): آخر 3 لكل مدرسة، باسم المدرسة،
// الاستعادة، الحذف، الحفظ اليدوي، وفشل المساحة دون أن يتأثر الأرشيف. بلا توليد (التوليد يُختبر في tt_ui_test).
// الاستعمال: node tools/tt_archive_test.js
const http = require('http'), fs = require('fs'), path = require('path');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('tt_archive_test: skipped (no playwright)'); process.exit(2); }
const WEB = path.join(__dirname, '..', 'web');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(WEB, p); if (!f.startsWith(WEB) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
});
let fails = 0;
const ok = (name, cond, more) => { if (cond) console.log('ok', name); else { fails++; console.log('FAIL', name, more == null ? '' : JSON.stringify(more).slice(0, 300)); } };
srv.listen(0, async () => {
  const URL0 = 'http://127.0.0.1:' + srv.address().port + '/timetable/';
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  try {
    await p.goto(URL0); await p.waitForSelector('#tabs button');
    await p.click('#fileBtn'); await p.click('[data-file=demo]');
    // جدول وهمي بالشكل الذي يكتبه التوليد (الأرشيف يقرأ cells وtotal وplaced وat وlabel فقط)
    const fake = (name, total) => p.evaluate(([name, total]) => {
      TU.S.m.school.name = name;
      TU.S.m.result = { cells: [], total, placed: total * 2, at: new Date().toISOString(), label: 'سريع', breaks: 0, soft: 0, summary: [], records: [], fairness: null, load: {} };
      TU.S.m.log = [];
      return TU.arch.add(TU.S.m, 'سريع');
    }, [name, total]);
    await p.evaluate(() => localStorage.removeItem('tt.archive.v1'));

    ok('إضافة جدول', await fake('مدرسة أ', 1) === true);
    for (const t of [2, 3, 4]) await fake('مدرسة أ', t);
    const a = await p.evaluate(() => TU.arch.list('مدرسة أ').map((s) => s.total));
    ok('آخر 3 فقط، الأحدث أولاً', JSON.stringify(a) === '[4,3,2]', a);

    await fake('مدرسة ب', 9);
    const names = await p.evaluate(() => TU.arch.names());
    ok('كل مدرسة لها أرشيفها', names.length === 2 && names.includes('مدرسة أ') && names.includes('مدرسة ب'), names);
    const a2 = await p.evaluate(() => TU.arch.list('مدرسة أ').map((s) => s.total));
    ok('أرشيف مدرسة لا يمس الأخرى', JSON.stringify(a2) === '[4,3,2]', a2);

    // الاستعادة: تعيد المشروع كما كان عند التوليد
    await p.evaluate(() => { TU.S.m.school.name = 'مدرسة أ'; TU.S.m.result.total = 77; });
    await p.evaluate(() => TU.arch.restore('مدرسة أ', 1));
    const r = await p.evaluate(() => ({ name: TU.S.m.school.name, total: TU.S.m.result.total, dirty: TU.S.dirty, tab: TU.S.tab }));
    ok('الاستعادة تعيد الجدول (ثمن 3)', r.name === 'مدرسة أ' && r.total === 3 && r.dirty === true && r.tab === 'tables', r);

    // الحفظ اليدوي والحذف من تبويب الأرشيف
    await p.evaluate(() => { TU.S.sv = 'arch'; TU.S.tab = 'tables'; TU.render(); });
    const card = await p.$$eval('section.card h2', (xs) => xs.map((x) => x.textContent));
    ok('تبويب الأرشيف يعرض المدرستين', card.some((t) => t.includes('مدرسة أ')) && card.some((t) => t.includes('مدرسة ب')), card);
    await p.click('button:has-text("احفظ نسخة في الأرشيف")');
    const afterManual = await p.evaluate(() => TU.arch.list('مدرسة أ').map((s) => s.label));
    ok('الحفظ اليدوي يضيف ويُسقط الأقدم', afterManual.length === 3 && afterManual[0] === 'نسخة يدوية', afterManual);
    await p.evaluate(() => TU.arch.remove('مدرسة ب', 0));
    const left = await p.evaluate(() => TU.arch.names());
    ok('الحذف يزيل المدرسة حين تفرغ', left.length === 1 && left[0] === 'مدرسة أ', left);

    // فشل المساحة: الأرشيف لا يتغير ولا يُرمى خطأ
    const before = await p.evaluate(() => localStorage.getItem('tt.archive.v1'));
    const res = await p.evaluate(() => {
      const orig = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) { if (k === 'tt.archive.v1') throw new Error('QuotaExceededError'); return orig.call(this, k, v); };
      try { return TU.arch.add(TU.S.m, 'سريع'); } finally { Storage.prototype.setItem = orig; }
    });
    const after = await p.evaluate(() => localStorage.getItem('tt.archive.v1'));
    ok('فشل المساحة: يعيد false والأرشيف كما هو', res === false && before === after);

    ok('لا أخطاء في الصفحة', errs.length === 0, errs);
  } catch (e) {
    fails++; console.log('FAIL exception', e.message);
  } finally {
    await b.close(); srv.close();
  }
  console.log(fails ? 'tt_archive_test: ' + fails + ' failed' : 'tt_archive_test: all passed');
  process.exit(fails ? 1 : 0);
});
