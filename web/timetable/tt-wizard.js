// إطار الخطوات: تسع خطوات من اسم المدرسة إلى الجدول، هي القائمة الجانبية نفسها. لكل خطوة شرط «التالي» وسبب المنع،
// و«حفظ والتالي» زر يحفظ في المتصفح. شاشات الخطوات في ملفاتها (tt-data.js، tt-rules.js، tt-gen.js، tt-view.js).
// المواصفة: docs/مواصفة_2026-12-03_المعالج.md
(function () {
  const U = window.TU, h = U.h;
  const num = TTM.num;
  const stageKey = (c) => (c.grade || '') + '|' + (c.track || '');
  const stageName = (k) => k.split('|').filter(Boolean).join(' ');
  const stages = (m) => [...new Set(m.classes.map(stageKey))];
  function unassigned(m, dept) {
    let n = 0;
    for (const c of m.classes) for (const s of m.subjects) if ((!dept || s.dept === dept) && num(c.periods && c.periods[s.name]) && !m.assign[c.name + '|' + s.name]) n++;
    return n;
  }
  const STEPS = [
    { id: 'school', title: 'المدرسة', lead: 'اسم مدرستك وأيام الدوام وعدد الحصص في اليوم.',
      check: (m) => { const w = []; if (!m.school.name) w.push('اكتب اسم المدرسة'); if (!m.school.days.length) w.push('اختر أيام الدوام'); if (num(m.school.periods) < 2 || num(m.school.periods) > 10) w.push('عدد الحصص بين 2 و10'); return w; } },
    { id: 'depts', title: 'الأقسام والمواد', lead: 'أقسام المدرسة، ولكل قسم مادته أو مواده.',
      check: (m) => { const w = []; if (!m.depts.length) w.push('أضف قسمًا واحدًا على الأقل'); for (const d of m.depts) if (!m.subjects.some((s) => s.dept === d.name)) w.push('القسم «' + d.name + '» بلا مادة'); return w; } },
    { id: 'teachers', title: 'المعلمون', lead: 'معلمو كل قسم: الصق الأسماء دفعة واحدة.',
      check: (m) => (m.teachers.length ? [] : ['أضف المعلمين']).concat(m.depts.filter((d) => !m.teachers.some((t) => t.dept === d.name)).map((d) => 'القسم «' + d.name + '» بلا معلمين')) },
    { id: 'classes', title: 'الفصول', lead: 'الصفوف وعدد شعب كل صف.', check: (m) => (m.classes.length ? [] : ['أضف صفًا واحدًا على الأقل']) },
    { id: 'periods', title: 'الحصص المقررة', lead: 'كم حصة في الأسبوع لكل مادة في كل صف.',
      check: (m) => { if (!m.classes.length) return ['أضف الفصول أولًا']; const w = [], tot = TTM.weekTotal(m);
        for (const c of m.classes) { const sum = Object.values(c.periods || {}).reduce((a, v) => a + num(v), 0);
          if (!sum) w.push('الفصل «' + c.name + '» بلا حصص'); else if (sum > tot) w.push('الفصل «' + c.name + '»: ' + sum + ' حصة أكثر من خانات الأسبوع ' + tot); }
        return w; } },
    { id: 'budget', title: 'الميزانية', lead: 'من يدرّس كل مادة في كل فصل.', soft: true,
      check: (m) => { const n = unassigned(m); return n ? [n + ' خانة بلا معلم: اختر معلمها أو اضغط «وزّع الباقي آليًا»'] : []; } },
    { id: 'rules', title: 'الرغبات والقيود', lead: 'رغبات المعلمين وضوابط المواد (اختيارية).', check: () => [] },
    { id: 'gen', title: 'التوليد', lead: 'المنصة تبني الجدول بنفسها.', check: (m) => (m.result ? [] : ['ولّد الجدول أولًا']) },
    { id: 'tables', title: 'الجدول', lead: 'اعرض الجداول وعدّلها، ثم اطبعها أو صدّرها.', check: () => [] },
  ];
  const firstOpen = (m) => { const i = STEPS.findIndex((s) => s.check(m).length); return i < 0 ? STEPS.length - 1 : i; };
  TU.wizard = { STEPS, firstOpen, stageKey, stageName, stages, unassigned, home: () => STEPS[firstOpen(U.S.m)].id };

  // يرسم الشاشة: الخطوة بعنوانها وشرحها وزرّي السابق/التالي، وغير الخطوة (الملاحظات، المعجم) بعنوانها وحده.
  TU.wizard.frame = (tab, v) => {
    const i = STEPS.findIndex((s) => s.id === tab.id);
    if (i < 0) { v.append(h('div', { class: 'wzhead' }, h('h1', {}, tab.title))); return tab.render(v); }
    const st = STEPS[i], m = U.S.m, upTo = firstOpen(m);
    v.append(h('div', { class: 'wzhead' }, h('small', {}, 'الخطوة ' + (i + 1) + ' من ' + STEPS.length),
      h('div', { class: 'wzprog' }, STEPS.map((s, j) => h('i', { class: j === i ? 'on' : j < upTo ? 'ok' : '' }))),
      h('h1', {}, st.title), h('p', {}, st.lead)));
    tab.render(v);
    if (i === STEPS.length - 1) return;
    const why = U.S.wizWhy && st.check(m).length ? st.check(m) : null;
    const next = () => {
      const w = st.check(U.S.m);
      if (w.length && !(st.soft && why)) { U.S.wizWhy = w; U.render(); return; }
      U.save(); U.go(STEPS[i + 1].id);
    };
    v.append(h('div', { class: 'wzfoot' },
      why ? U.msgs(why.slice(0, 6)) : null,
      why && st.soft ? h('p', { class: 'desc' }, 'اضغط «حفظ والتالي» مرة أخرى لتكمل بلا معلم لهذه الخانات (لن تُوضع في الجدول).') : null,
      h('div', { class: 'row' },
        i ? h('button', { type: 'button', class: 'ghost', onclick: () => U.go(STEPS[i - 1].id) }, '→ السابق') : null,
        h('button', { type: 'button', class: 'big', onclick: next }, st.id === 'rules' && !m.rules.length ? 'تخطَّ ← التالي' : 'حفظ والتالي ←'))));
  };
})();
