// التشغيل: تحميل المشروع المحفوظ في المتصفح، وزر الحفظ، وقائمة «ملف» (جديد، تجريبي، Excel، ملف المشروع، منصة الملاحظات).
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

  // استبدال المشروع: ضغطتان في شاشة تأكيد داخل الصفحة (لا confirm())
  function confirmReplace(title, text, go) {
    if (!U.S.m.teachers.length && !U.S.m.classes.length && !U.S.m.subjects.length) return go();
    const v = U.$('view');
    v.replaceChildren(U.card(title, h('p', {}, text), h('p', { class: 'desc' }, 'المشروع الحالي يُستبدل. نزّل «ملف المشروع» أولًا إن أردت الاحتفاظ به.'),
      h('div', { class: 'row' }, U.twoTap(h('button', { type: 'button', class: 'danger' }, 'استبدال المشروع'), 'تأكيد الاستبدال', go),
        h('button', { type: 'button', class: 'ghost', onclick: () => TU.fileAction('jsonOut') }, 'تنزيل ملف المشروع'),
        h('button', { type: 'button', class: 'ghost', onclick: () => U.render() }, 'إلغاء'))));
  }
  const pick = (id) => new Promise((ok) => { const inp = U.$(id); inp.value = ''; inp.onchange = () => ok(inp.files[0] || null); inp.click(); });

  TU.fileAction = async (k) => {
    try {
      if (k === 'new') return confirmReplace('مدرسة جديدة', 'تبدأ مشروعًا فارغًا.', () => { U.replaceModel(TTM.emptySchool()); U.S.tab = 'school'; U.render(); U.toast('مشروع جديد: احفظ بعد التعبئة'); });
      if (k === 'demo') return confirmReplace('مدرسة تجريبية', 'مدرسة بأسماء وهمية لتجربة المنصة.', () => { U.replaceModel(TTM.demoSchool()); U.S.tab = 'school'; U.render(); U.toast('حُمّلت المدرسة التجريبية (لم تُحفظ)'); });
      if (k === 'xlsxBlank') return await TU.xlsx.exportData(true);
      if (k === 'xlsxOut') return await TU.xlsx.exportData(false);
      if (k === 'jsonOut') { U.download('مشروع_' + (U.S.m.school.name || 'مدرسة').replace(/[\\/:*?"<>|]/g, '') + '_' + U.stamp() + '.json', JSON.stringify(U.S.m), 'application/json'); return U.toast('نُزّل ملف المشروع ✓'); }
      if (k === 'jsonIn') {
        const f = await pick('pickJson'); if (!f) return;
        let m; try { m = JSON.parse(await f.text()); } catch (e) { return U.toast('الملف ليس ملف مشروع صالحًا'); }
        if (!m || !m.school || !Array.isArray(m.teachers)) return U.toast('الملف ليس ملف مشروع من هذه المنصة');
        return confirmReplace('فتح ملف مشروع', f.name, () => { U.replaceModel(m); U.toast('فُتح المشروع (احفظ)'); });
      }
      if (k === 'xlsxIn') {
        const f = await pick('pickXlsx'); if (!f) return;
        U.toast('يقرأ الملف…');
        const { model, notes } = await TU.xlsx.importXlsx(f);
        const v = U.$('view'); const val = TTM.validate(model);
        return v.replaceChildren(U.card('مراجعة الاستيراد: ' + f.name,
          h('p', {}, model.subjects.length + ' مادة · ' + model.classes.length + ' فصل · ' + model.teachers.length + ' معلم · ' + Object.keys(model.assign).length + ' خانة توزيع · ' + model.rules.length + ' قيد'),
          U.msgs(val.err, notes.concat(val.warn).slice(0, 40)),
          h('div', { class: 'row' }, U.twoTap(h('button', { type: 'button' }, 'اعتماد (يستبدل المشروع)'), 'تأكيد', () => { model.school.times = model.school.times || []; U.replaceModel(model); U.S.tab = 'school'; U.render(); U.toast('اعتُمد الاستيراد (احفظ)'); }),
            h('button', { type: 'button', class: 'ghost', onclick: () => U.render() }, 'إلغاء'))));
      }
      if (k === 'flatIn') { if (!U.S.m.teachers.length || !U.S.m.classes.length) return U.toast('أدخل المعلمين والفصول أولًا (أو استوردها من Excel)'); return await TU.edit.importScreen(); }
      if (k === 'notes') return notesScreen();
    } catch (e) { U.toast('تعذّر: ' + (e.message || e)); }
  };

  // ---------- من منصة الملاحظات (قراءة فقط، بكلمة المطور) ----------
  function notesScreen() {
    const f = { pass: '' }; const out = h('div');
    const inp = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'كلمة المطور' });
    U.$('view').replaceChildren(U.card('استيراد من منصة الملاحظات',
      h('p', { class: 'lead' }, 'يقرأ المعلمين (القسم، المادتان، الفئة، مشرف الجناح) وقيود المعلمين والمواد والأدوار من منصة الملاحظات، ويضيف إلى المشروع ما ليس فيه. لا يكتب شيئًا في منصة الملاحظات، وكلمة السر لا تُحفظ.'),
      h('div', { class: 'row' }, inp, h('button', { type: 'button', onclick: async (e) => { f.pass = inp.value; e.target.disabled = true; out.replaceChildren(h('p', { class: 'desc' }, 'يقرأ…')); try { out.replaceChildren(await notesPreview(f.pass)); } catch (err) { out.replaceChildren(U.msgs([String(err.message || err)])); } e.target.disabled = false; } }, 'اقرأ'),
        h('button', { type: 'button', class: 'ghost', onclick: () => U.render() }, 'رجوع')), out));
  }
  async function call(pass, action) {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass, action }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'تعذّر الاتصال'); return j;
  }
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
  if (!had) U.S.tab = 'school';
  U.render();
})();
