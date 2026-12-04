// اختبار متصفح لـ«خطوة بخطوة» (web/timetable/tt-wizard.js): مدير يبدأ من صفحة فارغة ويصل إلى جدول مولَّد
// بالأزرار وحدها: المدرسة ← الأقسام ← المعلمون ← الفصول ← الحصص ← الميزانية ← الرغبات ← التوليد ← الجدول.
// الاستعمال: node tools/tt_wiz_test.js [مجلد للصور]   (بلا playwright: يخرج 2)
const http = require('http'), fs = require('fs'), path = require('path');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('tt_wiz_test: skipped (no playwright)'); process.exit(2); }
const WEB = path.join(__dirname, '..', 'web');
const SHOTS = process.argv[2] || '';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(WEB, p); if (!f.startsWith(WEB) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
});
let fails = 0;
const ok = (name, cond, more) => { if (cond) console.log('ok', name); else { fails++; console.log('FAIL', name, more == null ? '' : JSON.stringify(more).slice(0, 300)); } };
srv.listen(0, async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: true }); };
  const step = () => p.evaluate(() => TU.wizard.STEPS.findIndex((s) => s.id === TU.S.tab));
  const next = () => p.click('.wzfoot button.big');
  try {
    await p.goto('http://127.0.0.1:' + srv.address().port + '/timetable/'); await p.waitForSelector('.wzhead');
    ok('الصفحة الفارغة تفتح على الخطوة الأولى', (await step()) === 0);
    await next(); ok('«التالي» يمنع بلا اسم ويشرح السبب', (await step()) === 0 && (await p.textContent('.wzfoot')).includes('اسم المدرسة'));
    await p.fill('input.bigin', 'ثانوية الاختبار'); await p.click('.chip:has-text("6")'); await shot('1-school');
    await next(); ok('الخطوة 2', (await step()) === 1);
    ok('الحفظ عند «التالي»', await p.evaluate(() => JSON.parse(localStorage.getItem('tt.school.v1')).school.name === 'ثانوية الاختبار' && TU.S.m.school.periods === 6));
    for (const d of ['اللغة العربية', 'الرياضيات', 'اللغة الإنجليزية']) await p.click(`button.chip:has-text("+ ${d}")`);
    await p.fill('.wzadd input', 'العلوم'); await p.press('.wzadd input', 'Enter');
    await p.fill('.wzitem >> nth=3 >> .chips input', 'الأحياء'); await p.click('.wzitem >> nth=3 >> button:has-text("+ مادة")');
    ok('أربعة أقسام وخمس مواد', await p.evaluate(() => TU.S.m.depts.length === 4 && TU.S.m.subjects.length === 5), await p.evaluate(() => TU.S.m.subjects));
    await shot('2-depts'); await next(); ok('الخطوة 3', (await step()) === 2); await next();
    ok('«التالي» يمنع وقسم بلا معلمين', (await step()) === 2 && (await p.textContent('.wzfoot')).includes('بلا معلمين'));
    const names = { 'اللغة العربية': ['أحمد سالم', 'خالد يوسف', 'سعد ناصر'], 'الرياضيات': ['فهد علي', 'ماجد حسن'], 'اللغة الإنجليزية': ['جاسم عيسى', 'بدر مبارك'], 'العلوم': ['حمد راشد', 'يوسف بدر', 'علي جابر'] };
    for (const [d, ns] of Object.entries(names)) { await p.click(`.chips.tabs button:has-text("${d}")`); await p.fill('#view textarea', ns.join('\n')); await p.click('button:has-text("+ أضف المعلمين")'); }
    await p.selectOption('#view table select >> nth=2', 'الأحياء');
    ok('عشرة معلمين بأقسامهم', await p.evaluate(() => TU.S.m.teachers.length === 10 && TU.S.m.teachers.filter((t) => t.subject === 'الأحياء').length === 1));
    await shot('3-teachers'); await next(); ok('الخطوة 4', (await step()) === 3);
    const addGrade = async (g, tr, code, n) => { const f = '#view .card >> nth=0'; await p.fill(f + ' >> input >> nth=0', g); await p.fill(f + ' >> input >> nth=1', tr); await p.fill(f + ' >> input >> nth=2', code); await p.fill(f + ' >> input >> nth=3', String(n)); await p.click('button:has-text("+ أضف الفصول")'); };
    await addGrade('العاشر', '', '10', 3); await addGrade('الحادي عشر', 'علمي', '11', 2);
    ok('خمسة فصول بأسمائها', await p.evaluate(() => TU.S.m.classes.map((c) => c.name).join(',')) === '10/1,10/2,10/3,11 علمي/1,11 علمي/2', await p.evaluate(() => TU.S.m.classes.map((c) => c.name)));
    await shot('4-classes'); await next(); ok('الخطوة 5', (await step()) === 4);
    const per = { 'اللغة العربية': [6, 5], 'الرياضيات': [5, 6], 'اللغة الإنجليزية': [5, 5], 'العلوم': [4, 0], 'الأحياء': [0, 4] };
    let r = 0; for (const s of Object.keys(per)) { for (let k = 0; k < 2; k++) if (per[s][k]) { await p.fill(`table.wzgrid tbody tr:nth-child(${r + 1}) td:nth-child(${k + 2}) input`, String(per[s][k])); await p.press(`table.wzgrid tbody tr:nth-child(${r + 1}) td:nth-child(${k + 2}) input`, 'Tab'); } r++; }
    ok('الرقم يسري على شعب الصف', await p.evaluate(() => TU.S.m.classes.every((c) => c.periods['اللغة العربية'] === (c.grade === 'العاشر' ? 6 : 5)) && TU.S.m.classes[4].periods['الأحياء'] === 4));
    await shot('5-periods'); await next(); ok('الخطوة 6', (await step()) === 5);
    await next(); ok('الميزانية تنبّه إلى الخانات الفارغة', (await step()) === 5 && (await p.textContent('.wzfoot')).includes('بلا معلم'));
    await p.click('button:has-text("وزّع الباقي آليًا في كل الأقسام")');
    ok('التوزيع الآلي يملأ كل الخانات', await p.evaluate(() => { const m = TU.S.m; return m.classes.every((c) => Object.keys(c.periods).every((s) => m.assign[c.name + '|' + s])); }));
    ok('الأحياء لمعلمها', await p.evaluate(() => { const m = TU.S.m, t = m.teachers.find((x) => x.subject === 'الأحياء'); return m.assign['11 علمي/1|الأحياء'] === t.id; }));
    await shot('6-budget'); await next(); ok('الخطوة 7', (await step()) === 6);
    await p.selectOption('#view .card select >> nth=0', { label: 'أحمد سالم — اللغة العربية' }); await p.click('button:has-text("+ أضف")');
    ok('رغبة «لا حصة أولى» تُكتب قيدًا للمحرك', await p.evaluate(() => { const r = TU.S.m.rules[0]; return r && r.target === 'أحمد سالم' && r.value === '1' && TTV.ruleTypes.some((t) => t.name === r.type); }), await p.evaluate(() => TU.S.m.rules));
    await shot('7-wishes'); await next(); ok('الخطوة 8', (await step()) === 7);
    await shot('8-gen'); await p.click('button:has-text("توليد سريع")');
    await p.waitForFunction(() => TU.S.m.result, null, { timeout: 180000 });
    const res = await p.evaluate(() => ({ tab: TU.S.tab, placed: TU.S.m.result.placed, need: Object.values(TTM.teacherLoads(TU.S.m)).reduce((a, x) => a + x, 0),
      first: TU.S.m.result.cells.filter((c) => c.p === 0 && TU.S.m.teachers.find((t) => t.id === c.t).short === 'أحمد سالم').length }));
    ok('التوليد ينقل إلى «الجدول» ويضع كل الحصص', res.tab === 'tables' && res.placed === res.need, res);
    ok('الرغبة الإلزامية مُحترمة', res.first === 0, res);
    await shot('9-done');
    await p.click('#view .subs button:has-text("الطباعة")'); ok('الطباعة داخل «الجدول»', (await p.textContent('#view')).includes('جداول الفصول'));
    ok('القائمة: تسع خطوات ثم المدارس والملاحظات والمعجم فقط', (await p.$$eval('#tabs button', (bs) => bs.map((b) => b.textContent))).length === 12);
    await p.setViewportSize({ width: 390, height: 800 }); await p.evaluate(() => TU.go('budget')); await p.waitForTimeout(400); await shot('m-budget');
    ok('الجدول محفوظ بعد التوليد في المعالج', await p.evaluate(() => !!JSON.parse(localStorage.getItem('tt.school.v1')).result));
    ok('بلا أخطاء في الصفحة', !errs.length, errs);
  } catch (e) { fails++; console.log('FAIL exception', e.message); }
  await b.close(); srv.close();
  if (fails) { console.log('tt_wiz_test: ' + fails + ' failed'); process.exit(1); }
  console.log('tt_wiz_test: all pass');
});
