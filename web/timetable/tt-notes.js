// «ملاحظات المعلمين»: صندوق الطلبات ودفتر الهواتف من خادم منصة الملاحظات (الإجراءات نفسها: list, delete, contacts,
// contact_save, contact_delete)، و«حوّل إلى قيد» يضيف القيد إلى مشروع الجدول المحلي. كلمة المطور في الذاكرة وحدها.
(function () {
  const U = window.TU, h = U.h;
  const API = 'https://zywdedrtcaolsosufoae.supabase.co/functions/v1/api';
  const N = { pass: '', sub: 'req', rows: null, book: null, done: new Set(), err: '' };
  async function call(action, data) {
    let r; try { r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ pass: N.pass, action }, data || {})) }); }
    catch (e) { throw new Error('تعذّر الاتصال، تحقق من الإنترنت'); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'حدث خطأ، حاول مجددًا'); return j;
  }
  const when = (t) => { try { return new Date(t).toLocaleString('ar-KW-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return ''; } };
  const wa = (phone, name, text) => h('a', { class: 'pill ok', href: 'https://wa.me/965' + phone + '?text=' + encodeURIComponent('السلام عليكم أ. ' + String(name).split(' ')[0] + (text ? '، بخصوص طلبك: «' + text.slice(0, 80) + '»' : '')), target: '_blank', rel: 'noopener' }, 'واتساب');

  U.addTab('notes', 'ملاحظات المعلمين', (v) => {
    if (!N.pass) return v.append(loginCard());
    const subs = [['req', 'الطلبات'], ['book', 'الهواتف'], ['sync', 'المعلمون والقيود']];
    v.append(h('div', { class: 'opts' }, subs.map(([k, t]) => h('button', { type: 'button', class: 'ghost' + (N.sub === k ? ' on' : ''), onclick: () => { N.sub = k; U.render(); } }, t)),
      h('button', { type: 'button', class: 'ghost', onclick: () => { Object.assign(N, { pass: '', rows: null, book: null }); U.render(); } }, 'خروج')));
    if (N.sub === 'req') return requests(v);
    if (N.sub === 'book') return book(v);
    return sync(v);
  }, () => (N.rows && N.rows.length ? String(N.rows.length) : ''));

  function loginCard() {
    const inp = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'كلمة المطور' });
    const msg = h('p', { class: 'desc' }, N.err);
    const go = async (e) => {
      e && e.preventDefault(); N.pass = inp.value; msg.textContent = 'يتحقق…';
      try { const lg = await call('login'); if (lg.role !== 'admin') throw new Error('تحتاج كلمة المطور'); N.err = ''; N.rows = null; U.render(); }
      catch (err) { N.pass = ''; msg.textContent = err.message; }
    };
    return U.card('ملاحظات المعلمين',
      h('p', { class: 'lead' }, 'الطلبات التي يرسلها المعلمون من الصفحة الأولى، ودفتر هواتفهم. ادخل بكلمة المطور؛ لا تُحفظ في الجهاز وتُنسى عند إغلاق الصفحة.'),
      h('form', { class: 'row', onsubmit: go }, inp, h('button', { type: 'submit' }, 'دخول')), msg,
      h('p', { class: 'desc' }, 'رابط المعلمين: ', h('a', { href: '../', target: '_blank' }, 'الصفحة الأولى للمنصة')));
  }

  async function load(key, action, v, draw) {
    if (N[key]) return draw();
    v.append(h('p', { class: 'desc' }, 'يحمّل…'));
    try { N[key] = (await call(action)).rows || []; } catch (e) { v.replaceChildren(U.msgs([e.message])); return; }
    if (U.S.tab === 'notes') U.render();
  }

  // ---------- الطلبات ----------
  function requests(v) {
    load('rows', 'list', v, () => {
      v.append(U.card('الطلبات (' + N.rows.length + ')', h('p', { class: 'lead' }, '«حوّل إلى قيد» يضيف قيدًا للمعلم في مشروع الجدول لتكمله في «القيود»؛ ثم احذف الطلب إن شئت. الحذف من الخادم نهائي.'),
        N.rows.length ? null : h('p', { class: 'desc' }, 'لا توجد طلبات.'), h('div', {}, N.rows.map(note))));
    });
  }
  function note(r) {
    const m = U.S.m; const t = m.teachers.find((x) => x.name === r.name || x.short === r.name);
    const del = U.twoTap(h('button', { type: 'button', class: 'danger small' }, 'حذف الطلب'), 'تأكيد الحذف', async () => {
      try { await call('delete', { id: r.id }); N.rows = N.rows.filter((x) => x !== r); U.toast('حُذف ✓'); U.render(); } catch (e) { U.toast(e.message); } });
    const conv = h('button', { type: 'button', class: 'small', onclick: () => {
      m.rules.push({ tt: TTV.targetKeys.TEACHER, target: t ? t.short : r.name, type: '', pattern: '', value: '', level: '', weight: '', active: true, note: [r.request, r.reason].filter(Boolean).join(' — ') });
      N.done.add(r.id); U.change(); U.toast('أُضيف القيد إلى «القيود»: أكمل نوعه وقيمته ثم احفظ'); U.go('rules'); } }, N.done.has(r.id) ? 'حُوّل ✓ (مرة أخرى)' : 'حوّل إلى قيد');
    return h('div', { class: 'note' },
      h('div', { class: 'who' }, h('b', {}, t ? t.short : r.name), h('span', { class: 'meta' }, [r.department, when(r.created_at)].filter(Boolean).join(' · ')),
        t ? null : h('span', { class: 'pill warn' }, 'ليس في معلمي المشروع')),
      h('p', {}, r.request || '—'), r.reason ? h('div', { class: 'why' }, 'السبب: ' + r.reason) : null,
      h('div', { class: 'row' }, conv, r.phone ? wa(r.phone, r.name, r.request) : null, r.phone ? h('a', { href: 'tel:+965' + r.phone, dir: 'ltr' }, r.phone) : null, del));
  }

  // ---------- الهواتف ----------
  function book(v) {
    load('book', 'contacts', v, () => {
      const box = h('div');
      v.append(U.card('دفتر الهواتف (' + N.book.length + ')', h('p', { class: 'lead' }, 'يُحفظ الرقم مع كل طلب، ويُعرض للمعلم مخفيًا في المرة التالية.'),
        h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => box.replaceChildren(form(null, box)) }, '+ رقم')), box,
        h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['الاسم', 'القسم', 'الرقم', ''].map((x) => h('th', {}, x)))),
          h('tbody', {}, N.book.map((c) => h('tr', {}, h('td', {}, c.name), h('td', {}, c.department || ''), h('td', { dir: 'ltr' }, c.phone),
            h('td', {}, h('div', { class: 'row', style: 'margin:0' }, wa(c.phone, c.name), h('button', { type: 'button', class: 'ghost small', onclick: () => box.replaceChildren(form(c, box)) }, 'تعديل'),
              U.twoTap(h('button', { type: 'button', class: 'danger small' }, 'حذف'), 'تأكيد', async () => {
                try { await call('contact_delete', { name: c.name }); N.book = N.book.filter((x) => x !== c); U.toast('حُذف ✓'); U.render(); } catch (e) { U.toast(e.message); } }))))))))));
    });
  }
  function form(c, box) {
    const depts = [...new Set(U.S.m.teachers.map((t) => t.dept).concat(N.book.map((x) => x.department)).filter(Boolean))];
    const name = h('input', { value: c ? c.name : '' }), phone = h('input', { type: 'tel', dir: 'ltr', inputmode: 'numeric', placeholder: '9xxxxxxx', value: c ? c.phone : '' });
    const dept = h('select', {}, h('option', { value: '' }, '—'), depts.map((d) => h('option', { value: d, selected: c && c.department === d }, d)));
    const msg = h('span', { class: 'desc' });
    return h('div', { class: 'card' }, h('div', { class: 'grid2' },
      h('div', {}, h('label', {}, 'الاسم'), name), h('div', {}, h('label', {}, 'القسم'), dept), h('div', {}, h('label', {}, 'الرقم'), phone)),
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: async () => {
        const d = { old: c ? c.name : '', name: name.value.trim(), department: dept.value, phone: phone.value.replace(/[\s-]/g, '') };
        try { await call('contact_save', d); const row = { name: d.name, department: d.department, phone: d.phone.replace(/^(\+|00)965/, '') }; if (c) Object.assign(c, row); else N.book.push(row); U.toast('حُفظ ✓'); U.render(); } catch (e) { msg.textContent = e.message; } } }, 'حفظ'),
      h('button', { type: 'button', class: 'ghost', onclick: () => box.replaceChildren() }, 'إلغاء'), msg));
  }

  // ---------- المعلمون والقيود من منصة الملاحظات (قراءة فقط) ----------
  function sync(v) {
    const out = h('div');
    v.append(U.card('المعلمون والقيود', h('p', { class: 'lead' }, 'يقرأ المعلمين وقيودهم من منصة الملاحظات ويضيف إلى المشروع ما ليس فيه. لا يكتب شيئًا في الخادم.'),
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: async (e) => { e.target.disabled = true; out.replaceChildren(h('p', { class: 'desc' }, 'يقرأ…'));
        try { out.replaceChildren(await TU.notesPreview(N.pass)); } catch (err) { out.replaceChildren(U.msgs([String(err.message || err)])); } e.target.disabled = false; } }, 'اقرأ من الخادم')), out));
  }
})();
