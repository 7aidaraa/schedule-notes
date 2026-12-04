// التشغيل: تحميل المشروع المحفوظ في المتصفح، وزر الحفظ، وقائمة «ملف» (استيراد، تصدير، المدارس، جديد، تجريبي)، ومنصة الملاحظات.
(function () {
  const U = window.TU, h = U.h;
  const API = 'https://zywdedrtcaolsosufoae.supabase.co/functions/v1/api';
  const menu = U.$('fileMenu');
  const closeMenu = () => menu.classList.add('hidden');
  U.$('fileBtn').addEventListener('click', (e) => { e.stopPropagation(); menu.classList.toggle('hidden'); });
  document.addEventListener('click', (e) => { if (!menu.contains(e.target)) closeMenu(); });
  U.$('saveBtn').addEventListener('click', () => U.save());
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); U.save(); } });
  menu.querySelectorAll('[data-file]').forEach((b) => b.addEventListener('click', () => { closeMenu(); TU.fileAction(b.dataset.file); }));

  // مدرسة أخرى مكان المفتوحة: إن كان فيها ما لم يُحفظ، شاشة داخل الصفحة: احفظها ثم تابع، أو تابع بلا حفظ (ضغطتان)، أو إلغاء
  function leaveOpen(title, text, go) {
    const run = () => { U.S.openName = null; go(); };
    if (!U.S.dirty) return run();
    U.$('view').replaceChildren(U.card(title, h('p', {}, text), h('p', { class: 'desc' }, 'في المدرسة المفتوحة «' + U.arch.nameOf(U.S.m) + '» تغييرات غير محفوظة.'),
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => { U.save(); run(); } }, 'احفظها ثم تابع'),
        U.twoTap(h('button', { type: 'button', class: 'danger' }, 'تابع بلا حفظ'), 'تأكيد: تضيع التغييرات', run),
        h('button', { type: 'button', class: 'ghost', onclick: () => U.render() }, 'إلغاء'))));
  }
  TU.leaveOpen = leaveOpen;

  // قائمة «ملف»: الاستيراد من زر واحد والتصدير من شاشة واحدة (tt-io.js)، و«المدارس» (tt-schools.js)
  TU.fileAction = async (k) => {
    try {
      if (k === 'new') return leaveOpen('مدرسة جديدة', 'تبدأ مدرسة فارغة، والمدارس المحفوظة باقية في «المدارس».', () => { U.replaceModel(TTM.emptySchool()); U.go('school'); U.toast('مدرسة جديدة: احفظ بعد التعبئة'); });
      if (k === 'demo') return leaveOpen('مدرسة تجريبية', 'مدرسة بأسماء وهمية لتجربة المنصة.', () => { U.replaceModel(TTM.demoSchool()); U.go(TU.wizard.home()); U.toast('حُمّلت المدرسة التجريبية (لم تُحفظ)'); });
      if (k === 'in') return await TU.io.importAny();
      if (k === 'out') return TU.io.exportScreen();
      if (k === 'schools') return U.go('schools');
    } catch (e) { U.toast('تعذّر: ' + (e.message || e)); }
  };

  // ---------- من منصة الملاحظات (قراءة فقط، بكلمة المطور) ----------
  async function call(pass, action) {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass, action }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'تعذّر الاتصال'); return j;
  }
  TU.notesPreview = notesPreview;
  async function notesPreview(pass) {
    const lg = await call(pass, 'login'); if (lg.role !== 'admin') throw new Error('تحتاج كلمة المطور');
    const rs = await call(pass, 'rules');
    const m = U.S.m; const K = TTV.targetKeys; const types = new Set(TTV.ruleTypes.map((t) => t.name));
    const haveShort = new Set(m.teachers.map((t) => t.short));
    const newT = (lg.teachers || []).filter((t) => (t.nick || t.name) && !haveShort.has(t.nick || t.name)).map((t) => ({ id: U.uid(), name: t.name, short: t.nick || t.name, subject: t.subject || '', subject2: t.subject2 || '',
      dept: t.department || '', category: TTV.categories.includes(t.category) ? t.category : TTV.categories[TTV.categories.length - 1], wing: '', wingSup: t.wing_sup === TTV.yes || t.wing_sup === true, email: '', notes: '', quota: '' }));
    const groups = Object.fromEntries((rs.groups || []).map((g) => [g.name, String(g.members || '').split(/[،,]\s*/).filter(Boolean)]));
    const key = (r) => [r.tt, r.target, r.type, r.pattern, r.value].join('|');
    const have = new Set(m.rules.map(key)); const add = []; const skip = {};
    for (const x of rs.rows || []) {
      if (!types.has(x.ctype) || x.level === 'إعفاء') { skip[x.ctype || '—'] = (skip[x.ctype || '—'] || 0) + 1; continue; }
      const base = { type: x.ctype, pattern: x.pattern || '', value: x.value || '', level: x.level || '', weight: x.weight == null ? '' : String(x.weight), active: x.active !== false, note: x.reason || '' };
      let targets = [];
      if (x.target_type === K.TEACHER || x.target_type === K.SUBJECT || x.target_type === K.ROLE) targets = [[x.target_type, x.target]];
      else if (x.target_type === 'ظرف') targets = (groups[x.target] || []).map((n) => [K.TEACHER, n]);
      else { skip[x.target_type + ': ' + x.ctype] = (skip[x.target_type + ': ' + x.ctype] || 0) + 1; continue; }
      for (const [tt, target] of targets) { const r = Object.assign({ tt, target }, base); if (!have.has(key(r))) { have.add(key(r)); add.push(r); } }
    }
    const skipped = Object.entries(skip).map(([k, n]) => 'لم يُنقل (نوع ليس في المحرك أو هدف غير مدعوم): ' + k + ' × ' + n);
    return h('div', {}, h('p', {}, 'معلمون جدد: ' + newT.length + ' · قيود جديدة: ' + add.length),
      U.msgs([], skipped.slice(0, 30)),
      h('div', { class: 'row' }, U.twoTap(h('button', { type: 'button', disabled: !newT.length && !add.length }, 'أضف إلى المشروع'), 'تأكيد', () => {
        m.teachers.push(...newT); m.rules.push(...add); U.change(); U.S.tab = 'teachers'; U.render(); U.toast('أُضيف ' + newT.length + ' معلم و' + add.length + ' قيد (احفظ)'); })));
  }

  // ---------- البدء ----------
  const had = U.load();
  U.setDirty(false);
  U.S.tab = TU.wizard.home();
  const want = decodeURIComponent(location.hash.slice(1)); if (want && U.TABS.some((t) => t.id === want)) U.S.tab = want;
  U.$('menuBtn').addEventListener('click', () => document.body.classList.toggle('nav'));
  U.$('scrim').addEventListener('click', () => document.body.classList.remove('nav'));
  U.render();
})();
