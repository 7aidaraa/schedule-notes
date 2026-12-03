// شاشات إدخال البيانات: المدرسة، المواد والأقسام، الفصول (والمقرر)، المعلمون، الميزانيات (التوزيع).
// كل حقل يكتب في النموذج مباشرة ويعلّم «تغييرات غير محفوظة»؛ والحفظ بزر «حفظ» في الشريط.
(function () {
  const U = window.TU, h = U.h;
  const M = () => U.S.m;
  const rerender = () => U.render();

  // ---------- إعادة التسمية تسري على كل ما يشير إلى الاسم ----------
  function renameSubject(oldN, newN) {
    const m = M(); if (!oldN || oldN === newN) return;
    for (const c of m.classes) if (c.periods && oldN in c.periods) { c.periods[newN] = c.periods[oldN]; delete c.periods[oldN]; }
    for (const k of Object.keys(m.assign)) { const [c, s] = k.split('|'); if (s === oldN) { m.assign[c + '|' + newN] = m.assign[k]; delete m.assign[k]; } }
    for (const t of m.teachers) { if (t.subject === oldN) t.subject = newN; if (t.subject2 === oldN) t.subject2 = newN; }
    for (const r of m.rules) if (r.tt === TTV.targetKeys.SUBJECT && r.target === oldN) r.target = newN;
  }
  function renameDept(oldN, newN) {
    const m = M(); if (!oldN || oldN === newN) return;
    for (const s of m.subjects) if (s.dept === oldN) s.dept = newN;
    for (const t of m.teachers) if (t.dept === oldN) t.dept = newN;
  }
  function renameClass(oldN, newN) {
    const m = M(); if (!oldN || oldN === newN) return;
    for (const k of Object.keys(m.assign)) { const [c, s] = k.split('|'); if (c === oldN) { m.assign[newN + '|' + s] = m.assign[k]; delete m.assign[k]; } }
    if (m.result) for (const x of m.result.cells) if (x.c === oldN) x.c = newN;
  }
  function renameTeacher(oldN, newN) {
    const m = M(); if (!oldN || oldN === newN) return;
    for (const r of m.rules) { if (r.tt === TTV.targetKeys.TEACHER && r.target === oldN) r.target = newN; if (r.pattern === oldN) r.pattern = newN; if (r.type === 'ربط السابعات' && r.value === oldN) r.value = newN; }
  }
  TU.rename = { renameSubject, renameDept, renameClass, renameTeacher };
  const renamed = (obj, key, fn, opt = {}) => { const el = U.input(obj, key, opt); let before = obj[key]; el.addEventListener('focus', () => { before = obj[key]; }); el.addEventListener('change', () => { fn(before, obj[key]); before = obj[key]; }); return el; };

  // ---------- 1. المدرسة ----------
  U.addTab('school', 'المدرسة', (v) => {
    const m = M(), s = m.school;
    const v1 = TTM.validate(m);
    v.append(U.card('بيانات المدرسة',
      h('p', { class: 'lead' }, 'تظهر في رأس الجداول المطبوعة والمصدَّرة وحدها. تُحفظ في هذا المتصفح، ولا تُرسل إلى أي خادم.'),
      h('div', { class: 'grid2' },
        h('div', {}, h('label', {}, 'اسم المدرسة'), U.input(s, 'name', { onchange: () => U.render() })),
        h('div', {}, h('label', {}, 'العام الدراسي'), U.input(s, 'year', { placeholder: '2026/2027' })),
        h('div', {}, h('label', {}, 'الجهة (الوزارة)'), U.input(s, 'ministry')),
        h('div', {}, h('label', {}, 'المنطقة التعليمية'), U.input(s, 'area')))));
    // الدوام
    const days = h('div', { class: 'row' });
    const ALL = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
    for (const d of ALL) {
      const cb = h('input', { type: 'checkbox', checked: s.days.includes(d) });
      cb.addEventListener('change', () => { const set = new Set(s.days); cb.checked ? set.add(d) : set.delete(d); s.days = ALL.filter((x) => set.has(x)); U.change(); U.render(); });
      days.append(h('label', { style: 'display:flex;gap:6px;align-items:center;margin:0;font-weight:400' }, cb, d));
    }
    const per = U.input(s, 'periods', { type: 'number', min: 2, max: 10, onchange: () => U.render() });
    v.append(U.card('الدوام',
      h('label', {}, 'أيام الدوام'), days,
      h('div', { class: 'grid2' },
        h('div', {}, h('label', {}, 'عدد الحصص اليومية'), per),
        h('div', {}, h('label', {}, 'مدة الحصة بالدقائق'), U.input(s, 'minutes', { type: 'number', min: 20, max: 90 })),
        h('div', {}, h('label', {}, 'الفرصة الأولى بعد الحصة (0 = لا فرصة)'), U.input(s, 'break1', { type: 'number', min: 0, max: 9 })),
        h('div', {}, h('label', {}, 'الفرصة الثانية بعد الحصة (0 = لا فرصة)'), U.input(s, 'break2', { type: 'number', min: 0, max: 9 }))),
      h('p', { class: 'desc' }, 'خانات الأسبوع لكل فصل: ' + TTM.weekTotal(m) + ' حصة.')));
    // أوقات الحصص (للطباعة)
    const tb = h('tbody');
    s.times = s.times || [];
    for (let p = 0; p < TTM.num(s.periods, 7); p++) {
      s.times[p] = s.times[p] || { from: '', to: '' };
      tb.append(h('tr', {}, h('td', {}, U.ordinal(p)), h('td', {}, U.input(s.times[p], 'from', { type: 'time' })), h('td', {}, U.input(s.times[p], 'to', { type: 'time' }))));
    }
    v.append(U.card('أوقات الحصص', h('p', { class: 'lead' }, 'اختيارية: تُطبع تحت رقم الحصة في الجداول.'),
      h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'الحصة'), h('th', {}, 'من'), h('th', {}, 'إلى'))), tb))));
    // ملخص الجاهزية
    v.append(U.card('جاهزية البيانات للتوليد',
      h('div', {}, h('span', { class: 'stat' }, h('b', {}, m.subjects.length), h('span', {}, 'مادة')), h('span', { class: 'stat' }, h('b', {}, m.classes.length), h('span', {}, 'فصل')),
        h('span', { class: 'stat' }, h('b', {}, m.teachers.length), h('span', {}, 'معلم')), h('span', { class: 'stat' }, h('b', {}, m.rules.length), h('span', {}, 'قيد'))),
      U.msgs(v1.err, v1.warn.slice(0, 30), 'البيانات مكتملة: انتقل إلى «التوليد».'),
      v1.warn.length > 30 ? h('p', { class: 'desc' }, '… و' + (v1.warn.length - 30) + ' تنبيها آخر') : null,
      !m.teachers.length ? h('div', { class: 'row' },
        h('button', { type: 'button', class: 'ghost', onclick: () => TU.fileAction('demo') }, 'جرّب بمدرسة تجريبية'),
        h('button', { type: 'button', class: 'ghost', onclick: () => TU.fileAction('xlsxIn') }, 'استيراد من Excel'),
        h('button', { type: 'button', class: 'ghost', onclick: () => TU.fileAction('xlsxBlank') }, 'تنزيل قالب Excel فارغ')) : null));
  }, () => { const v = TTM.validate(M()); return v.err.length ? '!' : ''; });

  // ---------- 2. المواد والأقسام ----------
  U.addTab('subjects', 'المواد والأقسام', (v) => {
    const m = M();
    U.datalist('dlDepts', TTM.deptsUsed(m));
    const tb = h('tbody');
    m.subjects.forEach((s, i) => {
      const del = U.twoTap(h('button', { type: 'button', class: 'danger small' }, 'حذف'), 'تأكيد الحذف', () => {
        m.subjects.splice(i, 1); for (const c of m.classes) delete c.periods[s.name];
        for (const k of Object.keys(m.assign)) if (k.endsWith('|' + s.name)) delete m.assign[k];
        U.change(); rerender(); });
      tb.append(h('tr', {},
        h('td', {}, renamed(s, 'name', renameSubject)),
        h('td', {}, renamed(s, 'dept', (a, b) => { if (!m.depts.some((d) => d.name === b)) m.depts.push({ name: b, noLast: false, lastPriority: false }); }, { list: 'dlDepts' })),
        h('td', { class: 'num' }, U.input(s, 'lab', { type: 'number', min: 0, max: 20 })),
        h('td', {}, U.check(s, 'tail')),
        h('td', {}, del)));
    });
    v.append(U.card('المواد',
      h('p', { class: 'lead' }, '«سعة المختبر»: عدد الفصول التي تدرس المادة في الوقت نفسه (مختبر أو صالة أو قاعة)، و0 = بلا حد. «نشاط»: تُجذب حصصها إلى آخر اليوم.'),
      h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['المادة', 'القسم', 'سعة المختبر', 'نشاط', ''].map((x) => h('th', {}, x)))), tb)),
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => { m.subjects.push({ name: 'مادة ' + (m.subjects.length + 1), dept: '', lab: 0, tail: false }); U.change(); rerender(); } }, '+ مادة'))));
    // الأقسام
    for (const d of TTM.deptsUsed(m)) if (!m.depts.some((x) => x.name === d)) m.depts.push({ name: d, noLast: false, lastPriority: false });
    const db = h('tbody');
    m.depts.forEach((d, i) => {
      const used = m.subjects.some((s) => s.dept === d.name) || m.teachers.some((t) => t.dept === d.name);
      const del = used ? h('span', { class: 'desc' }, 'مستعمل') : U.twoTap(h('button', { type: 'button', class: 'danger small' }, 'حذف'), 'تأكيد', () => { m.depts.splice(i, 1); U.change(); rerender(); });
      const nm = U.input(d, 'name'); let before = d.name; nm.addEventListener('focus', () => { before = d.name; }); nm.addEventListener('change', () => { renameDept(before, d.name); before = d.name; });
      db.append(h('tr', {}, h('td', {}, nm), h('td', {}, U.check(d, 'noLast')), h('td', {}, U.check(d, 'lastPriority')),
        h('td', {}, m.teachers.filter((t) => t.dept === d.name).length), h('td', {}, del)));
    });
    v.append(U.card('الأقسام',
      h('p', { class: 'lead' }, '«ممنوع من الأخيرة»: لا تقع مواد القسم في آخر حصة. «أولوية للأخيرة الثانية»: معلموه أولى بتحمّل حصة أخيرة ثانية حين تلزم.'),
      h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['القسم', 'ممنوع من الأخيرة', 'أولوية للأخيرة الثانية', 'المعلمون', ''].map((x) => h('th', {}, x)))), db)),
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => { m.depts.push({ name: 'قسم ' + (m.depts.length + 1), noLast: false, lastPriority: false }); U.change(); rerender(); } }, '+ قسم'))));
  }, () => M().subjects.length || '');

  // ---------- 3. الفصول والمقرر ----------
  U.addTab('classes', 'الفصول', (v) => {
    const m = M(); const subs = m.subjects.map((s) => s.name); const total = TTM.weekTotal(m);
    U.datalist('dlGrades', m.classes.map((c) => c.grade)); U.datalist('dlTracks', m.classes.map((c) => c.track));
    const head = h('tr', {}, h('th', {}, 'الفصل'), h('th', {}, 'الصف'), h('th', {}, 'المسار'), h('th', {}, 'الطلاب'), ...subs.map((s) => h('th', { title: s }, s)), h('th', {}, 'المجموع'), h('th', {}, ''));
    const tb = h('tbody');
    m.classes.forEach((c, i) => {
      c.periods = c.periods || {};
      const sum = () => subs.reduce((a, s) => a + TTM.num(c.periods[s]), 0);
      const tot = h('td', {}, h('span', { class: 'pill ' + (sum() > total ? 'err' : sum() === total ? 'ok' : 'warn') }, sum() + '/' + total));
      const cells = subs.map((s) => { const inp = U.input(c.periods, s, { type: 'number', min: 0, max: 20 }); inp.addEventListener('change', () => { if (!c.periods[s]) delete c.periods[s]; const n = sum(); tot.firstChild.textContent = n + '/' + total; tot.firstChild.className = 'pill ' + (n > total ? 'err' : n === total ? 'ok' : 'warn'); }); return h('td', { class: 'num' }, inp); });
      const copy = i > 0 ? h('button', { type: 'button', class: 'ghost small', title: 'انسخ حصص الفصل السابق', onclick: () => { c.periods = Object.assign({}, m.classes[i - 1].periods); U.change(); rerender(); } }, '⤓') : '';
      const del = U.twoTap(h('button', { type: 'button', class: 'danger small' }, '✕'), 'تأكيد', () => { m.classes.splice(i, 1); for (const k of Object.keys(m.assign)) if (k.startsWith(c.name + '|')) delete m.assign[k]; U.change(); rerender(); });
      tb.append(h('tr', {}, h('td', {}, renamed(c, 'name', renameClass)), h('td', {}, U.input(c, 'grade', { list: 'dlGrades' })), h('td', {}, U.input(c, 'track', { list: 'dlTracks', placeholder: 'اختياري' })),
        h('td', { class: 'num' }, U.input(c, 'students', { type: 'number', min: 0 })), ...cells, tot, h('td', {}, copy, ' ', del)));
    });
    // إضافة صف بعدة فصول
    const add = { grade: '', track: '', count: 1, prefix: '' };
    v.append(U.card('الفصول وحصصها الأسبوعية (المقرر)',
      h('p', { class: 'lead' }, 'سطر لكل فصل: صفه ومساره (اختياري، مثل علمي/أدبي) وعدد حصص كل مادة في الأسبوع. ⤓ ينسخ حصص الفصل الذي فوقه.'),
      h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, head), tb)),
      h('div', { class: 'row' },
        h('span', {}, 'أضف صفا:'), U.input(add, 'grade', { placeholder: 'الصف (مثل العاشر)', list: 'dlGrades' }), U.input(add, 'track', { placeholder: 'المسار (اختياري)', list: 'dlTracks' }),
        U.input(add, 'prefix', { placeholder: 'بادئة الاسم (مثل 10)' }), U.input(add, 'count', { type: 'number', min: 1, max: 30 }),
        h('button', { type: 'button', onclick: () => {
          if (!add.grade) return U.toast('اكتب اسم الصف');
          const pre = add.prefix || add.grade; const last = [...m.classes].reverse().find((c) => c.grade === add.grade && (c.track || '') === (add.track || ''));
          for (let k = 1; k <= Math.max(1, TTM.num(add.count, 1)); k++) {
            let name = pre + (add.track ? ' ' + add.track : '') + '/' + k; let j = k; while (m.classes.some((c) => c.name === name)) name = pre + (add.track ? ' ' + add.track : '') + '/' + (++j + 0);
            m.classes.push({ name, grade: add.grade, track: add.track, students: 25, periods: last ? Object.assign({}, last.periods) : {} });
          }
          U.change(); rerender(); } }, 'إضافة الفصول'))));
  }, () => M().classes.length || '');

  // ---------- 4. المعلمون ----------
  U.addTab('teachers', 'المعلمون', (v) => {
    const m = M(); const loads = TTM.teacherLoads(m); const subs = m.subjects.map((s) => s.name);
    const f = U.S.tf = U.S.tf || { q: '', dept: '' };
    const filter = h('div', { class: 'row' }, h('span', {}, 'تصفية:'), U.select(f, 'dept', TTM.deptsUsed(m), { blank: 'كل الأقسام', onchange: rerender }), U.input(f, 'q', { placeholder: 'بحث بالاسم', onchange: rerender }));
    const tb = h('tbody');
    const cats = TTV.categories;
    m.teachers.forEach((t, i) => {
      if (f.dept && t.dept !== f.dept) return; if (f.q && !(t.name + ' ' + t.short).includes(f.q)) return;
      const del = U.twoTap(h('button', { type: 'button', class: 'danger small' }, '✕'), 'تأكيد', () => {
        m.teachers.splice(i, 1); for (const k of Object.keys(m.assign)) if (m.assign[k] === t.id) delete m.assign[k];
        m.rules = m.rules.filter((r) => !(r.tt === TTV.targetKeys.TEACHER && r.target === t.short)); U.change(); rerender(); });
      const ld = loads[t.id] || 0; const q = TTM.num(t.quota);
      tb.append(h('tr', {}, h('td', {}, U.input(t, 'name')), h('td', {}, renamed(t, 'short', renameTeacher)),
        h('td', {}, U.select(t, 'subject', subs)), h('td', {}, U.select(t, 'subject2', subs)), h('td', {}, U.select(t, 'dept', TTM.deptsUsed(m))),
        h('td', {}, U.select(t, 'category', cats, { blank: false })), h('td', {}, U.input(t, 'wing', { list: 'dlWings', placeholder: '—' })), h('td', {}, U.check(t, 'wingSup')),
        h('td', { class: 'num' }, U.input(t, 'quota', { type: 'number', min: 0 })),
        h('td', {}, h('span', { class: 'pill ' + (q && ld !== q ? 'warn' : 'ok') }, ld)), h('td', {}, U.input(t, 'notes')), h('td', {}, del)));
    });
    U.datalist('dlWings', m.teachers.map((t) => t.wing));
    v.append(U.card('المعلمون', h('p', { class: 'lead' }, '«اسم الشهرة» هو الاسم في الجداول والقيود (فريد). «الفئة» تحدد ما يخصه من قيود الحصة الأولى والأخيرة. «النصاب» المطلوب للمقارنة، و«الفعلي» من التوزيع.'),
      filter, h('div', { class: 'scroll', style: 'max-height:70vh' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['الاسم الكامل', 'اسم الشهرة', 'المادة', 'مادة ثانية', 'القسم', 'الفئة', 'الجناح', 'مشرف جناح', 'النصاب', 'الفعلي', 'ملاحظات', ''].map((x) => h('th', {}, x)))), tb)),
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => {
        let n = m.teachers.length + 1; while (m.teachers.some((t) => t.short === 'معلم ' + n)) n++;
        m.teachers.push({ id: U.uid(), name: '', short: 'معلم ' + n, subject: f.dept ? (m.subjects.find((s) => s.dept === f.dept) || {}).name || '' : '', subject2: '', dept: f.dept || '', category: cats[cats.length - 1], wing: '', wingSup: false, email: '', notes: '', quota: '' });
        U.change(); rerender(); } }, '+ معلم'))));
  }, () => M().teachers.length || '');

  // ---------- 5. الميزانيات (التوزيع) ----------
  U.addTab('budget', 'الميزانيات', (v) => {
    const m = M(); const loads = TTM.teacherLoads(m);
    const f = U.S.bf = U.S.bf || { dept: TTM.deptsUsed(m)[0] || '' };
    // ملخص الأقسام (مثل «حمل المعلمين» في الشيت)
    const sb = h('tbody');
    let all = [0, 0, 0];
    for (const d of TTM.deptsUsed(m)) {
      const ts = m.teachers.filter((t) => t.dept === d); const req = ts.reduce((a, t) => a + TTM.num(t.quota), 0); const act = ts.reduce((a, t) => a + (loads[t.id] || 0), 0);
      const need = m.classes.reduce((a, c) => a + m.subjects.filter((s) => s.dept === d).reduce((x, s) => x + TTM.num(c.periods[s.name]), 0), 0);
      const empty = m.classes.reduce((a, c) => a + m.subjects.filter((s) => s.dept === d && TTM.num(c.periods[s.name]) && !m.assign[c.name + '|' + s.name]).reduce((x, s) => x + TTM.num(c.periods[s.name]), 0), 0);
      all = [all[0] + need, all[1] + act, all[2] + empty];
      sb.append(h('tr', { style: 'cursor:pointer', onclick: () => { f.dept = d; rerender(); } }, h('td', {}, d), h('td', {}, ts.length), h('td', {}, need), h('td', {}, act), h('td', {}, req || '—'),
        h('td', {}, empty ? h('span', { class: 'pill err' }, empty + ' بلا معلم') : (req && req !== act ? h('span', { class: 'pill warn' }, 'الفرق ' + (act - req)) : h('span', { class: 'pill ok' }, '✓ مكتمل')))));
    }
    sb.append(h('tr', { class: 'sum' }, h('td', {}, 'المجموع'), h('td', {}, m.teachers.length), h('td', {}, all[0]), h('td', {}, all[1]), h('td', {}, ''), h('td', {}, all[2] ? all[2] + ' بلا معلم' : '')));
    v.append(U.card('ميزانية المدرسة', h('p', { class: 'lead' }, 'ضغطة على القسم تفتح ميزانيته. «المطلوب» من المقرر، و«الموزَّع» ما أُسند إلى معلمين، و«النصاب» مجموع أنصبة معلميه المكتوبة.'),
      h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['القسم', 'المعلمون', 'المطلوب', 'الموزَّع', 'النصاب', 'الحالة'].map((x) => h('th', {}, x)))), sb))));
    // ميزانية القسم: فصل × مادة من مواده، والخانة معلم
    const subs = m.subjects.filter((s) => s.dept === f.dept).map((s) => s.name);
    const ts = m.teachers.filter((t) => t.dept === f.dept);
    const opts = (s) => { const a = ts.filter((t) => t.subject === s || t.subject2 === s), b = ts.filter((t) => !a.includes(t)), c = m.teachers.filter((t) => t.dept !== f.dept && (t.subject === s || t.subject2 === s));
      return [...a, ...b, ...c].map((t) => [t.id, t.short + (t.dept !== f.dept ? ' (' + t.dept + ')' : '')]); };
    const tb = h('tbody');
    for (const c of m.classes) {
      if (!subs.some((s) => TTM.num(c.periods[s]))) continue;
      tb.append(h('tr', {}, h('td', {}, h('b', {}, c.name)), ...subs.map((s) => {
        const n = TTM.num(c.periods[s]); if (!n) return h('td', { style: 'background:#f3f3f3' }, '');
        const key = c.name + '|' + s; const holder = { v: m.assign[key] || '' };
        const sel = U.select(holder, 'v', opts(s), { blank: '— (' + n + ')', onchange: (id) => { if (id) m.assign[key] = id; else delete m.assign[key]; rerender(); } });
        if (!holder.v) sel.style.borderColor = 'var(--err)';
        return h('td', {}, sel, h('span', { class: 'desc' }, n + ' ح'));
      })));
    }
    const lb = h('tbody');
    for (const t of ts) { const q = TTM.num(t.quota), ld = loads[t.id] || 0;
      lb.append(h('tr', {}, h('td', {}, t.short), h('td', {}, t.subject + (t.subject2 ? ' + ' + t.subject2 : '')), h('td', {}, ld), h('td', { class: 'num' }, U.input(t, 'quota', { type: 'number', min: 0, onchange: rerender })),
        h('td', {}, q ? (q === ld ? h('span', { class: 'pill ok' }, '✓') : h('span', { class: 'pill warn' }, (ld > q ? '+' : '') + (ld - q))) : ''),
        h('td', {}, m.classes.filter((c) => Object.keys(m.assign).some((k) => k.startsWith(c.name + '|') && m.assign[k] === t.id)).map((c) => c.name).join('، ')))); }
    v.append(U.card('ميزانية القسم',
      h('div', { class: 'row' }, h('span', {}, 'القسم:'), U.select(f, 'dept', TTM.deptsUsed(m), { blank: false, onchange: rerender })),
      subs.length ? h('div', { class: 'scroll', style: 'margin-top:8px' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'الفصل'), ...subs.map((s) => h('th', {}, s)))), tb)) : h('p', { class: 'desc' }, 'لا مواد لهذا القسم.'),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'ghost small', onclick: () => { distribute(f.dept); rerender(); } }, 'وزّع الفارغ آليا على الأقل حملا'),
        U.twoTap(h('button', { type: 'button', class: 'danger small' }, 'إفراغ توزيع القسم'), 'تأكيد الإفراغ', () => { for (const k of Object.keys(m.assign)) if (subs.includes(k.split('|')[1])) delete m.assign[k]; U.change(); rerender(); })),
      h('h3', { style: 'font-size:15px;color:var(--navy)' }, 'معلمو القسم'),
      h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['المعلم', 'المادة', 'الفعلي', 'النصاب', 'الفرق', 'فصوله'].map((x) => h('th', {}, x)))), lb))));
  }, () => { const m = M(); let n = 0; for (const c of m.classes) for (const s of m.subjects) if (TTM.num(c.periods[s.name]) && !m.assign[c.name + '|' + s.name]) n++; return n ? n + '؟' : ''; });

  TU.distribute = (d) => distribute(d);
  // توزيع آلي للخانات الفارغة: لكل خانة أقل معلمي المادة حملا (ثم القسم)، دون تجاوز النصاب إن كُتب.
  function distribute(dept) {
    const m = M(); const loads = TTM.teacherLoads(m);
    for (const c of m.classes) for (const s of m.subjects.filter((x) => x.dept === dept)) {
      const n = TTM.num(c.periods[s.name]); const key = c.name + '|' + s.name; if (!n || m.assign[key]) continue;
      const pool = m.teachers.filter((t) => t.dept === dept && (t.subject === s.name || t.subject2 === s.name));
      const fit = pool.filter((t) => !TTM.num(t.quota) || (loads[t.id] || 0) + n <= TTM.num(t.quota));
      const pick = (fit.length ? fit : pool).sort((a, b) => (loads[a.id] || 0) - (loads[b.id] || 0))[0];
      if (pick) { m.assign[key] = pick.id; loads[pick.id] = (loads[pick.id] || 0) + n; }
    }
    U.change();
  }
})();
