// تعديل الجدول بعد توليده (نسق «تعديل الجداول» في منصة المدرسة): تعديل الخانة (المعلم والمادة، التفريغ، الإضافة في الفارغة)
// بفحص تعارض المعلم، وسجل واحد لكل تعديل بتراجع، واستيراد جدول جاهز («تصدير_الجدول» من الشيت أو من هذه المنصة: CSV أو Excel)،
// والأوقات الخاصة (يوم مختصر بأوقات أخرى) تُختار عند الطباعة.
(function () {
  const U = window.TU, h = U.h;
  const M = () => U.S.m;
  const clean = TTM.clean, num = TTM.num;
  const KEEP_UNDO = 20; // آخر 20 تعديلًا يُحفظ معها ما قبلها للتراجع

  // ---------- تطبيق تعديل: المحرك يقيس الثمن، ثم سطر في السجل ----------
  let busy = false;
  async function apply(cells, entry) {
    const m = M(); if (busy) return false; busy = true;
    U.toast('يقيس المحرك أثر التعديل…');
    try {
      const e = await TU.engine.evaluate(cells);
      const before = m.result.total, prev = m.result.cells;
      m.log = m.log || [];
      m.log.push(Object.assign({ at: new Date().toISOString(), before, after: e.total, prev }, entry));
      m.log.forEach((x, i) => { if (i < m.log.length - KEEP_UNDO) delete x.prev; });
      setResult(cells, e);
      U.change(); U.toast('عُدّل ✓ الثمن ' + before + ' ← ' + e.total + ' (' + (e.total - before > 0 ? '+' : '') + (e.total - before) + ')');
      return true;
    } catch (err) { U.toast('تعذّر: ' + (err.message || err)); return false; }
    finally { busy = false; }
  }
  function setResult(cells, e) {
    Object.assign(M().result, { cells, total: e.total, breaks: e.breaks, soft: e.soft, summary: e.summary, records: e.records, fairness: e.fairness, load: e.load, placed: cells.filter((x) => x.k === 'L').length });
  }
  async function undo() {
    const m = M(); const last = (m.log || [])[m.log.length - 1]; if (!last || busy) return;
    let cells = last.prev;
    if (!cells && last.a && last.b) cells = TTM.swapApply(m.result.cells, { c: last.c, d: last.b.d, p: last.b.p }, { c: last.c, d: last.a.d, p: last.a.p });
    if (!cells) return U.toast('لا يمكن التراجع عن هذا التعديل (أقدم من آخر ' + KEEP_UNDO + ')');
    busy = true;
    try { const e = await TU.engine.evaluate(cells); setResult(cells, e); m.log.pop(); U.change(); U.toast('تُراجع ✓'); }
    catch (err) { U.toast('تعذّر: ' + (err.message || err)); }
    busy = false; U.render();
  }

  // ---------- محرر الخانة ----------
  // الخيارات: أزواج (المادة، المعلم) من توزيع الفصل، ثم «معلم آخر» لأي مادة. المعلم المشغول في الخانة نفسها لا يُختار.
  function cellEditor(cls, d, p) {
    const m = M(), r = m.result; const c = m.classes.find((x) => x.name === cls) || { periods: {} };
    const cur = r.cells.find((x) => x.k === 'L' && x.c === cls && x.d === d && x.p === p);
    const busyT = (t) => r.cells.some((x) => x.t === t && x.d === d && x.p === p && x !== cur);
    const placed = {}; for (const x of r.cells) if (x.k === 'L' && x.c === cls) placed[x.s] = (placed[x.s] || 0) + 1;
    const pairs = Object.keys(c.periods || {}).filter((s) => num(c.periods[s])).map((s) => ({ s, t: m.assign[cls + '|' + s] || '', need: num(c.periods[s]), have: placed[s] || 0 }));
    const go = async (s, t) => {
      const cells = r.cells.filter((x) => x !== cur).map((x) => Object.assign({}, x));
      if (s) cells.push({ c: cls, d, p, k: 'L', s, t });
      const was = cur ? TU.grids.short(cur.s) + ' (' + U.teacherName(cur.t) + ')' : 'فارغة';
      const now = s ? TU.grids.short(s) + ' (' + U.teacherName(t) + ')' : 'فارغة';
      if (await apply(cells, { c: cls, text: cls + ' ' + U.dayName(d) + ' ح' + (p + 1) + ': ' + was + ' ← ' + now })) { U.S.cellEd = null; }
      U.render();
    };
    const list = h('div', { class: 'opts' });
    for (const x of pairs) {
      const b = busyT(x.t); const same = cur && cur.s === x.s && cur.t === x.t;
      const btn = h('button', { type: 'button', class: 'ghost' + (same ? ' on' : ''), disabled: !x.t || b || same, onclick: () => go(x.s, x.t) },
        h('b', {}, TU.grids.short(x.s)), ' — ', x.t ? U.teacherName(x.t) : 'بلا معلم', h('span', { class: 'desc' }, ' · ' + x.have + '/' + x.need + (b ? ' · مشغول' : '')));
      list.append(btn);
    }
    const o = { s: cur ? cur.s : '', t: '' };
    const other = h('div', { class: 'row' }, h('span', {}, 'غير ذلك:'), U.select(o, 's', m.subjects.map((s) => s.name), { blank: 'المادة' }),
      U.select(o, 't', m.teachers.map((t) => [t.id, t.short + (busyT(t.id) ? ' (مشغول)' : '')]), { blank: 'المعلم' }),
      h('button', { type: 'button', onclick: () => { if (!o.s || !o.t) return U.toast('اختر المادة والمعلم'); if (busyT(o.t)) return U.toast(U.teacherName(o.t) + ' مشغول في هذه الخانة'); go(o.s, o.t); } }, 'ضع'));
    const short = pairs.filter((x) => x.have < x.need).map((x) => TU.grids.short(x.s) + ' ينقصها ' + (x.need - x.have));
    return U.card('تعديل الخانة: ' + cls + ' · ' + U.dayName(d) + ' · الحصة ' + (p + 1),
      h('p', {}, 'الآن: ', cur ? h('b', {}, cur.s + ' — ' + U.teacherName(cur.t)) : 'فارغة'),
      short.length ? h('p', { class: 'desc' }, 'نقص الفصل: ' + short.join('، ')) : null,
      list, other,
      h('div', { class: 'row' }, cur ? U.twoTap(h('button', { type: 'button', class: 'danger' }, 'تفريغ الخانة'), 'تأكيد التفريغ', () => go('', '')) : null,
        h('button', { type: 'button', class: 'ghost', onclick: () => { U.S.cellEd = null; U.render(); } }, 'إغلاق')));
  }

  // ---------- سجل التعديلات ----------
  function logCard() {
    const m = M(); if (!(m.log || []).length) return null;
    const rows = m.log.slice().reverse().map((x) => h('tr', {}, h('td', {}, new Date(x.at).toLocaleString('ar-KW-u-nu-latn')), h('td', {}, x.c || ''), h('td', {}, x.text), h('td', {}, x.before), h('td', {}, x.after)));
    return U.card('سجل التعديلات (' + m.log.length + ')', h('div', { class: 'scroll', style: 'max-height:40vh' }, h('table', { class: 't' },
      h('thead', {}, h('tr', {}, ['الوقت', 'الفصل', 'التعديل', 'الثمن قبل', 'بعد'].map((x) => h('th', {}, x)))), h('tbody', {}, rows))),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'ghost', onclick: undo }, 'تراجع عن آخر تعديل')));
  }

  // ---------- استيراد جدول جاهز ----------
  // صفوف بعناوين: الصف، اليوم، الحصة، المادة، الاسم، النوع (وUser ID اختياري) — ورقة «تصدير_الجدول».
  function parseFlat(rows) {
    const m = M(); const H = (rows[0] || []).map(clean);
    const col = (n) => H.indexOf(n);
    if (col('الصف') < 0 || col('اليوم') < 0 || col('الحصة') < 0 || col('الاسم') < 0) throw new Error('العناوين المطلوبة: الصف، اليوم، الحصة، المادة، الاسم، النوع');
    const byShort = {}, byName = {}; for (const t of m.teachers) { byShort[clean(t.short)] = t.id; byName[clean(t.name)] = t.id; }
    const classes = new Set(m.classes.map((c) => c.name)); const subjects = new Set(m.subjects.map((s) => s.name));
    const P = num(m.school.periods, 7); const cells = []; const notes = []; const miss = {};
    const note = (k) => { miss[k] = (miss[k] || 0) + 1; };
    for (const r of rows.slice(1)) {
      const c = clean(r[col('الصف')]), dn = clean(r[col('اليوم')]), pp = num(r[col('الحصة')]), s = clean(r[col('المادة')]), nm = clean(r[col('الاسم')]);
      const kind = clean(r[col('النوع')]);
      if (!dn && !pp) continue;
      let d = m.school.days.indexOf(dn); if (d < 0 && /^\d+$/.test(dn)) d = num(dn) - 1;
      if (d < 0 || d >= m.school.days.length) { note('يوم غير معروف: ' + dn); continue; }
      if (pp < 1 || pp > P) { note('حصة خارج المدى: ' + pp); continue; }
      const t = byShort[nm] || byName[nm]; if (!t) { note('معلم غير معروف: ' + nm); continue; }
      if (kind === 'اجتماع' || !c) { cells.push({ c: '', d, p: pp - 1, k: 'M', m: s, t }); continue; }
      if (!classes.has(c)) { note('فصل غير معروف: ' + c); continue; }
      if (!subjects.has(s)) { note('مادة غير معروفة: ' + s); continue; }
      cells.push({ c, d, p: pp - 1, k: 'L', s, t });
    }
    // التعارض: معلم في خانتين، أو فصل في خانة مرتين — يُبقى الأول
    const seenT = new Set(), seenC = new Set(); const out = [];
    for (const x of cells) {
      const kt = x.t + '|' + x.d + '|' + x.p, kc = x.c + '|' + x.d + '|' + x.p;
      if (seenT.has(kt)) { note('تعارض معلم: ' + U.teacherName(x.t) + ' ' + U.dayName(x.d) + ' ح' + (x.p + 1)); continue; }
      if (x.k === 'L' && seenC.has(kc)) { note('فصل بحصتين في خانة: ' + x.c + ' ' + U.dayName(x.d) + ' ح' + (x.p + 1)); continue; }
      seenT.add(kt); if (x.k === 'L') seenC.add(kc); out.push(x);
    }
    for (const [k, n] of Object.entries(miss)) notes.push(k + (n > 1 ? ' × ' + n : ''));
    return { cells: out, notes };
  }
  async function readRows(file) {
    if (/\.csv$/i.test(file.name)) return csvRows((await file.text()).replace(/^﻿/, ''));
    const ExcelJS = await TU.xlsx.lib(); const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
    const ws = wb.worksheets.find((w) => clean(w.name) === 'تصدير_الجدول') || wb.worksheets[0];
    const rows = []; ws.eachRow({ includeEmpty: false }, (row) => { const v = []; row.eachCell({ includeEmpty: true }, (c, j) => { v[j - 1] = TU.xlsx.cellText(c); }); rows.push(Array.from(v, (x) => x || '')); });
    return rows;
  }
  function csvRows(t) {
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) { const ch = t[i];
      if (q) { if (ch === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
      else if (ch === '"') q = true; else if (ch === ',') { row.push(f); f = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += ch; }
    if (f || row.length) { row.push(f); rows.push(row); }
    return rows;
  }
  TU.parseFlat = parseFlat; TU.csvRows = csvRows;
  async function importScreen(given) {
    const inp = U.$('pickFlat') || (() => { const x = h('input', { type: 'file', id: 'pickFlat', accept: '.csv,.xlsx', class: 'hidden' }); document.body.append(x); return x; })();
    inp.value = ''; const file = given || await new Promise((ok) => { inp.onchange = () => ok(inp.files[0] || null); inp.click(); }); if (!file) return;
    let res; try { res = parseFlat(await readRows(file)); } catch (e) { return U.toast('تعذّر: ' + (e.message || e)); }
    const lessons = res.cells.filter((x) => x.k === 'L').length; const need = Object.values(TTM.teacherLoads(M())).reduce((a, x) => a + x, 0);
    U.$('view').replaceChildren(U.card('استيراد جدول: ' + file.name,
      h('p', {}, lessons + ' حصة من ' + need + ' مطلوبة · ' + res.cells.filter((x) => x.k === 'M').length + ' خانة اجتماع'),
      U.msgs([], res.notes.slice(0, 40), 'كل الصفوف عُرفت.'),
      h('div', { class: 'row' }, U.twoTap(h('button', { type: 'button', disabled: !lessons }, 'اعتماد (يحل محل الجدول الحالي)'), 'تأكيد', async () => {
        try {
          const e = await TU.engine.evaluate(res.cells); const m = M();
          if (m.result && m.result.cells) m.history = [{ at: m.result.at, total: m.result.total, label: m.result.label }].concat(m.history || []).slice(0, 10);
          m.result = { cells: res.cells, at: new Date().toISOString(), label: 'مستورد: ' + file.name, seed: 0, candidates: [], meetingLabels: {}, base: e.total };
          setResult(res.cells, e); m.log = []; U.change(); U.S.tab = 'tables'; U.render(); U.toast('اعتُمد الجدول المستورد (احفظ)');
        } catch (err) { U.toast('تعذّر: ' + (err.message || err)); }
      }), h('button', { type: 'button', class: 'ghost', onclick: () => U.render() }, 'إلغاء'))));
  }

  // ---------- الأوقات الخاصة ----------
  // school.timings: [{ name, times:[{from,to}] }]؛ U.S.timing = رقم المختار للطباعة والعرض (فارغ = الأوقات المعتادة)
  function timesNow() { const s = M().school; const i = U.S.timing; return (i !== '' && i != null && s.timings && s.timings[i]) ? s.timings[i].times : s.times; }
  function timingsCard() {
    const m = M(), s = m.school; s.timings = s.timings || []; const P = num(s.periods, 7);
    const box = h('div');
    s.timings.forEach((tm, i) => {
      tm.times = tm.times || [];
      const tb = h('tbody'); for (let p = 0; p < P; p++) { tm.times[p] = tm.times[p] || { from: '', to: '' }; tb.append(h('tr', {}, h('td', {}, U.ordinal(p)), h('td', {}, U.input(tm.times[p], 'from', { type: 'time' })), h('td', {}, U.input(tm.times[p], 'to', { type: 'time' })))); }
      box.append(h('details', { class: 'fold' }, h('summary', {}, tm.name || 'بلا اسم'), h('div', { class: 'row' }, h('span', {}, 'الاسم:'), U.input(tm, 'name', { onchange: () => U.render() }),
        U.twoTap(h('button', { type: 'button', class: 'danger small' }, 'حذف'), 'تأكيد', () => { s.timings.splice(i, 1); U.S.timing = ''; U.change(); U.render(); })),
        h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'الحصة'), h('th', {}, 'من'), h('th', {}, 'إلى'))), tb)));
    });
    const sel = { v: U.S.timing == null ? '' : String(U.S.timing) };
    return U.card('الأوقات الخاصة', h('p', { class: 'lead' }, 'أوقات أخرى للحصص (يوم مختصر، رمضان، اختبارات) تُطبع بدل المعتادة دون تغيير الجدول.'), box,
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'ghost', onclick: () => { s.timings.push({ name: 'أوقات خاصة ' + (s.timings.length + 1), times: (s.times || []).map((x) => Object.assign({}, x)) }); U.change(); U.render(); } }, '+ أوقات خاصة'),
        s.timings.length ? [h('span', {}, 'الأوقات في الطباعة والعرض:'), U.select(sel, 'v', [['', 'المعتادة']].concat(s.timings.map((t, i) => [String(i), t.name || 'بلا اسم'])), { blank: false, onchange: () => { U.S.timing = sel.v === '' ? '' : Number(sel.v); U.render(); } })] : null));
  }

  TU.edit = { apply, undo, cellEditor, logCard, importScreen, timingsCard, timesNow };
})();
