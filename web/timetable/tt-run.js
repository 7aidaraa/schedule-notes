// تشغيل المحرك على نموذج المدرسة: البناء والإصلاح والتحسين، وتقييم جدول عُدّل يدويًّا.
// مشترك بين العامل (tt-worker.js) وNode (tools/tt_test.js). المحرك: web/engine/vendor (نسخة منصة المدرسة).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    const V = require('path').join(__dirname, '..', 'engine', 'vendor');
    module.exports = factory(require(V + '/core.js'), require(V + '/fakesheet.js'), require(V + '/reports.js'), require('./tt-model.js'));
  } else root.TTR = factory(root.TT, root.TT, root.TT, root.TTM);
})(typeof self !== 'undefined' ? self : globalThis, function (core, fake, reports, M) {
  let loader = null;
  // gasTexts: نصوص ملفات المحرك بترتيب core.GAS_FILES (تُقرأ مرة وتُحفظ).
  function init(gasTexts) { loader = core.loaderFromSource(core.joinGas(gasTexts)); return core.GAS_FILES; }
  function engineFor(sheets, profile) {
    const E = core.engineWith(loader, fake.makeSpreadsheetAppFrom(sheets));
    M.applyProfile(E.R, profile);
    return E;
  }
  const plain = (v) => JSON.parse(JSON.stringify(v == null ? null : v));

  // فحص الجدوى وحده (زر «فحص البيانات»): أخطاء المحرك في البيانات والقيود قبل التوليد.
  function check(model) {
    const profile = M.profileOf(model); const sheets = M.toSheets(model);
    const E = engineFor(sheets, profile);
    const m = E.R('loadScheduleData()');
    const feas = E.R('checkFeasibility')(m);
    let conflicts = null; try { conflicts = plain(E.R('detectConstraintConflicts()')); } catch (e) { conflicts = { error: String(e.message || e) }; }
    return { feas: plain(feas), dataErrors: plain(m.dataErrors || []), unresolved: plain(m.unresolvedAssignments || []), conflicts, periods: m.settings.periods };
  }

  // التوليد: الجدوى ← البناء ← الإصلاح ← تحسين عميق حتى deadline (اختياري). hooks: onStage(name), onRound(r)
  function generate(model, { seed = 1, deepUntil = 0, force = false, itersPerRound = 200000 } = {}, hooks = {}) {
    const profile = M.profileOf(model); const sheets = M.toSheets(model);
    const E = engineFor(sheets, profile);
    const b = core.buildAndRepair(E, { force, onStage: hooks.onStage });
    if (!b.ok) return { ok: false, feas: plain(b.feas) };
    let rounds = [];
    if (deepUntil && Date.now() < deepUntil) {
      if (hooks.onStage) hooks.onStage('deep');
      rounds = core.deepChain(E, b.st, b.bc, { seed, itersPerRound, deadline: deepUntil, onRound: hooks.onRound });
    }
    const r = core.attemptResult(E, b, seed, rounds);
    const cells = M.cellsFromEngine(r.cells, model, profile);
    return { ok: true, seed, total: r.total, breaks: r.breaks, soft: r.soft, placed: r.placed, rounds,
      summary: plain(r.breaksSummary), records: recordsOf(E, b.st, b.bc, model, profile), fairness: mapTeachers(plain(r.fairness), model), load: mapTeachers(plain(r.load), model),
      feas: plain(b.feas.summary), cells, meetingLabels: plain(E.R('_shMeetingKeyByLabel()')) };
  }

  // تقييم خلايا عُدّلت يدويًّا (التبديل): المحرك نفسه على _ScheduleData المبنية منها.
  function evaluate(model, cells) {
    const profile = M.profileOf(model); const sheets = M.toSheets(model);
    const E0 = engineFor(sheets, profile);
    const labels = E0.R('_shMeetingKeyByLabel()'); const labelOf = Object.fromEntries(Object.entries(labels).map(([l, k]) => [k, l]));
    const sd = M.scheduleRows(model, cells, profile, (k) => labelOf[k] || k);
    const E = engineFor({ sheets: Object.assign({}, sheets.sheets, { _ScheduleData: { rows: sd } }) }, profile);
    const m = E.R('loadScheduleData()'); const h = E.R('hydrateStateFromScheduleData')(m);
    const bc = E.R('_buildBuilderContext')(m, h.state); E.R('applyTeacherBlocks')(h.state, bc.teacherBlocks); E.R('_attachRepairMaps')(m, h.state, bc);
    const o = E.objective(h.state, bc);
    return { total: o.total, breaks: o.breaks, soft: o.soft, summary: plain(reports.breaksReport(E, h.state, bc).summary), records: recordsOf(E, h.state, bc, model, profile),
      fairness: mapTeachers(plain(reports.fairnessReport(h.state, m)), model), load: mapTeachers(plain(reports.loadReport(h.state, m)), model) };
  }

  // سجلات الكسور بلغة المنصة: النوع، والمعلم أو المكان، والوزن.
  function recordsOf(E, st, bc, model, profile) {
    const rep = reports.breaksReport(E, st, bc);
    const label = Object.fromEntries(rep.summary.map((s) => [s.type, s.label]));
    const idOf = {}; model.teachers.forEach((t, i) => { idOf[M.engineKeyOf(i)] = t.id; });
    const days = profile.days;
    return rep.records.slice(0, 2000).map((r) => {
      const o = plain(r) || {};
      const where = [];
      if (o.classId) where.push(o.classId);
      if (o.day != null && days[o.day] != null) where.push(days[o.day]);
      if (o.period != null) where.push('ح' + (Number(o.period) + 1));
      return { type: o.type, label: label[o.type] || o.type, weight: Number(o.weight) || 0, t: idOf[o.civilId] || '', who: o.shortName || o.teacherName || o.departmentName || o.dept || '', where: where.join(' · '), detail: o.detail || o.reason || o.note || '' };
    });
  }
  function mapTeachers(rows, model) {
    const idOf = {}; model.teachers.forEach((t, i) => { idOf[M.engineKeyOf(i)] = t.id; });
    return (rows || []).map((r) => { const o = Object.assign({}, r, { t: idOf[r.civilId] || '' }); delete o.civilId; return o; });
  }

  return { init, check, generate, evaluate, GAS_FILES: core.GAS_FILES };
});
