// شاشات الخطوات 1–6: المدرسة، الأقسام والمواد، المعلمون، الفصول، الحصص المقررة، الميزانية.
// كل شاشة بسيطة أولًا، وما يحتاجه المتمرس في «خيارات متقدمة» داخلها (لا تبويب ثانٍ للبيانات نفسها).
// كل حقل يكتب في النموذج مباشرة ويعلّم «تغييرات غير محفوظة»؛ والحفظ بزر («حفظ» أو «حفظ والتالي»).
(function () {
  const U = window.TU, h = U.h;
  const M = () => U.S.m;
  const K = TTV.targetKeys;
  const num = TTM.num;
  const rr = () => U.render();
  const W = () => TU.wizard;
  const HEAD = TTV.categories[0], PLAIN_T = TTV.categories[TTV.categories.length - 1];
  const deptSubs = (m, d) => m.subjects.filter((s) => s.dept === d);
  const adv = (title, ...kids) => h('details', { class: 'fold adv' }, h('summary', {}, title), ...kids);
  // [صياغة كلود]: اقتراحات للضغط السريع، لا بيانات مدرسة.
  const DEPT_HINTS = ['اللغة العربية', 'التربية الإسلامية', 'اللغة الإنجليزية', 'الرياضيات', 'الفيزياء', 'الكيمياء', 'الأحياء', 'الاجتماعيات', 'الحاسوب', 'التربية البدنية', 'التربية الفنية', 'التربية الموسيقية'];
  const GRADE_HINTS = ['العاشر', 'الحادي عشر', 'الثاني عشر'];

  // ---------- إعادة التسمية والحذف تسري على كل ما يشير إلى الاسم ----------
  function renameSubject(oldN, newN) {
    const m = M(); if (!oldN || oldN === newN) return;
    for (const c of m.classes) if (c.periods && oldN in c.periods) { c.periods[newN] = c.periods[oldN]; delete c.periods[oldN]; }
    for (const k of Object.keys(m.assign)) { const [c, s] = k.split('|'); if (s === oldN) { m.assign[c + '|' + newN] = m.assign[k]; delete m.assign[k]; } }
    for (const t of m.teachers) { if (t.subject === oldN) t.subject = newN; if (t.subject2 === oldN) t.subject2 = newN; }
    for (const r of m.rules) if (r.tt === K.SUBJECT && r.target === oldN) r.target = newN;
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
    for (const r of m.rules) { if (r.tt === K.TEACHER && r.target === oldN) r.target = newN; if (r.pattern === oldN) r.pattern = newN; if (r.type === 'ربط السابعات' && r.value === oldN) r.value = newN; }
  }
  TU.rename = { renameSubject, renameDept, renameClass, renameTeacher };
  function delSubject(m, s) {
    m.subjects = m.subjects.filter((x) => x !== s); for (const c of m.classes) if (c.periods) delete c.periods[s.name];
    for (const k of Object.keys(m.assign)) if (k.endsWith('|' + s.name)) delete m.assign[k];
    for (const t of m.teachers) { if (t.subject === s.name) t.subject = ''; if (t.subject2 === s.name) t.subject2 = ''; }
    m.rules = m.rules.filter((r) => !(r.tt === K.SUBJECT && r.target === s.name)); U.change();
  }
  function delTeacher(m, t) {
    m.teachers = m.teachers.filter((x) => x !== t);
    for (const k of Object.keys(m.assign)) if (m.assign[k] === t.id) delete m.assign[k];
    m.rules = m.rules.filter((r) => !(r.tt === K.TEACHER && r.target === t.short)); U.change();
  }
  function delDept(m, d) {
    for (const s of deptSubs(m, d.name)) delSubject(m, s);
    for (const t of m.teachers.filter((t) => t.dept === d.name)) delTeacher(m, t);
    m.depts = m.depts.filter((x) => x !== d); U.change();
  }
  function delClass(m, c) { m.classes = m.classes.filter((x) => x !== c); for (const k of Object.keys(m.assign)) if (k.startsWith(c.name + '|')) delete m.assign[k]; U.change(); }
  // حقل اسم يُعيد التسمية في كل مكان، ويرفض الفارغ والمكرر
  function nameField(obj, key, fn, taken, opt = {}) {
    const el = U.input(obj, key, opt); let before = obj[key];
    el.addEventListener('focus', () => { before = obj[key]; });
    el.addEventListener('change', () => { const n = obj[key]; if (!n || (taken && taken(n))) { obj[key] = before; U.toast(n ? 'الاسم مستعمل' : 'الاسم فارغ'); return rr(); } fn(before, n); before = n; if (opt.after) opt.after(n); });
    return el;
  }
  // رقائق الأقسام: اختيار القسم الحالي في شاشات المعلمين والميزانية، وبجانب كل قسم عدّاده
  function deptPicker(m, key, count) {
    const f = U.S[key] = U.S[key] || {};
    if (!m.depts.some((d) => d.name === f.d)) f.d = (m.depts[0] || {}).name;
    return [f, h('div', { class: 'chips tabs' }, m.depts.map((d) => { const c = count(d.name);
      return h('button', { type: 'button', class: 'chip' + (f.d === d.name ? ' on' : '') + (c.bad ? ' bad' : ''), onclick: () => { f.d = d.name; rr(); } }, d.name, h('small', {}, c.text)); }))];
  }
  const syncDepts = (m) => { for (const d of TTM.deptsUsed(m)) if (!m.depts.some((x) => x.name === d)) m.depts.push({ name: d, noLast: false, lastPriority: false }); };

  // ---------- 1. المدرسة ----------
  U.addTab('school', 'المدرسة', (v) => {
    const m = M(), s = m.school;
    const ALL = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
    const name = U.input(s, 'name', { placeholder: 'مثل: ثانوية النور' }); name.classList.add('bigin');
    name.addEventListener('input', () => { s.name = name.value.trim(); U.change(); });
    const tb = h('tbody'); s.times = s.times || [];
    for (let p = 0; p < num(s.periods, 7); p++) { s.times[p] = s.times[p] || { from: '', to: '' };
      tb.append(h('tr', {}, h('td', {}, U.ordinal(p)), h('td', {}, U.input(s.times[p], 'from', { type: 'time' })), h('td', {}, U.input(s.times[p], 'to', { type: 'time' })))); }
    v.append(U.card('', h('label', {}, 'اسم المدرسة'), name,
      h('label', {}, 'أيام الدوام'),
      h('div', { class: 'chips' }, ALL.map((d) => h('button', { type: 'button', class: 'chip' + (s.days.includes(d) ? ' on' : ''), onclick: () => {
        const set = new Set(s.days); set.has(d) ? set.delete(d) : set.add(d); s.days = ALL.filter((x) => set.has(x)); U.change(); rr(); } }, d))),
      h('label', {}, 'عدد الحصص في اليوم'),
      h('div', { class: 'chips' }, [4, 5, 6, 7, 8, 9].map((n) => h('button', { type: 'button', class: 'chip' + (num(s.periods) === n ? ' on' : ''), onclick: () => { s.periods = n; for (const k of ['break1', 'break2']) if (num(s[k]) >= n) s[k] = 0; U.change(); rr(); } }, String(n)))),
      h('label', {}, 'الفسح (الفرص)'),
      h('div', { class: 'row' }, h('span', {}, 'الأولى بعد الحصة'), breakSel(s, 'break1'), h('span', {}, 'والثانية بعد الحصة'), breakSel(s, 'break2')),
      h('p', { class: 'desc' }, 'خانات الأسبوع لكل فصل: ' + TTM.weekTotal(m) + ' حصة.'),
      adv('خيارات متقدمة: رأس الطباعة وأوقات الحصص',
        h('div', { class: 'grid2' },
          h('div', {}, h('label', {}, 'العام الدراسي'), U.input(s, 'year', { placeholder: '2026/2027', onchange: rr })),
          h('div', {}, h('label', {}, 'الجهة (الوزارة)'), U.input(s, 'ministry')),
          h('div', {}, h('label', {}, 'المنطقة التعليمية'), U.input(s, 'area')),
          h('div', {}, h('label', {}, 'مدة الحصة بالدقائق'), U.input(s, 'minutes', { type: 'number', min: 20, max: 90 }))),
        h('p', { class: 'desc' }, 'أوقات الحصص تُطبع تحت رقم الحصة (اختيارية):'),
        h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'الحصة'), h('th', {}, 'من'), h('th', {}, 'إلى'))), tb)))));
    if (!m.teachers.length && !m.classes.length) v.append(U.card('عندك بيانات جاهزة؟',
      h('p', { class: 'lead' }, 'استورد ملف Excel (قالب المنصة أو ملف «نظام الجدول المدرسي») فتكتمل الخطوات وحدها، أو جرّب أولًا بمدرسة تجريبية.'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'ghost', onclick: () => TU.fileAction('xlsxIn') }, 'استيراد من Excel'),
        h('button', { type: 'button', class: 'ghost', onclick: () => TU.fileAction('xlsxBlank') }, 'تنزيل قالب Excel فارغ'),
        h('button', { type: 'button', class: 'ghost', onclick: () => TU.fileAction('demo') }, 'مدرسة تجريبية'))));
  });
  function breakSel(s, key) {
    const opts = [[0, 'لا فسحة']]; for (let p = 1; p < num(s.periods, 7); p++) opts.push([p, U.ordinal(p - 1)]);
    return U.select(s, key, opts, { blank: false, onchange: (x) => { s[key] = Number(x); } });
  }

  // ---------- 2. الأقسام والمواد ----------
  function addDept(m, name) {
    name = String(name || '').trim(); if (!name) return;
    if (m.depts.some((d) => d.name === name)) return U.toast('القسم موجود');
    m.depts.push({ name, noLast: false, lastPriority: false });
    if (!m.subjects.some((s) => s.name === name)) m.subjects.push({ name, dept: name, lab: 0, tail: false });
    U.change();
  }
  U.addTab('depts', 'الأقسام والمواد', (v) => {
    const m = M(); syncDepts(m);
    const box = { n: '' }; const inp = U.input(box, 'n', { placeholder: 'اسم القسم' });
    const add = () => { addDept(m, inp.value); rr(); setTimeout(() => { const x = document.querySelector('.wzadd input'); if (x) x.focus(); }, 0); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
    const left = DEPT_HINTS.filter((x) => !m.depts.some((d) => d.name === x));
    v.append(U.card('', h('div', { class: 'row wzadd' }, inp, h('button', { type: 'button', onclick: add }, '+ أضف القسم')),
      left.length ? h('div', {}, h('p', { class: 'desc' }, 'أو اضغط للإضافة السريعة:'), h('div', { class: 'chips' }, left.map((x) => h('button', { type: 'button', class: 'chip', onclick: () => { addDept(m, x); rr(); } }, '+ ' + x)))) : null));
    for (const d of m.depts) {
      const subs = deptSubs(m, d.name);
      const si = h('input', { placeholder: 'مادة أخرى في القسم' });
      const addS = () => { const n = si.value.trim(); if (!n) return; if (m.subjects.some((s) => s.name === n)) return U.toast('المادة موجودة'); m.subjects.push({ name: n, dept: d.name, lab: 0, tail: false }); U.change(); rr(); };
      si.addEventListener('keydown', (e) => { if (e.key === 'Enter') addS(); });
      // تسمية القسم تسمّي معه مادته التي باسمه
      const nm = nameField(d, 'name', (a, b) => { renameDept(a, b); const s1 = m.subjects.find((s) => s.name === a && s.dept === b); if (s1 && !m.subjects.some((s) => s.name === b)) { renameSubject(a, b); s1.name = b; } }, (n) => m.depts.some((x) => x !== d && x.name === n), { after: rr });
      const nT = m.teachers.filter((t) => t.dept === d.name).length;
      v.append(h('div', { class: 'wzitem' },
        h('div', { class: 'row', style: 'margin:0' }, nm, h('span', { class: 'desc' }, nT ? nT + ' معلم' : ''),
          U.twoTap(h('button', { type: 'button', class: 'danger small', style: 'margin-inline-start:auto' }, 'حذف القسم'), nT ? 'يحذف معلميه أيضًا: تأكيد' : 'تأكيد', () => { delDept(m, d); rr(); })),
        h('div', { class: 'chips' }, subs.map((s) => h('span', { class: 'chip on' }, s.name,
          subs.length > 1 ? U.twoTap(h('button', { type: 'button', class: 'x', title: 'حذف المادة' }, '×'), '؟', () => { delSubject(m, s); rr(); }) : null)),
          h('span', { class: 'row', style: 'margin:0' }, si, h('button', { type: 'button', class: 'ghost small', onclick: addS }, '+ مادة')))));
    }
    if (!m.depts.length) return;
    // خيارات المحرك للأقسام والمواد: جدول واحد للكل
    const db = h('tbody'), sb = h('tbody');
    for (const d of m.depts) db.append(h('tr', {}, h('td', {}, d.name), h('td', {}, U.check(d, 'noLast')), h('td', {}, U.check(d, 'lastPriority'))));
    for (const s of m.subjects) sb.append(h('tr', {}, h('td', {}, nameField(s, 'name', renameSubject, (n) => m.subjects.some((x) => x !== s && x.name === n), { after: rr })), h('td', {}, s.dept),
      h('td', { class: 'num' }, U.input(s, 'lab', { type: 'number', min: 0, max: 20 })), h('td', {}, U.check(s, 'tail'))));
    v.append(adv('خيارات متقدمة: الحصة الأخيرة للأقسام، والمختبرات ومواد النشاط',
      h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['القسم', 'ممنوع من آخر حصة', 'أولى بتحمّل أخيرة ثانية'].map((x) => h('th', {}, x)))), db)),
      h('p', { class: 'desc' }, '«سعة المختبر»: كم فصلًا يدرس المادة في الوقت نفسه (0 = بلا حد). «نشاط»: تُجذب حصصها إلى آخر اليوم.'),
      h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['المادة', 'القسم', 'سعة المختبر', 'نشاط'].map((x) => h('th', {}, x)))), sb))));
  }, () => M().depts.length || '');

  // ---------- 3. المعلمون ----------
  const uniqueShort = (m, n) => { let s = n, k = 2; while (m.teachers.some((t) => t.short === s)) s = n + ' ' + k++; return s; };
  U.addTab('teachers', 'المعلمون', (v) => {
    const m = M(); syncDepts(m);
    if (!m.depts.length) return v.append(U.msgs(['أضف الأقسام في الخطوة السابقة أولًا']));
    const [f, picker] = deptPicker(m, 'wzT', (d) => { const n = m.teachers.filter((t) => t.dept === d).length; return { text: String(n), bad: !n }; });
    v.append(picker);
    const subs = deptSubs(m, f.d).map((s) => s.name), allSubs = m.subjects.map((s) => s.name);
    const ta = h('textarea', { rows: 4, placeholder: 'الصق أسماء معلمي قسم ' + f.d + '، اسم في كل سطر\nمثل:\nأحمد سالم\nخالد يوسف' });
    const addAll = () => {
      const names = ta.value.split(/\n|،|,/).map((x) => x.trim()).filter(Boolean); if (!names.length) return U.toast('اكتب اسمًا واحدًا على الأقل');
      for (const n of names) m.teachers.push({ id: U.uid(), name: n, short: uniqueShort(m, n), subject: subs[0] || '', subject2: '', dept: f.d, category: PLAIN_T, wing: '', wingSup: false, email: '', notes: '', quota: '' });
      U.change(); U.toast('أُضيف ' + names.length + ' معلم'); rr();
    };
    v.append(U.card('', ta, h('div', { class: 'row' }, h('button', { type: 'button', onclick: addAll }, '+ أضف المعلمين إلى ' + f.d))));
    const ts = m.teachers.filter((t) => t.dept === f.d);
    if (!ts.length) return;
    const A = U.S.tAdv = U.S.tAdv || { on: false };
    const loads = TTM.teacherLoads(m);
    const cols = ['الاسم في الجدول', subs.length > 1 || A.on ? 'المادة' : null, 'النصاب', 'المسند', A.on ? 'الفئة' : 'رئيس القسم'].concat(A.on ? ['الاسم الكامل', 'مادة ثانية', 'القسم', 'الجناح', 'مشرف جناح', 'ملاحظات'] : []).concat(['']).filter((x) => x !== null);
    const tb = h('tbody');
    for (const t of ts) {
      const head = { v: t.category === HEAD };
      const ld = loads[t.id] || 0, q = num(t.quota);
      tb.append(h('tr', {},
        h('td', {}, nameField(t, 'short', (a, b) => { if (t.name === a || !t.name) t.name = b; renameTeacher(a, b); }, (n) => m.teachers.some((x) => x !== t && x.short === n))),
        subs.length > 1 || A.on ? h('td', {}, U.select(t, 'subject', A.on ? allSubs : subs, { blank: false })) : null,
        h('td', { class: 'num' }, U.input(t, 'quota', { type: 'number', min: 0, max: 40, placeholder: '—' })),
        h('td', {}, h('span', { class: 'pill ' + (q && ld !== q ? 'warn' : 'ok') }, ld)),
        h('td', {}, A.on ? U.select(t, 'category', TTV.categories, { blank: false }) : U.check(head, 'v', { onchange: (x) => { t.category = x ? HEAD : PLAIN_T; } })),
        A.on ? [h('td', {}, U.input(t, 'name')), h('td', {}, U.select(t, 'subject2', allSubs)), h('td', {}, U.select(t, 'dept', m.depts.map((d) => d.name), { blank: false, onchange: rr })),
          h('td', {}, U.input(t, 'wing', { list: 'dlWings', placeholder: '—' })), h('td', {}, U.check(t, 'wingSup')), h('td', {}, U.input(t, 'notes'))] : null,
        h('td', {}, U.twoTap(h('button', { type: 'button', class: 'danger small' }, '✕'), 'تأكيد', () => { delTeacher(m, t); rr(); }))));
    }
    U.datalist('dlWings', m.teachers.map((t) => t.wing));
    const advT = h('input', { type: 'checkbox', checked: A.on }); advT.addEventListener('change', () => { A.on = advT.checked; rr(); });
    v.append(U.card(f.d + ' (' + ts.length + ')', h('p', { class: 'lead' }, '«النصاب»: حصص المعلم المطلوبة في الأسبوع (اختياري)، و«المسند» ما أُسند إليه في الميزانية. «رئيس القسم» يُعامل بقيود رئيس القسم في المحرك.'),
      h('label', { class: 'inl' }, advT, 'أعمدة متقدمة (الاسم الكامل، الفئة، مادة ثانية، نقل إلى قسم، الجناح)'),
      h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, cols.map((x) => h('th', {}, x)))), tb))));
  }, () => M().teachers.length || '');

  // ---------- 4. الفصول ----------
  function setCount(m, grade, track, code, n) {
    const mine = m.classes.filter((c) => c.grade === grade && (c.track || '') === (track || ''));
    const tmpl = mine[0] ? Object.assign({}, mine[0].periods) : {};
    const base = (code || grade) + (track ? ' ' + track : '');
    for (let k = mine.length; k < n; k++) { let j = k + 1, name = base + '/' + j; while (m.classes.some((c) => c.name === name)) name = base + '/' + (++j); m.classes.push({ name, grade, track: track || '', students: 25, periods: Object.assign({}, tmpl) }); }
    for (const c of mine.slice(n)) delClass(m, c);
    U.change();
  }
  U.addTab('classes', 'الفصول', (v) => {
    const m = M(), Z = W();
    const add = U.S.wzC = U.S.wzC || { grade: '', track: '', code: '', count: 4 };
    U.datalist('dlWzGrades', GRADE_HINTS.concat(m.classes.map((c) => c.grade))); U.datalist('dlWzTracks', ['علمي', 'أدبي'].concat(m.classes.map((c) => c.track)));
    v.append(U.card('أضف صفًا',
      h('div', { class: 'grid2' },
        h('div', {}, h('label', {}, 'الصف'), U.input(add, 'grade', { placeholder: 'مثل: العاشر', list: 'dlWzGrades' })),
        h('div', {}, h('label', {}, 'المسار (اختياري)'), U.input(add, 'track', { placeholder: 'مثل: علمي', list: 'dlWzTracks' })),
        h('div', {}, h('label', {}, 'رمز الفصل في الجدول (اختياري)'), U.input(add, 'code', { placeholder: 'مثل: 10 ← الفصول 10/1، 10/2' })),
        h('div', {}, h('label', {}, 'عدد الشعب'), U.input(add, 'count', { type: 'number', min: 1, max: 40 }))),
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => {
        if (!add.grade) return U.toast('اكتب اسم الصف');
        const have = m.classes.filter((c) => c.grade === add.grade && (c.track || '') === (add.track || '')).length;
        setCount(m, add.grade, add.track, add.code, have + Math.max(1, num(add.count, 1))); add.grade = ''; add.track = ''; add.code = ''; rr(); } }, '+ أضف الفصول'))));
    const ks = Z.stages(m); if (!ks.length) return;
    const tb = h('tbody');
    for (const k of ks) {
      const mine = m.classes.filter((c) => Z.stageKey(c) === k); const [g, tr] = k.split('|');
      const cnt = { n: mine.length };
      const code = (mine[0].name.split('/')[0] || g).replace(tr ? ' ' + tr : '', '');
      tb.append(h('tr', {}, h('td', {}, h('b', {}, Z.stageName(k))),
        h('td', { class: 'num' }, U.input(cnt, 'n', { type: 'number', min: 1, max: 40, onchange: (n) => { setCount(m, g, tr, code, Math.max(1, num(n, 1))); rr(); } })),
        h('td', {}, mine.map((c) => c.name).join('، ')),
        h('td', {}, U.twoTap(h('button', { type: 'button', class: 'danger small' }, '✕'), 'تأكيد', () => { setCount(m, g, tr, code, 0); rr(); }))));
    }
    const cb = h('tbody');
    for (const c of m.classes) cb.append(h('tr', {}, h('td', {}, nameField(c, 'name', renameClass, (n) => m.classes.some((x) => x !== c && x.name === n), { after: rr })), h('td', {}, Z.stageName(Z.stageKey(c))),
      h('td', { class: 'num' }, U.input(c, 'students', { type: 'number', min: 0 })), h('td', {}, U.twoTap(h('button', { type: 'button', class: 'danger small' }, '✕'), 'تأكيد', () => { delClass(m, c); rr(); }))));
    v.append(U.card('الصفوف (' + m.classes.length + ' فصل)', h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['الصف', 'الشعب', 'الفصول', ''].map((x) => h('th', {}, x)))), tb)),
      adv('خيارات متقدمة: تسمية كل فصل وعدد طلابه', h('div', { class: 'scroll', style: 'max-height:50vh' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['الفصل', 'الصف', 'الطلاب', ''].map((x) => h('th', {}, x)))), cb)))));
  }, () => M().classes.length || '');

  // ---------- 5. الحصص المقررة: المادة × الصف، والرقم يسري على شعب الصف؛ وفصل يخالف صفه يُعدَّل في الخيارات المتقدمة ----------
  U.addTab('periods', 'الحصص المقررة', (v) => {
    const m = M(), Z = W(), ks = Z.stages(m), tot = TTM.weekTotal(m);
    if (!ks.length || !m.subjects.length) return v.append(U.msgs(['أدخل الأقسام والفصول أولًا']));
    const of = (k) => m.classes.filter((c) => Z.stageKey(c) === k);
    const sumOf = (c) => Object.values(c.periods || {}).reduce((a, x) => a + num(x), 0);
    const pill = (n) => h('span', { class: 'pill ' + (n > tot ? 'err' : n === tot ? 'ok' : n ? 'warn' : 'err') }, n + '/' + tot);
    const sums = {};
    const tb = h('tbody');
    syncDepts(m);
    for (const d of m.depts) for (const s of deptSubs(m, d.name)) {
      tb.append(h('tr', {}, h('td', {}, s.name, s.name !== d.name ? h('small', { class: 'desc' }, ' · ' + d.name) : null), ks.map((k) => {
        const vals = new Set(of(k).map((c) => num(c.periods && c.periods[s.name])));
        const hold = { n: vals.size === 1 ? ([...vals][0] || '') : '' };
        const inp = U.input(hold, 'n', { type: 'number', min: 0, max: 20, placeholder: vals.size > 1 ? 'مختلف' : '0', onchange: (n) => {
          for (const c of of(k)) { c.periods = c.periods || {}; if (num(n)) c.periods[s.name] = num(n); else { delete c.periods[s.name]; delete m.assign[c.name + '|' + s.name]; } }
          sums[k].replaceWith(sums[k] = pill(sumOf(of(k)[0]))); } });
        return h('td', { class: 'num' }, inp);
      })));
    }
    const mixed = ks.filter((k) => new Set(of(k).map((c) => JSON.stringify(Object.entries(c.periods || {}).filter((e) => num(e[1])).sort()))).size > 1);
    const pb = h('tbody'), subs = m.subjects.map((s) => s.name);
    for (const c of m.classes) { c.periods = c.periods || {}; const tc = h('td', {}, pill(sumOf(c)));
      pb.append(h('tr', {}, h('td', {}, h('b', {}, c.name)), subs.map((s) => h('td', { class: 'num' }, U.input(c.periods, s, { type: 'number', min: 0, max: 20, onchange: () => { if (!num(c.periods[s])) { delete c.periods[s]; delete m.assign[c.name + '|' + s]; } tc.replaceChildren(pill(sumOf(c))); } }))), tc)); }
    v.append(U.card('', h('p', { class: 'lead' }, 'اكتب عدد الحصص الأسبوعية، واترك الخانة فارغة إن لم تُدرَّس المادة في الصف. الرقم يسري على كل شعب الصف. والمجموع الأخضر يملأ الأسبوع كاملًا، والأصفر يترك حصصًا فارغة.'),
      h('div', { class: 'scroll' }, h('table', { class: 't wzgrid' }, h('thead', {}, h('tr', {}, h('th', {}, 'المادة'), ks.map((k) => h('th', {}, Z.stageName(k))))), tb,
        h('tfoot', {}, h('tr', { class: 'sum' }, h('td', {}, 'المجموع / خانات الأسبوع'), ks.map((k) => h('td', {}, sums[k] = pill(sumOf(of(k)[0])))))))),
      mixed.length ? U.msgs([], ['شعب هذه الصفوف مختلفة الحصص، والمجموع لأولها: ' + mixed.map(Z.stageName).join('، ') + '. التفصيل في الخيارات المتقدمة.']) : null,
      ks.length > 1 ? h('div', { class: 'row' }, h('span', { class: 'desc' }, 'نسخ حصص صف إلى آخر:'), copyCtl(m, ks)) : null,
      adv('خيارات متقدمة: حصص كل فصل على حدة', h('div', { class: 'scroll', style: 'max-height:60vh' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'الفصل'), subs.map((s) => h('th', { title: s }, s)), h('th', {}, 'المجموع'))), pb)))));
  });
  function copyCtl(m, ks) {
    const Z = W(), o = { a: ks[0], b: ks[1] }, opts = ks.map((k) => [k, Z.stageName(k)]);
    return h('span', { class: 'row', style: 'margin:0' }, U.select(o, 'a', opts, { blank: false }), '←', U.select(o, 'b', opts, { blank: false }),
      h('button', { type: 'button', class: 'ghost small', onclick: () => { if (o.a === o.b) return; const src = m.classes.find((c) => Z.stageKey(c) === o.a).periods || {};
        for (const c of m.classes.filter((c) => Z.stageKey(c) === o.b)) { c.periods = Object.assign({}, src); for (const k of Object.keys(m.assign)) if (k.startsWith(c.name + '|') && !num(c.periods[k.split('|')[1]])) delete m.assign[k]; }
        U.change(); rr(); } }, 'انسخ'));
  }

  // ---------- 6. الميزانية: لكل قسم الفصل × المادة والخانة معلم، وحمل كل معلم ----------
  U.addTab('budget', 'الميزانية', (v) => {
    const m = M(), Z = W(); syncDepts(m);
    if (!m.depts.length || !m.classes.length) return v.append(U.msgs(['أدخل الأقسام والمعلمين والفصول أولًا']));
    const all = Z.unassigned(m);
    v.append(h('div', { class: 'row' }, h('button', { type: 'button', class: 'warn', disabled: !all, onclick: () => { for (const d of m.depts) distribute(d.name); U.toast('وُزّعت الخانات الباقية'); rr(); } }, 'وزّع الباقي آليًا في كل الأقسام' + (all ? ' (' + all + ')' : '')),
      h('span', { class: 'desc' }, 'يختار لكل خانة أقل معلمي المادة حملًا دون تجاوز نصابه. راجع بعده ما شئت.')));
    const [f, picker] = deptPicker(m, 'wzB', (d) => { const n = Z.unassigned(m, d); return { text: n ? n + ' باقية' : '✓', bad: !!n }; });
    v.append(picker);
    const subs = deptSubs(m, f.d).map((s) => s.name), ts = m.teachers.filter((t) => t.dept === f.d);
    const loads = TTM.teacherLoads(m);
    if (!ts.length) return v.append(U.msgs(['القسم بلا معلمين: أضفهم في خطوة «المعلمون»']));
    const lbl = (t) => t.short + (t.dept !== f.d ? ' — ' + t.dept : '') + ' (' + (loads[t.id] || 0) + (num(t.quota) ? '/' + num(t.quota) : '') + ')';
    const opts = (s) => { const a = ts.filter((t) => t.subject === s || t.subject2 === s), b = ts.filter((t) => !a.includes(t)), c = m.teachers.filter((t) => t.dept !== f.d && (t.subject === s || t.subject2 === s));
      return [...a, ...b, ...c].map((t) => [t.id, lbl(t)]); };
    const tb = h('tbody');
    for (const c of m.classes) {
      if (!subs.some((s) => num(c.periods && c.periods[s]))) continue;
      tb.append(h('tr', {}, h('td', {}, h('b', {}, c.name)), subs.map((s) => {
        const n = num(c.periods[s]); if (!n) return h('td', { class: 'off' }, '');
        const key = c.name + '|' + s; const hold = { v: m.assign[key] || '' };
        const sel = U.select(hold, 'v', opts(s), { blank: '— اختر (' + n + ' ح)', onchange: (id) => { if (id) m.assign[key] = id; else delete m.assign[key]; rr(); } });
        if (!hold.v) sel.classList.add('need');
        return h('td', {}, sel);
      })));
    }
    const lb = h('div', { class: 'chips' }, ts.map((t) => { const ld = loads[t.id] || 0, q = num(t.quota);
      return h('span', { class: 'chip ' + (q ? (ld === q ? 'okc' : ld > q ? 'bad' : '') : '') }, t.short + ': ' + ld + (q ? ' من ' + q : '') + ' حصة'); }));
    v.append(U.card('ميزانية ' + f.d,
      tb.children.length ? h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'الفصل'), subs.map((s) => h('th', {}, s)))), tb)) : h('p', { class: 'desc' }, 'لا حصص لمواد هذا القسم: راجع «الحصص المقررة».'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'ghost small', onclick: () => { distribute(f.d); rr(); } }, 'وزّع الباقي آليًا في ' + f.d),
        U.twoTap(h('button', { type: 'button', class: 'danger small' }, 'إفراغ توزيع القسم'), 'تأكيد الإفراغ', () => { for (const k of Object.keys(m.assign)) if (subs.includes(k.split('|')[1])) delete m.assign[k]; U.change(); rr(); })),
      h('p', { class: 'desc' }, 'حمل المعلمين (الحصص / النصاب):'), lb));
    // ملخص المدرسة: قسم لكل سطر
    const sb = h('tbody'); let tot = [0, 0, 0];
    for (const d of m.depts) {
      const dts = m.teachers.filter((t) => t.dept === d.name), ds = deptSubs(m, d.name).map((s) => s.name);
      const need = m.classes.reduce((a, c) => a + ds.reduce((x, s) => x + num(c.periods && c.periods[s]), 0), 0);
      const empty = m.classes.reduce((a, c) => a + ds.reduce((x, s) => x + (m.assign[c.name + '|' + s] ? 0 : num(c.periods && c.periods[s])), 0), 0);
      const q = dts.reduce((a, t) => a + num(t.quota), 0);
      tot = [tot[0] + need, tot[1] + need - empty, tot[2] + empty];
      sb.append(h('tr', { style: 'cursor:pointer', onclick: () => { f.d = d.name; rr(); } }, h('td', {}, d.name), h('td', {}, dts.length), h('td', {}, need), h('td', {}, need - empty), h('td', {}, q || '—'),
        h('td', {}, empty ? h('span', { class: 'pill err' }, empty + ' بلا معلم') : h('span', { class: 'pill ok' }, '✓'))));
    }
    sb.append(h('tr', { class: 'sum' }, h('td', {}, 'المجموع'), h('td', {}, m.teachers.length), h('td', {}, tot[0]), h('td', {}, tot[1]), h('td', {}, ''), h('td', {}, tot[2] ? tot[2] + ' بلا معلم' : '')));
    v.append(adv('ملخص المدرسة: المطلوب والموزَّع والنصاب لكل قسم', h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['القسم', 'المعلمون', 'المطلوب', 'الموزَّع', 'النصاب', 'الحالة'].map((x) => h('th', {}, x)))), sb))));
  }, () => { const n = W().unassigned(M()); return n ? n + '؟' : ''; });

  // توزيع آلي للخانات الفارغة: لكل خانة أقل معلمي المادة حملًا (ثم القسم)، دون تجاوز النصاب إن كُتب.
  function distribute(dept) {
    const m = M(); const loads = TTM.teacherLoads(m);
    for (const c of m.classes) for (const s of m.subjects.filter((x) => x.dept === dept)) {
      const n = num(c.periods && c.periods[s.name]); const key = c.name + '|' + s.name; if (!n || m.assign[key]) continue;
      let pool = m.teachers.filter((t) => t.dept === dept && (t.subject === s.name || t.subject2 === s.name));
      if (!pool.length) pool = m.teachers.filter((t) => t.dept === dept);
      const fit = pool.filter((t) => !num(t.quota) || (loads[t.id] || 0) + n <= num(t.quota));
      const pick = (fit.length ? fit : pool).sort((a, b) => (loads[a.id] || 0) - (loads[b.id] || 0))[0];
      if (pick) { m.assign[key] = pick.id; loads[pick.id] = (loads[pick.id] || 0) + n; }
    }
    U.change();
  }
  TU.distribute = distribute;
})();
