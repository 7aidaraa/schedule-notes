// اختبار متصفح لـ«المدارس» وسجلاتها والاستيراد الواحد (web/timetable/tt-schools.js، tt-archive.js، tt-io.js):
// آخر 3 جداول لكل مدرسة باسمها، الاستعادة والحذف، القائمة والفتح وتغيير الاسم، ملف «كل المدارس» ذهابًا وعودة،
// وتعرّف «استيراد ملف» على الصيغ. بلا توليد (التوليد يُختبر في tt_ui_test).
// الاستعمال: node tools/tt_schools_test.js
const http = require('http'), fs = require('fs'), path = require('path');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('tt_schools_test: skipped (no playwright)'); process.exit(2); }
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
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const toast = () => ev(() => document.getElementById('toast').textContent);
  try {
    await p.goto(URL0); await p.waitForSelector('#tabs button');
    await ev(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#tabs button');
    await p.click('#fileBtn'); await p.click('[data-file=demo]');
    // ملفات تُنزَّل: تُلتقط بدل التنزيل
    await ev(() => { window.__dl = []; TU.download = (name, data) => window.__dl.push({ name, data }); });

    // ---------- السجل: آخر 3 لكل مدرسة ----------
    const fake = (name, total) => ev(([name, total]) => {
      TU.S.m.school.name = name;
      TU.S.m.result = { cells: [], total, placed: total * 2, at: new Date(Date.now() + total).toISOString(), label: 'سريع', breaks: 0, soft: 0, summary: [], records: [], fairness: null, load: {} };
      TU.S.m.log = [];
      return TU.arch.add(TU.S.m, 'سريع');
    }, [name, total]);
    ok('إضافة جدول إلى السجل', await fake('مدرسة أ', 1) === true);
    for (const t of [2, 3, 4]) await fake('مدرسة أ', t);
    const a = await ev(() => TU.arch.list('مدرسة أ').map((s) => s.total));
    ok('آخر 3 فقط، الأحدث أولاً', JSON.stringify(a) === '[4,3,2]', a);
    await fake('مدرسة ب', 9);
    ok('لكل مدرسة سجلها', JSON.stringify(await ev(() => TU.arch.list('مدرسة أ').map((s) => s.total))) === '[4,3,2]' && (await ev(() => TU.arch.list('مدرسة ب').length)) === 1);

    // فشل المساحة: يعيد false والسجل كما هو
    const before = await ev(() => localStorage.getItem('tt.archive.v1'));
    const res = await ev(() => { const orig = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) { if (k === 'tt.archive.v1') throw new Error('QuotaExceededError'); return orig.call(this, k, v); };
      try { return TU.arch.add(TU.S.m, 'سريع'); } finally { Storage.prototype.setItem = orig; } });
    ok('فشل المساحة: يعيد false والسجل كما هو', res === false && before === await ev(() => localStorage.getItem('tt.archive.v1')));

    // ---------- القائمة: الحفظ يضيف المدرسة المفتوحة ----------
    await ev(() => { TU.S.m.school.name = 'مدرسة أ'; TU.save(); });
    ok('الحفظ يضيف المدرسة إلى «المدارس»', JSON.stringify(await ev(() => Object.keys(TU.schools.read()))) === '["مدرسة أ"]');
    await ev(() => TU.fileAction('new')); // لا تغييرات غير محفوظة: تُفتح مدرسة فارغة مباشرة
    ok('«مدرسة جديدة» لا تمس المحفوظة', await ev(() => TU.S.m.teachers.length === 0 && TU.S.tab === 'school' && !!TU.schools.read()['مدرسة أ']));
    await ev(() => { const d = TTM.demoSchool(); d.school.name = 'مدرسة ج'; TU.replaceModel(d); TU.S.openName = null; TU.save(); });
    ok('مدرستان في القائمة', (await ev(() => Object.keys(TU.schools.read()).sort().join('،'))) === 'مدرسة أ،مدرسة ج');

    // الصفحة: بطاقة لكل مدرسة ولما له سجل، والمفتوحة أولًا
    await p.click('#tabs button:has-text("المدارس")');
    const cards = await p.$$eval('#view section.card h2', (xs) => xs.map((x) => x.textContent));
    ok('صفحة «المدارس»: المفتوحة أولًا ثم البقية وما له سجل', cards[0] === 'مدرسة ج · المفتوحة الآن' && cards.includes('مدرسة أ') && cards.includes('مدرسة ب'), cards);

    // الفتح
    await p.click('section.card:has(h2:text-is("مدرسة أ")) button:has-text("فتح")');
    ok('«فتح» يفتح المدرسة المحفوظة', await ev(() => TU.S.m.school.name === 'مدرسة أ' && TU.S.openName === 'مدرسة أ' && !TU.S.dirty));

    // تغيير الاسم ينقل المدرسة وسجلها
    await ev(() => { TU.S.m.school.name = 'مدرسة أ الجديدة'; TU.save(); });
    const rn = await ev(() => ({ s: Object.keys(TU.schools.read()).sort().join('،'), a: TU.arch.list('مدرسة أ الجديدة').length, old: TU.arch.list('مدرسة أ').length }));
    ok('تغيير الاسم ينقل المدرسة وسجلها', rn.s === 'مدرسة أ الجديدة،مدرسة ج' && rn.a === 3 && rn.old === 0, rn);

    // الاستعادة من السجل
    await ev(() => TU.arch.restore('مدرسة أ الجديدة', 1));
    const r = await ev(() => ({ total: TU.S.m.result.total, dirty: TU.S.dirty, tab: TU.S.tab, open: TU.S.openName, name: TU.S.m.school.name }));
    ok('الاستعادة تعيد الجدول (ثمن 3) باسم المدرسة الحالي', r.total === 3 && r.dirty === true && r.tab === 'tables' && r.open === 'مدرسة أ الجديدة' && r.name === 'مدرسة أ الجديدة', r);
    await ev(() => TU.save());

    // حفظ الجدول الحالي في السجل من الصفحة
    await p.click('#tabs button:has-text("المدارس")');
    await p.click('button:has-text("احفظ الجدول الحالي في السجل")');
    ok('الحفظ اليدوي في السجل', (await ev(() => TU.arch.list('مدرسة أ الجديدة')[0].label)) === 'نسخة يدوية');

    // الحذف بضغطتين
    await p.click('section.card:has(h2:text-is("مدرسة ج")) button:has-text("حذف المدرسة وسجلها")');
    await p.click('section.card:has(h2:text-is("مدرسة ج")) button:has-text("تأكيد الحذف")');
    ok('حذف مدرسة بضغطتين', (await ev(() => Object.keys(TU.schools.read()).join('،'))) === 'مدرسة أ الجديدة');

    // ---------- ملف «كل المدارس» ذهابًا وعودة ----------
    await ev(() => { window.__dl = []; TU.schools.exportBundle(); });
    const bundle = await ev(() => window.__dl[0] && window.__dl[0].data);
    ok('تصدير كل المدارس ملف واحد', !!bundle && JSON.parse(bundle).kind === 'nasaq-schools');
    await ev(() => { localStorage.clear(); TU.replaceModel(TTM.emptySchool()); TU.S.openName = null; TU.setDirty(false); });
    const asFile = (name, text) => ev(([name, text]) => TU.io.importAny(new File([text], name)), [name, text]);
    await asFile('مدارس.json', bundle);
    await p.click('button:has-text("اعتماد وإضافة إلى المدارس")'); await p.click('button:has-text("تأكيد")');
    const back = await ev(() => ({ s: Object.keys(TU.schools.read()).join('،'), a: TU.arch.list('مدرسة أ الجديدة').length, b: TU.arch.list('مدرسة ب').length }));
    ok('استيراد ملف «كل المدارس» يعيدها بسجلاتها', back.s === 'مدرسة أ الجديدة' && back.a === 3 && back.b === 1, back);

    // ---------- «استيراد ملف» يتعرف على الصيغ ----------
    const proj = await ev(() => { const m = TTM.demoSchool(); m.school.name = ''; return JSON.stringify(m); });
    await asFile('مشروع_مدرسة د_2026-12-04.json', proj);
    ok('ملف مشروع ← مراجعة، والاسم من اسم الملف', (await p.inputValue('#view input')) === 'مدرسة د' && (await p.textContent('#view')).includes('النوع: ملف مشروع'));
    await p.click('button:has-text("اعتماد وإضافة إلى المدارس")'); await p.click('button:has-text("تأكيد")');
    ok('الاعتماد يضيف المدرسة ويفتحها', await ev(() => TU.S.m.school.name === 'مدرسة د' && !!TU.schools.read()['مدرسة د'] && !!TU.schools.read()['مدرسة أ الجديدة']));
    await asFile('x.pdf', 'x'); ok('صيغة غير معروفة تُرفض برسالة', (await toast()).startsWith('صيغة غير معروفة'));
    await asFile('x.json', '{"a":1}'); ok('JSON غريب يُرفض برسالة', (await toast()) === 'ملف JSON ليس من هذه المنصة');
    await ev(() => { TU.replaceModel(TTM.emptySchool()); TU.setDirty(false); });
    await asFile('t.csv', 'الصف,اليوم\n'); ok('CSV بلا مدرسة مفتوحة يشرح السبب', (await toast()).startsWith('هذا جدول جاهز'));

    ok('لا أخطاء في الصفحة', errs.length === 0, errs);
  } catch (e) {
    fails++; console.log('FAIL exception', e.message);
  } finally {
    await b.close(); srv.close();
  }
  console.log(fails ? 'tt_schools_test: ' + fails + ' failed' : 'tt_schools_test: all passed');
  process.exit(fails ? 1 : 0);
});
