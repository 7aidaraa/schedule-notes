// «خطوة بخطوة»: معالج لمن يبني جدول مدرسته أول مرة، من اسم المدرسة إلى جدول مطبوع.
// تسع خطوات بلغة بسيطة، وكل «التالي» يحفظ في المتصفح (الحفظ بزر). يكتب في النموذج نفسه الذي تكتبه التبويبات،
// فالتبويبات تبقى للمتمرس. المواصفة: docs/مواصفة_2026-12-03_المعالج.md
(function () {
  const U = window.TU, h = U.h;
  const M = () => U.S.m;
  const K = TTV.targetKeys;
  const num = TTM.num;
  const rr = () => U.render();
  const plain = (s) => String(s || '').replace(/[ًٌٍَُِّْ]/g, '');
  const ruleType = (n) => (TTV.ruleTypes.find((t) => plain(t.name) === n) || {}).name;
  const HEAD = TTV.categories[0], PLAIN_T = TTV.categories[TTV.categories.length - 1];
  const stageKey = (c) => (c.grade || '') + '|' + (c.track || '');
  const stageName = (k) => k.split('|').filter(Boolean).join(' ');
  const stages = (m) => [...new Set(m.classes.map(stageKey))];
  const deptSubs = (m, d) => m.subjects.filter((s) => s.dept === d);
  // [صياغة كلود]: اقتراحات للضغط السريع، لا بيانات مدرسة.
  const DEPT_HINTS = ['اللغة العربية', 'التربية الإسلامية', 'اللغة الإنجليزية', 'الرياضيات', 'الفيزياء', 'الكيمياء', 'الأحياء', 'الاجتماعيات', 'الحاسوب', 'التربية البدنية', 'التربية الفنية', 'التربية الموسيقية'];
  const GRADE_HINTS = ['العاشر', 'الحادي عشر', 'الثاني عشر'];

  // ---------- حال كل خطوة: [مكتملة؟، أسباب النقص] ----------
  function unassigned(m, dept) {
    let n = 0;
    for (const c of m.classes) for (const s of m.subjects) if ((!dept || s.dept === dept) && num(c.periods && c.periods[s.name]) && !m.assign[c.name + '|' + s.name]) n++;
    return n;
  }
  const STEPS = [
    { id: 'school', title: 'المدرسة', lead: 'اسم مدرستك وأيام الدوام وعدد الحصص في اليوم.', draw: stepSchool,
      check: (m) => { const w = []; if (!m.school.name) w.push('اكتب اسم المدرسة'); if (!m.school.days.length) w.push('اختر أيام الدوام'); if (num(m.school.periods) < 2 || num(m.school.periods) > 10) w.push('عدد الحصص بين 2 و10'); return w; } },
    { id: 'depts', title: 'الأقسام', lead: 'أقسام المدرسة، ولكل قسم مادته أو مواده.', draw: stepDepts,
      check: (m) => { const w = []; if (!m.depts.length) w.push('أضف قسمًا واحدًا على الأقل'); for (const d of m.depts) if (!deptSubs(m, d.name).length) w.push('القسم «' + d.name + '» بلا مادة'); return w; } },
    { id: 'teachers', title: 'المعلمون', lead: 'معلمو كل قسم: الصق الأسماء دفعة واحدة.', draw: stepTeachers,
      check: (m) => m.depts.filter((d) => !m.teachers.some((t) => t.dept === d.name)).map((d) => 'القسم «' + d.name + '» بلا معلمين') },
    { id: 'classes', title: 'الفصول', lead: 'الصفوف وعدد شعب كل صف.', draw: stepClasses,
      check: (m) => (m.classes.length ? [] : ['أضف صفًا واحدًا على الأقل']) },
    { id: 'periods', title: 'الحصص المقررة', lead: 'كم حصة في الأسبوع لكل مادة في كل صف.', draw: stepPeriods,
      check: (m) => { const w = [], tot = TTM.weekTotal(m);
        for (const k of stages(m)) { const c = m.classes.find((x) => stageKey(x) === k); const sum = Object.values(c.periods || {}).reduce((a, v) => a + num(v), 0);
          if (!sum) w.push('الصف «' + stageName(k) + '» بلا حصص'); else if (sum > tot) w.push('الصف «' + stageName(k) + '»: ' + sum + ' حصة أكثر من خانات الأسبوع ' + tot); }
        return w; } },
    { id: 'budget', title: 'الميزانية', lead: 'من يدرّس كل مادة في كل فصل.', draw: stepBudget,
      check: (m) => { const n = unassigned(m); return n ? [n + ' خانة بلا معلم: اختر معلمها أو اضغط «وزّع الباقي آليًا»'] : []; } },
    { id: 'wishes', title: 'الرغبات', lead: 'رغبات المعلمين وظروفهم (اختيارية).', draw: stepWishes, check: () => [] },
    { id: 'gen', title: 'التوليد', lead: 'المنصة تبني الجدول بنفسها.', draw: stepGen, check: (m) => (m.result ? [] : ['ولّد الجدول أولًا']) },
    { id: 'done', title: 'الجدول', lead: 'جدولك جاهز: اعرضه واطبعه.', draw: stepDone, check: () => [] },
  ];
  const firstOpen = (m) => { const i = STEPS.findIndex((s) => s.check(m).length); return i < 0 ? STEPS.length - 1 : i; };
  TU.wizard = { STEPS, firstOpen, open: (i) => { U.S.wiz = i == null ? firstOpen(M()) : i; U.S.wizWhy = null; U.go('wiz'); } };

  // ---------- الإطار ----------
  U.addTab('wiz', 'خطوة بخطوة', (v) => {
    const m = M();
    if (U.S.wiz == null) U.S.wiz = firstOpen(m);
    const i = Math.max(0, Math.min(STEPS.length - 1, U.S.wiz)), st = STEPS[i];
    const go = (j) => { U.S.wiz = j; U.S.wizWhy = null; rr(); window.scrollTo(0, 0); };
    const upTo = firstOpen(m);
    v.append(h('ol', { class: 'wzbar' }, STEPS.map((s, j) => h('li', { class: (j === i ? 'on' : '') + (j < upTo ? ' ok' : ''), onclick: () => go(j), title: s.title },
      h('i', {}, j < upTo && j !== i ? '✓' : String(j + 1)), h('span', {}, s.title)))));
    v.append(h('div', { class: 'wzhead' }, h('small', {}, 'الخطوة ' + (i + 1) + ' من ' + STEPS.length, ' · ', h('a', { href: '#home', onclick: (e) => { e.preventDefault(); U.go('home'); } }, 'مساحة العمل الكاملة')), h('h1', {}, st.title), h('p', {}, st.lead)));
    const body = h('div', { class: 'wzbody' }); v.append(body); st.draw(body, m);
    const why = U.S.wizWhy;
    const next = () => {
      const w = st.check(M());
      if (w.length && !(st.id === 'budget' && U.S.wizWhy)) { U.S.wizWhy = w; rr(); return; }
      U.save(); if (i < STEPS.length - 1) go(i + 1);
    };
    v.append(h('div', { class: 'wzfoot' },
      why ? U.msgs(why.slice(0, 6)) : null,
      why && st.id === 'budget' ? h('p', { class: 'desc' }, 'اضغط «حفظ والتالي» مرة أخرى لتكمل بلا معلم لهذه الخانات (لن تُوضع في الجدول).') : null,
      h('div', { class: 'row' },
        i ? h('button', { type: 'button', class: 'ghost', onclick: () => go(i - 1) }, '→ السابق') : null,
        i < STEPS.length - 1 ? h('button', { type: 'button', class: 'big', onclick: next }, st.id === 'wishes' && !M().rules.length ? 'تخطَّ ← التالي' : 'حفظ والتالي ←') : null)));
  });

  // ---------- 1. المدرسة ----------
  function stepSchool(v, m) {
    const s = m.school;
    const ALL = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
    const name = U.input(s, 'name', { placeholder: 'مثل: ثانوية النور' }); name.classList.add('bigin');
    name.addEventListener('input', () => { s.name = name.value.trim(); U.change(); });
    v.append(U.card('', h('label', {}, 'اسم المدرسة'), name,
      h('div', { class: 'grid2' }, h('div', {}, h('label', {}, 'العام الدراسي (اختياري)'), U.input(s, 'year', { placeholder: '2026/2027' }))),
      h('label', {}, 'أيام الدوام'),
      h('div', { class: 'chips' }, ALL.map((d) => h('button', { type: 'button', class: 'chip' + (s.days.includes(d) ? ' on' : ''), onclick: () => {
        const set = new Set(s.days); set.has(d) ? set.delete(d) : set.add(d); s.days = ALL.filter((x) => set.has(x)); U.change(); rr(); } }, d))),
      h('label', {}, 'عدد الحصص في اليوم'),
      h('div', { class: 'chips' }, [4, 5, 6, 7, 8, 9].map((n) => h('button', { type: 'button', class: 'chip' + (num(s.periods) === n ? ' on' : ''), onclick: () => { s.periods = n; fixBreaks(s); U.change(); rr(); } }, String(n)))),
      h('label', {}, 'الفسح (الفرص)'),
      h('div', { class: 'row' }, h('span', {}, 'الأولى بعد الحصة'), breakSel(s, 'break1'), h('span', {}, 'والثانية بعد الحصة'), breakSel(s, 'break2')),
      h('p', { class: 'desc' }, 'خانات الأسبوع لكل فصل: ' + TTM.weekTotal(m) + ' حصة.')));
    if (!m.teachers.length && !m.classes.length) v.append(U.card('عندك بيانات جاهزة؟',
      h('p', { class: 'lead' }, 'إن كان عندك ملف Excel بقالب المنصة أو ملف «نظام الجدول المدرسي» فاستورده وتنتقل الخطوات المكتملة وحدها. أو جرّب أولًا بمدرسة تجريبية.'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'ghost', onclick: () => TU.fileAction('xlsxIn') }, 'استيراد من Excel'),
        h('button', { type: 'button', class: 'ghost', onclick: () => TU.fileAction('demo') }, 'مدرسة تجريبية'))));
  }
  function fixBreaks(s) { for (const k of ['break1', 'break2']) if (num(s[k]) >= num(s.periods)) s[k] = 0; }
  function breakSel(s, key) {
    const opts = [[0, 'لا فسحة']]; for (let p = 1; p < num(s.periods, 7); p++) opts.push([p, U.ordinal(p - 1)]);
    return U.select(s, key, opts, { blank: false, onchange: (x) => { s[key] = Number(x); } });
  }

  // ---------- 2. الأقسام ومواده ----------
  function addDept(m, name) {
    name = String(name || '').trim(); if (!name) return;
    if (m.depts.some((d) => d.name === name)) return U.toast('القسم موجود');
    m.depts.push({ name, noLast: false, lastPriority: false });
    if (!m.subjects.some((s) => s.name === name)) m.subjects.push({ name, dept: name, lab: 0, tail: false });
    U.change();
  }
  function delDept(m, d) {
    for (const s of deptSubs(m, d.name)) delSubject(m, s);
    for (const t of m.teachers.filter((t) => t.dept === d.name)) delTeacher(m, t);
    m.depts = m.depts.filter((x) => x !== d); U.change();
  }
  function delSubject(m, s) {
    m.subjects = m.subjects.filter((x) => x !== s); for (const c of m.classes) if (c.periods) delete c.periods[s.name];
    for (const k of Object.keys(m.assign)) if (k.endsWith('|' + s.name)) delete m.assign[k];
    for (const t of m.teachers) { if (t.subject === s.name) t.subject = ''; if (t.subject2 === s.name) t.subject2 = ''; }
    U.change();
  }
  function stepDepts(v, m) {
    for (const d of TTM.deptsUsed(m)) if (!m.depts.some((x) => x.name === d)) m.depts.push({ name: d, noLast: false, lastPriority: false });
    const box = { n: '' };
    const inp = U.input(box, 'n', { placeholder: 'اسم القسم' });
    const add = () => { box.n = inp.value; addDept(m, box.n); rr(); setTimeout(() => { const x = document.querySelector('.wzadd input'); if (x) x.focus(); }, 0); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
    const left = DEPT_HINTS.filter((x) => !m.depts.some((d) => d.name === x));
    v.append(U.card('', h('div', { class: 'row wzadd' }, inp, h('button', { type: 'button', onclick: add }, '+ أضف القسم')),
      left.length ? h('div', {}, h('p', { class: 'desc' }, 'أو اضغط للإضافة السريعة:'), h('div', { class: 'chips' }, left.map((x) => h('button', { type: 'button', class: 'chip', onclick: () => { addDept(m, x); rr(); } }, '+ ' + x)))) : null));
    for (const d of m.depts) {
      const subs = deptSubs(m, d.name); const sb = { n: '' };
      const si = U.input(sb, 'n', { placeholder: 'مادة أخرى في القسم' });
      const addS = () => { const n = si.value.trim(); if (!n) return; if (m.subjects.some((s) => s.name === n)) return U.toast('المادة موجودة'); m.subjects.push({ name: n, dept: d.name, lab: 0, tail: false }); U.change(); rr(); };
      si.addEventListener('keydown', (e) => { if (e.key === 'Enter') addS(); });
      const nm = U.input(d, 'name'); let before = d.name;
      nm.addEventListener('change', () => { const nn = d.name; if (!nn) { d.name = before; return rr(); } TU.rename.renameDept(before, nn);
        const s1 = m.subjects.find((s) => s.name === before && s.dept === nn); if (s1 && !m.subjects.some((s) => s.name === nn)) { TU.rename.renameSubject(before, nn); s1.name = nn; } before = nn; rr(); });
      const nT = m.teachers.filter((t) => t.dept === d.name).length;
      v.append(h('div', { class: 'wzitem' },
        h('div', { class: 'row', style: 'margin:0' }, nm, h('span', { class: 'desc' }, nT ? nT + ' معلم' : ''),
          U.twoTap(h('button', { type: 'button', class: 'danger small', style: 'margin-inline-start:auto' }, 'حذف القسم'), nT ? 'يحذف معلميه أيضًا: تأكيد' : 'تأكيد', () => { delDept(m, d); rr(); })),
        h('div', { class: 'chips' }, subs.map((s) => h('span', { class: 'chip on' }, s.name,
          subs.length > 1 ? U.twoTap(h('button', { type: 'button', class: 'x', title: 'حذف المادة' }, '×'), '؟', () => { delSubject(m, s); rr(); }) : null)),
          h('span', { class: 'row', style: 'margin:0' }, si, h('button', { type: 'button', class: 'ghost small', onclick: addS }, '+ مادة')))));
    }
  }

  // ---------- 3. المعلمون ----------
  function delTeacher(m, t) {
    m.teachers = m.teachers.filter((x) => x !== t);
    for (const k of Object.keys(m.assign)) if (m.assign[k] === t.id) delete m.assign[k];
    m.rules = m.rules.filter((r) => !(r.tt === K.TEACHER && r.target === t.short)); U.change();
  }
  function uniqueShort(m, n) { let s = n, k = 2; while (m.teachers.some((t) => t.short === s)) s = n + ' ' + k++; return s; }
  function deptPicker(m, key, count) {
    const f = U.S[key] = U.S[key] || {};
    if (!m.depts.some((d) => d.name === f.d)) f.d = (m.depts[0] || {}).name;
    return [f, h('div', { class: 'chips tabs' }, m.depts.map((d) => { const c = count(d.name);
      return h('button', { type: 'button', class: 'chip' + (f.d === d.name ? ' on' : '') + (c.bad ? ' bad' : ''), onclick: () => { f.d = d.name; rr(); } }, d.name, h('small', {}, c.text)); }))];
  }
  function stepTeachers(v, m) {
    if (!m.depts.length) return v.append(U.msgs(['أضف الأقسام في الخطوة السابقة أولًا']));
    const [f, picker] = deptPicker(m, 'wzT', (d) => { const n = m.teachers.filter((t) => t.dept === d).length; return { text: String(n), bad: !n }; });
    v.append(picker);
    const subs = deptSubs(m, f.d).map((s) => s.name);
    const ta = h('textarea', { rows: 4, placeholder: 'الصق أسماء معلمي قسم ' + f.d + '، اسم في كل سطر\nمثل:\nأحمد سالم\nخالد يوسف' });
    const addAll = () => {
      const names = ta.value.split(/\n|،|,/).map((x) => x.trim()).filter(Boolean); if (!names.length) return U.toast('اكتب اسمًا واحدًا على الأقل');
      for (const n of names) { const short = uniqueShort(m, n); m.teachers.push({ id: U.uid(), name: n, short, subject: subs[0] || '', subject2: '', dept: f.d, category: PLAIN_T, wing: '', wingSup: false, email: '', notes: '', quota: '' }); }
      U.change(); U.toast('أُضيف ' + names.length + ' معلم'); rr();
    };
    v.append(U.card('', ta, h('div', { class: 'row' }, h('button', { type: 'button', onclick: addAll }, '+ أضف المعلمين إلى ' + f.d))));
    const ts = m.teachers.filter((t) => t.dept === f.d);
    if (!ts.length) return;
    const tb = h('tbody');
    for (const t of ts) {
      const nm = U.input(t, 'short'); let before = t.short;
      nm.addEventListener('change', () => { const n = t.short; if (!n || m.teachers.some((x) => x !== t && x.short === n)) { t.short = before; U.toast(n ? 'الاسم مكرر' : 'الاسم فارغ'); return rr(); } if (t.name === before || !t.name) t.name = n; TU.rename.renameTeacher(before, n); before = n; });
      const head = { v: t.category === HEAD }; const hd = U.check(head, 'v', { onchange: (x) => { t.category = x ? HEAD : PLAIN_T; } });
      tb.append(h('tr', {}, h('td', {}, nm),
        subs.length > 1 ? h('td', {}, U.select(t, 'subject', subs, { blank: false })) : null,
        h('td', { class: 'num' }, U.input(t, 'quota', { type: 'number', min: 0, max: 40, placeholder: '—' })),
        h('td', {}, hd),
        h('td', {}, U.twoTap(h('button', { type: 'button', class: 'danger small' }, '✕'), 'تأكيد', () => { delTeacher(m, t); rr(); }))));
    }
    v.append(U.card(f.d + ' (' + ts.length + ')', h('p', { class: 'lead' }, '«النصاب»: حصص المعلم المطلوبة في الأسبوع (اختياري، يُقارن بما يُسند إليه). «رئيس القسم»: يُعامل بقيود رئيس القسم في المحرك.'),
      h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['الاسم في الجدول', subs.length > 1 ? 'المادة' : null, 'النصاب', 'رئيس القسم', ''].filter((x) => x !== null).map((x) => h('th', {}, x)))), tb))));
  }

  // ---------- 4. الفصول ----------
  function setCount(m, grade, track, code, n) {
    const mine = m.classes.filter((c) => c.grade === grade && (c.track || '') === (track || ''));
    const tmpl = mine[0] ? Object.assign({}, mine[0].periods) : {};
    const base = (code || grade) + (track ? ' ' + track : '');
    for (let k = mine.length; k < n; k++) { let j = k + 1, name = base + '/' + j; while (m.classes.some((c) => c.name === name)) name = base + '/' + (++j); m.classes.push({ name, grade, track: track || '', students: 25, periods: Object.assign({}, tmpl) }); }
    for (const c of mine.slice(n)) { m.classes = m.classes.filter((x) => x !== c); for (const k of Object.keys(m.assign)) if (k.startsWith(c.name + '|')) delete m.assign[k]; }
    U.change();
  }
  function stepClasses(v, m) {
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
    const ks = stages(m); if (!ks.length) return;
    const tb = h('tbody');
    for (const k of ks) {
      const mine = m.classes.filter((c) => stageKey(c) === k); const [g, tr] = k.split('|');
      const cnt = { n: mine.length };
      const code = (mine[0].name.split('/')[0] || g).replace(tr ? ' ' + tr : '', '');
      tb.append(h('tr', {}, h('td', {}, h('b', {}, stageName(k))),
        h('td', { class: 'num' }, U.input(cnt, 'n', { type: 'number', min: 1, max: 40, onchange: (n) => { setCount(m, g, tr, code, Math.max(1, num(n, 1))); rr(); } })),
        h('td', {}, mine.map((c) => c.name).join('، ')),
        h('td', {}, U.twoTap(h('button', { type: 'button', class: 'danger small' }, '✕'), 'تأكيد', () => { setCount(m, g, tr, code, 0); rr(); }))));
    }
    v.append(U.card('الصفوف (' + m.classes.length + ' فصل)', h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['الصف', 'الشعب', 'الفصول', ''].map((x) => h('th', {}, x)))), tb))));
  }

  // ---------- 5. الحصص المقررة: جدول المادة × الصف، والرقم يسري على شعب الصف كلها ----------
  function stepPeriods(v, m) {
    const ks = stages(m), tot = TTM.weekTotal(m);
    if (!ks.length || !m.subjects.length) return v.append(U.msgs(['أدخل الأقسام والفصول أولًا']));
    const first = (k) => m.classes.find((c) => stageKey(c) === k);
    const sums = {};
    const sumOf = (k) => Object.values(first(k).periods || {}).reduce((a, x) => a + num(x), 0);
    const pill = (k) => { const n = sumOf(k); return h('span', { class: 'pill ' + (n > tot ? 'err' : n === tot ? 'ok' : n ? 'warn' : 'err') }, n + '/' + tot); };
    const head = h('tr', {}, h('th', {}, 'المادة'), ks.map((k) => h('th', {}, stageName(k))));
    const tb = h('tbody');
    for (const d of m.depts) for (const s of deptSubs(m, d.name)) {
      tb.append(h('tr', {}, h('td', {}, s.name, s.name !== d.name ? h('small', { class: 'desc' }, ' · ' + d.name) : null), ks.map((k) => {
        const hold = { n: num(first(k).periods && first(k).periods[s.name]) || '' };
        const inp = U.input(hold, 'n', { type: 'number', min: 0, max: 20, placeholder: '0', onchange: (n) => {
          for (const c of m.classes.filter((c) => stageKey(c) === k)) { c.periods = c.periods || {}; if (num(n)) c.periods[s.name] = num(n); else { delete c.periods[s.name]; delete m.assign[c.name + '|' + s.name]; } }
          sums[k].replaceWith(sums[k] = pill(k)); } });
        return h('td', { class: 'num' }, inp);
      })));
    }
    const foot = h('tr', { class: 'sum' }, h('td', {}, 'المجموع / خانات الأسبوع'), ks.map((k) => h('td', {}, sums[k] = pill(k))));
    v.append(U.card('', h('p', { class: 'lead' }, 'اكتب عدد الحصص الأسبوعية، واترك الخانة فارغة إن لم تُدرَّس المادة في الصف. الرقم يسري على كل شعب الصف. والمجموع الأخضر يملأ الأسبوع كاملًا، والأصفر يترك حصصًا فارغة.'),
      h('div', { class: 'scroll' }, h('table', { class: 't wzgrid' }, h('thead', {}, head), tb, h('tfoot', {}, foot))),
      ks.length > 1 ? h('div', { class: 'row' }, h('span', { class: 'desc' }, 'نسخ حصص صف إلى آخر:'), copyCtl(m, ks)) : null));
  }
  function copyCtl(m, ks) {
    const o = { a: ks[0], b: ks[1] }; const opts = ks.map((k) => [k, stageName(k)]);
    return h('span', { class: 'row', style: 'margin:0' }, U.select(o, 'a', opts, { blank: false }), '←', U.select(o, 'b', opts, { blank: false }),
      h('button', { type: 'button', class: 'ghost small', onclick: () => { if (o.a === o.b) return; const src = m.classes.find((c) => stageKey(c) === o.a).periods || {};
        for (const c of m.classes.filter((c) => stageKey(c) === o.b)) { c.periods = Object.assign({}, src); for (const k of Object.keys(m.assign)) if (k.startsWith(c.name + '|') && !num(c.periods[k.split('|')[1]])) delete m.assign[k]; }
        U.change(); rr(); } }, 'انسخ'));
  }

  // ---------- 6. الميزانية: لكل قسم شبكة الفصل × المادة، والخانة معلم ----------
  function stepBudget(v, m) {
    if (!m.depts.length || !m.classes.length) return v.append(U.msgs(['أدخل الأقسام والمعلمين والفصول أولًا']));
    const [f, picker] = deptPicker(m, 'wzB', (d) => { const n = unassigned(m, d); return { text: n ? n + ' باقية' : '✓', bad: !!n }; });
    const all = unassigned(m);
    v.append(h('div', { class: 'row' }, h('button', { type: 'button', class: 'warn', disabled: !all, onclick: () => { for (const d of m.depts) TU.distribute(d.name); U.S.wizWhy = null; U.toast('وُزّعت الخانات الباقية'); rr(); } }, 'وزّع الباقي آليًا في كل الأقسام' + (all ? ' (' + all + ')' : '')),
      h('span', { class: 'desc' }, 'يختار لكل خانة أقل معلمي المادة حملًا دون تجاوز نصابه. راجع بعده ما شئت.')));
    v.append(picker);
    const subs = deptSubs(m, f.d).map((s) => s.name), ts = m.teachers.filter((t) => t.dept === f.d);
    const loads = TTM.teacherLoads(m);
    if (!ts.length) return v.append(U.msgs(['القسم بلا معلمين: أضفهم في خطوة «المعلمون»']));
    const opts = (s) => { const a = ts.filter((t) => t.subject === s || t.subject2 === s), b = ts.filter((t) => !a.includes(t)); return [...a, ...b].map((t) => [t.id, t.short + ' (' + (loads[t.id] || 0) + (num(t.quota) ? '/' + num(t.quota) : '') + ')']); };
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
      subs.length && tb.children.length ? h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'الفصل'), subs.map((s) => h('th', {}, s)))), tb)) : h('p', { class: 'desc' }, 'لا حصص لمواد هذا القسم: راجع «الحصص المقررة».'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'ghost small', onclick: () => { TU.distribute(f.d); rr(); } }, 'وزّع الباقي آليًا في ' + f.d)),
      h('p', { class: 'desc' }, 'حمل المعلمين (الحصص / النصاب):'), lb));
  }

  // ---------- 7. الرغبات ----------
  const WISHES = [
    ['first', 'لا يأخذ الحصة الأولى'], ['last', 'لا يأخذ الحصة الأخيرة'], ['free', 'يوم بلا حصص (تفرّغ)'], ['slot', 'لا حصة في يوم وحصة معينين'], ['period', 'لا يأخذ حصة معينة في كل الأيام'],
  ];
  function wishText(r) {
    const t = plain(r.type), lv = r.level === TTV.levels[1] ? ' (إن أمكن)' : '';
    if (t === 'أيام التفرغ') return 'يوم بلا حصص: ' + r.value + lv;
    if (t === 'لا حصة') return 'لا حصة: ' + r.value + lv;
    return r.type + (r.value ? ': ' + r.value : '') + lv;
  }
  function stepWishes(v, m) {
    if (!m.teachers.length) return v.append(U.msgs(['أضف المعلمين أولًا']));
    const P = num(m.school.periods, 7);
    const w = U.S.wzW = U.S.wzW || { t: '', k: 'first', day: m.school.days[0], p: '1', lv: TTV.levels[0] };
    const NO = ruleType('لا حصة'), FREE = ruleType('أيام التفرغ');
    const extra = h('span', { class: 'row', style: 'margin:0' });
    if (w.k === 'free' || w.k === 'slot') extra.append(U.select(w, 'day', m.school.days, { blank: false }));
    if (w.k === 'slot' || w.k === 'period') extra.append(U.select(w, 'p', Array.from({ length: P }, (_, i) => [String(i + 1), 'الحصة ' + U.ordinal(i)]), { blank: false }));
    const add = () => {
      const t = m.teachers.find((x) => x.id === w.t); if (!t) return U.toast('اختر المعلم');
      const val = { first: '1', last: String(P), period: w.p, slot: w.day + ': ' + w.p, free: w.day }[w.k];
      const r = { tt: K.TEACHER, target: t.short, type: w.k === 'free' ? FREE : NO, pattern: '', value: val, level: w.lv, weight: '', active: true, note: (WISHES.find((x) => x[0] === w.k) || [])[1] || '' };
      if (m.rules.some((x) => x.tt === r.tt && x.target === r.target && x.type === r.type && x.value === r.value)) return U.toast('الرغبة مسجلة');
      m.rules.push(r); U.change(); U.toast('أُضيفت الرغبة'); rr();
    };
    v.append(U.card('أضف رغبة',
      h('p', { class: 'lead' }, 'يمكنك تخطي هذه الخطوة. «إلزامي» لا يكسره المحرك أبدًا (أكثره يضيّق الجدول)، و«إن أمكن» يراعيه ما استطاع.'),
      h('div', { class: 'row' }, U.select(w, 't', m.teachers.map((t) => [t.id, t.short + ' — ' + t.dept]), { blank: 'المعلم' }),
        U.select(w, 'k', WISHES, { blank: false, onchange: rr }), extra,
        U.select(w, 'lv', [[TTV.levels[0], 'إلزامي'], [TTV.levels[1], 'إن أمكن']], { blank: false }),
        h('button', { type: 'button', onclick: add }, '+ أضف'))));
    const mine = m.rules.map((r, i) => [r, i]).filter(([r]) => r.tt === K.TEACHER);
    const other = m.rules.length - mine.length;
    if (mine.length) v.append(U.card('رغبات المعلمين (' + mine.length + ')', h('ul', { class: 'wzlist' }, mine.map(([r, i]) => h('li', {}, h('b', {}, r.target), ' — ', wishText(r),
      U.twoTap(h('button', { type: 'button', class: 'danger small' }, '✕'), 'تأكيد', () => { m.rules.splice(i, 1); U.change(); rr(); }))))));
    v.append(h('p', { class: 'desc' }, (other ? 'وفي المشروع ' + other + ' قيدًا للمواد والأدوار. ' : '') + 'القيود المتقدمة (المواد، الأدوار، الاجتماعات، أوزان المحرك) في ', h('a', { href: '#rules', onclick: (e) => { e.preventDefault(); U.go('rules'); } }, '«القيود»'), '.'));
  }

  // ---------- 8. التوليد: شاشة «التوليد» نفسها، بعد فحص مختصر ----------
  function stepGen(v, m) {
    const val = TTM.validate(m);
    if (val.ok && !m.result) v.append(h('div', { class: 'wzready' }, h('b', {}, 'كل شيء جاهز.'), ' اضغط «توليد سريع»: دقيقة أو أقل، ويبقى الجدول قابلًا للتعديل بعده.'));
    const gen = U.TABS.find((t) => t.id === 'gen'); gen.render(v);
  }

  // ---------- 9. الجدول ----------
  function stepDone(v, m) {
    if (!m.result) return v.append(U.msgs(['لا جدول بعد: ارجع إلى «التوليد»']));
    const r = m.result, need = Object.values(TTM.teacherLoads(m)).reduce((a, x) => a + x, 0);
    v.append(h('div', { class: 'wzready' }, h('b', {}, 'وُلّد جدول ' + (m.school.name || 'المدرسة') + '.'), ' وُضعت ' + r.placed + ' من ' + need + ' حصة.'));
    const tile = (title, desc, tab) => h('button', { type: 'button', class: 'wztile', onclick: () => U.go(tab) }, h('b', {}, title), h('small', {}, desc));
    v.append(h('div', { class: 'wztiles' },
      tile('اعرض الجداول', 'جدول كل فصل وكل معلم والشامل، مع التبديل والتعديل', 'tables'),
      tile('اطبع أو صدّر', 'PDF بحجم A4، وExcel وCSV', 'out'),
      tile('التقارير', 'ما لم يُستوفَ من الرغبات، والعدالة بين المعلمين', 'reports'),
      tile('حسّن الجدول', 'توليد عميق لدقائق يبحث عن جدول أفضل', 'gen')));
    v.append(h('p', { class: 'desc' }, 'لتعديل أي بيانات: اضغط الخطوة من الشريط أعلاه، ثم ولّد من جديد.'));
  }
})();
