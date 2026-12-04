// أرشيف الجداول: آخر 3 جداول مولَّدة لكل مدرسة، باسم المدرسة، في هذا المتصفح وحده (مفتاح tt.archive.v1).
// كل جدول لقطة كاملة للمشروع كما كان عند توليده (المدرسة والمعلمون والفصول والجدول)، فالاستعادة تعيد الجدول بعينه.
(function () {
  const U = window.TU, h = U.h;
  const KEY = 'tt.archive.v1';
  const LIMIT = 3;
  const A = U.arch = {};

  A.LIMIT = LIMIT;
  A.nameOf = (m) => (m.school && m.school.name || '').trim() || 'بلا اسم';
  A.read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { console.warn(e); return {}; } };
  A.list = (name) => A.read()[name] || [];
  A.names = () => Object.keys(A.read()).filter((n) => A.read()[n].length);

  // لقطة: المشروع كما هو بلا السجل والتوليدات السابقة (تُعاد كتابتها عند الاستعادة)
  function snapshot(m, label) {
    const model = JSON.parse(JSON.stringify(m)); model.log = []; model.history = []; model.dirty = undefined;
    return { at: m.result.at || new Date().toISOString(), saved: new Date().toISOString(), label: label || m.result.label || '', total: m.result.total, placed: m.result.placed, model };
  }

  // يُضيف جدولًا إلى أرشيف مدرسته ويُسقط الأقدم فوق ثلاثة. يعيد false إن تعذّر الحفظ (المساحة).
  A.add = (m, label) => {
    if (!m.result || !m.result.cells) return false;
    const all = A.read(), name = A.nameOf(m);
    all[name] = [snapshot(m, label)].concat(all[name] || []).slice(0, LIMIT);
    try { localStorage.setItem(KEY, JSON.stringify(all)); return true; }
    catch (e) { console.warn(e); return false; }
  };
  A.remove = (name, i) => {
    const all = A.read(); if (!all[name]) return;
    all[name].splice(i, 1); if (!all[name].length) delete all[name];
    localStorage.setItem(KEY, JSON.stringify(all));
  };
  // تستعيد اللقطة مكان المشروع الحالي (يُحفظ بزر الحفظ كغيره)
  A.restore = (name, i) => {
    const s = A.list(name)[i]; if (!s) return;
    U.replaceModel(JSON.parse(JSON.stringify(s.model)));
    U.S.sel = null; U.S.cellEd = null; U.S.tab = 'tables'; U.S.sv = 'view';
    U.go('tables'); U.toast('استُعيد الجدول: احفظ لتثبيته');
  };

  const when = (iso) => new Date(iso).toLocaleString('ar-KW-u-nu-latn');

  TU.views = TU.views || {};
  TU.views.arch = (v) => {
    const m = U.S.m, names = A.names();
    v.append(U.card('حفظ جدول الآن',
      h('p', { class: 'desc' }, 'يُحفظ الجدول الحالي نسخة في أرشيف «' + A.nameOf(m) + '»، ويُسقط الأقدم إن صار العدد أكثر من ' + LIMIT + '. الأرشيف في هذا المتصفح وحده.'),
      h('div', { class: 'row' }, m.result
        ? h('button', { type: 'button', onclick: () => { if (A.add(m, 'نسخة يدوية')) U.toast('حُفظ في الأرشيف ✓'); else U.toast('تعذّر الحفظ في الأرشيف (المساحة ممتلئة؟)'); U.render(); } }, 'احفظ نسخة في الأرشيف')
        : h('span', { class: 'desc' }, 'لا جدول مولَّد بعد.'))));
    if (!names.length) { v.append(U.card('', h('p', {}, 'الأرشيف فارغ: يُضاف الجدول تلقائيًا عند كل توليد ناجح.'))); return; }
    for (const name of names) {
      const list = A.list(name);
      v.append(U.card(name + (name === A.nameOf(m) ? ' · المدرسة الحالية' : ''),
        h('table', { class: 'tt' },
          h('thead', {}, h('tr', {}, h('th', {}, 'التاريخ'), h('th', {}, 'النوع'), h('th', {}, 'الثمن'), h('th', {}, 'الحصص'), h('th', {}, ''))),
          h('tbody', {}, list.map((s, i) => h('tr', {},
            h('td', {}, when(s.at)), h('td', {}, s.label || ''), h('td', {}, s.total == null ? '—' : String(s.total)), h('td', {}, s.placed == null ? '—' : String(s.placed)),
            h('td', {}, h('div', { class: 'row' },
              h('button', { type: 'button', class: 'ghost', onclick: () => A.restore(name, i) }, 'استعادة'),
              U.twoTap(h('button', { type: 'button', class: 'danger' }, 'حذف'), 'تأكيد الحذف', () => { A.remove(name, i); U.render(); })))))))))
    }
  };
})();
