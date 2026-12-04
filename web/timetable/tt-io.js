// الاستيراد والتصدير من مكان واحد. «استيراد ملف» يقبل JSON وExcel وCSV ويتعرف على نوعه بنفسه:
//   JSON: ملف مشروع (مدرسة واحدة) أو ملف «كل المدارس» · Excel: شيت «نظام الجدول المدرسي» أو قالب المنصة
//   (ورقتا «المواد» و«المعلمون»)، أو جدول جاهز (ورقة «تصدير_الجدول») · CSV: جدول جاهز.
// و«تصدير…» شاشة واحدة لكل المخرجات.
(function () {
  const U = window.TU, h = U.h;
  const M = () => U.S.m;
  const pick = () => new Promise((ok) => { const inp = U.$('pickAny'); inp.value = ''; inp.onchange = () => ok(inp.files[0] || null); inp.click(); });
  const ext = (f) => ((f.name.match(/\.([^.]+)$/) || [])[1] || '').toLowerCase();
  // اسم المدرسة من اسم الملف: «نظام الجدول المدرسي - مدرسة كذا.xlsx» ← «مدرسة كذا»
  const nameFromFile = (f) => { const b = f.name.replace(/\.[^.]+$/, '').replace(/_\d{4}-\d\d-\d\d$/, '').replace(/^(مشروع|بيانات)_/, '').replace(/\s*\(\d+\)$/, ''); return b.split(/\s+-\s+/).pop().trim(); };

  async function importAny(file) {
    file = file || await pick(); if (!file) return;
    const e = ext(file);
    if (e === 'json') {
      let j; try { j = JSON.parse((await file.text()).replace(/^﻿/, '')); } catch (x) { return U.toast('ملف JSON غير صالح'); }
      if (j && j.kind === 'nasaq-schools') return TU.schools.importBundle(j, file.name);
      if (j && j.school && Array.isArray(j.teachers)) return review(j, [], file, 'ملف مشروع', false);
      return U.toast('ملف JSON ليس من هذه المنصة');
    }
    if (e === 'csv') return flat(file);
    if (e === 'xlsx' || e === 'xlsm') {
      U.toast('يقرأ الملف…');
      const sh = await TU.xlsx.readSheets(file);
      const hasFlat = !!(sh['تصدير_الجدول'] && sh['تصدير_الجدول'].filter((r) => r.some((x) => String(x).trim())).length > 1);
      if (sh['المواد'] && sh['المعلمون']) { const { model, notes } = TTM.fromSheets(sh); return review(model, notes, file, 'بيانات مدرسة (Excel)', hasFlat); }
      if (hasFlat || Object.keys(sh).length === 1) return flat(file);
      return U.toast('لم تتعرف المنصة على الملف: لا ورقتا «المواد» و«المعلمون»، ولا ورقة «تصدير_الجدول»');
    }
    U.toast('صيغة غير معروفة: تقبل المنصة JSON وExcel (xlsx) وCSV');
  }

  // جدول جاهز: يُعتمد للمدرسة المفتوحة (أسماؤه تطابق معلميها وفصولها)
  function flat(file) {
    if (!M().teachers.length || !M().classes.length) return U.toast('هذا جدول جاهز: افتح مدرسته أولًا (أو استورد بياناتها) ثم استورده');
    return TU.edit.importScreen(file);
  }

  // مراجعة مدرسة قبل اعتمادها: الأعداد، والاسم (يُعدَّل)، وما يُستبدل، والملاحظات
  function review(model, notes, file, kind, hasFlat) {
    model = U.upgrade(model); model.school.times = model.school.times || [];
    const val = TTM.validate(model);
    const st = { name: (model.school.name || '').trim() || nameFromFile(file) };
    const warn = h('p', { class: 'desc' });
    const paint = () => {
      const have = TU.schools.read()[st.name.trim()];
      warn.textContent = [have ? 'في «المدارس» مدرسة بهذا الاسم: الاعتماد يحل محلها (وسجلها باقٍ).' : 'تُضاف مدرسة جديدة إلى «المدارس»، والمحفوظة باقية.',
        U.S.dirty ? 'في المدرسة المفتوحة «' + U.arch.nameOf(M()) + '» تغييرات غير محفوظة تضيع.' : ''].filter(Boolean).join(' ');
    };
    const nameIn = h('input', { value: st.name, style: 'max-width:340px' }); nameIn.addEventListener('input', () => { st.name = nameIn.value; paint(); }); paint();
    U.$('view').replaceChildren(U.card('مراجعة الاستيراد: ' + file.name,
      h('p', {}, 'النوع: ' + kind + ' · ' + model.subjects.length + ' مادة · ' + model.classes.length + ' فصل · ' + model.teachers.length + ' معلم · ' + Object.keys(model.assign).length + ' خانة توزيع · ' + model.rules.length + ' قيد' + (model.result ? ' · فيه جدول' : '')),
      h('div', { class: 'row' }, h('span', {}, 'اسم المدرسة:'), nameIn), warn,
      U.msgs(val.err, notes.concat(val.warn).slice(0, 40)),
      h('div', { class: 'row' }, U.twoTap(h('button', { type: 'button' }, 'اعتماد وإضافة إلى المدارس'), 'تأكيد', () => {
        const n = st.name.trim(); if (!n) return U.toast('اكتب اسم المدرسة');
        model.school.name = n; U.S.openName = null; U.replaceModel(model); U.save(); U.go(TU.wizard.home()); U.toast('أُضيفت «' + n + '» وفُتحت ✓');
      }),
        hasFlat ? h('button', { type: 'button', class: 'ghost', onclick: () => flat(file) }, 'بل استورد الجدول الجاهز الذي فيه (للمدرسة المفتوحة)') : null,
        h('button', { type: 'button', class: 'ghost', onclick: () => U.render() }, 'إلغاء'))));
  }

  function jsonOut() {
    U.download('مشروع_' + U.arch.nameOf(M()).replace(/[\\/:*?"<>|]/g, '') + '_' + U.stamp() + '.json', JSON.stringify(M()), 'application/json');
    U.toast('نُزّل ملف المشروع ✓');
  }

  function exportScreen() {
    const m = M(), r = m.result;
    const row = (label, desc, fn, main) => h('div', { class: 'row' },
      h('button', { type: 'button', class: main ? '' : 'ghost', onclick: () => Promise.resolve().then(fn).catch((e) => U.toast('تعذّر: ' + (e.message || e))) }, label), h('span', { class: 'desc' }, desc));
    const has = m.teachers.length || m.classes.length;
    U.$('view').replaceChildren(U.card('تصدير', h('p', { class: 'lead' }, 'كل ما يخرج من المنصة من هنا، وكل ملف منها يعود بـ«استيراد ملف». والطباعة في «الجدول ← الطباعة».'),
      h('h3', {}, 'المدرسة المفتوحة: ' + U.arch.nameOf(m)),
      has ? row('ملف المشروع (JSON)', 'نسخة كاملة: البيانات والقيود والجدول.', jsonOut, true) : h('p', { class: 'desc' }, 'لا بيانات في المدرسة المفتوحة.'),
      has ? row('بيانات المدرسة (Excel)', 'بأوراق شيت «نظام الجدول المدرسي»: تُعدَّل في Excel ثم تُستورد.', () => TU.xlsx.exportData(false)) : null,
      r ? row('الجداول (Excel)', 'جدول المعلّمين، جدول الصفوف، جداول المعلّمين الفرديّة، حمل المعلمين، تصدير_الجدول، سجل التعديلات، تقرير الكسور.', () => TU.xlsx.exportOutputs()) : null,
      r ? row('الجدول (CSV)', 'ورقة «تصدير_الجدول» وحدها.', () => TU.xlsx.exportCsv()) : null,
      h('h3', {}, 'كل المدارس'),
      row('كل المدارس وسجلاتها (JSON)', 'ملف واحد لنقل المدارس المحفوظة وسجلاتها إلى جهاز آخر.', () => TU.schools.exportBundle()),
      h('h3', {}, 'قالب'),
      row('قالب Excel فارغ', 'لتعبئة مدرسة جديدة في Excel ثم استيرادها.', () => TU.xlsx.exportData(true)),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'ghost', onclick: () => U.render() }, 'رجوع'))));
    window.scrollTo(0, 0);
  }

  TU.io = { importAny, exportScreen, jsonOut, nameFromFile };
})();
