

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./adapter.js'), require('./reports.js'));
  else root.TT = Object.assign(root.TT || {}, factory(root.TT, root.TT));
})(typeof self !== 'undefined' ? self : globalThis, function (adapter, reports) {
  const { sheetClassName } = adapter;
  const { breaksReport, fairnessReport, loadReport } = reports;

  const GAS_FILES = ['algo_ClassPair.gs', 'algo_DataLoader.gs', 'algo_DeepImprove.gs', 'algo_FeasibilityChecker.gs', 'algo_FreeDays.gs',
    'algo_LateStart.gs', 'algo_NoSync.gs', 'algo_RepairEngine.gs', 'algo_ScheduleBuilder.gs', 'algo_ScheduleState.gs', 'algo_SeventhLinks.gs',
    'algo_SeventhPlanner.gs', 'algo_TeacherBlocks.gs', 'config_Constants.gs', 'config_FieldRegistry.gs', 'config_Glossary.gs',
    'config_SchoolSettings.gs', 'data_Assignment.gs', 'data_ClassRoom.gs', 'data_Constraint.gs', 'data_ScheduleData.gs', 'data_StateHydrator.gs',
    'data_Subject.gs', 'data_Teacher.gs', 'main_Checks.gs', 'main_DeepImprove.gs', 'report_RepairReport.gs', 'util_StringUtils.gs',
    'valid_ConstraintConflicts.gs', 'valid_SheetValidator.gs'];

  const joinGas = (texts) => GAS_FILES.map((f, i) => `//# FILE ${f}\n` + texts[i]).join('\n;\n');

  function loaderFromSource(src) {
    return (globals) => {
      const names = Object.keys(globals);

      return new Function(...names, src + '\n;\nreturn function (__s) { return eval(__s); };')(...names.map((n) => globals[n]));
    };
  }

  function makeClock() {
    const RealDate = Date;
    const clock = { virtual: false, t: 0, step: 0, deadline: 0, onTick: null, n: 0, lastTick: 0 };

    class VDate extends RealDate { static now() { if (clock.virtual) { clock.t += clock.step; if (clock.deadline && (clock.t % 1000 < clock.step) && RealDate.now() > clock.deadline) clock.t += 1e12;
      if (clock.onTick && (++clock.n & 1023) === 0) { const r = RealDate.now(); if (r - clock.lastTick > 300) { clock.lastTick = r; clock.onTick(clock.t); } }
      return clock.t; } return RealDate.now(); } }
    return { clock, VDate };
  }

  function engineWith(loadR, app) {
    const { clock, VDate } = makeClock();
    const props = {}; const P = { getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: (k) => { delete props[k]; }, getProperties: () => ({ ...props }) };
    const R = loadR({ Date: VDate, SpreadsheetApp: app,
      PropertiesService: { getDocumentProperties: () => P, getScriptProperties: () => P, getUserProperties: () => P },
      Logger: { log() {} }, Utilities: { formatDate: (d) => new VDate(d).toISOString(), sleep() {} },
      LockService: { getDocumentLock: () => ({ tryLock: () => true, releaseLock() {} }), getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) } });
    const objective = (st, bc) => { const ch = R('_computeChangeableBreaks')(st, bc); const soft = R('_diSoftPenaltyAll')(st, bc); return { breaks: ch.penalty, soft, total: ch.penalty + soft, counts: ch.counts }; };
    return { R, clock, objective };
  }

  function buildAndRepair(E, hooks = {}) {
    const { R } = E; const stage = hooks.onStage || (() => {});
    stage('load'); const model = R('loadScheduleData()');
    stage('feasibility'); const feas = R('checkFeasibility')(model);

    if (!feas.summary.canProceed && !hooks.force) return { ok: false, feas };
    stage('build'); const res = R('buildSchedule')(model);
    const st = res.schedule, bc = res.ctx;
    R('_attachRepairMaps')(model, st, bc);
    const supPen = ((res.audit.breakCounts || {}).SUPERVISOR_DEFICIT || 0) * bc.weights.SUPERVISOR_DEFICIT;
    const i0 = R('_computeChangeableBreaks')(st, bc);
    if (hooks.skipRepair) return { ok: true, feas, model, res, st, bc, supPen, reachedTimeCap: false, initialPenalty: i0.penalty + supPen };
    stage('repair'); const t = Date.now();
    const rep = R('_repairHillClimb')(st, bc, { initialPenalty: i0.penalty + supPen });
    return { ok: true, feas, model, res, st, bc, supPen, reachedTimeCap: !!rep.reachedTimeCap, repairMs: Date.now() - t };
  }

  const cellOf = (x) => ({ classId: x.classId, day: x.day, period: x.period });
  function repairScan(E, st, bc, { k = 0, W = 1, tabu = [] } = {}) {
    const { R } = E;
    const dim = st.getDimensions(); const cellsByClass = {};
    for (const classId of dim.classIds) {
      const list = cellsByClass[classId] = [];
      for (let d = 0; d < dim.days; d++) for (let p = 0; p < dim.periods; p++) { const c = st.getCell(classId, d, p); if (c && c.kind === 'LESSON') list.push({ classId, day: d, period: p }); }
    }
    const broken = R('_brokenLessonCells')(st, bc);
    const partnersOf = (a) => a.partners || cellsByClass[a.classId] || [];

    let total = 0; for (const a of broken) total += partnersOf(a).length;
    const lo = total * k / W, hi = total * (k + 1) / W;
    const swap = R('_attemptSwap'), sigOf = R('_swapSig');
    let best = null, side = null, acc = 0, attempts = 0;
    for (let i = 0; i < broken.length; i++) {
      const a = broken[i]; const partners = partnersOf(a);
      const at = acc; acc += partners.length;
      if (at < lo || at >= hi) continue;
      for (let j = 0; j < partners.length; j++) {
        const b = partners[j];
        if (a.day === b.day && a.period === b.period) continue;
        attempts++;
        const r = swap(st, bc, a, b, true);
        if (!r.feasible) continue;
        if (r.deltaPenalty < 0) {
          if (best === null || r.deltaPenalty < best.delta) best = { a: cellOf(a), b: cellOf(b), delta: r.deltaPenalty };
        } else if (r.deltaPenalty === 0 && side === null) {
          const sig = sigOf(a, b);
          if (tabu.indexOf(sig) < 0) side = { a: cellOf(a), b: cellOf(b), sig };
        }
      }
    }
    return { best, side, attempts, broken: broken.length };
  }

  function repairCombine(parts) {
    let best = null, side = null, attempts = 0;
    for (const p of parts) {
      attempts += p.attempts;
      if (p.best && (best === null || p.best.delta < best.delta)) best = p.best;
      if (p.side && side === null) side = p.side;
    }
    return { best, side, attempts, broken: parts.length ? parts[0].broken : 0 };
  }

  async function repairDriver({ initialPenalty, weights, timeBudgetMs, maxMoves, scan, finish, onMove, now = () => Date.now() }) {
    const MAX_MOVES = typeof maxMoves === 'number' ? maxMoves : weights.REPAIR_MAX_MOVES;
    const MAX_SIDEWAYS = weights.REPAIR_MAX_SIDEWAYS, TABU_LEN = weights.REPAIR_TABU_LEN;
    const BUDGET = typeof timeBudgetMs === 'number' ? timeBudgetMs : weights.TIME_BUDGET_MS;
    let cur = initialPenalty, bestPenalty = cur, applied = 0, rounds = 0, sideways = 0, streak = 0, attempts = 0, reachedTimeCap = false;
    const tabu = []; const pushTabu = (s) => { tabu.push(s); if (tabu.length > TABU_LEN) tabu.shift(); };
    let pending = null, mark = false;
    const t0 = now();
    while (applied < MAX_MOVES) {
      if (now() - t0 > BUDGET) { reachedTimeCap = true; break; }
      rounds++;
      const c = repairCombine(await scan({ tabu: tabu.slice(), move: pending, mark }));
      attempts += c.attempts; pending = null; mark = false;
      if (c.best) {
        pending = { a: c.best.a, b: c.best.b }; cur += c.best.delta; applied++; streak = 0;
        pushTabu(E_sig(c.best.a, c.best.b));
        if (cur < bestPenalty) { bestPenalty = cur; mark = true; }
      } else if (c.side && streak < MAX_SIDEWAYS) {
        pending = { a: c.side.a, b: c.side.b }; applied++; sideways++; streak++;
        pushTabu(c.side.sig);
      } else break;
      if (onMove) onMove({ moves: applied, penalty: cur, best: bestPenalty, broken: c.broken, ms: now() - t0, budgetMs: BUDGET });
    }
    await finish({ move: pending, mark });
    return { initialPenalty, finalPenalty: bestPenalty, appliedCount: applied, rounds, sidewaysUsed: sideways, totalAttempts: attempts,
      reachedMoveCap: applied >= MAX_MOVES, reachedTimeCap, elapsedMs: now() - t0 };
  }

  function E_sig(a, b) {
    const ka = a.classId + '#' + a.day + '#' + a.period, kb = b.classId + '#' + b.day + '#' + b.period;
    return ka < kb ? ka + '~' + kb : kb + '~' + ka;
  }

  function repairCopy(E, st, bc) {
    let bestSnap = st.snapshot();
    const step = ({ move, mark }) => { if (move) E.R('_applySwap')(st, move.a, move.b); if (mark) bestSnap = st.snapshot(); };
    return {

      scan: (m) => { step(m); return repairScan(E, st, bc, m); },
      finish: (m) => { step(m); st.restore(bestSnap); },
    };
  }

  function resumeFrom(E, snapshot, { force = false } = {}) {
    const b = buildAndRepair(E, { skipRepair: true, force });
    if (!b.ok) return b;
    b.st.restore(snapshot);
    return b;
  }

  function deepChain(E, st, bc, { seed, itersPerRound = 1500000, onRound, onTick, deadline = 0 } = {}) {
    const { R, clock } = E; const DI = R('DEEP_IMPROVE'); clock.deadline = deadline;
    const budget = DI.ROUND_BUDGET_MS; clock.step = budget / itersPerRound;
    const rounds = [];
    for (let round = 1; round <= DI.MAX_ROUNDS; round++) {
      if (deadline && Date.now() > deadline) break;
      const T0 = DI.T0_SCHEDULE[Math.min(round - 1, DI.T0_SCHEDULE.length - 1)];
      clock.onTick = onTick ? (t) => onTick(round, DI.MAX_ROUNDS, Math.min(itersPerRound, Math.round(t / clock.step)), itersPerRound) : null;
      clock.virtual = true; clock.t = 0;
      let r; try { r = R('deepImproveRound')(st, bc, { seed: seed * 100 + round, timeBudgetMs: budget, t0: T0 }); } finally { clock.virtual = false; clock.onTick = null; }
      const gain = r.start.total - r.best.total; rounds.push({ round, start: r.start.total, best: r.best.total, iters: r.iters });
      if (onRound) onRound(rounds[rounds.length - 1], DI.MAX_ROUNDS);
      if (gain < DI.MIN_GAIN) break;
    }
    return rounds;
  }
  function cellsOf(st) {
    const d = st.getDimensions(); const out = [];
    for (const c of d.classIds) for (let day = 0; day < d.days; day++) for (let p = 0; p < d.periods; p++) { const x = st.getCell(c, day, p); if (x) out.push([c, day, p, x.kind, x.subjectKey || x.meeting || '', x.civilId || ''].join('|')); }
    return out;
  }

  function attemptResult(E, b, seed, rounds) {
    const o = E.objective(b.st, b.bc);
    const d = b.st.getDimensions(); const cells = [];
    for (const classId of d.classIds) for (let day = 0; day < d.days; day++) for (let period = 0; period < d.periods; period++) {
      const x = b.st.getCell(classId, day, period);
      if (x) cells.push({ classId, day, period, kind: x.kind, subjectKey: x.subjectKey || '', meeting: x.meeting || '', civilId: x.civilId || '' });
    }
    for (const civilId of d.civilIds) for (let day = 0; day < d.days; day++) for (let period = 0; period < d.periods; period++) {
      const x = b.st.getTeacherCell(civilId, day, period);
      if (x && typeof x === 'object' && x.kind === 'MEETING') cells.push({ classId: '', day, period, kind: 'MEETING', subjectKey: '', meeting: x.meeting || '', departmentName: x.departmentName || '', civilId });
    }
    const br = breaksReport(E, b.st, b.bc);
    return { seed, total: o.total, breaks: o.breaks, soft: o.soft, rounds,
      placed: cells.filter((c) => c.kind === 'LESSON').length, cells,
      breaksSummary: br.summary, fairness: fairnessReport(b.st, b.model), load: loadReport(b.st, b.model) };
  }

  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  function parseClassKey(key) {
    const m = String(key ?? '').trim().match(/^(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*(\S+))?$/);
    return m ? { grade: m[1], section: Number(m[2]), track: m[3] || '' } : null;
  }

  function sheetClassOfKey(key) {
    const p = parseClassKey(key);
    if (!p) return String(key ?? '');
    return p.track ? `${p.grade}${p.track}${p.section}` : `${p.grade}/${p.section}`;
  }

  function officialPeriodsFrom(structure, classList, { file, defaultClasses }) {
    if (!isObj(structure) || !isObj(structure.loads)) return file;
    const loads = structure.loads;
    const ex = isObj(structure.loadExceptions) ? structure.loadExceptions : {};
    const subjects = Array.isArray(structure.subjects) && structure.subjects.length ? structure.subjects : Object.keys(file);
    const out = {};
    for (const subject of subjects) {
      const row = {};
      for (const key of classList || defaultClasses) {
        const p = parseClassKey(key);
        if (!p) continue;
        const sheet = sheetClassOfKey(key);
        const v = (ex[subject] || {})[sheet] !== undefined ? ex[subject][sheet] : ((loads[subject] || {})[`${p.grade}${p.track}`] ?? 0);
        if (v) row[sheet] = v;
      }
      out[subject] = row;
    }
    return out;
  }
  const engineKeyOf = (i) => String(i + 1).padStart(12, '0');

  const MERGED = [['الفيزياء والكيمياء', ['الفيزياء', 'الكيمياء']], ['الأحياء والجيولوجيا', ['الجيولوجيا', 'الأحياء', 'التربية البيئية', 'الجيولوجيا والأحياء']],
    ['العلوم الفلسفية', ['الفلسفة', 'علم النفس', 'الدستور', 'علم النفس والفلسفة']], ['الجغرافيا والتاريخ', ['التاريخ', 'الجغرافيا', 'جغرافيا', 'الاجتماعيات', 'التاريخ والجغرافيا']], ['الرياضيات', ['الإحصاء']]];
  function canonicalDept(v, structure = null) {
    if (isObj(structure) && isObj(structure.deptOf)) return Object.prototype.hasOwnProperty.call(structure.deptOf, v) ? structure.deptOf[v] : v;
    for (const [d, subs] of MERGED) if (v === d || subs.includes(v)) return d;
    return v;
  }
  function buildPlatform({ teachers, budgets, categories, classList, config, periods, extraTeacherUids = [], extraClassKeys = [] }) {
    const extra = config.teachersExtra || {};
    const budgetTeachers = new Set();
    const usedBudgets = {}; const skippedBudgets = [];

    const known = new Map(teachers.filter((t) => !t.deletedAt).map((t) => [t.uid, t]));
    const byName = new Map();
    for (const [dept, b] of Object.entries(budgets)) {
      const src = b.approvedCopy || null;
      if (!src) { skippedBudgets.push(dept); continue; }

      const rows = (src.teachers || []).filter((t) => Object.values(t.cells || {}).some((n) => Number(n) > 0)).map((t) => {
        if (t.uid && known.has(t.uid)) return t;
        const name = String(t.name || '').trim();
        const id = t.uid || (name ? 'n:' + name : '');
        if (!id) return t;
        if (!byName.has(id)) byName.set(id, { uid: id, name: name || id, subject: (t.subjects || [])[0] || Object.values(t.subj || {})[0] || '',
          subject2: '', department: dept, noAccount: true });
        return t.uid ? t : { ...t, uid: id };
      });
      usedBudgets[dept] = { ...src, teachers: rows };
      for (const t of rows) if (Object.values(t.cells || {}).some((n) => Number(n) > 0)) budgetTeachers.add(t.uid);
    }

    const extraUids = new Set(extraTeacherUids);
    const all = [...teachers.filter((t) => !t.deletedAt), ...byName.values()];
    const live = all.filter((t) => budgetTeachers.has(t.uid) || extra[t.uid] || extraUids.has(t.uid));
    live.sort((a, b) => (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0));
    const pfTeachers = live.map((t, i) => {
      const x = extra[t.uid] || {};
      return { uid: t.uid, engineKey: engineKeyOf(i), name: t.name || '', subject: t.subject || '', subject2: t.subject2 || '',
        department: t.department || '', category: (x.category || categories[t.uid] || ''), wing: x.wing ?? '—',
        wingSupervisor: !!x.wingSupervisor, nickname: x.nickname || '', weeklyLoad: budgetTeachers.has(t.uid) ? undefined : 0 };
    });
    const assigned = new Set();
    for (const b of Object.values(usedBudgets)) for (const t of b.teachers || []) for (const [c, n] of Object.entries(t.cells || {})) if (Number(n) > 0) assigned.add(sheetClassName(c));
    for (const k of extraClassKeys) assigned.add(sheetClassName(k));
    const classes = []; const skippedClasses = [];
    for (const key of classList) { const n = sheetClassName(key); const x = (config.classesExtra || {})[n] || {};
      if (assigned.has(n)) classes.push({ key, students: x.students ?? 25, electives: x.electives || [] }); else skippedClasses.push(key); }
    return { platform: { teachers: pfTeachers, classes, budgets: usedBudgets, periods, constraintsRows: config.constraintsRows, settingsRows: config.settingsRows, resolveConstraints: true },
      skippedBudgets, skippedClasses, noAccount: [...byName.values()].filter((t) => budgetTeachers.has(t.uid)).map((t) => ({ uid: t.uid, name: t.name, department: t.department })) };
  }

  function shortNameOf(config, makeEngine) {
    return (rows) => {
      const E = makeEngine({ sheets: { 'المعلمون': { rows: rows.map((v, i) => ({ row: i + 1, values: v })) }, 'القيود': { rows: config.constraintsRows }, 'الإعدادات': { rows: config.settingsRows } } });
      const ts = E.R('readAllTeachers()'); const sn = E.R('buildUniqueShortNames')(ts); const out = new Map();
      for (const t of ts) out.set(rows.find((r) => r[0] === t.civilId)[12], sn[t.civilId]);
      return out;
    };
  }

  function toPlatformCells(cells, { uidOfKey, platformClassOf, subjectName }) {
    return cells.map((c) => ({ classKey: platformClassOf(c.classId), dayIndex: c.day, lesson: c.period + 1, kind: c.kind,
      subject: c.kind === 'LESSON' ? subjectName(c.subjectKey) : '', meeting: c.meeting || '', department: c.departmentName || '',
      teacherUid: c.civilId ? (uidOfKey.get(c.civilId) || '') : '' }));
  }

  function draftOf(E, platform, best) {
    const uidOfKey = new Map(platform.teachers.map((t) => [t.engineKey, t.uid]));
    const classByName = new Map(platform.classes.map((c) => [sheetClassName(c.key), c.key]));
    const SUBJ = E.R('CONSTANTS.SUBJECTS');
    const cells = toPlatformCells(best.cells, { uidOfKey, platformClassOf: (n) => classByName.get(n) || n, subjectName: (k) => (SUBJ[k] && SUBJ[k].name) || k });
    const mapUid = (r) => { const o = { ...r, uid: uidOfKey.get(r.civilId) || '' }; delete o.civilId; return JSON.parse(JSON.stringify(o)); };
    return { cells, reports: { breaks: best.breaksSummary, fairness: best.fairness.map(mapUid), load: (best.load || []).map(mapUid) } };
  }

  function checkConstraints(E) {
    const model = E.R('loadScheduleData()');
    const feas = E.R('checkFeasibility')(model);
    return { conflicts: JSON.parse(JSON.stringify(E.R('detectConstraintConflicts()'))), feasibility: JSON.parse(JSON.stringify(feas.summary)),
      periods: model.settings.periods };
  }

  function scheduleRowsFromCells(cells, { teacherOf, subjectKeyOf, meetingLabelOf, sheetClassName }) {
    const head = ['النوع', 'الصفّ', 'اليوم', 'الحصّة', 'مفتاح المادّة', 'المادّة', 'الرقم المدني', 'الاسم القصير', 'القسم', 'الفئة', 'نوع الكسر'];
    const rows = [head];
    for (const c of cells) {
      const t = teacherOf(c.teacherUid);
      if (!t) throw new Error('معلم في المسودة غير موجود الآن في المنصة');
      if (c.kind === 'LESSON') rows.push(['LESSON', sheetClassName(c.classKey), String(c.dayIndex), String(c.lesson - 1), subjectKeyOf(c.subject), c.subject, t.engineKey, t.short, t.department, t.category, '']);
      else rows.push(['MEETING', '', String(c.dayIndex), String(c.lesson - 1), '', meetingLabelOf(c.meeting), t.engineKey, t.short, c.department || t.department, t.category, '']);
    }
    return rows.map((values, i) => ({ row: i + 1, values }));
  }

  function evaluateCells({ makeEngine, sheets, platform, config, cells, breaksReport, sheetClassName }) {
    const E = makeEngine(sheets);
    const shorts = shortNameOf(config, makeEngine)([['الرقم المدني'], ...platform.teachers.map((t) => [t.engineKey, t.name, t.subject, t.subject2, t.department, '1', t.category, t.wing, t.wingSupervisor ? 'نعم' : 'لا', '', '', t.nickname, t.uid])]);
    const byUid = new Map(platform.teachers.map((t) => [t.uid, { ...t, short: shorts.get(t.uid) }]));
    const SUBJ = E.R('CONSTANTS.SUBJECTS'); const keyByName = Object.fromEntries(Object.entries(SUBJ).map(([k, v]) => [v.name, k]));
    const labels = E.R('_shMeetingKeyByLabel()'); const labelByKey = Object.fromEntries(Object.entries(labels).map(([l, k]) => [k, l]));
    const sd = scheduleRowsFromCells(cells, { teacherOf: (u) => byUid.get(u), subjectKeyOf: (n) => keyByName[n] || n, meetingLabelOf: (k) => labelByKey[k] || k, sheetClassName });
    const E2 = makeEngine({ sheets: { ...sheets.sheets, _ScheduleData: { rows: sd } } });
    const m2 = E2.R('loadScheduleData()'); const hyd = E2.R('hydrateStateFromScheduleData')(m2);
    const bc = E2.R('_buildBuilderContext')(m2, hyd.state); E2.R('applyTeacherBlocks')(hyd.state, bc.teacherBlocks); E2.R('_attachRepairMaps')(m2, hyd.state, bc);
    const o = E2.objective(hyd.state, bc);
    return { total: o.total, breaks: o.breaks, soft: o.soft, breaksSummary: JSON.parse(JSON.stringify(breaksReport(E2, hyd.state, bc).summary)) };
  }

  return { GAS_FILES, joinGas, loaderFromSource, makeClock, engineWith, buildAndRepair, resumeFrom, deepChain,
    repairScan, repairCombine, repairDriver, repairCopy, swapSig: E_sig, cellsOf, attemptResult,
    parseClassKey, sheetClassOfKey, officialPeriodsFrom, engineKeyOf, canonicalDept, buildPlatform, shortNameOf, toPlatformCells, draftOf, scheduleRowsFromCells, evaluateCells, checkConstraints };
});
