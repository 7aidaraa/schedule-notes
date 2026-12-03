

function _prng(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function _diDayLessons(state, ctx, cid, day, les) {
  for (let p = 0; p < ctx.periods; p++) {
    const v = state.getTeacherCell(cid, day, p);
    les[p] = (typeof v === 'string' && v.length > 0);
  }
}

function _diTeacherSoftPenalty(state, ctx, cid, acc) {
  const EW = ctx.weights;
  const recess = _recessBoundaries(ctx);
  const t = ctx.teacherByCivilId[cid];
  const prefersConsec = !!(ctx.prefersConsecutive && ctx.prefersConsecutive[cid]);
  let pen = 0;
  let tripleDays = 0;
  const les = new Array(ctx.periods);
  for (let d = 0; d < ctx.days; d++) {
    _diDayLessons(state, ctx, cid, d, les);

    const shp = _dayShapeFromOcc(les, ctx.periods);
    if (shp.wide > 0) {
      pen += shp.wide * EW.W_GAP_EACH;
      _diAccAdd(acc, 'GAP', shp.wide, shp.wide * EW.W_GAP_EACH);
      if (shp.max >= EW.GAP_LARGE_THRESHOLD) {
        pen += EW.W_GAP_LARGE;
        _diAccAdd(acc, 'GAP_LARGE', 1, EW.W_GAP_LARGE);
      }
      if (shp.max >= EW.GAP_HUGE_THRESHOLD) {
        pen += EW.W_GAP_HUGE;
        _diAccAdd(acc, 'GAP_HUGE', 1, EW.W_GAP_HUGE);
      }
    }

    let dayHasTriple = false;
    for (let a = 0; !prefersConsec && a + 2 < ctx.periods; a++) {
      if (les[a] && les[a + 1] && les[a + 2]) {
        dayHasTriple = true;
        const wTri = (recess[a] || recess[a + 1]) ? EW.W_TRIPLE_LIGHT : EW.W_TRIPLE_FULL;
        pen += wTri;
        _diAccAdd(acc, 'TRIPLE', 1, wTri);
      }
    }
    if (dayHasTriple) tripleDays++;

    if (t && isHeadOfDepartment(t) && ctx.secondBreakAfter >= 1 &&
        ctx.secondBreakAfter < ctx.periods) {
      const c6 = state.getTeacherCell(cid, d, ctx.secondBreakAfter);
      if (typeof c6 === 'string' &&
          (_teacherDayLoad(state, ctx, cid, d) - 1) >= EW.HOD_SIXTH_MIN_LOAD) {
        pen += EW.W_HOD_SIXTH_LOAD;
        _diAccAdd(acc, 'HOD_SIXTH', 1, EW.W_HOD_SIXTH_LOAD);
      }
    }
  }
  if (tripleDays >= 2) {
    pen += EW.W_TRIPLE_REPEAT * (tripleDays - 1);
    _diAccAdd(acc, 'TRIPLE_REPEAT', tripleDays - 1, EW.W_TRIPLE_REPEAT * (tripleDays - 1));
  }

  if (t && !isHeadOfDepartment(t) && !isBlockedTeacher(ctx, cid) &&
      !(ctx.firstExemptConstrained && t.category !== ctx.regularCategoryName)) {
    const required = (typeof t.requiredLoad === 'number') ? t.requiredLoad : 0;
    let firstCap = _roundBy(ctx.params.firstRoundMethod, ctx.params.firstMaxPct * required);
    if (firstCap > ctx.params.firstHardMax) firstCap = ctx.params.firstHardMax;
    const fc = state.getFirstPeriodCount(cid);
    if (fc > firstCap) {
      pen += EW.W_FIRST * (fc - firstCap);
      _diAccAdd(acc, 'FIRST_OVER', fc - firstCap, EW.W_FIRST * (fc - firstCap));
    }
  }
  return pen;
}

function _diAccAdd(acc, key, n, w) {
  if (!acc) return;
  const e = acc[key] || (acc[key] = { n: 0, w: 0 });
  e.n += n;
  e.w += w;
}

function diSoftBreakdown(state, ctx) {
  const dim = state.getDimensions();
  const byItem = {};
  const perTeacher = [];
  let total = 0;

  for (let i = 0; i < dim.civilIds.length; i++) {
    const cid = dim.civilIds[i];
    const acc = {};
    const pen = _diTeacherSoftPenalty(state, ctx, cid, acc);
    total += pen;
    if (pen > 0) {
      const t = ctx.teacherByCivilId[cid];
      perTeacher.push({
        civilId: cid,
        shortName: (t && t.shortName) ? t.shortName : String(cid),
        penalty: pen,
        items: acc,
      });
    }
    const keys = Object.keys(acc);
    for (let k = 0; k < keys.length; k++) {
      const key = keys[k];
      const e = byItem[key] || (byItem[key] = { n: 0, w: 0 });
      e.n += acc[key].n;
      e.w += acc[key].w;
    }
  }

  perTeacher.sort(function (a, b) {
    if (a.penalty !== b.penalty) return b.penalty - a.penalty;
    return (a.shortName < b.shortName) ? -1 : (a.shortName > b.shortName ? 1 : 0);
  });

  return { total: total, byItem: byItem, perTeacher: perTeacher };
}

function _diSeventhHardViolations(state, ctx, cid) {
  const t = ctx.teacherByCivilId[cid];
  if (!t) return 0;
  const L = state.getLastPeriodCount(cid);
  const capOv = ctx.lastCapByTeacher[cid];
  const hardCap = (typeof capOv === 'number') ? capOv : ctx.params.lastHard;
  let v = Math.max(0, L - hardCap);
  if (_lastCapGoverns(ctx, cid)) return v;
  if (t.isWingSupervisor === true) v += Math.max(0, L - ctx.params.lastSupervisorMax);
  if (ctx.adminAvoidLast && t.category === ctx.adminCategoryName) v += L;
  if (isHeadOfDepartment(t)) v += L;
  return v;
}

function _diBannedLastCell(state, ctx, cell) {
  if (cell.period !== ctx.lastIdx) return 0;
  const c = state.getCell(cell.classId, cell.day, cell.period);
  return (c && c.kind === 'LESSON' && ctx.bannedLastSubjectKeys[c.subjectKey]) ? 1 : 0;
}

function _diSoftPenaltyAll(state, ctx) {
  const dim = state.getDimensions();
  let pen = 0;
  for (let i = 0; i < dim.civilIds.length; i++) pen += _diTeacherSoftPenalty(state, ctx, dim.civilIds[i]);
  return pen;
}

function deepImproveRound(state, ctx, opts) {
  opts = opts || {};
  const seed = (typeof opts.seed === 'number') ? opts.seed : 1;
  const TIME = (typeof opts.timeBudgetMs === 'number') ? opts.timeBudgetMs : 240000;
  const rnd = _prng(seed);
  const dim = state.getDimensions();

  const cellsByClass = {};
  const classList = [];
  for (let c = 0; c < dim.classIds.length; c++) {
    const classId = dim.classIds[c];
    const cells = [];
    for (let d = 0; d < dim.days; d++) for (let p = 0; p < dim.periods; p++) {
      const cell = state.getCell(classId, d, p);
      if (cell && cell.kind === 'LESSON') cells.push({ classId: classId, day: d, period: p });
    }
    if (cells.length >= 2) { cellsByClass[classId] = cells; classList.push(classId); }
  }

  const ch0 = _computeChangeableBreaks(state, ctx);
  const soft0 = _diSoftPenaltyAll(state, ctx);
  let curBreak = ch0.penalty, curSoft = soft0;
  let cur = curBreak + curSoft;
  let best = cur, bestBreak = curBreak, bestSoft = curSoft;
  let bestSnapshot = state.snapshot();

  let T0 = opts.t0, T1 = (typeof opts.t1 === 'number') ? opts.t1 : 2;
  if (typeof T0 !== 'number') {
    let sum = 0, n = 0;
    for (let i = 0; i < 400 && n < 60; i++) {
      const classId = classList[Math.floor(rnd() * classList.length)];
      const cells = cellsByClass[classId];
      const a = cells[Math.floor(rnd() * cells.length)], b = cells[Math.floor(rnd() * cells.length)];
      if (a === b) continue;
      const r = _attemptSwap(state, ctx, a, b, true);
      if (r.feasible && r.deltaPenalty !== 0) { sum += Math.abs(r.deltaPenalty); n++; }
    }

    T0 = n > 0 ? Math.min(Math.max(T1 * 4, (sum / n) * 0.5), 400) : 200;
  }

  const t0ms = Date.now();
  let iters = 0, feasibleN = 0, accepted = 0, improvedBest = 0, hardRejected = 0, lastReport = t0ms;
  const brokenBias = (typeof opts.brokenBias === 'number') ? opts.brokenBias : 0.5;
  let broken = _brokenLessonCells(state, ctx);
  let brokenRefreshAt = 0;
  const log = [];

  while (true) {
    const now = Date.now();
    const elapsed = now - t0ms;
    if (elapsed > TIME) break;
    iters++;

    const frac = elapsed / TIME;
    const T = T0 * Math.pow(T1 / T0, frac);

    let a, b;
    if (broken.length > 0 && rnd() < brokenBias) {
      if (iters - brokenRefreshAt > 2000) {
        broken = _brokenLessonCells(state, ctx); brokenRefreshAt = iters;
        if (broken.length === 0) continue;
      }
      const an = broken[Math.floor(rnd() * broken.length)];
      a = { classId: an.classId, day: an.day, period: an.period };
      const cells = cellsByClass[a.classId]; if (!cells) continue;
      b = cells[Math.floor(rnd() * cells.length)];
    } else {
      const classId = classList[Math.floor(rnd() * classList.length)];
      const cells = cellsByClass[classId];
      a = cells[Math.floor(rnd() * cells.length)];
      b = cells[Math.floor(rnd() * cells.length)];
    }
    if (a.day === b.day && a.period === b.period) continue;

    const sa = state.getCell(a.classId, a.day, a.period), sb = state.getCell(b.classId, b.day, b.period);
    if (!sa || !sb || sa.kind !== 'LESSON' || sb.kind !== 'LESSON') continue;
    const tA = String(sa.civilId), tB = String(sb.civilId);
    if (tA === tB && sa.subjectKey === sb.subjectKey) continue;

    const r = _attemptSwap(state, ctx, a, b, true);
    if (!r.feasible) continue;
    feasibleN++;

    const hvBefore = _diSeventhHardViolations(state, ctx, tA) + (tA !== tB ? _diSeventhHardViolations(state, ctx, tB) : 0) +
                     _diBannedLastCell(state, ctx, a) + _diBannedLastCell(state, ctx, b);

    const softBefore = _diTeacherSoftPenalty(state, ctx, tA) + (tA !== tB ? _diTeacherSoftPenalty(state, ctx, tB) : 0);
    _applySwap(state, a, b);
    const hvAfter = _diSeventhHardViolations(state, ctx, tA) + (tA !== tB ? _diSeventhHardViolations(state, ctx, tB) : 0) +
                    _diBannedLastCell(state, ctx, a) + _diBannedLastCell(state, ctx, b);
    if (hvAfter > hvBefore) { _applySwap(state, a, b); hardRejected++; continue; }
    const softAfter = _diTeacherSoftPenalty(state, ctx, tA) + (tA !== tB ? _diTeacherSoftPenalty(state, ctx, tB) : 0);
    const delta = r.deltaPenalty + (softAfter - softBefore);

    if (delta <= 0 || rnd() < Math.exp(-delta / T)) {
      accepted++;
      curBreak += r.deltaPenalty; curSoft += (softAfter - softBefore); cur = curBreak + curSoft;
      if (cur < best - 1e-9) {
        best = cur; bestBreak = curBreak; bestSoft = curSoft; bestSnapshot = state.snapshot(); improvedBest++;
      }
    } else {
      _applySwap(state, a, b);
    }

    if (typeof opts.reportEvery === 'number' && now - lastReport >= opts.reportEvery) {
      lastReport = now;
      log.push({ ms: elapsed, T: Math.round(T), cur: cur, best: best, iters: iters, accepted: accepted });
      if (typeof opts.onProgress === 'function') opts.onProgress(log[log.length - 1]);
    }
  }

  state.restore(bestSnapshot);
  return {
    seed: seed, t0: T0, t1: T1, timeBudgetMs: TIME, elapsedMs: Date.now() - t0ms,
    iters: iters, feasible: feasibleN, accepted: accepted, improvedBest: improvedBest, hardRejected: hardRejected,
    start: { total: ch0.penalty + soft0, breaks: ch0.penalty, soft: soft0 },
    best:  { total: best, breaks: bestBreak, soft: bestSoft },
    log: log,
  };
}
