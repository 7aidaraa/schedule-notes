// الصفحة الأولى لـ«نَسَق»: الدخول بكلمة واحدة، ونموذج المعلم (منطق app.js نفسه: القسم والاسم قائمتان، و«اسمي غير موجود»،
// والهاتف المعروف مخفيًا مع keep_phone، وطلب لكل بطاقة بسببه، وإرسال كل طلب على حدة)، وأبواب المطور.
(function () {
  const API = 'https://zywdedrtcaolsosufoae.supabase.co/functions/v1/api';
  const OTHER = '__other';
  const $ = (id) => document.getElementById(id);
  let PASS = '', TEACHERS = [], PHONES = {};
  const alpha = (list) => [...list].sort((a, b) => a.replace(/^ال/, '').localeCompare(b.replace(/^ال/, ''), 'ar'));
  const digits = (v) => v.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  function el(tag, props, ...kids) { const n = Object.assign(document.createElement(tag), props || {}); kids.forEach((k) => k != null && k !== false && n.append(k)); return n; }
  function msg(e, text, kind) { e.textContent = text; e.className = 'msg ' + (kind || ''); }
  let tt = null;
  function toast(text) { const t = $('toast'); t.textContent = text; t.className = 'show'; clearTimeout(tt); tt = setTimeout(() => { t.className = ''; }, 1800); }
  async function call(action, data) {
    let res;
    try { res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass: PASS, action, ...data }) }); }
    catch (e) { throw 'تعذر الاتصال، تحقق من الإنترنت'; }
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw out.error || 'حدث خطأ، حاول مجدداً';
    return out;
  }

  // ---- الدخول ----
  $('loginBtn').onclick = async () => {
    const btn = $('loginBtn'); btn.disabled = true; PASS = $('pass').value.trim();
    try {
      const o = await call('login');
      TEACHERS = o.teachers || []; PHONES = o.phones || {};
      $('login').classList.add('hidden'); $('hero').classList.add('small');
      if (o.role === 'admin') { PASS = ''; $('admin').classList.remove('hidden'); }
      else { $('teacher').classList.remove('hidden'); setupForm(); }
    } catch (e) { msg($('loginMsg'), e, 'err'); }
    $('pass').value = ''; btn.disabled = false;
  };
  $('pass').onkeydown = (e) => { if (e.key === 'Enter') $('loginBtn').click(); };

  // ---- نموذج المعلم ----
  function setupForm() {
    $('dept').replaceChildren(el('option', { value: '', textContent: 'اختر القسم' }), ...alpha(new Set(TEACHERS.map((t) => t.department))).map((d) => el('option', { value: d, textContent: d })));
    $('dept').onchange = () => { fillNames(); showPhone(); };
    $('name').onchange = () => { $('nameOther').classList.toggle('hidden', $('name').value !== OTHER); showPhone(); };
    $('phoneChange').onclick = () => { $('phoneKnown').classList.add('hidden'); $('phone').classList.remove('hidden'); $('phone').focus(); };
    fillNames(); showPhone();
    if (!$('items').children.length) addItem();
  }
  function fillNames() {
    const d = $('dept').value;
    $('name').replaceChildren(el('option', { value: '', textContent: d ? 'اختر اسمك' : 'اختر القسم أولاً' }),
      ...TEACHERS.filter((t) => t.department === d).sort((a, b) => (a.nick || a.name).localeCompare(b.nick || b.name, 'ar'))
        .map((t) => el('option', { value: t.name, textContent: t.nick || t.name })),
      ...(d ? [el('option', { value: OTHER, textContent: 'اسمي غير موجود' })] : []));
    $('nameOther').classList.add('hidden');
  }
  const chosenName = () => ($('name').value === OTHER ? $('nameOther').value.trim() : $('name').value);
  function showPhone() {
    const tail = PHONES[chosenName()];
    $('phoneKnown').classList.toggle('hidden', !tail);
    $('phone').classList.toggle('hidden', !!tail);
    if (tail) { $('phone').value = ''; $('phoneTail').textContent = '•••• ' + tail; }
  }
  $('nameOther').oninput = showPhone;
  function addItem() {
    const box = el('div', { className: 'item' });
    const remove = el('button', { className: 'ghost sm', type: 'button', textContent: 'حذف' });
    remove.onclick = () => { box.remove(); renumber(); };
    box.append(el('div', { className: 'ih' }, el('h3'), remove),
      el('label', { textContent: 'الطلب' }), el('textarea', { className: 'req', maxLength: 3000, placeholder: 'مثال: لا أريد الحصة السابعة يوم الأربعاء' }),
      el('label', { textContent: 'سبب الطلب' }), el('textarea', { className: 'why', maxLength: 3000 }));
    $('items').append(box); renumber();
  }
  function renumber() {
    const items = [...$('items').children];
    items.forEach((b, i) => { b.querySelector('h3').textContent = 'الطلب ' + (i + 1); b.querySelector('button').classList.toggle('hidden', items.length === 1); });
  }
  $('addBtn').onclick = () => { addItem(); $('items').lastChild.querySelector('.req').focus(); };
  $('sendBtn').onclick = async () => {
    const out = $('sendMsg'), btn = $('sendBtn');
    const name = chosenName(), keep = !$('phoneKnown').classList.contains('hidden');
    const phone = keep ? '' : digits($('phone').value).replace(/[\s-]/g, '').replace(/^(\+|00)965/, '');
    const base = { name, department: $('dept').value, phone, keep_phone: keep };
    const items = [...$('items').children].map((b) => ({ box: b, request: b.querySelector('.req').value.trim(), reason: b.querySelector('.why').value.trim() }));
    if (!base.department || !base.name || (!keep && !phone) || items.some((i) => !i.request || !i.reason)) return msg(out, 'جميع الحقول مطلوبة، ولكل طلب سببه', 'err');
    if (!keep && !/^[2569]\d{7}$/.test(phone)) return msg(out, 'رقم الهاتف يجب أن يكون 8 أرقام', 'err');
    btn.disabled = true; let sent = 0;
    try {
      for (const i of items) {
        msg(out, 'جارٍ إرسال الطلب ' + (sent + 1) + ' من ' + items.length + '...');
        await call('submit', { ...base, request: i.request, reason: i.reason });
        i.box.remove(); sent++;
      }
      if (!keep) PHONES[name] = phone.slice(-4);
      showPhone(); addItem();
      msg(out, sent > 1 ? 'تم إرسال جميع الطلبات (' + sent + ') بنجاح ✓' : 'تم إرسال طلبك بنجاح ✓', 'ok'); toast('أُرسل ✓');
    } catch (e) { renumber(); msg(out, (sent ? 'أُرسل ' + sent + '، وتعذر إرسال الباقي: ' : '') + e, 'err'); }
    btn.disabled = false;
  };
})();
