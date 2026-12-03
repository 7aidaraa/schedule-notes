// أدوات الواجهة المشتركة وحالة الصفحة: المدرسة الحالية، والحفظ في المتصفح بزر، والتنزيل، والإشعار.
// لا حفظ تلقائي: كل حفظ بزر «حفظ» (قاعدة المنصة)، وتنبيه قبل مغادرة صفحة فيها تغييرات.
(function () {
  const KEY = 'tt.school.v1';
  const U = window.TU = {};
  U.S = { m: null, dirty: false, tab: 'home' };

  U.h = function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v; else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v;
      else if (k in el && k !== 'list') { try { el[k] = v; } catch (e) { el.setAttribute(k, v); } } else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return el;
  };
  const h = U.h;
  U.$ = (id) => document.getElementById(id);
  U.esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let toastT = 0;
  U.toast = (msg) => { const t = U.$('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 2600); };

  // الحذف وكل ما لا رجعة فيه: ضغطتان (الثانية خلال 4 ثوان)، بلا confirm() (تحجبه متصفحات التطبيقات).
  U.twoTap = (btn, label, fn) => {
    let armed = 0; const orig = btn.textContent;
    btn.addEventListener('click', () => {
      if (Date.now() - armed < 4000) { armed = 0; btn.textContent = orig; fn(); return; }
      armed = Date.now(); btn.textContent = label || 'اضغط مرة أخرى للتأكيد';
      setTimeout(() => { if (armed && Date.now() - armed >= 4000) { armed = 0; btn.textContent = orig; } }, 4100);
    });
    return btn;
  };

  U.uid = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // ---------- الحالة والحفظ ----------
  U.load = () => {
    try { const raw = localStorage.getItem(KEY); if (raw) { U.S.m = upgrade(JSON.parse(raw)); return true; } } catch (e) { console.warn(e); }
    U.S.m = TTM.emptySchool(); return false;
  };
  function upgrade(m) { const e = TTM.emptySchool(); for (const k of Object.keys(e)) if (m[k] === undefined) m[k] = e[k]; for (const k of Object.keys(e.school)) if (m.school[k] === undefined) m.school[k] = e.school[k]; return m; }
  U.upgrade = upgrade;
  U.save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(U.S.m)); U.setDirty(false); U.toast('حُفظ ✓'); }
    catch (e) { U.toast('تعذّر الحفظ في المتصفح (المساحة ممتلئة؟): نزّل ملف المشروع'); }
  };
  U.setDirty = (v = true) => { U.S.dirty = v; const d = U.$('dirty'); if (d) d.classList.toggle('hidden', !v); };
  U.change = () => U.setDirty(true);
  U.replaceModel = (m) => { U.S.m = upgrade(m); U.setDirty(true); U.render(); };
  window.addEventListener('beforeunload', (e) => { if (U.S.dirty) { e.preventDefault(); e.returnValue = ''; } });

  U.download = (name, data, type) => {
    const blob = data instanceof Blob ? data : new Blob([data], { type: type || 'application/octet-stream' });
    const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  };
  U.stamp = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };

  // ---------- عناصر إدخال مربوطة بالنموذج ----------
  // field(obj, key, {type, list, min, max, placeholder, onchange}) ← <input>/<select> يكتب في obj[key] ويعلّم التغيير
  U.input = (obj, key, opt = {}) => {
    const el = h('input', { type: opt.type || 'text', value: obj[key] == null ? '' : obj[key], placeholder: opt.placeholder || '', min: opt.min, max: opt.max, step: opt.step, class: opt.cls });
    if (opt.list) el.setAttribute('list', opt.list);
    el.addEventListener('change', () => { obj[key] = opt.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value.trim(); U.change(); if (opt.onchange) opt.onchange(obj[key]); });
    return el;
  };
  U.select = (obj, key, options, opt = {}) => {
    const el = h('select', { class: opt.cls });
    if (opt.blank !== false) el.append(h('option', { value: '' }, opt.blank || '—'));
    for (const o of options) { const [v, t] = Array.isArray(o) ? o : [o, o]; el.append(h('option', { value: v, selected: String(obj[key] ?? '') === String(v) }, t)); }
    if (obj[key] && !options.some((o) => String(Array.isArray(o) ? o[0] : o) === String(obj[key]))) el.append(h('option', { value: obj[key], selected: true }, obj[key] + ' (غير موجود)'));
    el.addEventListener('change', () => { obj[key] = el.value; U.change(); if (opt.onchange) opt.onchange(el.value); });
    return el;
  };
  U.check = (obj, key, opt = {}) => {
    const el = h('input', { type: 'checkbox', checked: !!obj[key] });
    el.addEventListener('change', () => { obj[key] = el.checked; U.change(); if (opt.onchange) opt.onchange(el.checked); });
    return el;
  };
  U.datalist = (id, values) => { let dl = U.$(id); if (!dl) { dl = h('datalist', { id }); document.body.append(dl); } dl.replaceChildren(...[...new Set(values)].filter(Boolean).map((v) => h('option', { value: v }))); return id; };
  U.card = (title, ...kids) => h('section', { class: 'card' }, title ? h('h2', {}, title) : null, ...kids);
  U.msgs = (err, warn, okText) => {
    const ul = h('ul', { class: 'msgs' });
    for (const e of err || []) ul.append(h('li', { class: 'err' }, e));
    for (const w of warn || []) ul.append(h('li', { class: 'warn' }, w));
    if (!(err || []).length && !(warn || []).length && okText) ul.append(h('li', { class: 'ok' }, okText));
    return ul;
  };
  U.teacherName = (id) => { const t = U.S.m.teachers.find((x) => x.id === id); return t ? t.short : '—'; };
  U.dayName = (d) => U.S.m.school.days[d] || ('يوم ' + (d + 1));
  U.ordinal = (p) => TTV.ordinals[p] || String(p + 1);

  // ---------- القائمة الجانبية (مجموعات وأيقونات) ----------
  U.TABS = [];
  U.addTab = (id, title, render, badge) => U.TABS.push({ id, title, render, badge });
  const GROUPS = [['', ['home', 'wiz']], ['البيانات', ['school', 'subjects', 'classes', 'teachers', 'budget']], ['البناء', ['rules', 'gen']],
    ['النتيجة', ['tables', 'reports', 'out']], ['التواصل', ['notes']], ['المرجع', ['help']]];
  const ICON = {
    home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', wiz: 'M5 4h4v4H5zM5 16h4v4H5zM15 10h4v4h-4zM9 6h3a2 2 0 0 1 2 2v2M9 18h3a2 2 0 0 0 2-2v-2', school: 'M3 21h18M5 21V8l7-4 7 4v13M9 21v-5h6v5M9 11h.01M15 11h.01',
    subjects: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h7', classes: 'M3 4h18v12H3zM8 20h8M12 16v4',
    teachers: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a5 5 0 0 0-4-5',
    budget: 'M4 4h16v16H4zM4 10h16M10 4v16', rules: 'M4 6h10M4 12h16M4 18h7M17 4v4M14 18h6',
    gen: 'M13 2L4 14h7l-1 8 9-12h-7z', tables: 'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18',
    reports: 'M4 20V10M10 20V4M16 20v-7M22 20H2', out: 'M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M7 14h10v7H7z',
    notes: 'M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12zM8 11h8M8 14h5', help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 0 1 4.9.7c0 1.8-2.4 2.3-2.4 3.8M12 17h.01',
  };
  const svg = (id) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICON[id] || ICON.help); s.append(p); return s; };
  U.go = (id) => { U.S.tab = id; document.body.classList.remove('nav'); U.render(); window.scrollTo(0, 0); };
  const groupOf = (id) => (GROUPS.find((g) => g[1].includes(id)) || ['', []])[0];
  U.render = () => {
    const nav = U.$('tabs'); nav.replaceChildren();
    const ordered = [];
    for (const [g, ids] of GROUPS) { const ts = ids.map((id) => U.TABS.find((t) => t.id === id)).filter(Boolean); if (!ts.length) continue; if (g) nav.append(h('div', { class: 'grp' }, g)); for (const t of ts) { ordered.push(t); nav.append(btn(t)); } }
    for (const t of U.TABS) if (!ordered.includes(t)) nav.append(btn(t));
    const tab = U.TABS.find((t) => t.id === U.S.tab) || U.TABS[0];
    U.$('crumb').replaceChildren(groupOf(tab.id) || 'نَسَق', h('b', {}, tab.title));
    const v = U.$('view'); v.replaceChildren(); tab.render(v);
    const s = U.S.m.school; U.$('schoolLine').textContent = [s.name, s.year].filter(Boolean).join(' · ') || 'منصة الجداول المدرسية';
  };
  function btn(t) {
    const b = h('button', { type: 'button', class: U.S.tab === t.id ? 'on' : '', onclick: () => U.go(t.id) }); b.append(svg(t.id), h('span', {}, t.title));
    const n = t.badge ? t.badge() : ''; if (n) b.append(h('span', { class: 'n' }, n)); return b;
  }
})();
