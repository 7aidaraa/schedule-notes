// اختبار متصفح لمنصة الجداول (web/timetable/): المدرسة التجريبية، التوليد السريع، التبديل والتراجع، الطباعة،
// وذهاب البيانات وعودتها في Excel، و«ملاحظات المعلمين» والصفحة الأولى بخادم وهمي. يخدم web/ بخادم محلي. بلا playwright: يخرج 2 (تخطٍّ).
// الاستعمال: node tools/tt_ui_test.js
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('tt_ui_test: skipped (no playwright)'); process.exit(2); }
const WEB = path.join(__dirname, '..', 'web');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.gs': 'text/plain', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(WEB, p); if (!f.startsWith(WEB) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
});
let fails = 0;
const ok = (name, cond, more) => { if (cond) console.log('ok', name); else { fails++; console.log('FAIL', name, more == null ? '' : JSON.stringify(more).slice(0, 300)); } };
srv.listen(0, async () => {
  const URL0 = 'http://127.0.0.1:' + srv.address().port + '/timetable/';
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-ui-'));
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  try {
    await p.goto(URL0); await p.waitForSelector('#tabs button');
    await p.click('#fileBtn'); await p.click('[data-file=demo]');
    const tabs = await p.$$eval('#tabs button', (bs) => bs.length);
    for (let i = 0; i < tabs; i++) await p.click(`#tabs button >> nth=${i}`);
    ok('كل التبويبات تُرسم (' + tabs + ')', !errs.length, errs);
    await p.click('#saveBtn');
    ok('الحفظ في المتصفح', await p.evaluate(() => !!localStorage.getItem('tt.school.v1') && !TU.S.dirty));
    await p.click('#tabs button:has-text("التوليد")'); await p.click('button:has-text("توليد سريع")');
    await p.waitForFunction(() => TU.S.m.result, null, { timeout: 180000 });
    const r = await p.evaluate(() => ({ placed: TU.S.m.result.placed, need: Object.values(TTM.teacherLoads(TU.S.m)).reduce((a, x) => a + x, 0), tab: TU.S.tab }));
    ok('التوليد السريع يضع كل الحصص', r.placed === r.need && r.tab === 'tables', r);
    const arch = await p.evaluate(() => TU.arch.list(TU.arch.nameOf(TU.S.m)).length);
    ok('التوليد يُضاف إلى أرشيف المدرسة', arch >= 1, arch);
    await p.selectOption('#view select >> nth=2', 'swap');
    await p.click('table.tt tbody tr:nth-child(1) td:nth-child(2)');
    const can = await p.$('table.tt td.can'); ok('خانة ممكنة للتبديل', !!can);
    const base = await p.evaluate(() => TU.S.m.result.total);
    if (can) { await can.click(); await p.waitForFunction(() => (TU.S.m.log || []).length === 1, null, { timeout: 60000 }); }
    const sw = await p.evaluate(() => TU.S.m.log[0]); ok('التبديل يقيس الثمن بالمحرك', sw && sw.before === base && typeof sw.after === 'number', sw);
    await p.click('button:has-text("تراجع عن آخر تعديل")'); await p.waitForFunction(() => TU.S.m.log.length === 0, null, { timeout: 60000 });
    ok('التراجع يعيد الثمن', await p.evaluate((b0) => TU.S.m.result.total === b0, base));
    // تعديل الخانة: تفريغ ثم تراجع
    await p.selectOption('#view select >> nth=2', 'cell');
    await p.click('table.tt tbody tr:nth-child(2) td:nth-child(3)');
    await p.click('button:has-text("تفريغ الخانة")'); await p.click('button:has-text("تأكيد التفريغ")');
    await p.waitForFunction(() => (TU.S.m.log || []).length === 1, null, { timeout: 60000 });
    const cl = await p.evaluate(() => ({ placed: TU.S.m.result.placed, text: TU.S.m.log[0].text }));
    ok('تفريغ الخانة ينقص حصة ويُسجَّل', cl.placed === r.need - 1, cl);
    await p.click('table.tt tbody tr:nth-child(2) td:nth-child(3)');
    const opt = await p.$('.opts button:not([disabled])'); ok('خيارات الخانة الفارغة', !!opt);
    if (opt) { await opt.click(); await p.waitForFunction(() => TU.S.m.log.length === 2, null, { timeout: 60000 }); }
    ok('إضافة حصة في خانة فارغة', await p.evaluate((n) => TU.S.m.result.placed === n, r.need));
    for (let i = 0; i < 2; i++) { await p.click('button:has-text("تراجع عن آخر تعديل")'); await p.waitForFunction((k) => TU.S.m.log.length === k, 1 - i, { timeout: 60000 }); }
    ok('التراجع المتعدد يعيد الثمن', await p.evaluate((b0) => TU.S.m.result.total === b0, base));
    // استيراد جدول جاهز: CSV «تصدير_الجدول» من المنصة نفسها
    const csv = await p.evaluate(() => { const r0 = TU.S.m.result; const rows = [['الصف', 'اليوم', 'الحصة', 'المادة', 'الاسم', 'النوع']];
      for (const x of r0.cells) rows.push(x.k === 'L' ? [x.c, TU.dayName(x.d), x.p + 1, x.s, TU.teacherName(x.t), 'حصة'] : ['', TU.dayName(x.d), x.p + 1, TU.meetLabel(x.m), TU.teacherName(x.t), 'اجتماع']);
      const res = TU.parseFlat(TU.csvRows(rows.map((r) => r.join(',')).join('\r\n'))); return { n: res.cells.length, all: r0.cells.length, notes: res.notes }; });
    ok('قراءة «تصدير_الجدول» كاملة', csv.n === csv.all && !csv.notes.length, csv);
    await p.evaluate(() => { window.print = () => {}; TU.printPages('teacher', ''); });
    ok('طباعة صفحة لكل معلم', await p.evaluate(() => document.querySelectorAll('#printArea .pg').length === TU.S.m.teachers.length));
    await p.click('#view .subs button:has-text("الطباعة")');
    const dl = async (label) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click(`#view button:has-text("${label}")`)]); const f = path.join(tmp, label.replace(/\W+/g, '') + Math.random().toString(36).slice(2)); await d.saveAs(f); return f; };
    await p.click('#view button:has-text("تصدير…")');
    const xo = await dl('الجداول (Excel)'); ok('Excel الجداول (من شاشة «تصدير»)', fs.statSync(xo).size > 5000);
    await p.click('#view button:has-text("رجوع")');
    await p.click('button:has-text("+ أوقات خاصة")');
    ok('إضافة أوقات خاصة', await p.evaluate(() => TU.S.m.school.timings.length === 1));
    const xd = await (async () => { await p.click('#fileBtn'); await p.click('[data-file=out]'); const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#view button:has-text("بيانات المدرسة (Excel)")')]); const f = path.join(tmp, 'data' + Math.random().toString(36).slice(2) + '.xlsx'); await d.saveAs(f); return f; })();
    const snap = () => p.evaluate(() => JSON.stringify({ tm: TU.S.m.school.timings.map((t) => t.name), s: TU.S.m.subjects, c: TU.S.m.classes, t: TU.S.m.teachers.map((t) => [t.name, t.short, t.dept, t.subject, t.category]), a: Object.keys(TU.S.m.assign).length, r: TU.S.m.rules, sc: TU.S.m.school }));
    const before = await snap();
    await p.click('#fileBtn'); const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-file=in]')]); await fc.setFiles(xd);
    await p.waitForSelector('text=مراجعة الاستيراد', { timeout: 60000 });
    await p.click('button:has-text("اعتماد")'); await p.click('button:has-text("تأكيد")');
    const after = await snap(); ok('ذهاب البيانات وعودتها في Excel', before === after, [before.slice(0, 200), after.slice(0, 200)]);
    ok('بلا أخطاء في الصفحة', !errs.length, errs);
    // «ملاحظات المعلمين» بخادم وهمي: الدخول، الطلبات، «حوّل إلى قيد»، الحذف بضغطتين
    const calls = [];
    await p.route('**/functions/v1/api', async (r) => { const d = JSON.parse(r.request().postData()); calls.push(d.action);
      if (d.action === 'login') return r.fulfill({ json: { role: 'admin', teachers: [] } });
      if (d.action === 'list') return r.fulfill({ json: { rows: [{ id: 7, name: 'غير معروف', department: 'العربية', request: 'لا سابعة', reason: 'سبب', phone: '99998888', created_at: new Date().toISOString() }] } });
      if (d.action === 'delete') return r.fulfill({ json: { ok: true } });
      return r.fulfill({ status: 400, json: { error: 'x' } }); });
    const nRules = await p.evaluate(() => TU.S.m.rules.length);
    await p.click('#tabs button:has-text("ملاحظات المعلمين")'); await p.fill('#view input[type=password]', 'x'); await p.click('#view button:has-text("دخول")');
    await p.waitForSelector('.note'); await p.click('.note button:has-text("حوّل إلى قيد")');
    ok('«حوّل إلى قيد» يضيف قيدًا محليًا', await p.evaluate((n) => TU.S.m.rules.length === n + 1 && TU.S.tab === 'rules', nRules));
    await p.click('#tabs button:has-text("ملاحظات المعلمين")'); await p.click('.note button:has-text("حذف الطلب")'); await p.click('.note button:has-text("تأكيد الحذف")');
    await p.waitForFunction(() => !document.querySelector('.note'));
    ok('حذف الطلب بضغطتين', calls.join() === 'login,list,delete', calls);
    // الصفحة الأولى: نموذج المعلم يرسل طلبًا لكل بطاقة، والهاتف المعروف يُرسل keep_phone
    const sub = [];
    const q = await ctx.newPage(); q.on('pageerror', (e) => errs.push(e.message));
    await q.route('**/functions/v1/api', async (r) => { const d = JSON.parse(r.request().postData());
      if (d.action === 'login') return r.fulfill({ json: { role: 'teacher', teachers: [{ name: 'أ ب ج', nick: 'أ ب', department: 'ق' }], phones: { 'أ ب ج': '1234' } } });
      sub.push(d); return r.fulfill({ json: { ok: true } }); });
    await q.goto(URL0.replace('timetable/', '')); await q.fill('#pass', 't'); await q.click('#loginBtn');
    await q.selectOption('#dept', 'ق'); await q.selectOption('#name', 'أ ب ج'); await q.fill('.req', 'ط'); await q.fill('.why', 'س');
    await q.click('#sendBtn'); await q.waitForFunction(() => /✓/.test(document.getElementById('sendMsg').textContent));
    ok('الصفحة الأولى: إرسال طلب المعلم', sub.length === 1 && sub[0].keep_phone === true && sub[0].phone === '' && sub[0].name === 'أ ب ج', sub);
    ok('بلا أخطاء بعد الملاحظات والصفحة الأولى', !errs.length, errs);
  } catch (e) { fails++; console.log('FAIL', e.message); }
  await b.close(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true });
  if (fails) { console.log('tt_ui_test: ' + fails + ' failed'); process.exit(1); }
  console.log('tt_ui_test: all pass');
});
