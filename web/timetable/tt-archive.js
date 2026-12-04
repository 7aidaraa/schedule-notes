// سجل الجداول: آخر 3 جداول مولَّدة لكل مدرسة، باسم المدرسة، في هذا المتصفح وحده (مفتاح tt.archive.v1).
// كل جدول لقطة كاملة للمشروع كما كان عند توليده (المدرسة والمعلمون والفصول والجدول)، فالاستعادة تعيد الجدول بعينه.
// يُعرض في صفحة «المدارس» (tt-schools.js) تحت كل مدرسة.
(function () {
  const U = window.TU, h = U.h;
  const KEY = 'tt.archive.v1';
  const LIMIT = 3;
  const A = U.arch = {};

  A.LIMIT = LIMIT;
  A.nameOf = (m) => (m.school && m.school.name || '').trim() || 'بلا اسم';
  A.read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { console.warn(e); return {}; } };
  A.write = (all) => localStorage.setItem(KEY, JSON.stringify(all));
  A.list = (name) => A.read()[name] || [];
  A.names = () => { const all = A.read(); return Object.keys(all).filter((n) => all[n].length); };

  // لقطة: المشروع كما هو بلا السجل والتوليدات السابقة
  function snapshot(m, label) {
    const model = JSON.parse(JSON.stringify(m)); model.log = []; model.history = [];
    return { at: m.result.at || new Date().toISOString(), saved: new Date().toISOString(), label: label || m.result.label || '', total: m.result.total, placed: m.result.placed, model };
  }

  // يُضيف جدولًا إلى سجل مدرسته ويُسقط الأقدم فوق ثلاثة. يعيد false إن تعذّر الحفظ (المساحة).
  A.add = (m, label) => {
    if (!m.result || !m.result.cells) return false;
    const all = A.read(), name = A.nameOf(m);
    all[name] = [snapshot(m, label)].concat(all[name] || []).slice(0, LIMIT);
    try { A.write(all); return true; } catch (e) { console.warn(e); return false; }
  };
  A.remove = (name, i) => {
    const all = A.read(); if (!all[name]) return;
    all[name].splice(i, 1); if (!all[name].length) delete all[name];
    A.write(all);
  };
  A.removeAll = (name) => { const all = A.read(); if (name in all) { delete all[name]; A.write(all); } };
  // تغيير اسم المدرسة ينقل سجلها معها
  A.rename = (from, to) => {
    const all = A.read(); if (!all[from] || from === to) return;
    all[to] = (all[to] || []).concat(all[from]).sort((a, b) => String(b.saved).localeCompare(String(a.saved))).slice(0, LIMIT);
    delete all[from]; A.write(all);
  };
  // تستعيد اللقطة مدرسةً مفتوحة (تُحفظ بزر الحفظ كغيرها)
  A.restore = (name, i) => {
    const s = A.list(name)[i]; if (!s) return;
    const model = JSON.parse(JSON.stringify(s.model));
    model.school.name = name === 'بلا اسم' ? '' : name; // اللقطة قد تسبق تغيير اسم المدرسة: تبقى باسم سجلها
    U.replaceModel(model);
    U.S.openName = name; U.S.sel = null; U.S.cellEd = null; U.S.sv = 'view';
    U.go('tables'); U.toast('استُعيد الجدول: احفظ لتثبيته');
  };

  const when = (iso) => new Date(iso).toLocaleString('ar-KW-u-nu-latn');
  A.when = when;

  // جدول سجل مدرسة: التاريخ، النوع، الثمن، الحصص، استعادة وحذف (ضغطتان لكل منهما)
  A.table = (name) => {
    const list = A.list(name);
    if (!list.length) return h('p', { class: 'desc' }, 'لا جداول بعد: يُضاف كل جدول تولّده تلقائيًا، وتبقى آخر ' + LIMIT + '.');
    return h('table', { class: 'tt' },
      h('thead', {}, h('tr', {}, h('th', {}, 'التاريخ'), h('th', {}, 'النوع'), h('th', {}, 'الثمن'), h('th', {}, 'الحصص'), h('th', {}, ''))),
      h('tbody', {}, list.map((s, i) => h('tr', {},
        h('td', {}, when(s.at)), h('td', {}, s.label || ''), h('td', {}, s.total == null ? '—' : String(s.total)), h('td', {}, s.placed == null ? '—' : String(s.placed)),
        h('td', {}, h('div', { class: 'row' },
          U.twoTap(h('button', { type: 'button', class: 'ghost' }, 'استعادة'), U.S.dirty ? 'تأكيد: تضيع التغييرات غير المحفوظة' : 'تأكيد الاستعادة', () => A.restore(name, i)),
          U.twoTap(h('button', { type: 'button', class: 'danger' }, 'حذف'), 'تأكيد الحذف', () => { A.remove(name, i); U.render(); })))))));
  };
})();
