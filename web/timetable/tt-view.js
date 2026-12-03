// الجداول المولَّدة: جدول فصل، جدول معلم، والجدولان الشاملان (المعلمون، الفصول)، والتبديل اليدوي بفحص التعارض
// وقياس الأثر بالمحرك وسجل التبديلات والتراجع؛ ثم التقارير (الكسور، العدالة، الحمل).
(function () {
  const U = window.TU, h = U.h;
  const M = () => U.S.m;
  const short = (s) => String(s || '').replace(/^(اللغة|التربية)\s+/, '');
  const meetLabel = (key) => { const r = M().result; if (!r || !r.meetingLabels) return key; for (const [l, k] of Object.entries(r.meetingLabels)) if (k === key) return l; return key || 'اجتماع'; };
  TU.meetLabel = meetLabel;
  const breakAfter = (p) => { const s = M().school; return p > 0 && (p === TTM.num(s.break1) || p === TTM.num(s.break2)); };

  function headRow(first) {
    const s = M().school; const P = TTM.num(s.periods, 7);
    return h('tr', {}, h('th', { style: 'width:80px' }, first), ...Array.from({ length: P }, (_, p) => h('th', { class: breakAfter(p) ? 'brk' : '' }, U.ordinal(p),
      s.times && s.times[p] && s.times[p].from ? h('div', { style: 'font-weight:400;font-size:11px' }, s.times[p].from + '–' + (s.times[p].to || '')) : null)));
  }
  // جدول فصل: الأيام × الحصص، والخانة مادة ومعلم. opt.edit: { sel, onCell }
  function classGrid(cls, opt = {}) {
    const m = M(), r = m.result; const P = TTM.num(m.school.periods, 7);
    const at = {}; for (const x of r.cells) if (x.k === 'L' && x.c === cls) at[x.d + '|' + x.p] = x;
    const tb = h('tbody');
    m.school.days.forEach((dn, d) => tb.append(h('tr', {}, h('th', {}, dn), ...Array.from({ length: P }, (_, p) => {
      const x = at[d + '|' + p]; const td = h('td', { class: (breakAfter(p) ? 'brk ' : '') + (opt.edit ? 'edit' : '') },
        x ? [h('span', { class: 's' }, short(x.s)), h('span', { class: 'w' }, U.teacherName(x.t))] : '');
      if (opt.edit) { const k = opt.edit.mark && opt.edit.mark(d, p); if (k) td.classList.add(k); td.addEventListener('click', () => opt.edit.onCell(d, p)); }
      return td; }))));
    return h('table', { class: 'tt' }, h('thead', {}, headRow('اليوم')), tb);
  }
  function teacherGrid(id) {
    const m = M(), r = m.result; const P = TTM.num(m.school.periods, 7);
    const at = {}; for (const x of r.cells) if (x.t === id) at[x.d + '|' + x.p] = x;
    const tb = h('tbody');
    m.school.days.forEach((dn, d) => tb.append(h('tr', {}, h('th', {}, dn), ...Array.from({ length: P }, (_, p) => {
      const x = at[d + '|' + p];
      if (!x) return h('td', { class: breakAfter(p) ? 'brk' : '' }, '');
      if (x.k === 'M') return h('td', { class: 'meet ' + (breakAfter(p) ? 'brk' : '') }, h('span', { class: 's' }, meetLabel(x.m)));
      return h('td', { class: breakAfter(p) ? 'brk' : '' }, h('span', { class: 's' }, x.c), h('span', { class: 'w' }, short(x.s)));
    }))));
    return h('table', { class: 'tt' }, h('thead', {}, headRow('اليوم')), tb);
  }
  // الشامل للمعلمين: صف لكل معلم (بترتيب الأقسام)، والأعمدة يوم × حصة (مثل ورقة «جدول المعلّمين»)
  function masterTeachers() {
    const m = M(), r = m.result; const P = TTM.num(m.school.periods, 7), D = m.school.days.length;
    const at = {}; for (const x of r.cells) at[x.t + '|' + x.d + '|' + x.p] = x;
    const order = TTM.deptsUsed(m);
    const ts = m.teachers.slice().sort((a, b) => order.indexOf(a.dept) - order.indexOf(b.dept));
    const h1 = h('tr', {}, h('th', { rowspan: 2 }, 'المعلم'), ...m.school.days.map((dn) => h('th', { colspan: P }, dn)));
    const h2 = h('tr', {}, ...Array.from({ length: D * P }, (_, i) => h('th', {}, (i % P) + 1)));
    const tb = h('tbody');
    for (const t of ts) tb.append(h('tr', {}, h('td', { class: 'nm' }, t.short), ...Array.from({ length: D * P }, (_, i) => {
      const x = at[t.id + '|' + Math.floor(i / P) + '|' + (i % P)];
      return x ? (x.k === 'M' ? h('td', { class: 'meet', title: meetLabel(x.m) }, 'اج') : h('td', { title: x.s }, x.c)) : h('td', {}, '');
    })));
    return h('table', { class: 'master' }, h('thead', {}, h1, h2), tb);
  }
  function masterClasses() {
    const m = M(), r = m.result; const P = TTM.num(m.school.periods, 7), D = m.school.days.length;
    const at = {}; for (const x of r.cells) if (x.k === 'L') at[x.c + '|' + x.d + '|' + x.p] = x;
    const h1 = h('tr', {}, h('th', { rowspan: 2 }, 'الفصل'), ...m.school.days.map((dn) => h('th', { colspan: P }, dn)));
    const h2 = h('tr', {}, ...Array.from({ length: D * P }, (_, i) => h('th', {}, (i % P) + 1)));
    const tb = h('tbody');
    for (const c of m.classes) tb.append(h('tr', {}, h('td', { class: 'nm' }, c.name), ...Array.from({ length: D * P }, (_, i) => {
      const x = at[c.name + '|' + Math.floor(i / P) + '|' + (i % P)];
      return x ? h('td', { title: U.teacherName(x.t) }, short(x.s).slice(0, 8)) : h('td', {}, '');
    })));
    return h('table', { class: 'master' }, h('thead', {}, h1, h2), tb);
  }
  TU.grids = { classGrid, teacherGrid, masterTeachers, masterClasses, short };

  // ---------- التبديل ----------
  let busy = false;
  async function applySwap(a, b) {
    const m = M(); if (busy) return; busy = true;
    const chk = TTM.swapCheck(m.result.cells, a, b, m);
    if (!chk.ok) { busy = false; U.toast('لا يصح: ' + chk.clashes.join('، ')); return; }
    const cells = TTM.swapApply(m.result.cells, a, b);
    U.toast('يقيس المحرك أثر التبديل…');
    try {
      const e = await TU.engine.evaluate(cells);
      const before = m.result.total;
      const desc = (x, pos) => (x ? short(x.s) + ' (' + U.teacherName(x.t) + ')' : 'فارغة') + ' ' + U.dayName(pos.d) + ' ح' + (pos.p + 1);
      m.log = m.log || []; m.log.push({ at: new Date().toISOString(), c: a.c, a: { d: a.d, p: a.p }, b: { d: b.d, p: b.p }, text: desc(chk.A, a) + ' ⇄ ' + desc(chk.B, b), before, after: e.total });
      Object.assign(m.result, { cells, total: e.total, breaks: e.breaks, soft: e.soft, summary: e.summary, records: e.records, fairness: e.fairness, load: e.load });
      U.change(); U.toast('بُدّل ✓ الثمن ' + before + ' ← ' + e.total + ' (' + (e.total - before > 0 ? '+' : '') + (e.total - before) + ')');
    } catch (err) { U.toast('تعذّر: ' + (err.message || err)); }
    busy = false; U.S.sel = null; U.render();
  }
  async function undo() {
    const m = M(); const last = (m.log || [])[m.log.length - 1]; if (!last || busy) return; busy = true;
    const cells = TTM.swapApply(m.result.cells, { c: last.c, d: last.b.d, p: last.b.p }, { c: last.c, d: last.a.d, p: last.a.p });
    try { const e = await TU.engine.evaluate(cells); Object.assign(m.result, { cells, total: e.total, breaks: e.breaks, soft: e.soft, summary: e.summary, records: e.records, fairness: e.fairness, load: e.load }); m.log.pop(); U.change(); U.toast('تُراجع ✓'); }
    catch (err) { U.toast('تعذّر: ' + (err.message || err)); }
    busy = false; U.render();
  }


  U.addTab('tables', 'الجداول', (v) => {
    const m = M();
    if (!m.result) { v.append(U.card('الجداول', h('p', {}, 'لا جدول بعد: ولّده من «التوليد».'))); return; }
    const f = U.S.vf = U.S.vf || { mode: 'class', cls: m.classes[0] && m.classes[0].name, t: m.teachers[0] && m.teachers[0].id, edit: false };
    const modes = [['class', 'جدول فصل'], ['teacher', 'جدول معلم'], ['mt', 'الشامل للمعلمين'], ['mc', 'الشامل للفصول']];
    const bar = h('div', { class: 'row' }, U.select(f, 'mode', modes, { blank: false, onchange: () => { U.S.sel = null; U.render(); } }));
    if (f.mode === 'class') bar.append(U.select(f, 'cls', m.classes.map((c) => c.name), { blank: false, onchange: () => { U.S.sel = null; U.render(); } }),
      h('label', { style: 'display:flex;gap:6px;align-items:center;margin:0' }, U.check(f, 'edit', { onchange: () => { U.S.sel = null; U.render(); } }), 'وضع التبديل'));
    if (f.mode === 'teacher') bar.append(U.select(f, 't', m.teachers.map((t) => [t.id, t.short + ' — ' + t.dept]), { blank: false, onchange: () => U.render() }));
    let body;
    if (f.mode === 'class') {
      const sel = U.S.sel;
      const edit = f.edit ? {
        mark: (d, p) => { if (!sel) return ''; if (sel.d === d && sel.p === p) return 'sel'; return TTM.swapCheck(m.result.cells, { c: f.cls, d: sel.d, p: sel.p }, { c: f.cls, d, p }, m).ok ? 'can' : 'no'; },
        onCell: (d, p) => { if (!sel) { U.S.sel = { d, p }; U.render(); } else if (sel.d === d && sel.p === p) { U.S.sel = null; U.render(); } else applySwap({ c: f.cls, d: sel.d, p: sel.p }, { c: f.cls, d, p }); },
      } : null;
      body = h('div', {}, f.edit ? h('p', { class: 'desc' }, sel ? 'اختر الخانة التي تُبدَّل بها: الخضراء ممكنة، والحمراء فيها تعارض معلم.' : 'اضغط حصة لتبديلها بحصة أخرى في الفصل نفسه، أو بخانة فارغة.') : null,
        h('div', { class: 'scroll' }, classGrid(f.cls, { edit })));
    } else if (f.mode === 'teacher') body = h('div', { class: 'scroll' }, teacherGrid(f.t));
    else body = h('div', { class: 'scroll', style: 'max-height:75vh' }, f.mode === 'mt' ? masterTeachers() : masterClasses());
    v.append(U.card('الجداول', bar, h('p', { class: 'desc' }, 'الثمن الحالي: ' + m.result.total + ((m.log || []).length ? ' · بعد ' + m.log.length + ' تبديل (الثمن عند التوليد ' + m.result.base + ')' : '')), body));
    if ((m.log || []).length) {
      const rows = m.log.map((x) => h('tr', {}, h('td', {}, new Date(x.at).toLocaleString('ar-KW-u-nu-latn')), h('td', {}, x.c), h('td', {}, x.text), h('td', {}, x.before), h('td', {}, x.after)));
      const tbl = h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['الوقت', 'الفصل', 'التبديل', 'الثمن قبل', 'بعد'].map((x) => h('th', {}, x)))), h('tbody', {}, rows));
      v.append(U.card('سجل التبديلات', h('div', { class: 'scroll' }, tbl), h('div', { class: 'row' }, h('button', { type: 'button', class: 'ghost', onclick: undo }, 'تراجع عن آخر تبديل'))));
    }
  });

  // ---------- التقارير ----------
  U.addTab('reports', 'التقارير', (v) => {
    const m = M(), r = m.result;
    if (!r) { v.append(U.card('التقارير', h('p', {}, 'لا جدول بعد.'))); return; }
    v.append(U.card('ملخص الكسور', h('p', { class: 'lead' }, 'الكسر: قيد مرن لم يُستوفَ أو تفضيل فات، بوزنه في المحرك. الأوزان الكبيرة أولًا.'),
      h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['النوع', 'العدد', 'الوزن'].map((x) => h('th', {}, x)))),
        h('tbody', {}, (r.summary || []).map((s) => h('tr', { style: 'cursor:pointer', onclick: () => { U.S.rtype = s.type; U.render(); } }, h('td', {}, s.label), h('td', {}, s.count), h('td', {}, s.weight))))))));
    const typ = U.S.rtype; const recs = (r.records || []).filter((x) => !typ || x.type === typ);
    v.append(U.card('تفاصيل الكسور' + (typ ? ': ' + (r.summary.find((s) => s.type === typ) || {}).label : ''),
      typ ? h('button', { type: 'button', class: 'ghost small', onclick: () => { U.S.rtype = null; U.render(); } }, 'كل الأنواع') : null,
      h('div', { class: 'scroll', style: 'max-height:55vh' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['النوع', 'المعلم/القسم', 'الموضع', 'الوزن'].map((x) => h('th', {}, x)))),
        h('tbody', {}, recs.slice(0, 600).map((x) => h('tr', {}, h('td', {}, x.label), h('td', {}, x.t ? U.teacherName(x.t) : x.who), h('td', {}, x.where), h('td', {}, x.weight))))))));
    const fl = (r.fairness || []).filter((x) => x.flags && x.flags.length);
    v.append(U.card('العدالة بين معلمي القسم', h('p', { class: 'lead' }, 'من خرج عن متوسط قسمه في الحصص الأخيرة أو الأولى أو الفجوات أو فارق الأيام.'),
      fl.length ? h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['المعلم', 'القسم', 'الأخيرة', 'الأولى', 'الفجوات', 'فارق الأيام', 'الملاحظة'].map((x) => h('th', {}, x)))),
        h('tbody', {}, fl.map((x) => h('tr', {}, h('td', {}, U.teacherName(x.t)), h('td', {}, x.department), h('td', {}, x.sevenths), h('td', {}, x.firsts), h('td', {}, x.gaps), h('td', {}, x.spread), h('td', {}, x.flags.join('، '))))))) : h('p', { class: 'desc' }, 'لا خروج ملحوظ عن متوسط الأقسام.')));
    const bad = (r.load || []).filter((x) => !x.ok);
    v.append(U.card('حمل المعلمين', bad.length ? U.msgs(bad.map((x) => U.teacherName(x.t) + ': المطلوب ' + x.required + ' والموضوع ' + x.placed)) : U.msgs([], [], 'كل معلم وُضعت حصصه كاملة.')));
  });
})();
