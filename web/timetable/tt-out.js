// المخرجات: الطباعة (جداول الفصول، جداول المعلمين الفردية، الشاملان)، وتصدير Excel للجداول بنسق أوراق الشيت
// (جدول المعلّمين، جدول الصفوف، حمل المعلمين، تصدير_الجدول، سجل التبديلات، تقرير الكسور)، وCSV،
// واستيراد البيانات وتصديرها بقالب Excel (ExcelJS يُحمَّل عند الطلب)، وشاشة «المعجم».
(function () {
  const U = window.TU, h = U.h;
  const M = () => U.S.m;
  const G = () => TU.grids;

  // ---------- ExcelJS ----------
  let xl = null;
  function lib() {
    if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
    if (!xl) xl = new Promise((ok, no) => { const s = h('script', { src: '../vendor/exceljs-4.4.0.min.js' }); s.onload = () => ok(window.ExcelJS); s.onerror = () => { xl = null; no(new Error('تعذّر تحميل مكتبة Excel')); }; document.head.append(s); });
    return xl;
  }
  const NAVY = 'FF0B3A5A', GOLD = 'FFF3E3B5';
  function sheet(wb, name, rows, opt = {}) {
    const ws = wb.addWorksheet(name, { views: [{ rightToLeft: true, state: 'frozen', ySplit: opt.freeze == null ? 1 : opt.freeze }] });
    rows.forEach((r) => ws.addRow(r.map((v) => (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) && v.length < 10 && !/^0\d/.test(v) ? Number(v) : v))));
    if (opt.head !== false) { const hr = ws.getRow(opt.headRow || 1); hr.font = { bold: true, color: { argb: 'FFFFFFFF' } }; hr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }; }
    ws.columns.forEach((c, i) => { let w = 8; c.eachCell({ includeEmpty: false }, (cell) => { w = Math.max(w, Math.min(40, String(cell.value == null ? '' : cell.value).length + 2)); }); c.width = (opt.widths && opt.widths[i]) || w; });
    return ws;
  }
  async function save(wb, name) { const buf = await wb.xlsx.writeBuffer(); U.download(name, new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); }
  const fileBase = () => (M().school.name || 'مدرسة').replace(/[\\/:*?"<>|]/g, '').slice(0, 40);

  // ---------- قالب البيانات ----------
  // أوراق يقرؤها TTM.fromSheets: المدرسة، الإعدادات، المواد (الفصل × المادة = الحصص)، المواد والأقسام، الفصول، المعلمون، التوزيع، القيود، أوقات الحصص
  function dataSheets(m) {
    const S = TTM.toSheets(m).sheets; const vals = (n) => S[n].rows.map((r) => r.values);
    const s = m.school;
    const teachers = vals('المعلمون'); const qi = teachers[0].indexOf('النصاب الأسبوعي');
    m.teachers.forEach((t, i) => { if (TTM.num(t.quota)) teachers[i + 1][qi] = String(TTM.num(t.quota)); });
    return [
      ['المدرسة', [['البند', 'القيمة'], ['اسم المدرسة', s.name], ['الوزارة', s.ministry], ['المنطقة', s.area], ['العام الدراسي', s.year], ['أيام الدوام', (s.days || []).join('، ')]]],
      ['الإعدادات', vals('الإعدادات'), { head: false, freeze: 0 }],
      ['أوقات الحصص', [['الحصة', 'من', 'إلى'], ...Array.from({ length: TTM.num(s.periods, 7) }, (_, p) => [String(p + 1), (s.times[p] || {}).from || '', (s.times[p] || {}).to || ''])]],
      ['الأوقات الخاصة', [['الاسم', 'الحصة', 'من', 'إلى'], ...[].concat(...(s.timings || []).map((t) => (t.times || []).map((x, p) => [t.name, String(p + 1), (x || {}).from || '', (x || {}).to || ''])))]],
      ['المواد والأقسام', [['المادة', 'القسم', 'سعة المختبر/الملعب (فصول معًا)', 'تفضّل الحصة الأخيرة؟'], ...m.subjects.map((x) => [x.name, x.dept, x.lab ? String(x.lab) : '', x.tail ? TTV.yes : TTV.no])]],
      ['الفصول', [['اسم الفصل', 'الصف', 'المسار', 'عدد الطلاب'], ...m.classes.map((c) => [c.name, c.grade, c.track || '', String(TTM.num(c.students, 25))])]],
      ['المواد', vals('المواد')],
      ['المعلمون', teachers],
      ['التوزيع', vals('التوزيع')],
      ['القيود', vals('القيود'), { head: false, freeze: 0 }],
    ];
  }
  async function exportData(blank) {
    const ExcelJS = await lib(); const wb = new ExcelJS.Workbook();
    const m = blank ? TTM.emptySchool() : M();
    for (const [n, rows, opt] of dataSheets(m)) sheet(wb, n, rows, opt);
    const how = wb.addWorksheet('طريقة التعبئة', { views: [{ rightToLeft: true }] }); how.getColumn(1).width = 110;
    ['طريقة تعبئة القالب [صياغة كلود]', '', '1) «المدرسة» و«أوقات الحصص»: بيانات الرأس في الطباعة.', '2) «الإعدادات»: القيمة في العمود الثاني (عدد الحصص، الأيام، موضع الفرصتين…).',
      '3) «المواد والأقسام»: كل مادة وقسمها. سعة المختبر = كم فصلًا يدرس المادة في الوقت نفسه (فارغ = بلا حد).', '4) «الفصول»: سطر لكل فصل (الصف والمسار).',
      '5) «المواد»: سطر لكل فصل، وعمود لكل مادة = حصصها في الأسبوع. عناوين الأعمدة هي أسماء المواد نفسها.', '6) «المعلمون»: الاسم الثلاثي واسم الشهرة (يظهر في الجداول) والقسم والفئة والنصاب.',
      '7) «التوزيع»: خانة الفصل × المادة = اسم شهرة معلمها.', '8) «القيود»: بنسق ورقة القيود في شيت «نظام الجدول المدرسي» (الأقسام 1–5).',
      '', 'ثم من المنصة: ملف ← استيراد من Excel. يقبل أيضًا ملف «نظام الجدول المدرسي» نفسه بعد تنزيله Excel.'].forEach((t, i) => { const r = how.addRow([t]); if (i === 0) r.font = { bold: true, size: 14 }; });
    await save(wb, blank ? 'قالب_منصة_الجداول.xlsx' : 'بيانات_' + fileBase() + '_' + U.stamp() + '.xlsx');
    U.toast(blank ? 'نُزّل القالب ✓' : 'نُزّلت البيانات ✓');
  }
  async function importXlsx(file) {
    const ExcelJS = await lib(); const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const sh = {};
    wb.eachSheet((ws) => { const rows = []; ws.eachRow({ includeEmpty: true }, (row, i) => { const v = []; row.eachCell({ includeEmpty: true }, (c, j) => { v[j - 1] = cellText(c); }); rows[i - 1] = Array.from(v, (x) => (x == null ? '' : x)); });
      sh[ws.name.trim()] = Array.from(rows, (r) => r || []); });
    const { model, notes } = TTM.fromSheets(sh);
    return { model, notes };
  }
  function cellText(c) {
    const v = c.value; if (v == null) return '';
    if (typeof v === 'object') { if (v.richText) return v.richText.map((x) => x.text).join(''); if ('result' in v) return v.result == null ? '' : String(v.result); if (v.text) return String(v.text); if (v instanceof Date) return v.toISOString().slice(11, 16); return ''; }
    return String(v);
  }

  // ---------- مخرجات الجدول ----------
  function outputRows() {
    const m = M(), r = m.result; const P = TTM.num(m.school.periods, 7), D = m.school.days.length;
    const short = G().short; const tn = U.teacherName;
    const byT = {}; for (const x of r.cells) byT[x.t + '|' + x.d + '|' + x.p] = x;
    const byC = {}; for (const x of r.cells) if (x.k === 'L') byC[x.c + '|' + x.d + '|' + x.p] = x;
    const head = [m.school.ministry, m.school.area, m.school.name].filter(Boolean);
    const dayHead = ['', ''].concat(...m.school.days.map((dn) => [dn].concat(Array(P - 1).fill(''))));
    const perHead = ['المعلم', 'المادة'].concat(...Array.from({ length: D }, () => Array.from({ length: P }, (_, p) => String(p + 1))));
    const teachers = [...head.map((x) => [x]), dayHead, perHead, ...m.teachers.map((t) => [t.short, t.subject].concat(...Array.from({ length: D }, (_, d) => Array.from({ length: P }, (_, p) => {
      const x = byT[t.id + '|' + d + '|' + p]; return !x ? '' : x.k === 'M' ? TU.meetLabel(x.m) : x.c; }))))];
    const classes = [...head.map((x) => [x])];
    for (const c of m.classes) { classes.push([], ['الفصل: ' + c.name], ['اليوم', ...Array.from({ length: P }, (_, p) => U.ordinal(p))]);
      m.school.days.forEach((dn, d) => classes.push([dn, ...Array.from({ length: P }, (_, p) => { const x = byC[c.name + '|' + d + '|' + p]; return x ? short(x.s) + ' / ' + tn(x.t) : ''; })])); }
    const indiv = [...head.map((x) => [x])];
    for (const t of m.teachers) { indiv.push([], ['المعلم: ' + t.short + ' — ' + t.subject]);
      indiv.push(['اليوم', ...Array.from({ length: P }, (_, p) => U.ordinal(p))]);
      m.school.days.forEach((dn, d) => indiv.push([dn, ...Array.from({ length: P }, (_, p) => { const x = byT[t.id + '|' + d + '|' + p]; return !x ? '' : x.k === 'M' ? TU.meetLabel(x.m) : x.c + ' / ' + short(x.s); })])); }
    const placed = {}; for (const x of r.cells) if (x.k === 'L') placed[x.t] = (placed[x.t] || 0) + 1;
    const loads = TTM.teacherLoads(m);
    const load = [['القسم', 'عدد المعلمين', 'النصاب المطلوب', 'الفعلي في الجدول', 'الفرق', 'الحالة']];
    for (const d of TTM.deptsUsed(m)) { const ts = m.teachers.filter((t) => t.dept === d); if (!ts.length) continue;
      const req = ts.reduce((a, t) => a + (TTM.num(t.quota) || loads[t.id] || 0), 0), act = ts.reduce((a, t) => a + (placed[t.id] || 0), 0);
      load.push([d, ts.length, req, act, act - req, act === req ? 'مطابق' : act > req ? 'زيادة' : 'عجز']); }
    const flat = [['الصف', 'اليوم', 'الحصة', 'المادة', 'الاسم', 'النوع']];
    for (const x of r.cells.slice().sort((a, b) => (a.c || '').localeCompare(b.c || '', 'ar') || a.d - b.d || a.p - b.p))
      flat.push(x.k === 'L' ? [x.c, U.dayName(x.d), x.p + 1, x.s, tn(x.t), 'حصة'] : ['', U.dayName(x.d), x.p + 1, TU.meetLabel(x.m), tn(x.t), 'اجتماع']);
    const swaps = [['التاريخ', 'الفصل', 'التعديل', 'الثمن قبل', 'الثمن بعد'], ...(m.log || []).map((x) => [new Date(x.at).toLocaleString('ar-KW-u-nu-latn'), x.c, x.text, x.before, x.after])];
    const breaks = [['النوع', 'المعلم/القسم', 'الموضع', 'الوزن'], ...(r.records || []).map((x) => [x.label, x.t ? tn(x.t) : (x.who || ''), x.where || '', x.weight])];
    return { teachers, classes, indiv, load, flat, swaps, breaks, headN: head.length };
  }
  async function exportOutputs() {
    const ExcelJS = await lib(); const wb = new ExcelJS.Workbook(); const o = outputRows();
    const P = TTM.num(M().school.periods, 7);
    const ws = sheet(wb, 'جدول المعلّمين', o.teachers, { headRow: o.headN + 2, freeze: o.headN + 2 });
    M().school.days.forEach((_, d) => ws.mergeCells(o.headN + 1, 3 + d * P, o.headN + 1, 2 + (d + 1) * P));
    ws.getRow(o.headN + 1).font = { bold: true }; ws.getRow(o.headN + 1).alignment = { horizontal: 'center' };
    for (let i = 3; i <= 2 + P * M().school.days.length; i++) ws.getColumn(i).width = 7;
    const deco = (w, label) => { w.eachRow((row) => { const v = String(row.getCell(1).value || ''); if (v.startsWith(label)) { row.font = { bold: true, size: 13 }; row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GOLD } }; } if (v === 'اليوم') row.font = { bold: true }; }); };
    deco(sheet(wb, 'جدول الصفوف', o.classes, { head: false, freeze: 0, widths: [12].concat(Array(P).fill(22)) }), 'الفصل:');
    deco(sheet(wb, 'جداول المعلّمين الفرديّة', o.indiv, { head: false, freeze: 0, widths: [12].concat(Array(P).fill(18)) }), 'المعلم:');
    sheet(wb, 'حمل المعلمين', o.load);
    sheet(wb, 'تصدير_الجدول', o.flat);
    sheet(wb, 'سجل التعديلات', o.swaps);
    sheet(wb, 'تقرير الكسور', o.breaks);
    await save(wb, 'الجداول_' + fileBase() + '_' + U.stamp() + '.xlsx'); U.toast('نُزّلت الجداول ✓');
  }
  function exportCsv() {
    const q = (v) => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    U.download('تصدير_الجدول_' + U.stamp() + '.csv', '﻿' + outputRows().flat.map((r) => r.map(q).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
    U.toast('نُزّل CSV ✓');
  }

  // ---------- الطباعة ----------
  function pageHead(title, sub) {
    const s = M().school;
    return h('div', { class: 'ph' }, h('div', { class: 'side' }, [s.ministry, s.area, s.name].filter(Boolean).map((x) => h('div', {}, x))),
      h('h1', {}, title, sub ? h('div', { style: 'font-size:13px;font-weight:400' }, sub) : null), h('div', { class: 'side', style: 'text-align:left' }, s.year || '', (() => { const i = U.S.timing; return i !== '' && i != null && s.timings && s.timings[i] ? h('div', {}, s.timings[i].name) : null; })()));
  }
  function printPages(kind, which) {
    const m = M(); const pages = [];
    if (kind === 'class') for (const c of m.classes.filter((c) => !which || c.name === which)) pages.push(h('div', { class: 'pg' }, pageHead('جدول الفصل ' + c.name, [c.grade, c.track].filter(Boolean).join(' ')), G().classGrid(c.name)));
    if (kind === 'teacher') for (const t of m.teachers.filter((t) => !which || t.id === which)) pages.push(h('div', { class: 'pg' }, pageHead('جدول المعلم: ' + t.short, t.subject + ' — ' + t.dept), G().teacherGrid(t.id)));
    if (kind === 'mt') pages.push(h('div', { class: 'pg' }, pageHead('الجدول الشامل للمعلمين'), G().masterTeachers()));
    if (kind === 'mc') pages.push(h('div', { class: 'pg' }, pageHead('الجدول الشامل للفصول'), G().masterClasses()));
    const area = U.$('printArea'); area.replaceChildren(...pages);
    document.body.classList.toggle('printWide', kind === 'mt' || kind === 'mc');
    setTimeout(() => window.print(), 50);
  }
  TU.printPages = printPages;
  TU.xlsx = { exportData, importXlsx, exportOutputs, lib, cellText };

  U.addTab('out', 'الطباعة والتصدير', (v) => {
    const m = M(), r = m.result;
    if (!r) v.append(U.card('الطباعة والتصدير', h('p', {}, 'لا جدول بعد: ولّده من «التوليد». تنزيل البيانات وقالبها من «ملف ▾».')));
    else {
      const f = U.S.pf = U.S.pf || { cls: '', t: '' };
      v.append(U.card('الطباعة', h('p', { class: 'lead' }, 'صفحة لكل جدول (A4 بالعرض)، ورأسها من بيانات «المدرسة». اختر «حفظ PDF» في نافذة الطباعة لملف PDF.'),
        h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => printPages('class', f.cls) }, 'جداول الفصول'), U.select(f, 'cls', m.classes.map((c) => c.name), { blank: 'كل الفصول' })),
        h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => printPages('teacher', f.t) }, 'جداول المعلمين'), U.select(f, 't', m.teachers.map((t) => [t.id, t.short]), { blank: 'كل المعلمين' })),
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'ghost', onclick: () => printPages('mt') }, 'الشامل للمعلمين'), h('button', { type: 'button', class: 'ghost', onclick: () => printPages('mc') }, 'الشامل للفصول'))));
      v.append(TU.edit.timingsCard());
      v.append(U.card('التصدير', h('div', { class: 'row' },
        h('button', { type: 'button', onclick: () => exportOutputs().catch((e) => U.toast(e.message)) }, 'Excel: كل الجداول'),
        h('button', { type: 'button', class: 'ghost', onclick: exportCsv }, 'CSV: تصدير_الجدول')),
        h('p', { class: 'desc' }, 'ملف Excel بأوراق الشيت: جدول المعلّمين، جدول الصفوف، جداول المعلّمين الفرديّة، حمل المعلمين، تصدير_الجدول، سجل التعديلات، تقرير الكسور.')));
    }
    v.append(U.card('البيانات', h('div', { class: 'row' },
      h('button', { type: 'button', class: 'ghost', onclick: () => exportData(false).catch((e) => U.toast(e.message)) }, 'تنزيل البيانات Excel'),
      h('button', { type: 'button', class: 'ghost', onclick: () => exportData(true).catch((e) => U.toast(e.message)) }, 'قالب Excel فارغ'),
      h('button', { type: 'button', class: 'ghost', onclick: () => TU.fileAction('jsonOut') }, 'ملف المشروع (نسخة كاملة)'))));
  });

  // ---------- المعجم ----------
  U.addTab('help', 'المعجم', (v) => {
    v.append(U.card('كيف تعمل المنصة [صياغة كلود]', h('ol', {},
      ['«المدرسة»: الأيام والحصص والفرصتان وأوقات الحصص.', '«المواد» ثم «الفصول» (حصص كل مادة لكل فصل) ثم «المعلمون».', '«الميزانيات»: من يدرّس كل مادة في كل فصل، ومقارنة الحمل بالنصاب.',
        '«القيود»: ما يُمنع وما يُفضَّل، ثم «افحص».', '«التوليد»: سريع للتجربة، وعميق للجدول النهائي.', '«الجداول»: العرض والتبديل اليدوي (يقيس المحرك أثر كل تبديل).',
        '«الطباعة والتصدير»: PDF وExcel وCSV.', 'احفظ بزر «حفظ» (في المتصفح)، ونزّل «ملف المشروع» نسخةً احتياطية أو لنقلها إلى جهاز آخر.'].map((x) => h('li', {}, x)))));
    const walk = (items, box) => { for (const x of items || []) { if (x.items) { const d = h('details', { class: 'fold' }, h('summary', {}, x.t || x.title || '')); box.append(d); walk(x.items, d); } else if (x.t) box.append(h('p', {}, h('b', {}, x.t + ': '), x.d || '', x.n ? h('span', { class: 'desc' }, ' — ' + x.n) : '')); } };
    const g = h('div'); walk(Array.isArray(TTV.glossary) ? TTV.glossary : TTV.glossary.items || [], g);
    v.append(U.card('معجم المحرك', h('p', { class: 'lead' }, 'المصطلحات كما في معجم المحرك نفسه.'), g));
  });
})();
