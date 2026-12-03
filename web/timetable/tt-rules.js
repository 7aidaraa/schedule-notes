// شاشة القيود: قيود المادة والدور والمعلم بأنواع المحرك ومواصفاتها (RULE_TYPE_SPECS)، وشرح كل نوع من معجمه،
// والبارامترات العامة (القسم الأول من ورقة القيود) والإعدادات المتقدمة (ورقة «الإعدادات»)، وفحص البيانات بالمحرك.
(function () {
  const U = window.TU, h = U.h;
  const M = () => U.S.m;
  const K = TTV.targetKeys;
  const SECTIONS = [[K.TEACHER, 'قيود المعلمين', 'TEACHER'], [K.SUBJECT, 'قيود المواد', 'SUBJECT'], [K.ROLE, 'قيود الأدوار', 'ROLE']];
  const typesFor = (key) => TTV.ruleTypes.filter((t) => t.spec.targets.includes(key));
  const specOf = (name) => (TTV.ruleTypes.find((t) => t.name === name) || {}).spec || null;
  const VALUE_HINT = {
    INT_POS: 'عدد صحيح موجب', INT_NONNEG: 'عدد صحيح (0 فأكثر)', PERIOD: 'رقم الحصة', PERIODS: 'نافذة الحصص، مثل 1-4',
    PERIODS_OR_SLOTS: 'حصص كل يوم «1، 2» أو خانات «الخميس: 6، 7»', DAY: 'اسم اليوم', DAYS: 'أيام بفاصلة «الأحد، الخميس» أو «مطلق»',
    CONSEC_LEN: 'طول التتابع', TEACHER: 'المعلم المربوط به', RECESS_COST: 'كلفة الفرصة بين الحصتين (عدد)', NONE: 'بلا قيمة',
  };

  function targetOptions(key) {
    const m = M();
    if (key === 'SUBJECT') return m.subjects.map((s) => s.name);
    if (key === 'ROLE') return TTV.roles;
    return m.teachers.map((t) => t.short);
  }
  function valueField(r, spec) {
    const m = M(); const kind = spec ? spec.value : '';
    if (kind === 'NONE') { r.value = ''; return h('span', { class: 'desc' }, '—'); }
    if (kind === 'DAY') return U.select(r, 'value', m.school.days);
    if (kind === 'CONSEC_LEN') return U.select(r, 'value', TTV.consecLengths.map((c) => c.label));
    if (kind === 'TEACHER') return U.select(r, 'value', m.teachers.map((t) => t.short));
    return U.input(r, 'value', { placeholder: VALUE_HINT[kind] || '' });
  }

  function ruleRow(r, i, key) {
    const m = M(); const spec = specOf(r.type);
    const tr = h('tr');
    const redraw = () => { tr.replaceWith(ruleRow(r, i, key)); };
    const del = U.twoTap(h('button', { type: 'button', class: 'danger small' }, '✕'), 'تأكيد', () => { m.rules.splice(i, 1); U.change(); U.render(); });
    const pattern = !spec ? '' : spec.pattern === true ? U.select(r, 'pattern', TTV.patterns) : spec.pattern === 'TEACHER' ? U.select(r, 'pattern', m.teachers.map((t) => t.short), { blank: 'المعلم الثاني' }) : h('span', { class: 'desc' }, '—');
    const level = spec && spec.levels.length ? U.select(r, 'level', spec.levels, { blank: spec.defaultLevel ? '(' + spec.defaultLevel + ')' : '—' }) : h('span', { class: 'desc' }, '—');
    const weight = spec && spec.weight ? U.input(r, 'weight', { type: 'number', min: 0, placeholder: spec.defaultWeight != null ? String(spec.defaultWeight) : '' }) : h('span', { class: 'desc' }, '—');
    const act = h('input', { type: 'checkbox', checked: r.active !== false }); act.addEventListener('change', () => { r.active = act.checked; U.change(); });
    tr.append(
      h('td', {}, U.select(r, 'target', targetOptions(key))),
      h('td', {}, U.select(r, 'type', typesFor(key).map((t) => t.name), { onchange: () => { const s = specOf(r.type); if (s) { r.level = ''; r.weight = ''; r.pattern = ''; r.value = ''; } redraw(); } })),
      h('td', {}, pattern), h('td', {}, valueField(r, spec)), h('td', {}, level), h('td', { class: 'num' }, weight), h('td', {}, act), h('td', {}, U.input(r, 'note', { placeholder: 'السبب' })), h('td', {}, del));
    return tr;
  }

  // رغبة سريعة: معلم + رغبة شائعة ← قيد بلفظ المحرك («لا حصّة» أو «أيام التفرّغ») يظهر في «قيود المعلمين» أدناه.
  const plain = (s) => String(s || '').replace(/[ًٌٍَُِّْ]/g, '');
  const ruleType = (n) => (TTV.ruleTypes.find((t) => plain(t.name) === n) || {}).name;
  const WISHES = [['first', 'لا يأخذ الحصة الأولى'], ['last', 'لا يأخذ الحصة الأخيرة'], ['free', 'يوم بلا حصص (تفرّغ)'], ['slot', 'لا حصة في يوم وحصة معينين'], ['period', 'لا يأخذ حصة معينة في كل الأيام']];
  function quickWish(v, m) {
    if (!m.teachers.length) return;
    const P = TTM.num(m.school.periods, 7);
    const w = U.S.wzW = U.S.wzW || { t: '', k: 'first', day: m.school.days[0], p: '1', lv: TTV.levels[0] };
    const extra = h('span', { class: 'row', style: 'margin:0' });
    if (w.k === 'free' || w.k === 'slot') extra.append(U.select(w, 'day', m.school.days, { blank: false }));
    if (w.k === 'slot' || w.k === 'period') extra.append(U.select(w, 'p', Array.from({ length: P }, (_, i) => [String(i + 1), 'الحصة ' + U.ordinal(i)]), { blank: false }));
    const add = () => {
      const t = m.teachers.find((x) => x.id === w.t); if (!t) return U.toast('اختر المعلم');
      const val = { first: '1', last: String(P), period: w.p, slot: w.day + ': ' + w.p, free: w.day }[w.k];
      const r = { tt: K.TEACHER, target: t.short, type: ruleType(w.k === 'free' ? 'أيام التفرغ' : 'لا حصة'), pattern: '', value: val, level: w.lv, weight: '', active: true, note: (WISHES.find((x) => x[0] === w.k) || [])[1] || '' };
      if (m.rules.some((x) => x.tt === r.tt && x.target === r.target && x.type === r.type && x.value === r.value)) return U.toast('الرغبة مسجلة');
      m.rules.push(r); U.change(); U.toast('أُضيفت الرغبة'); U.render();
    };
    v.append(U.card('أضف رغبة معلم',
      h('p', { class: 'lead' }, 'يمكنك تخطي هذه الخطوة. «إلزامي» لا يكسره المحرك أبدًا (وكثرته تضيّق الجدول)، و«إن أمكن» يراعيه ما استطاع. وكل الرغبات تظهر في «قيود المعلمين» أدناه للتعديل.'),
      h('div', { class: 'row' }, U.select(w, 't', m.teachers.map((t) => [t.id, t.short + ' — ' + t.dept]), { blank: 'المعلم' }),
        U.select(w, 'k', WISHES, { blank: false, onchange: () => U.render() }), extra,
        U.select(w, 'lv', [[TTV.levels[0], 'إلزامي'], [TTV.levels[1], 'إن أمكن']], { blank: false }),
        h('button', { type: 'button', onclick: add }, '+ أضف'))));
  }

  U.addTab('rules', 'الرغبات والقيود', (v) => {
    const m = M();
    quickWish(v, m);
    const f = U.S.rf = U.S.rf || { q: '' };
    // كل ما بعد «قيود المعلمين» في طيّة واحدة: قيود المواد والأدوار، وأوزان المحرك، والاجتماعات، والفحص
    const more = h('div');
    const others = m.rules.filter((r) => r.tt !== K.TEACHER).length;
    const box = (card) => more.append(card);
    for (const [tt, title, key] of SECTIONS) {
      const list = m.rules.map((r, i) => [r, i]).filter(([r]) => r.tt === tt && (!f.q || (r.target + r.type + (r.note || '')).includes(f.q)));
      const tb = h('tbody'); for (const [r, i] of list) tb.append(ruleRow(r, i, key));
      const types = typesFor(key);
      const help = h('details', { class: 'fold' }, h('summary', {}, 'شرح الأنواع (' + types.length + ')'),
        ...types.map((t) => h('p', { class: 'desc' }, h('b', {}, t.name + ': '), t.desc || '')));
      (key === 'TEACHER' ? (c) => v.append(c) : box)(U.card(title + ' (' + list.length + ')',
        key === 'TEACHER' ? h('div', { class: 'row' }, h('span', {}, 'بحث:'), U.input(f, 'q', { placeholder: 'اسم أو نوع أو سبب', onchange: () => U.render() })) : null,
        list.length ? h('div', { class: 'scroll', style: 'max-height:60vh' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['الهدف', 'نوع القيد', 'النمط', 'القيمة', 'الإلزام', 'الوزن', 'مفعّل', 'ملاحظة', ''].map((x) => h('th', {}, x)))), tb)) : h('p', { class: 'desc' }, 'لا قيود.'),
        h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => { m.rules.push({ tt, target: '', type: types[0].name, pattern: '', value: '', level: '', weight: '', active: true, note: '' }); U.change(); U.render(); } }, '+ قيد')),
        help));
    }
    // البارامترات العامة
    const P = m.params = m.params || {};
    const pb = h('div');
    let group = null;
    for (const r of TTV.template.params) {
      if (r.length <= 1 || (r.length > 1 && r.slice(1).every((x) => x === '') )) { if (String(r[0]).startsWith('القسم')) continue; group = h('div'); pb.append(h('h3', { style: 'font-size:14px;color:var(--navy);margin:12px 0 4px' }, r[0]), group); continue; }
      const label = r[0], def = r[5] == null ? '' : String(r[5]);
      const inp = h('input', { value: P[label] == null ? '' : P[label], placeholder: def, style: 'width:110px' });
      inp.addEventListener('change', () => { const x = inp.value.trim(); if (x === '' || x === def) delete P[label]; else P[label] = x; U.change(); });
      (group || pb).append(h('div', { class: 'row', style: 'margin-top:2px' }, h('span', { style: 'flex:1;min-width:220px' }, label, TTV.paramDesc[label] ? h('span', { class: 'desc' }, ' — ' + TTV.paramDesc[label]) : ''), inp));
    }
    box(U.card('البارامترات العامة', h('p', { class: 'lead' }, 'أوزان المحرك وحدوده (القسم الأول من ورقة القيود). الخانة الفارغة = القيمة الافتراضية الظاهرة فيها. عدّل بحذر.'),
      h('details', { class: 'fold' }, h('summary', {}, 'عرض البارامترات (' + Object.keys(P).length + ' معدّل)'), pb)));
    // الإعدادات المتقدمة (ورقة «الإعدادات» عدا ما في شاشة المدرسة)
    const S = m.settings = m.settings || {};
    const skip = new Set(['عدد الحصص اليومية', 'عدد أيام الدوام الأسبوعي', 'موضع الفرصة الأولى (بعد الحصة)', 'موضع الفرصة الثانية (بعد الحصة)', 'مدة الحصة بالدقائق', 'وضع الدراسة الحالي']);
    const sb = h('div');
    for (const r of TTV.template.settings) {
      if (r.length < 2 || r[0] === 'الإعداد') { if (r.length === 1) sb.append(h('h3', { style: 'font-size:14px;color:var(--navy);margin:12px 0 4px' }, r[0])); continue; }
      if (skip.has(r[0])) continue;
      const def = String(r[1]); const inp = h('input', { value: S[r[0]] == null ? '' : S[r[0]], placeholder: def, style: 'width:140px' });
      inp.addEventListener('change', () => { const x = inp.value.trim(); if (x === '' || x === def) delete S[r[0]]; else S[r[0]] = x; U.change(); });
      sb.append(h('div', { class: 'row', style: 'margin-top:2px' }, h('span', { style: 'flex:1;min-width:220px' }, r[0]), inp));
    }
    box(U.card('الاجتماعات ويوم المراجعات وموازنة الأيام', h('p', { class: 'lead' }, 'اجتماع رؤساء الأقسام واجتماعات الأقسام ويوم المراجعات الحكومية وموازنة حصص المعلم بين الأيام.'),
      h('details', { class: 'fold' }, h('summary', {}, 'عرض الإعدادات'), sb)));
    // الفحص
    const out = h('div');
    box(U.card('فحص البيانات والقيود بالمحرك', h('p', { class: 'lead' }, 'يقرأ المحرك البيانات كما سيقرؤها عند التوليد: أخطاء البيانات، وجدوى الجدول، وتعارض القيود.'),
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: async (e) => { e.target.disabled = true; out.replaceChildren(h('p', { class: 'desc' }, 'يفحص المحرك…')); try { out.replaceChildren(renderCheck(await TU.engine.check(M()))); } catch (err) { out.replaceChildren(U.msgs([String(err.message || err)])); } e.target.disabled = false; } }, 'افحص')), out));
    v.append(h('details', { class: 'fold adv', open: others > 0 }, h('summary', {}, 'خيارات متقدمة: قيود المواد والأدوار' + (others ? ' (' + others + ')' : '') + '، وأوزان المحرك، والاجتماعات، وفحص القيود'), more));
  }, () => M().rules.length || '');

  function renderCheck(c) {
    const err = [], warn = [];
    for (const e of c.dataErrors || []) err.push(typeof e === 'string' ? e : (e.message || e.msg || JSON.stringify(e)));
    for (const u of c.unresolved || []) warn.push('توزيع غير محلول: ' + (u.className || '') + ' ' + (u.subjectKey || '') + ' ' + (u.teacherShortName || ''));
    const F = c.feas || {}; const sum = F.summary || {};
    for (const b of F.blocking || []) err.push(describe(b));
    const st = {}; for (const s of F.structural || []) st[s.type] = (st[s.type] || 0) + 1;
    for (const [t, n] of Object.entries(st)) warn.push('ملاحظة بنيوية: ' + (TU.label(t) || t) + ' × ' + n);
    const conf = c.conflicts && (c.conflicts.conflicts || c.conflicts.items || (Array.isArray(c.conflicts) ? c.conflicts : []));
    for (const x of conf || []) warn.push('تعارض قيود: ' + (x.message || x.msg || x.desc || JSON.stringify(x)).slice(0, 300));
    return h('div', {}, h('p', {}, 'الحكم: ', sum.canProceed ? h('span', { class: 'pill ok' }, 'يمكن التوليد') : h('span', { class: 'pill err' }, 'يوقف التوليد')),
      U.msgs(err, warn, 'لا أخطاء ولا تعارض.'));
  }
  function describe(b) { return [TU.label(b.type) || b.type, b.target, b.message || b.detail || ''].filter(Boolean).join(' — '); }
  // تسميات أنواع الكسور والملاحظات من معجم المحرك
  const LBL = {}; (function walk(x) { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { if (Array.isArray(x.brk) && x.t) x.brk.forEach((b) => { if (!LBL[b]) LBL[b] = x.t; }); Object.values(x).forEach(walk); } })(TTV.glossary);
  TU.label = (type) => LBL[type] || ({ SEVENTH_SUPPLY_SHORT: 'نقص من يغطي الحصة الأخيرة' })[type] || '';
})();
