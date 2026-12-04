// «المدارس»: كل مدرسة محفوظة في هذا المتصفح وسجلها (آخر 3 جداول، tt-archive.js).
// المخزن tt.schools.v1: { اسم المدرسة: { model, saved } }. كل «حفظ» يكتب المدرسة المفتوحة فيه أيضًا،
// وU.S.openName اسمها عند فتحها، فتغيير الاسم ينقلها وسجلها ولا يتركها مكررة.
// وملف «كل المدارس» (kind: nasaq-schools) ينقلها كلها مع سجلاتها إلى جهاز آخر.
(function () {
  const U = window.TU, h = U.h, A = U.arch;
  const KEY = 'tt.schools.v1';
  const S = TU.schools = {};

  S.read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { console.warn(e); return {}; } };
  const write = (all) => localStorage.setItem(KEY, JSON.stringify(all));
  const empty = (m) => !m.teachers.length && !m.classes.length && !m.subjects.length;

  // يكتب المدرسة المفتوحة في القائمة. يعيد false إن تعذّر (المساحة).
  S.put = (m) => {
    if (empty(m)) return true;
    const all = S.read(), name = A.nameOf(m), old = U.S.openName;
    if (old && old !== name && all[old]) { delete all[old]; A.rename(old, name); }
    all[name] = { model: m, saved: new Date().toISOString() };
    try { write(all); U.S.openName = name; return true; } catch (e) { console.warn(e); return false; }
  };
  S.remove = (name) => { const all = S.read(); delete all[name]; write(all); A.removeAll(name); };
  S.open = (name) => {
    const x = S.read()[name]; if (!x) return;
    TU.leaveOpen('فتح «' + name + '»', 'تُفتح المدرسة المحفوظة مكان المفتوحة الآن.', () => {
      U.S.m = U.upgrade(JSON.parse(JSON.stringify(x.model))); U.S.openName = name;
      U.S.sel = null; U.S.cellEd = null; U.S.vf = null; U.S.sv = 'view';
      save0(); U.go(TU.wizard.home()); U.toast('فُتحت «' + name + '»');
    });
  };

  // كل حفظ يحدّث القائمة؛ وعند البدء تُضاف المدرسة المحفوظة سابقًا إن لم تكن فيها
  const save0 = U.save;
  U.save = () => { save0(); if (!S.put(U.S.m)) U.toast('حُفظ، لكن تعذّر حفظه في «المدارس» (المساحة ممتلئة؟): نزّل ملف المشروع'); };
  const load0 = U.load;
  U.load = () => { const had = load0(); if (had && !empty(U.S.m)) { const n = A.nameOf(U.S.m); if (!S.read()[n]) S.put(U.S.m); U.S.openName = n; } return had; };

  // ---------- النقل بين الأجهزة: ملف واحد لكل المدارس وسجلاتها ----------
  S.exportBundle = () => {
    const all = S.read(); const n = Object.keys(all).length;
    if (!n) return U.toast('لا مدارس محفوظة بعد: احفظ المدرسة أولًا');
    U.download('مدارس_نسق_' + U.stamp() + '.json', JSON.stringify({ kind: 'nasaq-schools', v: 1, at: new Date().toISOString(), schools: all, archive: A.read() }), 'application/json');
    U.toast('نُزّل ملف ' + n + ' مدرسة' + (U.S.dirty ? ' (بلا التغييرات غير المحفوظة)' : '') + ' ✓');
  };
  S.importBundle = (j, fname) => {
    const inc = j.schools || {}, have = S.read(), inArch = j.archive || {};
    const names = Array.from(new Set(Object.keys(inc).filter((n) => inc[n] && inc[n].model && inc[n].model.school).concat(Object.keys(inArch).filter((n) => (inArch[n] || []).length))));
    if (!names.length) return U.toast('الملف بلا مدارس');
    const open = U.S.openName;
    U.$('view').replaceChildren(U.card('استيراد مدارس: ' + fname,
      h('ul', {}, names.map((n) => h('li', {}, n + ' — ' + (!inc[n] ? 'سجل فقط' : have[n] ? 'تحل محل المحفوظة بهذا الاسم' : 'جديدة') + ' · سجلها: ' + (inArch[n] || []).length + ' جدول'))),
      open && inc[open] && U.S.dirty ? h('p', { class: 'desc' }, 'المدرسة المفتوحة «' + open + '» في الملف: تغييراتها غير المحفوظة تضيع.') : null,
      h('div', { class: 'row' }, U.twoTap(h('button', { type: 'button' }, 'اعتماد وإضافة إلى المدارس'), 'تأكيد', () => {
        const all = S.read(), arch = A.read();
        for (const n of names) {
          if (inc[n] && inc[n].model) all[n] = inc[n];
          const key = (s) => (s.saved || '') + '|' + s.at + '|' + s.total;
          const seen = new Set(); arch[n] = (inArch[n] || []).concat(arch[n] || []).filter((s) => !seen.has(key(s)) && seen.add(key(s)))
            .sort((a, b) => String(b.saved || b.at).localeCompare(String(a.saved || a.at))).slice(0, A.LIMIT);
          if (!arch[n].length) delete arch[n];
        }
        try { write(all); A.write(arch); } catch (e) { return U.toast('تعذّر الحفظ (المساحة ممتلئة؟)'); }
        if (open && all[open] && inc[open]) { U.S.m = U.upgrade(JSON.parse(JSON.stringify(all[open].model))); save0(); }
        U.go('schools'); U.toast('أُضيفت ' + names.length + ' مدرسة ✓');
      }), h('button', { type: 'button', class: 'ghost', onclick: () => U.render() }, 'إلغاء'))));
  };

  // ---------- الصفحة ----------
  U.addTab('schools', 'المدارس', (v) => {
    const m = U.S.m, all = S.read(), open = A.nameOf(m);
    const isOpen = (n) => n === open && !empty(m);
    v.append(h('p', { class: 'lead' }, 'كل مدرسة حفظتها في هذا المتصفح، وتحت كل مدرسة سجلها: آخر ' + A.LIMIT + ' جداول.'));
    v.append(h('div', { class: 'row' },
      h('button', { type: 'button', onclick: () => TU.fileAction('in') }, 'استيراد ملف'),
      h('button', { type: 'button', class: 'ghost', onclick: () => TU.fileAction('out') }, 'تصدير…'),
      h('button', { type: 'button', class: 'ghost', onclick: () => TU.fileAction('new') }, '+ مدرسة جديدة')));
    v.append(h('p', { class: 'desc' }, 'المدارس في هذا المتصفح وحده. لنقلها إلى جهاز آخر: «تصدير ← كل المدارس وسجلاتها» ثم «استيراد ملف» هناك.'));
    // المفتوحة أولًا، ثم الأحدث حفظًا؛ ومعها ما له سجل وليس في القائمة
    const names = Array.from(new Set(Object.keys(all).concat(A.names())));
    if (!empty(m) && !names.includes(open)) names.push(open);
    names.sort((a, b) => (isOpen(b) - isOpen(a)) || String((all[b] || {}).saved || '').localeCompare(String((all[a] || {}).saved || '')));
    if (!names.length) { v.append(U.card('', h('p', {}, 'لا مدارس بعد: ابدأ «مدرسة جديدة» أو «استيراد ملف» (ملف شيت «نظام الجدول المدرسي» أو ملف مشروع).'))); return; }
    for (const n of names) {
      const x = all[n], mm = isOpen(n) ? m : x && x.model;
      const facts = mm ? [mm.teachers.length + ' معلم', mm.classes.length + ' فصل', (mm.rules || []).length + ' قيد', mm.result ? 'فيها جدول' : 'بلا جدول'] : ['في السجل وحده'];
      if (x) facts.push('آخر حفظ ' + A.when(x.saved)); else if (isOpen(n)) facts.push('لم تُحفظ بعد');
      const acts = h('div', { class: 'row' });
      if (isOpen(n)) {
        acts.append(h('button', { type: 'button', onclick: () => U.go(TU.wizard.home()) }, 'متابعة العمل'));
        if (U.S.dirty || !x) acts.append(h('button', { type: 'button', class: 'ghost', onclick: () => { U.save(); U.render(); } }, 'حفظ'));
        if (m.result) acts.append(h('button', { type: 'button', class: 'ghost', onclick: () => { U.toast(A.add(m, 'نسخة يدوية') ? 'حُفظ الجدول في السجل ✓' : 'تعذّر الحفظ في السجل (المساحة ممتلئة؟)'); U.render(); } }, 'احفظ الجدول الحالي في السجل'));
      } else {
        if (x) acts.append(h('button', { type: 'button', onclick: () => S.open(n) }, 'فتح'));
        acts.append(U.twoTap(h('button', { type: 'button', class: 'danger' }, x ? 'حذف المدرسة وسجلها' : 'حذف السجل'), 'تأكيد الحذف', () => { S.remove(n); U.render(); U.toast('حُذفت «' + n + '»'); }));
      }
      v.append(U.card(n + (isOpen(n) ? ' · المفتوحة الآن' : ''), h('p', { class: 'desc' }, facts.join(' · ')), acts,
        h('h3', {}, 'السجل'), A.table(n)));
    }
  }, () => String(Object.keys(S.read()).length || ''));
})();
