// نموذج «منصة الجداول»: مدرسة واحدة في كائن JSON واحد، وتحويله إلى أوراق المحرك وعكسه.
// ملف واحد للمتصفح (الصفحة والعامل) ولـ Node (tools/tt_test.js). لا DOM هنا.
//
// النموذج:
//   school:   { name, ministry, area, year, days:[أسماء الأيام], periods, break1, break2, minutes, times:[{from,to}] }
//   depts:    [{ name, noLast, lastPriority }]
//   subjects: [{ name, dept, lab (سعة متزامنة، 0 = بلا مختبر), tail (مادة نشاط تُجذب إلى آخر اليوم) }]
//   classes:  [{ name, grade, track, students, periods:{ مادة: حصص } }]
//   teachers: [{ id, name, short, subject, subject2, dept, category, wing, wingSup, email, notes }]
//   assign:   { 'الفصل|المادة': id المعلم }      (التوزيع = الميزانيات)
//   rules:    [{ tt, target, type, pattern, value, level, weight, active, note }]   (أقسام القيود 3–5)
//   params:   { تسمية البارامتر: قيمة }   (ما خالف الافتراضي في القسم الأول)
//   settings: { تسمية الإعداد: قيمة }    (ما خالف الافتراضي في ورقة «الإعدادات»)
//   result:   { cells:[{c,d,p,k,s,t,m}], total, breaks, soft, at, seed, label } أو null
//   log:      [{ at, op, a, b, note }]   سجل التبديلات اليدوية
(function (root, factory) {
  const V = (typeof module === 'object' && module.exports) ? require('./tt-vocab.js') : root.TTV;
  const api = factory(V);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.TTM = api;
})(typeof self !== 'undefined' ? self : globalThis, function (V) {
  const RLM = '‏';
  const T = V.template;
  const NONE = '—';
  const clean = (s) => String(s == null ? '' : s).replace(/[‏‎]/g, '').trim();
  const num = (v, d = 0) => { const n = Number(String(v ?? '').replace(/[٠-٩]/g, (x) => x.charCodeAt(0) - 1632)); return Number.isFinite(n) ? n : d; };

  // ---------- مدرسة فارغة ----------
  function emptySchool() {
    return {
      version: 1,
      school: { name: '', ministry: '', area: '', year: '', days: V.weekDays.slice(), periods: 7, break1: 3, break2: 5, minutes: 45, times: [], timings: [] },
      depts: [], subjects: [], classes: [], teachers: [], assign: {}, rules: [], params: {}, settings: {}, result: null, log: [],
    };
  }

  // ---------- قراءات مشتقة ----------
  const stageOf = (c) => clean(c.grade) + (clean(c.track) ? ' ' + clean(c.track) : '');
  const trackOf = (c) => clean(c.track) || 'مشترك';
  function teacherLoads(m) {
    const load = {};
    for (const [key, id] of Object.entries(m.assign || {})) {
      if (!id) continue; const [cls, subj] = key.split('|');
      const c = m.classes.find((x) => x.name === cls); if (!c) continue;
      load[id] = (load[id] || 0) + num(c.periods && c.periods[subj]);
    }
    return load;
  }
  function deptsUsed(m) {
    const set = new Set(m.depts.map((d) => d.name));
    for (const s of m.subjects) if (s.dept) set.add(s.dept);
    for (const t of m.teachers) if (t.dept) set.add(t.dept);
    return [...set];
  }
  function weekTotal(m) { return (m.school.days || []).length * num(m.school.periods, 7); }

  // ---------- فحص البيانات قبل التوليد ----------
  function validate(m) {
    const err = [], warn = [];
    const S = m.school;
    if (!(S.days || []).length) err.push('لا أيام دوام');
    if (num(S.periods) < 2 || num(S.periods) > 10) err.push('عدد الحصص اليومية بين 2 و10');
    if (!m.subjects.length) err.push('لا مواد');
    if (!m.classes.length) err.push('لا فصول');
    if (!m.teachers.length) err.push('لا معلمين');
    const dup = (arr, f, what) => { const seen = new Set(); for (const x of arr) { const k = f(x); if (!k) err.push(what + ' بلا اسم'); else if (seen.has(k)) err.push(what + ' مكرر: ' + k); seen.add(k); } };
    dup(m.subjects, (s) => clean(s.name), 'مادة'); dup(m.classes, (c) => clean(c.name), 'فصل'); dup(m.teachers, (t) => clean(t.short), 'اسم شهرة');
    for (const s of m.subjects) if (!clean(s.dept)) err.push('المادة «' + s.name + '» بلا قسم');
    for (const t of m.teachers) {
      if (!clean(t.subject)) warn.push('المعلم «' + t.short + '» بلا مادة');
      if (!clean(t.dept)) err.push('المعلم «' + t.short + '» بلا قسم');
    }
    const total = weekTotal(m);
    for (const c of m.classes) {
      const sum = Object.values(c.periods || {}).reduce((a, v) => a + num(v), 0);
      if (sum > total) err.push('الفصل «' + c.name + '»: حصصه ' + sum + ' أكثر من خانات الأسبوع ' + total);
      for (const s of m.subjects) {
        const n = num(c.periods && c.periods[s.name]);
        if (n && !m.assign[c.name + '|' + s.name]) warn.push('الفصل «' + c.name + '»: «' + s.name + '» بلا معلم');
      }
    }
    for (const [key, id] of Object.entries(m.assign)) {
      if (!id) continue;
      if (!m.teachers.some((t) => t.id === id)) err.push('التوزيع «' + key + '» لمعلم محذوف');
    }
    const loads = teacherLoads(m);
    for (const t of m.teachers) if ((loads[t.id] || 0) > total) err.push('المعلم «' + t.short + '»: حصصه ' + loads[t.id] + ' أكثر من خانات الأسبوع');
    return { err, warn, ok: !err.length };
  }

  // ---------- النموذج ← إعداد المدرسة للمحرك (يُحقن في CONSTANTS) ----------
  function profileOf(m) {
    const subjects = m.subjects.map((s, i) => ({ key: 'S' + (i + 1), name: clean(s.name), dept: clean(s.dept), lab: num(s.lab), tail: !!s.tail }));
    const depts = deptsUsed(m).map(clean);
    const wings = [...new Set(m.teachers.map((t) => clean(t.wing)).filter((w) => w && w !== NONE))];
    const stages = []; const seen = new Set();
    for (const c of m.classes) { const k = stageOf(c) + '|' + trackOf(c); if (!seen.has(k)) { seen.add(k); stages.push({ name: stageOf(c), track: trackOf(c) }); } }
    return { subjects, depts, wings, stages, days: (m.school.days || []).map(clean), periods: num(m.school.periods, 7), classCount: m.classes.length, teacherCount: m.teachers.length };
  }
  // يُستدعى بعد تحميل كود المحرك وقبل أول loadScheduleData: المحرك يقرأ كل الثوابت من CONSTANTS وحده.
  function applyProfile(R, p) {
    const C = R('CONSTANTS');
    const dcode = (n) => 'D' + (p.depts.indexOf(n) + 1);
    C.DEPARTMENTS = {}; p.depts.forEach((d) => { C.DEPARTMENTS[dcode(d)] = { code: dcode(d), name: d }; });
    C.LEGACY_DEPARTMENT_NAMES = {};
    C.SUBJECTS = {}; p.subjects.forEach((s) => { C.SUBJECTS[s.key] = { name: s.name, departmentCode: dcode(s.dept) }; });
    const cols = { CLASS_NAME: { col: 1, letter: 'A', width: 80, header: 'اسم الصف' } };
    p.subjects.forEach((s, i) => { cols[s.key] = { col: i + 2, letter: '', width: 50, header: s.name }; });
    cols.TOTAL = { col: p.subjects.length + 2, letter: '', width: 60, header: 'المجموع' };
    C.SUBJECTS_SHEET.COLUMNS = cols;
    C.SUBJECTS_SHEET.REQUIRED_TOTAL = p.days.length * p.periods;
    const maxC = Math.max(30, p.classCount + 5);
    C.SUBJECTS_SHEET.MAX_ROWS = maxC; C.CLASSES_SHEET.MAX_CLASSES = maxC;
    for (const k of Object.keys(C)) if (C[k] && typeof C[k] === 'object' && 'MAX_ROWS' in C[k] && C[k].MAX_ROWS === 30) C[k].MAX_ROWS = maxC;
    C.TEACHERS_SHEET.MAX_TEACHERS = Math.max(150, p.teacherCount + 10);
    C.SUBJECT_TO_ALLOWED_DEPARTMENTS = {}; p.subjects.forEach((s) => { C.SUBJECT_TO_ALLOWED_DEPARTMENTS[s.name] = [s.dept]; });
    C.WINGS = p.wings.slice();
    C.STAGES = p.stages.map((s, i) => ({ name: s.name, track: s.track, code: 'G' + (i + 1) }));
    C.ELECTIVE_SUBJECTS = [];
    C.WEEK_DAYS = p.days.slice();
    const lab = { ENFORCE_AS_HARD: C.LAB_CONSTRAINTS.ENFORCE_AS_HARD };
    p.subjects.forEach((s) => { if (s.lab > 0) lab[s.key + '_MAX_CONCURRENT'] = s.lab; });
    C.LAB_CONSTRAINTS = lab;
    for (const k of Object.keys(C)) { const o = C[k]; if (o && typeof o === 'object' && Array.isArray(o.TAIL_PREFERRED_SUBJECT_KEYS)) o.TAIL_PREFERRED_SUBJECT_KEYS = p.subjects.filter((s) => s.tail).map((s) => s.key); }
    return C;
  }

  // ---------- النموذج ← أوراق المحرك ----------
  const rowsOf = (arr) => arr.map((values, i) => ({ row: i + 1, values: values.map((v) => (v == null ? '' : String(v))) }));
  const engineKeyOf = (i) => String(i + 1).padStart(12, '0');
  function teacherKeys(m) { const map = {}; m.teachers.forEach((t, i) => { map[t.id] = engineKeyOf(i); }); return map; }

  function constraintRows(m) {
    const P = m.params || {};
    const rows = [...T.constraintsHead];
    for (const r of T.params) {
      if (r.length > 1 && P[r[0]] !== undefined && P[r[0]] !== '') { const v = r.slice(); while (v.length < 6) v.push(''); v[5] = String(P[r[0]]); rows.push(v); } else rows.push(r);
    }
    rows.push(T.deptTitle, T.deptHeader);
    const deptRow = (n) => m.depts.find((d) => d.name === n) || {};
    for (const d of deptsUsed(m)) { const x = deptRow(d); rows.push([d, '', '', '', '', x.noLast ? V.yes : V.no, '', x.lastPriority ? V.yes : V.no]); }
    rows.push(T.labHeader);
    for (const s of m.subjects) if (num(s.lab) > 0) rows.push([s.name, '', '', '', '', String(num(s.lab))]);
    for (const tt of [V.targetKeys.SUBJECT, V.targetKeys.ROLE, V.targetKeys.TEACHER]) {
      rows.push(...T.sections[tt]);
      for (const r of m.rules || []) if (r.tt === tt) rows.push([r.tt, r.target, r.type, r.pattern || '', r.value == null ? '' : r.value, r.level || '', r.weight == null ? '' : r.weight, r.active === false ? V.no : V.yes, r.note || '']);
    }
    return rows;
  }
  function settingsRows(m) {
    const S = m.school; const ov = Object.assign({}, m.settings || {});
    ov['عدد الحصص اليومية'] = num(S.periods, 7); ov['عدد أيام الدوام الأسبوعي'] = (S.days || []).length;
    ov['موضع الفرصة الأولى (بعد الحصة)'] = num(S.break1); ov['موضع الفرصة الثانية (بعد الحصة)'] = num(S.break2);
    ov['مدة الحصة بالدقائق'] = num(S.minutes, 45);
    let mode = 0; // صفوف «الإعداد | الحضوري | الأونلاين»: القيمة في العمود الثاني؛ وصفوف التقرير «الإعداد | القيمة»
    return T.settings.map((r) => {
      if (r[0] === 'الإعداد') { mode = r.length; return r; }
      if (r.length > 1 && ov[r[0]] !== undefined) { const v = r.slice(); v[1] = String(ov[r[0]]); return v; }
      return r;
    });
  }
  function toSheets(m) {
    const keys = teacherKeys(m); const loads = teacherLoads(m);
    const short = Object.fromEntries(m.teachers.map((t) => [t.id, clean(t.short)]));
    const subjects = m.subjects.map((s) => clean(s.name));
    const teachers = [T.teachersHeader, ...m.teachers.map((t) => [keys[t.id], clean(t.name) || clean(t.short), clean(t.subject), clean(t.subject2), clean(t.dept),
      String(loads[t.id] || 0), t.category || V.categories[V.categories.length - 1], clean(t.wing) || NONE, t.wingSup ? V.yes : V.no, clean(t.email), clean(t.notes), clean(t.short), t.id])];
    const classes = [T.classesHeader, ...m.classes.map((c, i) => ['C' + (i + 1), clean(c.name), stageOf(c), trackOf(c), String(num(c.students, 25)), '', '', ''])];
    const periods = [['اسم الصف', ...subjects, 'المجموع'], ...m.classes.map((c) => { const v = subjects.map((s) => { const n = num(c.periods && c.periods[s]); return n ? String(n) : ''; }); return [RLM + clean(c.name), ...v, String(v.reduce((a, x) => a + num(x), 0))]; })];
    const dist = [['اسم الصف', ...subjects], ...m.classes.map((c) => [RLM + clean(c.name), ...subjects.map((s) => short[m.assign[c.name + '|' + s]] || '')])];
    const stages = profileOf(m).stages;
    return { sheets: {
      'المعلمون': { rows: rowsOf(teachers) }, 'الصفوف': { rows: rowsOf(classes) }, 'المواد': { rows: rowsOf(periods) }, 'التوزيع': { rows: rowsOf(dist) },
      'القيود': { rows: rowsOf(constraintRows(m)) }, 'الإعدادات': { rows: rowsOf(settingsRows(m)) },
      '_ClassMap': { rows: rowsOf([T.classMapHeader, ...stages.map((s) => [s.name, s.track])]) },
      '_SubjectMap': { rows: rowsOf([['اسم المادة', 'اسم القسم'], ...m.subjects.map((s) => [clean(s.name), clean(s.dept)])]) },
    } };
  }

  // خلايا الناتج (attemptResult: {classId, day, period, kind, subjectKey, meeting, civilId}) ← خلايا النموذج المختصرة
  function cellsFromEngine(list, m, profile) {
    const byKey = {}; m.teachers.forEach((t, i) => { byKey[engineKeyOf(i)] = t.id; });
    const subj = Object.fromEntries(profile.subjects.map((s) => [s.key, s.name]));
    return list.map((x) => x.kind === 'LESSON'
      ? { c: x.classId, d: x.day, p: x.period, k: 'L', s: subj[x.subjectKey] || x.subjectKey, t: byKey[x.civilId] || '' }
      : { c: '', d: x.day, p: x.period, k: 'M', m: x.meeting, t: byKey[x.civilId] || '' });
  }
  // خلايا النموذج ← صفوف _ScheduleData (لتقييم جدول عُدّل يدويًّا بالمحرك نفسه)
  function scheduleRows(m, cells, profile, meetingLabelOf) {
    const keys = teacherKeys(m); const byId = Object.fromEntries(m.teachers.map((t) => [t.id, t]));
    const keyOf = Object.fromEntries(profile.subjects.map((s) => [s.name, s.key]));
    const rows = [T.scheduleHeader];
    for (const x of cells) { const t = byId[x.t]; if (!t) continue;
      const cat = t.category || V.categories[V.categories.length - 1];
      if (x.k === 'L') rows.push(['LESSON', x.c, String(x.d), String(x.p), keyOf[x.s] || '', x.s, keys[t.id], clean(t.short), clean(t.dept), cat, '']);
      else rows.push(['MEETING', '', String(x.d), String(x.p), '', meetingLabelOf ? meetingLabelOf(x.m) : x.m, keys[t.id], clean(t.short), clean(t.dept), cat, '']); }
    return rowsOf(rows);
  }


  // ---------- التبديل اليدوي ----------
  // تبديل خانتين في الفصل نفسه (أو نقل حصة إلى خانة فارغة): a وb { c, d, p }. يعيد التعارضات قبل التطبيق.
  function swapCheck(cells, a, b, m) {
    const at = (c, d, p) => cells.find((x) => x.k === 'L' && x.c === c && x.d === d && x.p === p);
    const A = at(a.c, a.d, a.p), B = at(b.c, b.d, b.p);
    const clashes = [];
    if (a.c !== b.c) clashes.push('التبديل داخل الفصل نفسه');
    const busy = (t, d, p, except) => cells.some((x) => x.t === t && x.d === d && x.p === p && !except.includes(x));
    const name = (id) => { const t = (m && m.teachers.find((x) => x.id === id)); return t ? t.short : id; };
    const dn = (d) => (m && m.school.days[d]) || d;
    if (A && busy(A.t, b.d, b.p, [A, B].filter(Boolean))) clashes.push(name(A.t) + ' مشغول ' + dn(b.d) + ' ح' + (b.p + 1));
    if (B && busy(B.t, a.d, a.p, [A, B].filter(Boolean))) clashes.push(name(B.t) + ' مشغول ' + dn(a.d) + ' ح' + (a.p + 1));
    if (!A && !B) clashes.push('الخانتان فارغتان');
    return { ok: !clashes.length, clashes, A, B };
  }
  function swapApply(cells, a, b) {
    const out = cells.map((x) => Object.assign({}, x));
    const at = (c, d, p) => out.find((x) => x.k === 'L' && x.c === c && x.d === d && x.p === p);
    const A = at(a.c, a.d, a.p), B = at(b.c, b.d, b.p);
    if (A) { A.d = b.d; A.p = b.p; } if (B) { B.d = a.d; B.p = a.p; }
    return out;
  }

  // ---------- أوراق الشيت (أو قالب Excel) ← النموذج ----------
  // sheets: { اسم الورقة: [[قيم الصف]...] } كما تقرؤها tt-excel.js. يقبل ملف «نظام الجدول المدرسي» نفسه وقالب المنصة.
  function fromSheets(sh) {
    const m = emptySchool(); const notes = [];
    const get = (n) => sh[n] || null;
    const hdrIdx = (rows, names) => { for (let i = 0; i < Math.min(rows.length, 5); i++) { const r = rows[i].map(clean); if (names.every((n) => r.includes(n))) return i; } return -1; };
    // الإعدادات
    const st = get('الإعدادات');
    if (st) { const val = (label) => { const r = st.find((x) => clean(x[0]) === label); return r ? clean(r[1]) : ''; };
      for (const r of st) { const k = clean(r[0]); if (k && r.length > 1 && clean(r[1]) !== '' && !['الإعداد', 'الوضع الحضوري'].includes(k)) m.settings[k] = clean(r[1]); }
      if (val('عدد الحصص اليومية')) m.school.periods = num(val('عدد الحصص اليومية'), 7);
      const nd = num(val('عدد أيام الدوام الأسبوعي'), 5); m.school.days = V.weekDays.slice(0, nd).concat(['السبت', 'الجمعة'].slice(0, Math.max(0, nd - V.weekDays.length)));
      m.school.break1 = num(val('موضع الفرصة الأولى (بعد الحصة)'), 0); m.school.break2 = num(val('موضع الفرصة الثانية (بعد الحصة)'), 0);
      m.school.minutes = num(val('مدة الحصة بالدقائق'), 45);
      for (const k of ['عدد الحصص اليومية', 'عدد أيام الدوام الأسبوعي', 'موضع الفرصة الأولى (بعد الحصة)', 'موضع الفرصة الثانية (بعد الحصة)', 'مدة الحصة بالدقائق', 'وضع الدراسة الحالي']) delete m.settings[k];
      const s0 = get('المدرسة'); if (s0) for (const r of s0) { const k = clean(r[0]), v = clean(r[1]);
        if (k === 'اسم المدرسة') m.school.name = v; else if (k === 'الوزارة') m.school.ministry = v; else if (k === 'المنطقة') m.school.area = v; else if (k === 'العام الدراسي') m.school.year = v;
        else if (k === 'أيام الدوام' && v) m.school.days = v.split(/[،,]\s*/).map(clean).filter(Boolean); }
    } else notes.push('لا ورقة «الإعدادات»: أُخذ الافتراضي');
    const tsp = get('الأوقات الخاصة'); if (tsp) for (const r of tsp.slice(1)) { const n = clean(r[0]), p = num(r[1]) - 1; if (!n || p < 0 || p > 11) continue;
      let t = m.school.timings.find((x) => x.name === n); if (!t) m.school.timings.push(t = { name: n, times: [] }); t.times[p] = { from: clean(r[2]), to: clean(r[3]) }; }
    const tm = get('أوقات الحصص'); if (tm) for (const r of tm.slice(1)) { const p = num(r[0]) - 1; if (p >= 0 && p < 12) m.school.times[p] = { from: clean(r[1]), to: clean(r[2]) }; }
    // المواد: عناوين ورقة «المواد» (حصص كل فصل)، وأقسامها من «_SubjectMap» أو «المواد والأقسام»
    const per = get('المواد');
    if (!per) throw new Error('لا ورقة «المواد» في الملف');
    const head = per[0].map(clean); const subjCols = [];
    head.forEach((h, i) => { if (i > 0 && h && h !== 'المجموع') subjCols.push([h, i]); });
    const smap = get('المواد والأقسام') || get('_SubjectMap');
    const deptOfSubj = {}; const labOf = {}; const tailOf = {};
    if (smap) for (const r of smap.slice(1)) { const n = clean(r[0]); if (n) { deptOfSubj[n] = clean(r[1]); labOf[n] = num(r[2]); tailOf[n] = clean(r[3]) === V.yes; } }
    // المعلمون
    const tsh = get('المعلمون'); if (!tsh) throw new Error('لا ورقة «المعلمون» في الملف');
    const th = hdrIdx(tsh, ['الاسم الثلاثي']); const H = (tsh[th] || []).map(clean);
    const col = (n) => H.indexOf(n);
    const used = new Set();
    for (const r of tsh.slice(th + 1)) {
      const name = clean(r[col('الاسم الثلاثي')]); if (!name) continue;
      let short = clean(r[col('اسم الشهرة')]) || name.split(/\s+/).filter(Boolean).slice(0, 1).concat(name.split(/\s+/).slice(-1)).join(' ');
      if (used.has(short)) short = name; used.add(short);
      m.teachers.push({ id: 't' + (m.teachers.length + 1), name, short, subject: clean(r[col('المادة')]), subject2: clean(r[col('مادة ثانية')]), dept: clean(r[col('القسم')]),
        category: clean(r[col('الفئة')]) || V.categories[V.categories.length - 1], wing: (clean(r[col('الجناح')]) === NONE ? '' : clean(r[col('الجناح')])),
        wingSup: clean(r[col('مشرف جناح؟')]) === V.yes, email: clean(r[col('البريد الإلكتروني')]), notes: clean(r[col('ملاحظات')]), quota: col('النصاب الأسبوعي') >= 0 && num(r[col('النصاب الأسبوعي')]) ? num(r[col('النصاب الأسبوعي')]) : '' });
    }
    for (const [n] of subjCols) {
      let d = deptOfSubj[n]; if (!d) { const t = m.teachers.find((x) => x.subject === n); d = t ? t.dept : n; }
      m.subjects.push({ name: n, dept: d, lab: labOf[n] || 0, tail: !!tailOf[n] });
    }
    // الفصول: «الصفوف» (المرحلة والمسار وعدد الطلاب) وحصصها من «المواد»
    const csh = get('الصفوف') || []; const ch = hdrIdx(csh, ['اسم الصفّ']); const CH = (csh[ch] || []).map(clean);
    const info = {}; for (const r of csh.slice(ch + 1)) { const n = clean(r[CH.indexOf('اسم الصفّ')]); if (n) info[n] = { stage: clean(r[CH.indexOf('المرحلة')]), track: clean(r[CH.indexOf('المسار')]), students: num(r[CH.indexOf('عدد الطلّاب')], 25) }; }
    // قالب المنصة: «الفصول» (اسم الفصل، الصف، المسار، عدد الطلاب)
    const fsh = get('الفصول'); if (fsh) for (const r of fsh.slice(1)) { const n = clean(r[0]); if (n) info[n] = { grade: clean(r[1]), track: clean(r[2]), students: num(r[3], 25) }; }
    for (const r of per.slice(1)) {
      const n = clean(r[0]); if (!n) continue; const x = info[n] || {};
      let grade = x.grade, track = x.track && x.track !== 'مشترك' ? x.track : '';
      if (!grade) { grade = x.stage || ''; if (track && grade.endsWith(' ' + track)) grade = grade.slice(0, -track.length - 1); }
      if (!grade) { grade = n.split(/[\/\s]/)[0]; notes.push('الفصل «' + n + '» بلا صف في «الصفوف»: أُخذ «' + grade + '»'); }
      const periods = {}; for (const [s, i] of subjCols) { const v = num(r[i]); if (v) periods[s] = v; }
      m.classes.push({ name: n, grade, track, students: x.students || 25, periods });
    }
    // التوزيع: خانة الفصل × المادة = اسم الشهرة
    const dsh = get('التوزيع');
    if (dsh) { const dh = dsh[0].map(clean); const byShort = Object.fromEntries(m.teachers.map((t) => [t.short, t.id]));
      const byName = Object.fromEntries(m.teachers.map((t) => [t.name, t.id]));
      for (const r of dsh.slice(1)) { const c = clean(r[0]); if (!c) continue;
        dh.forEach((s, i) => { if (i === 0 || !s) return; const v = clean(r[i]); if (!v) return; const id = byShort[v] || byName[v];
          if (id) m.assign[c + '|' + s] = id; else notes.push('التوزيع: «' + v + '» في ' + c + '/' + s + ' ليس في المعلمين'); }); } }
    // القيود: البارامترات (القسم الأول) وجدولا الأقسام والمختبرات (الثاني) والقيود الفردية (3–5)
    const csht = get('القيود');
    if (csht) {
      const defaults = Object.fromEntries(T.params.filter((r) => r.length > 1).map((r) => [clean(r[0]), clean(r[5])]));
      let sec = '';
      for (const r of csht) {
        const a = clean(r[0]);
        if (/^القسم الثاني/.test(a)) { sec = 'tables'; continue; }
        if (/^القسم (الثالث|الرابع|الخامس)/.test(a)) { sec = 'rules'; continue; }
        if (/^القسم الأوّل/.test(a)) { sec = 'params'; continue; }
        if (sec === 'params' && a in defaults && clean(r[5]) !== '' && clean(r[5]) !== defaults[a]) m.params[a] = clean(r[5]);
        if (sec === 'tables' || sec === 'labs') {
          if (a === 'القسم' || !a) continue;
          if (a === 'المادّة') { sec = 'labs'; continue; }
          if (sec === 'tables') m.depts.push({ name: a, noLast: clean(r[5]) === V.yes, lastPriority: clean(r[7]) === V.yes });
          else { const s = m.subjects.find((x) => x.name === a); if (s) s.lab = num(r[5]); }
        }
        if (sec === 'rules') {
          if (!a || a.startsWith('▸') || a === 'نوع الهدف') continue;
          if (![V.targetKeys.TEACHER, V.targetKeys.SUBJECT, V.targetKeys.ROLE].includes(a)) continue;
          m.rules.push({ tt: a, target: clean(r[1]), type: clean(r[2]), pattern: clean(r[3]), value: clean(r[4]), level: clean(r[5]), weight: clean(r[6]), active: clean(r[7]) !== V.no, note: clean(r[8]) });
        }
      }
    }
    for (const d of deptsUsed(m)) if (!m.depts.some((x) => x.name === d)) m.depts.push({ name: d, noLast: false, lastPriority: false });
    return { model: m, notes };
  }

  // ---------- مدرسة تجريبية (لا أسماء حقيقية) ----------
  function demoSchool() {
    const m = emptySchool();
    Object.assign(m.school, { name: 'مدرسة تجريبية', year: '', periods: 6, break1: 3, break2: 0 });
    const S = [['اللغة العربية', 6], ['الرياضيات', 5], ['العلوم', 4], ['اللغة الإنجليزية', 5], ['التربية الإسلامية', 3], ['الاجتماعيات', 2], ['التربية البدنية', 2], ['التربية الفنية', 2], ['الحاسوب', 1]];
    m.subjects = S.map(([name]) => ({ name, dept: name, lab: name === 'التربية البدنية' ? 2 : 0, tail: name === 'التربية الفنية' }));
    m.depts = S.map(([name]) => ({ name, noLast: name === 'الرياضيات', lastPriority: ['التربية البدنية', 'التربية الفنية', 'الحاسوب', 'الاجتماعيات'].includes(name) }));
    ['السادس', 'السابع', 'الثامن', 'التاسع'].forEach((g, gi) => { for (let k = 1; k <= 2; k++) m.classes.push({ name: (gi + 6) + '/' + k, grade: g, track: '', students: 30, periods: Object.fromEntries(S) }); });
    let n = 0;
    for (const [s, p] of S) {
      const cnt = Math.max(1, Math.ceil(p * m.classes.length / 16)); const ids = [];
      for (let i = 0; i < cnt; i++) { n++; const id = 't' + n; ids.push(id); m.teachers.push({ id, name: 'معلم ' + n, short: 'معلم ' + n, subject: s, subject2: '', dept: s, category: V.categories[V.categories.length - 1], wing: '', wingSup: false, email: '', notes: '' }); }
      m.classes.forEach((c, ci) => { m.assign[c.name + '|' + s] = ids[ci % cnt]; });
    }
    return m;
  }

  return { swapCheck, swapApply, emptySchool, demoSchool, validate, profileOf, applyProfile, toSheets, cellsFromEngine, scheduleRows, fromSheets, teacherLoads, deptsUsed, weekTotal, stageOf, clean, num, engineKeyOf };
});
