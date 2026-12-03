// «الرئيسية»: لوحة نَسَق: خطوات بناء الجدول بحالة كل خطوة، والخطوة التالية مميزة.
(function () {
  const U = window.TU, h = U.h;
  U.addTab('home', 'الرئيسية', (v) => {
    const m = U.S.m, s = m.school, r = m.result;
    const assigned = Object.keys(m.assign || {}).length;
    const steps = [
      ['school', 'المدرسة', s.name ? s.name + ' · ' + s.days.length + ' أيام × ' + s.periods + ' حصص' : 'الاسم والأيام والحصص والفرص', !!s.name],
      ['subjects', 'المواد والأقسام', m.subjects.length ? m.subjects.length + ' مادة' : 'المواد وحصصها لكل صف', m.subjects.length > 0],
      ['classes', 'الفصول', m.classes.length ? m.classes.length + ' فصل' : 'الصفوف والشعب والمسارات', m.classes.length > 0],
      ['teachers', 'المعلمون', m.teachers.length ? m.teachers.length + ' معلم' : 'الأسماء والأقسام والأنصبة', m.teachers.length > 0],
      ['budget', 'الميزانيات', assigned ? assigned + ' خانة موزعة' : 'من يدرّس ماذا في كل فصل', assigned > 0],
      ['rules', 'القيود', m.rules.length ? m.rules.length + ' قيد' : 'رغبات المعلمين وضوابط المواد (اختياري)', m.rules.length > 0],
      ['gen', 'التوليد', r ? 'الثمن ' + r.total + (r.placed != null ? ' · ' + r.placed + ' حصة' : '') : 'سريع أو عميق، في متصفحك', !!r],
      ['tables', 'الجداول', r ? 'عرض وتعديل وتبديل' : 'تظهر بعد التوليد', !!(r && (m.log || []).length)],
      ['out', 'الطباعة والتصدير', 'A4 وExcel وCSV', false],
    ];
    const next = steps.findIndex((x) => !x[3]);
    v.append(h('div', { class: 'hero' },
      h('h1', {}, s.name ? 'جدول ' + s.name : 'أهلًا بك في نَسَق'),
      h('p', {}, 'من البيانات إلى جدول مطبوع: أدخل المدرسة ومن يدرّس ماذا، وضع القيود، ثم ولّد الجدول وعدّله واطبعه. كل شيء يبقى في متصفحك، والحفظ بزر.'),
      h('div', { class: 'row' },
        h('button', { type: 'button', onclick: () => TU.wizard.open() }, r ? 'خطوة بخطوة' : (s.name ? 'أكمل خطوة بخطوة' : 'ابدأ خطوة بخطوة')),
        next < 0 ? h('button', { type: 'button', class: 'ghost', onclick: () => U.go('tables') }, 'افتح الجداول') : null,
        m.teachers.length ? null : h('button', { type: 'button', class: 'ghost', onclick: () => TU.fileAction('demo') }, 'جرّب بمدرسة تجريبية'),
        h('button', { type: 'button', class: 'ghost', onclick: () => TU.fileAction('xlsxIn') }, 'استيراد من Excel'))));
    v.append(h('div', { class: 'steps' }, steps.map((x, i) => h('div', { class: 'step' + (x[3] ? ' done' : '') + (i === next ? ' now' : ''), onclick: () => U.go(x[0]) },
      h('div', { class: 'k' }, h('i', {}, x[3] ? '✓' : String(i + 1)), h('b', {}, x[1])), h('small', {}, x[2])))));
    v.append(U.card('ملاحظات المعلمين',
      h('p', { class: 'lead' }, 'المعلمون يرسلون ملاحظاتهم على الجدول من الصفحة الأولى للمنصة، وتصل إلى «ملاحظات المعلمين» هنا لتتحول إلى قيود.'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'ghost', onclick: () => U.go('notes') }, 'افتح الملاحظات'))));
  });
})();
