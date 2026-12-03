

function _computeBaselineDeficits(state, ctx) {
  const dim = state.getDimensions();
  const days = dim.days;
  const periods = dim.periods;
  const wingDeficits = {};
  const labOverflows = {};

  for (let w = 0; w < ctx.wings.length; w++) {
    const wing = ctx.wings[w];
    if ((ctx.supervisorCountByWing[wing] || 0) <= 0) continue;
    for (let d = 0; d < days; d++) {
      for (let p = 0; p < periods; p++) {
        if (state.getFreeSupervisors(wing, d, p) < 1) {
          wingDeficits[wing + '|' + d + '|' + p] = true;
        }
      }
    }
  }

  const labKeys = Object.keys(ctx.capacityBySubjectKey || {});
  for (let i = 0; i < labKeys.length; i++) {
    const key = labKeys[i];
    const cap = ctx.capacityBySubjectKey[key];
    if (typeof cap !== 'number') continue;
    for (let d = 0; d < days; d++) {
      for (let p = 0; p < periods; p++) {
        const cnt = state.getLabCount(key, d, p);
        if (cnt > cap) labOverflows[key + '|' + d + '|' + p] = cnt;
      }
    }
  }

  return { wingDeficits: wingDeficits, labOverflows: labOverflows };
}

function _isGloballyFeasible(state, ctx) {
  const dim = state.getDimensions();
  const days = dim.days;
  const periods = dim.periods;
  const classIds = dim.classIds;
  const civilIds = dim.civilIds;
  const baseWing = ctx.baselineWingDeficits || {};
  const baseLab = ctx.baselineLabOverflows || {};
  const violations = [];

  for (let d = 0; d < days; d++) {
    for (let p = 0; p < periods; p++) {
      const seen = {};
      for (let c = 0; c < classIds.length; c++) {
        const cell = state.getCell(classIds[c], d, p);
        if (cell && cell.civilId != null) {
          const cid = String(cell.civilId);
          if (seen[cid]) {
            violations.push({ type: 'TEACHER_CONFLICT',
              detail: 'المعلّم ' + cid + ' في أكثر من صفّ عند (' + d + ',' + p + ')' });
          }
          seen[cid] = true;
        }
      }

      for (let t = 0; t < civilIds.length; t++) {
        const tc = state.getTeacherCell(civilIds[t], d, p);
        if (tc && typeof tc === 'object' && tc.kind === 'MEETING') {
          if (seen[civilIds[t]]) {
            violations.push({ type: 'TEACHER_CONFLICT',
              detail: 'المعلّم ' + civilIds[t] + ' في اجتماع وحصّة معًا عند (' + d + ',' + p + ')' });
          }
          seen[civilIds[t]] = true;
        }
      }
    }
  }

  const labKeys = Object.keys(ctx.capacityBySubjectKey || {});
  for (let i = 0; i < labKeys.length; i++) {
    const key = labKeys[i];
    const cap = ctx.capacityBySubjectKey[key];
    if (typeof cap !== 'number') continue;
    for (let d = 0; d < days; d++) {
      for (let p = 0; p < periods; p++) {
        const cnt = state.getLabCount(key, d, p);
        if (cnt <= cap) continue;
        const allowed = baseLab[key + '|' + d + '|' + p] || cap;
        if (cnt > allowed) {
          violations.push({ type: 'LAB_OVERFLOW_NEW',
            detail: key + ' عند (' + d + ',' + p + '): ' + cnt + ' > سعة ' + cap +
              (allowed > cap ? ' (أساس ' + allowed + ')' : '') });
        }
      }
    }
  }

  for (let w = 0; w < ctx.wings.length; w++) {
    const wing = ctx.wings[w];
    if ((ctx.supervisorCountByWing[wing] || 0) <= 0) continue;
    for (let d = 0; d < days; d++) {
      for (let p = 0; p < periods; p++) {
        if (state.getFreeSupervisors(wing, d, p) < 1 &&
            !baseWing[wing + '|' + d + '|' + p]) {
          violations.push({ type: 'WING_DEFICIT_NEW',
            detail: 'جناح ' + wing + ' بلا مشرف عند (' + d + ',' + p + ') — خارج خطّ الأساس' });
        }
      }
    }
  }

  const lastIdx = ctx.lastIdx;
  if (lastIdx >= 0 && lastIdx < periods) {
    for (let c = 0; c < classIds.length; c++) {
      for (let d = 0; d < days; d++) {
        const cell = state.getCell(classIds[c], d, lastIdx);
        if (cell && cell.kind === 'LESSON' && !_lastCapGoverns(ctx, cell.civilId) &&
            isHeadOfDepartment(ctx.teacherByCivilId[String(cell.civilId)] || {})) {
          violations.push({ type: 'BROKEN_DEPT_HEAD_LAST',
            detail: 'رئيس قسم ' + cell.civilId + ' عند الأخيرة (' +
              classIds[c] + '، يوم ' + d + ')' });
        }
      }
    }
  }

  return { feasible: violations.length === 0, violations: violations };
}

function _buildDailyCapMap(model, ctx) {
  const periodsByClass = {};
  for (let i = 0; i < model.subjects.length; i++) {
    periodsByClass[model.subjects[i].className] = model.subjects[i].periods;
  }
  const map = {};
  for (let i = 0; i < model.assignments.length; i++) {
    const a = model.assignments[i];
    const pm = periodsByClass[a.className];
    const count = (pm && typeof pm[a.subjectKey] === 'number') ? pm[a.subjectKey] : 0;
    if (count <= 0) continue;
    const override = ctx.overrideCapBySubjectKey[a.subjectKey];
    const derived = (typeof override === 'number') ? override : Math.ceil(count / ctx.days);

    const dailyCap = (ctx.consecutiveSubjects && ctx.consecutiveSubjects[a.subjectKey])
      ? Math.max(derived, 2) : derived;
    map[a.className + '|' + a.subjectKey] = dailyCap;
  }
  return map;
}

function _buildFloorMap(model, ctx) {
  const periodsByClass = {};
  for (let i = 0; i < model.subjects.length; i++) {
    periodsByClass[model.subjects[i].className] = model.subjects[i].periods;
  }
  const map = {};
  for (let i = 0; i < model.assignments.length; i++) {
    const a = model.assignments[i];
    const pm = periodsByClass[a.className];
    const count = (pm && typeof pm[a.subjectKey] === 'number') ? pm[a.subjectKey] : 0;
    if (count <= 0) continue;
    if (!_coverageEligibleSubject(ctx, a.subjectKey, count)) continue;
    const floorPerDay = Math.floor(count / ctx.days);
    if (floorPerDay >= 1) map[a.className + '|' + a.subjectKey] = floorPerDay;
  }
  return map;
}

function _consecClassSubjectBroken(state, classId, subjectKey, days, periods) {
  let count = 0, firstDay = -1, lastDay = -1;
  for (let d = 0; d < days; d++) {
    for (let p = 0; p < periods; p++) {
      const cell = state.getCell(classId, d, p);
      if (cell && cell.kind === 'LESSON' && cell.subjectKey === subjectKey) {
        count++;
        if (firstDay < 0) firstDay = d;
        lastDay = d;
      }
    }
  }
  if (count <= 1) return 0;
  if (firstDay !== lastDay) return 1;

  let f = -1, l = -1, c = 0;
  for (let p = 0; p < periods; p++) {
    const cell = state.getCell(classId, firstDay, p);
    if (cell && cell.kind === 'LESSON' && cell.subjectKey === subjectKey) {
      if (f < 0) f = p; l = p; c++;
    }
  }
  return ((l - f + 1) !== c) ? 1 : 0;
}

function _consecPairPenalty(state, ctx, classId, subjectKey, days, periods) {
  const spec = (ctx.consecutiveSubjects || {})[subjectKey];
  if (!spec) return 0;
  const W = (ctx && ctx.weights) || CONSTANTS.BREAK_WEIGHTS || {};
  let w;
  if (spec.hard) {

    if (typeof W.BROKEN_CONSEC_HARD !== 'number') {
      throw new Error('وزنٌ غير معرّف في خريطة الأوزان: BROKEN_CONSEC_HARD');
    }
    w = W.BROKEN_CONSEC_HARD;
  } else {
    w = spec.weight;
  }
  if (typeof w !== 'number' || w <= 0) return 0;
  return w * _consecClassSubjectBroken(state, classId, subjectKey, days, periods);
}

function _teacherLightestOccupied(state, cid, days, periods) {
  let lightest = periods;
  for (let d = 0; d < days; d++) {
    let latest = -1;
    for (let p = periods - 1; p >= 0; p--) {
      if (state.getTeacherCell(cid, d, p)) { latest = p; break; }
    }
    if (latest < lightest) lightest = latest;
    if (lightest === -1) break;
  }
  return lightest + 1;
}

function _govtExempt(ctx, cid) {
  return !!(ctx && ctx.govtExempt && ctx.govtExempt[cid]);
}

function _govtLightDayPenalty(state, ctx, cid) {
  const g = ctx.govtLightDay;
  if (!g || !g.enabled) return 0;
  if (_govtExempt(ctx, cid)) return 0;

  if (freeDaySoftAchieved(state, ctx, cid)) return 0;
  const v = _teacherLightestOccupied(state, cid, ctx.days, ctx.periods);
  if (v <= g.optimal) return 0;
  if (v <= g.maxEnd) return g.wSoft;
  return g.wHard;
}

function _dayBalanceDayCount(state, ctx, cid, day) {
  const periods = ctx.periods;
  const consecSubs = ctx.consecutiveSubjects || {};
  let count = 0;
  for (let p = 0; p < periods; p++) {
    const cell = state.getTeacherCell(cid, day, p);
    if (typeof cell === 'string' && cell.length > 0) count++;
  }

  let p = 0;
  while (p < periods - 1) {
    const c1 = state.getTeacherCell(cid, day, p);
    const c2 = state.getTeacherCell(cid, day, p + 1);
    if (typeof c1 === 'string' && c1.length > 0 && c1 === c2) {
      const s1 = state.getCell(c1, day, p);
      const s2 = state.getCell(c1, day, p + 1);
      if (s1 && s2 && s1.kind === 'LESSON' && s2.kind === 'LESSON' &&
          s1.subjectKey === s2.subjectKey && consecSubs[s1.subjectKey]) {
        count--;
        p += 2;
        continue;
      }
    }
    p++;
  }
  return count;
}

function _dayBalanceExempt(ctx, cid) {
  return isBlockedTeacher(ctx, cid);
}

function _dayBalanceSpread(state, ctx, cid) {
  if (_dayBalanceExempt(ctx, cid)) return 0;
  const L = _dayBalanceLoads(state, ctx, cid);
  let mx = 0, mn = Infinity;
  for (let i = 0; i < L.length; i++) {
    if (L[i].v > mx) mx = L[i].v;
    if (L[i].v < mn) mn = L[i].v;
  }
  return L.length ? mx - mn : 0;
}

function _dayBalanceLoads(state, ctx, cid) {
  const fd = freeDayRuleOf(ctx, cid);
  const L = [];
  for (let d = 0; d < ctx.days; d++) {

    if (fd && fd.fixed && fd.fixed[d] && freeDayFixedExempt(state, ctx, fd, cid, d)) continue;
    L.push({ d: d, v: _dayBalanceDayCount(state, ctx, cid, d) });
  }
  if (fd && fd.absolute && L.length > 1 && freeDayAbsoluteExempt(state, ctx, fd, cid)) {
    let k = 0;
    for (let i = 1; i < L.length; i++) if (L[i].v < L[k].v) k = i;
    L.splice(k, 1);
  }
  return L;
}

function _dayBalancePenalty(state, ctx, cid) {
  const b = ctx.dayBalance;
  if (!b || !b.enabled) return 0;
  const spread = _dayBalanceSpread(state, ctx, cid);
  if (spread <= b.okSpread) return 0;
  if (spread <= b.softSpread) return b.wSoft;
  return b.wHard;
}

function _lastSameClassCount(state, ctx, cid) {
  const byClass = {};
  for (let d = 0; d < ctx.days; d++) {
    const tc = state.getTeacherCell(cid, d, ctx.lastIdx);
    if (typeof tc === 'string' && tc.length > 0) byClass[tc] = (byClass[tc] || 0) + 1;
  }
  let n = 0;
  const keys = Object.keys(byClass);
  for (let i = 0; i < keys.length; i++) if (byClass[keys[i]] > 1) n += byClass[keys[i]] - 1;
  return n;
}

function _lastSameClassPenalty(state, ctx, cid) {
  if (!ctx.lastPreferDifferent) return 0;
  const n = _lastSameClassCount(state, ctx, cid);
  if (n <= 0) return 0;
  return n * ctx.weights.W_LAST_SAME_CLASS;
}

function _dayShapeOcc(state, ctx, cid, day) {
  return _teacherDayLessons(state, ctx, cid, day);
}

function _dayShapeDayShape(state, ctx, cid, day, mode) {
  const isGap = (mode === 'GAP');

  return _dayShapeFromOcc(
    _dayShapeOcc(state, ctx, cid, day), ctx.periods,
    isGap ? null : _dayShapeBlockPairs(state, ctx, cid, day),
    null,
    _ctxRecessMap(ctx));
}

function _preferConsecDayUnits(ctx, cid, shape) {
  if (!shape || shape.count < 2) return 0;
  const L = preferConsecLength(ctx, cid);
  return L > 0 ? preferConsecLenUnits(shape, L) : shape.singles;
}

function _preferConsecAnchorPeriods(ctx, cid, occ) {
  const periods = ctx.periods;
  const out = [];
  if (preferConsecLength(ctx, cid) > 0) {
    const recess = _ctxRecessMap(ctx) || {};
    let start = -1;
    for (let p = 0; p < periods; p++) {
      if (occ[p] && start < 0) start = p;
      const ends = occ[p] && (p + 1 >= periods || !occ[p + 1] || recess[p]);
      if (ends) { out.push(start); if (p !== start) out.push(p); start = -1; }
    }
    return out;
  }
  for (let p = 0; p + 2 < periods; p++) {
    if (occ[p] && !occ[p + 1] && occ[p + 2]) { out.push(p); out.push(p + 2); }
  }
  return out;
}

function _dayShapeDayPenalty(state, ctx, cid, day, mode) {
  return _dayShapePenaltyFromShape(ctx, cid, _dayShapeDayShape(state, ctx, cid, day, mode));
}

function _dayShapeWeight(ctx, cid) {
  const EW = (ctx && ctx.weights) || {};
  if (ctx && ctx.prefersConsecutive && ctx.prefersConsecutive[cid]) {
    return { w: preferConsecGapWeight(ctx, cid), mode: 'GAP' };
  }

  const wp = Number(EW.W_ADJACENT_PAIR);
  const wr = Number(EW.W_ADJACENT_PAIR_RECESS);
  const wm = Number(EW.W_ADJACENT_PAIR_MEETING);
  const top = Math.max(isNaN(wp) ? 0 : wp, isNaN(wr) ? 0 : wr, isNaN(wm) ? 0 : wm);
  return { w: top > 0 ? top : 0, mode: 'PAIR' };
}

function _dayShapeDayCount(state, ctx, cid, day, mode) {

  const shape = _dayShapeDayShape(state, ctx, cid, day, mode);
  if (shape.count < 2) return 0;
  return (mode === 'GAP') ? _preferConsecDayUnits(ctx, cid, shape) : shape.pairs;
}

function _dayShapePenalty(state, ctx, cid) {
  const g = _dayShapeWeight(ctx, cid);
  if (g.w <= 0) return 0;
  let pen = 0;
  for (let d = 0; d < ctx.days; d++) pen += _dayShapeDayPenalty(state, ctx, cid, d, g.mode);
  return pen;
}

function _firstLastSameDayWeight(ctx) {
  const w = (ctx && ctx.weights) ? ctx.weights.W_FIRST_LAST_SAME_DAY : 0;
  if (typeof w !== 'number' || w <= 0) return 0;
  if (!(ctx.lastIdx > 0)) return 0;
  return w;
}

function _firstLastSameDayHit(state, ctx, cid, day) {
  const a = state.getTeacherCell(cid, day, 0);
  if (!(typeof a === 'string' && a.length > 0)) return false;
  const b = state.getTeacherCell(cid, day, ctx.lastIdx);
  return (typeof b === 'string' && b.length > 0);
}

function _firstLastSameDayCount(state, ctx, cid) {
  let n = 0;
  for (let d = 0; d < ctx.days; d++) {
    if (_firstLastSameDayHit(state, ctx, cid, d)) n++;
  }
  return n;
}

function _firstLastSameDayPenalty(state, ctx, cid) {
  const w = _firstLastSameDayWeight(ctx);
  if (w <= 0) return 0;
  return w * _firstLastSameDayCount(state, ctx, cid);
}

function _hodFirstLag(state, cid, d, periods) {
  let free = 0;
  for (let p = 0; p < periods; p++) {
    if (typeof state.getTeacherCell(cid, d, p) === 'string') return free;
    if (state.isTeacherFree(cid, d, p)) free++;
  }
  return 0;
}

function _hodFirstLagPenalty(lag, wOf) {
  if (lag <= 0) return 0;
  return wOf('BROKEN_DEPT_HEAD_NOT_FIRST') + wOf('W_HOD_FIRST_STEP') * (lag - 1);
}

function _np2lWeight(teacherId, ctx) {
  const p = ctx.params || {};
  const t = ctx.teacherByCivilId[String(teacherId)] || {};
  const quota = (typeof t.requiredLoad === 'number') ? t.requiredLoad : 0;

  if (typeof p.np2lThreshold !== 'number') {
    throw new Error('_np2lWeight: الحقل «np2lThreshold» غائبٌ عن ctx.params.');
  }
  if (typeof p.np2lWeightLight !== 'number') {
    throw new Error('_np2lWeight: الحقل «np2lWeightLight» غائبٌ عن ctx.params.');
  }
  if (typeof p.np2lWeightHeavy !== 'number') {
    throw new Error('_np2lWeight: الحقل «np2lWeightHeavy» غائبٌ عن ctx.params.');
  }
  const threshold = p.np2lThreshold;
  const wLight = p.np2lWeightLight;
  const wHeavy = p.np2lWeightHeavy;
  return (quota < threshold) ? wLight : wHeavy;
}

function _deptReserveDeficit(state, ctx, dept, day, period, info) {
  if (info) { info.minReserve = 0; info.free = 0; info.teaching = 0; info.exempt = false; }
  if (!dept) return 0;
  const reserveCids = (ctx.reserveCandidatesByDept || {})[dept] || [];
  const deptSize = reserveCids.length;
  const EW = ctx.weights;
  let minReserve = 0;
  if (deptSize >= EW.DEPT_RESERVE_LARGE_SIZE) minReserve = EW.DEPT_RESERVE_LARGE_MIN;
  else if (deptSize >= EW.DEPT_RESERVE_MID_SIZE) minReserve = EW.DEPT_RESERVE_MID_MIN;
  if (minReserve <= 0) return 0;

  let free = 0, teaching = 0;
  for (let i = 0; i < reserveCids.length; i++) {
    const cid = reserveCids[i];

    if (state.isTeacherAvailable(cid, day, period)) { free++; continue; }
    if (typeof state.getTeacherCell(cid, day, period) === 'string') teaching++;
  }
  if (info) {
    info.minReserve = minReserve; info.free = free;
    info.teaching = teaching; info.exempt = (teaching === 0);
  }
  if (teaching === 0) return 0;

  return Math.max(0, minReserve - free);
}

function _reserveProbeAnchors(state, ctx, dept, day, period) {
  const W = (ctx && ctx.weights) || {};
  if (typeof W.RESERVE_PROBE_MAX_BUSY !== 'number' ||
      typeof W.RESERVE_PROBE_MAX_DEST !== 'number') {
    throw new Error('_reserveProbeAnchors: ctx.weights.RESERVE_PROBE_MAX_BUSY/' +
      'RESERVE_PROBE_MAX_DEST مطلوبةٌ (حقلا السجلّ الحيّان).');
  }
  const maxBusy = W.RESERVE_PROBE_MAX_BUSY, maxDest = W.RESERVE_PROBE_MAX_DEST;
  if (maxBusy <= 0 || maxDest <= 0) return [];

  const cands = (ctx.reserveCandidatesByDept || {})[dept] || [];
  const inDept = {};
  for (let i = 0; i < cands.length; i++) inDept[String(cands[i])] = true;

  const dim = state.getDimensions();
  const days = dim.days, periods = dim.periods;
  const out = [];

  for (let i = 0; i < cands.length && out.length < maxBusy; i++) {
    const cid = String(cands[i]);
    const classId = state.getTeacherCell(cid, day, period);
    if (typeof classId !== 'string' || classId.length === 0) continue;
    const cell = state.getCell(classId, day, period);
    if (!cell || cell.kind !== 'LESSON') continue;

    const ranked = [];
    for (let d = 0; d < days; d++) {
      for (let p = 0; p < periods; p++) {
        if (d === day && p === period) continue;
        const oc = state.getCell(classId, d, p);
        if (!oc || oc.kind !== 'LESSON') continue;
        ranked.push({ r1: inDept[String(oc.civilId)] ? 1 : 0,
                      r2: (d === day) ? 1 : 0, d: d, p: p });
      }
    }
    ranked.sort(function (x, y) {
      return (x.r1 - y.r1) || (x.r2 - y.r2) || (x.d - y.d) || (x.p - y.p);
    });

    const partners = [];
    for (let k = 0; k < ranked.length && partners.length < maxDest; k++) {
      partners.push({ classId: classId, day: ranked[k].d, period: ranked[k].p });
    }
    if (partners.length === 0) continue;
    out.push({ classId: classId, day: day, period: period, partners: partners });
  }
  return out;
}

function _breakTypeWeight(type, ctx) {
  const W = (ctx && ctx.weights) || CONSTANTS.BREAK_WEIGHTS || {};
  if (typeof W[type] === 'number') return W[type];
  if (type === 'BROKEN_CONSEC_SOFT') {
    const subs = (ctx && ctx.consecutiveSubjects) || {};
    const keys = Object.keys(subs);
    let w = null;
    for (let i = 0; i < keys.length; i++) {
      const spec = subs[keys[i]];
      if (!spec || spec.hard) continue;
      if (typeof spec.weight !== 'number' || spec.weight <= 0) continue;
      if (w === null) w = spec.weight;
      else if (w !== spec.weight) return null;
    }
    return w;
  }
  if (type === 'BROKEN_BLOCKED_SLOT_SOFT') {

    return softSlotUniformWeight(ctx);
  }
  if (type === 'BROKEN_LAST_CAP_SOFT') {

    const m = (ctx && ctx.lastSoftCapByTeacher) || {};
    let wsc = null;
    const ks = Object.keys(m);
    for (let i = 0; i < ks.length; i++) { if (wsc === null) wsc = m[ks[i]].w; else if (wsc !== m[ks[i]].w) return null; }
    return wsc;
  }
  if (type === 'BROKEN_FREE_DAY') {

    const tbF = (ctx && ctx.teacherBlocks && ctx.teacherBlocks.byCivilId) || {};
    let wfd = null;
    const ks = Object.keys(tbF);
    for (let i = 0; i < ks.length; i++) {
      const wv = tbF[ks[i]].absoluteFree ? tbF[ks[i]].absoluteFreeW : null;
      if (typeof wv !== 'number') continue;
      if (wfd === null) wfd = wv; else if (wfd !== wv) return null;
    }
    return wfd;
  }
  if (type === 'BROKEN_SINGLE_GAP') {

    const m = (ctx && ctx.teacherBlocks && ctx.teacherBlocks.preferConsecW) || {};
    let wg = null;
    const ks = Object.keys(m);
    for (let i = 0; i < ks.length; i++) {
      if (!(m[ks[i]] > 0)) continue;
      if (wg === null) wg = m[ks[i]]; else if (wg !== m[ks[i]]) return null;
    }
    return wg;
  }
  if (type === 'BROKEN_NO_SYNC') {

    const ns = (ctx && ctx.noSync) || {};
    let wns = null;
    const prs = ns.pairs || [];
    for (let i = 0; i < prs.length; i++) {
      const ds = Object.keys(prs[i].cells);
      for (let x = 0; x < ds.length; x++) {
        const ps = Object.keys(prs[i].cells[ds[x]]);
        for (let y = 0; y < ps.length; y++) {
          const sp = prs[i].cells[ds[x]][ps[y]];
          if (sp.hard) continue;
          if (wns === null) wns = sp.weight; else if (wns !== sp.weight) return null;
        }
      }
    }
    return wns;
  }
  if (type === 'BROKEN_CLASS_PAIR') {

    const cp = (ctx && ctx.classPair) || {};
    const all = Object.keys(cp.byCivilId || {}).map(function (k) { return cp.byCivilId[k]; })
      .concat(Object.keys(cp.bySubjectKey || {}).map(function (k) { return cp.bySubjectKey[k]; }));
    let wcp = null;
    for (let i = 0; i < all.length; i++) {
      if (all[i].hard) continue;
      if (wcp === null) wcp = all[i].weight;
      else if (wcp !== all[i].weight) return null;
    }
    return wcp;
  }
  if (type === 'BROKEN_CLASS_DOUBLE' || type === 'BROKEN_CLASS_DOUBLE_RECESS') {

    const cd = (ctx && ctx.classDouble) || {};
    const allD = Object.keys(cd.byCivilId || {}).map(function (k) { return cd.byCivilId[k]; })
      .concat(Object.keys(cd.bySubjectKey || {}).map(function (k) { return cd.bySubjectKey[k]; }));
    const field = (type === 'BROKEN_CLASS_DOUBLE') ? 'weight' : 'recessCost';
    let wcd = null;
    for (let i = 0; i < allD.length; i++) {
      if (wcd === null) wcd = allD[i][field];
      else if (wcd !== allD[i][field]) return null;
    }
    return wcd;
  }
  if (type === 'BROKEN_LATE_START') {

    const by = (ctx && ctx.lateStart && ctx.lateStart.byCivilId) || {};
    let wls = null;
    const ks = Object.keys(by);
    for (let i = 0; i < ks.length; i++) {
      if (by[ks[i]].hard) continue;
      if (wls === null) wls = by[ks[i]].weight;
      else if (wls !== by[ks[i]].weight) return null;
    }
    return wls;
  }
  if (type === 'BROKEN_SEVENTH_LINK') {

    const links = (ctx && ctx.seventhLinks) || [];
    let wl = null;
    for (let i = 0; i < links.length; i++) {
      if (wl === null) wl = links[i].weight;
      else if (wl !== links[i].weight) return null;
    }
    return wl;
  }
  return null;
}

function _buildSwapRegion(cellA, slotA, cellB, slotB) {
  const subjA = slotA.subjectKey, subjB = slotB.subjectKey;
  const civilA = String(slotA.civilId), civilB = String(slotB.civilId);

  const labSeen = {};
  const labSlots = [];
  const addLab = function (key, d, p) {
    const k = key + '|' + d + '|' + p;
    if (!labSeen[k]) { labSeen[k] = true; labSlots.push([key, d, p]); }
  };
  addLab(subjA, cellA.day, cellA.period); addLab(subjB, cellA.day, cellA.period);
  addLab(subjA, cellB.day, cellB.period); addLab(subjB, cellB.day, cellB.period);

  const capSeen = {};
  const capKeys = [];
  const addCap = function (classId, subjectKey, day) {
    const k = classId + '|' + subjectKey + '|' + day;
    if (!capSeen[k]) { capSeen[k] = true; capKeys.push([classId, subjectKey, day]); }
  };
  addCap(cellA.classId, subjA, cellA.day); addCap(cellA.classId, subjB, cellA.day);
  addCap(cellB.classId, subjA, cellB.day); addCap(cellB.classId, subjB, cellB.day);

  const mathCells = [
    { classId: cellA.classId, day: cellA.day, period: cellA.period },
    { classId: cellB.classId, day: cellB.day, period: cellB.period },
  ];

  const teacherIds = (civilA === civilB) ? [civilA] : [civilA, civilB];

  return { labSlots: labSlots, capKeys: capKeys, mathCells: mathCells, teacherIds: teacherIds };
}

function _localBreakPenalty(state, ctx, region) {
  const W = (ctx && ctx.weights) || CONSTANTS.BREAK_WEIGHTS || {};
  const wOf = function (name) {
    if (typeof W[name] === 'number') return W[name];

    throw new Error('وزنٌ غير معرّف في خريطة الأوزان: ' + name);
  };
  const lastIdx = ctx.lastIdx;
  let pen = 0;

  for (let i = 0; i < region.labSlots.length; i++) {
    const key = region.labSlots[i][0], d = region.labSlots[i][1], p = region.labSlots[i][2];
    const cap = ctx.capacityBySubjectKey[key];
    if (typeof cap !== 'number') continue;
    pen += wOf('BROKEN_LAB') * Math.max(0, state.getLabCount(key, d, p) - cap);
  }

  const capMap = ctx.dailyCapByClassSubject || {};
  const floorMap = ctx.floorByClassSubject || {};

  const floorSeen = {};
  for (let i = 0; i < region.capKeys.length; i++) {
    const classId = region.capKeys[i][0], subjectKey = region.capKeys[i][1], day = region.capKeys[i][2];
    const cnt = state.getSubjectDayCount(classId, subjectKey, day);
    const dc = capMap[classId + '|' + subjectKey];
    if (typeof dc === 'number') pen += wOf('BROKEN_DAILY_CAP') * Math.max(0, cnt - dc);
    const fk = classId + '|' + subjectKey;
    const fl = floorMap[fk];
    if (typeof fl !== 'number' || floorSeen[fk]) continue;
    floorSeen[fk] = true;
    pen += wOf('BROKEN_DAILY_FLOOR') * floorMissDays(state, ctx, classId, subjectKey, fl).length;
  }

  const softFloorIdx = ctx.softFreeClassSubjectsByCid || {};
  for (let i = 0; i < region.teacherIds.length; i++) {
    const ks = softFloorIdx[region.teacherIds[i]];
    if (!ks) continue;
    for (let j = 0; j < ks.length; j++) {
      const fl = floorMap[ks[j]];
      if (typeof fl !== 'number' || floorSeen[ks[j]]) continue;
      floorSeen[ks[j]] = true;
      const sep = ks[j].indexOf('|');
      pen += wOf('BROKEN_DAILY_FLOOR') * floorMissDays(state, ctx, ks[j].slice(0, sep), ks[j].slice(sep + 1), fl).length;
    }
  }

  const consecSubs = ctx.consecutiveSubjects || {};
  if (region.capKeys.length > 0) {
    const dim = state.getDimensions();
    const seenPair = {};
    for (let i = 0; i < region.capKeys.length; i++) {
      const classId = region.capKeys[i][0], subjectKey = region.capKeys[i][1];
      if (!consecSubs[subjectKey]) continue;
      const pk = classId + '|' + subjectKey;
      if (seenPair[pk]) continue;
      seenPair[pk] = true;
      pen += _consecPairPenalty(state, ctx, classId, subjectKey, dim.days, dim.periods);
    }
  }

  for (let i = 0; i < region.mathCells.length; i++) {
    const c = region.mathCells[i];
    if (c.period !== lastIdx) continue;
    const s = state.getCell(c.classId, c.day, c.period);
    if (!s || s.kind !== 'LESSON') continue;
    if (ctx.bannedLastSubjectKeys[s.subjectKey]) pen += wOf('BROKEN_MATH_LAST');
    if (!_lastCapGoverns(ctx, s.civilId) &&
        isHeadOfDepartment(ctx.teacherByCivilId[String(s.civilId)] || {})) {
      pen += wOf('BROKEN_DEPT_HEAD_LAST');
    }
  }

  for (let i = 0; i < region.teacherIds.length; i++) {
    const cid = region.teacherIds[i];
    const t = ctx.teacherByCivilId[cid] || {};
    const L = state.getLastPeriodCount(cid);

    const capOv = ctx.lastCapByTeacher[cid];
    const hardCap = (typeof capOv === 'number') ? capOv : ctx.params.lastHard;
    pen += wOf('BROKEN_LAST_OVER_HARD') * Math.max(0, L - hardCap);
    pen += _lastSoftPenalty(ctx, cid, L);
    const govL = _lastCapGoverns(ctx, cid);
    if (!govL && t.isWingSupervisor === true) {
      pen += wOf('BROKEN_SUP_LAST_OVER') * Math.max(0, L - ctx.params.lastSupervisorMax);
    }
    if (!govL && ctx.adminAvoidLast && t.category === ctx.adminCategoryName) {
      pen += wOf('BROKEN_ADMIN_LAST') * L;
    }
    const isPriority = !!(t.department && ctx.priorityDeptNames && ctx.priorityDeptNames.has(t.department));
    if (!isPriority && !_np2lExempt(ctx, cid)) {

      pen += _np2lWeight(cid, ctx) * Math.max(0, L - Math.max(0, ctx.params.lastAllowed - 1));
    }

    pen += _govtLightDayPenalty(state, ctx, cid);

    pen += _lateStartPenalty(state, ctx, cid);

    pen += _classPairPenalty(state, ctx, cid);

    pen += _classDoublePenalty(state, ctx, cid);

    pen += _absoluteFreePenalty(state, ctx, cid);

    pen += _dayBalancePenalty(state, ctx, cid);

    pen += _lastSameClassPenalty(state, ctx, cid);

    pen += softSlotPenalty(state, ctx, cid);

    pen += _firstLastSameDayPenalty(state, ctx, cid);

    pen += _dayShapePenalty(state, ctx, cid);
  }

  pen += _seventhLinksPenaltyFor(state, ctx, region.teacherIds);

  pen += _noSyncPenaltyFor(state, ctx, region.teacherIds);

  const headDaySeen = {};
  for (let i = 0; i < region.teacherIds.length; i++) {
    const cid = region.teacherIds[i];
    if (!isHeadOfDepartment(ctx.teacherByCivilId[cid] || {})) continue;
    for (let j = 0; j < region.mathCells.length; j++) {
      const d = region.mathCells[j].day;
      const key = cid + '|' + d;
      if (headDaySeen[key]) continue;
      headDaySeen[key] = true;
      pen += _hodFirstLagPenalty(_hodFirstLag(state, cid, d, lastIdx + 1), wOf);
    }
  }

  const wReserve = wOf('BROKEN_DEPT_RESERVE');
  if (wReserve > 0) {
    const seenDeptSlot = {};
    for (let i = 0; i < region.teacherIds.length; i++) {
      const cid = String(region.teacherIds[i]);
      const dep = (ctx.teacherByCivilId[cid] || {}).department;
      if (!dep) continue;
      const cands = (ctx.reserveCandidatesByDept || {})[dep] || [];
      if (cands.indexOf(cid) < 0) continue;
      for (let j = 0; j < region.mathCells.length; j++) {
        const d = region.mathCells[j].day, p = region.mathCells[j].period;
        const k = dep + '#' + d + '#' + p;
        if (seenDeptSlot[k]) continue;
        seenDeptSlot[k] = true;
        pen += wReserve * _deptReserveDeficit(state, ctx, dep, d, p);
      }
    }
  }

  return pen;
}

function _attemptSwap(state, ctx, cellA, cellB, fast) {

  if (cellA.classId === cellB.classId && cellA.day === cellB.day &&
      cellA.period === cellB.period) {
    return { feasible: false, deltaPenalty: 0, reason: 'SAME_CELL' };
  }
  const slotA = state.getCell(cellA.classId, cellA.day, cellA.period);
  const slotB = state.getCell(cellB.classId, cellB.day, cellB.period);
  if (!slotA || slotA.kind !== 'LESSON') {
    return { feasible: false, deltaPenalty: 0, reason: 'CELL_A_NOT_LESSON' };
  }
  if (!slotB || slotB.kind !== 'LESSON') {
    return { feasible: false, deltaPenalty: 0, reason: 'CELL_B_NOT_LESSON' };
  }
  if (slotA.subjectKey === slotB.subjectKey &&
      String(slotA.civilId) === String(slotB.civilId)) {
    return { feasible: false, deltaPenalty: 0, reason: 'IDENTICAL_CONTENT' };
  }

  if (isCellBlockedFor(ctx.teacherBlocks, slotA.civilId, cellB.day, cellB.period) ||
      isCellBlockedFor(ctx.teacherBlocks, slotB.civilId, cellA.day, cellA.period)) {
    return { feasible: false, deltaPenalty: 0, reason: 'TEACHER_BLOCK_WINDOW' };
  }

  const origA = { kind: 'LESSON', subjectKey: slotA.subjectKey, civilId: slotA.civilId };
  const origB = { kind: 'LESSON', subjectKey: slotB.subjectKey, civilId: slotB.civilId };

  const region = _buildSwapRegion(cellA, slotA, cellB, slotB);
  const before = _localBreakPenalty(state, ctx, region);

  state.unplace(cellA.classId, cellA.day, cellA.period);
  state.unplace(cellB.classId, cellB.day, cellB.period);

  const swappedA = { kind: 'LESSON', subjectKey: origB.subjectKey, civilId: origB.civilId };
  const swappedB = { kind: 'LESSON', subjectKey: origA.subjectKey, civilId: origA.civilId };

  try {
    state.place(cellA.classId, cellA.day, cellA.period, swappedA);
  } catch (eA) {
    state.place(cellA.classId, cellA.day, cellA.period, origA);
    state.place(cellB.classId, cellB.day, cellB.period, origB);
    return { feasible: false, deltaPenalty: 0, reason: 'PLACE_CONFLICT_A: ' + eA.message };
  }
  try {
    state.place(cellB.classId, cellB.day, cellB.period, swappedB);
  } catch (eB) {
    state.unplace(cellA.classId, cellA.day, cellA.period);
    state.place(cellA.classId, cellA.day, cellA.period, origA);
    state.place(cellB.classId, cellB.day, cellB.period, origB);
    return { feasible: false, deltaPenalty: 0, reason: 'PLACE_CONFLICT_B: ' + eB.message };
  }

  const guard = fast ? _swapDiffFeasible(state, ctx, cellA, cellB)
                     : _isGloballyFeasible(state, ctx);
  const after = guard.feasible ? _localBreakPenalty(state, ctx, region) : 0;

  state.unplace(cellA.classId, cellA.day, cellA.period);
  state.unplace(cellB.classId, cellB.day, cellB.period);
  state.place(cellA.classId, cellA.day, cellA.period, origA);
  state.place(cellB.classId, cellB.day, cellB.period, origB);

  if (!guard.feasible) {
    return { feasible: false, deltaPenalty: 0,
      reason: 'GUARD: ' + guard.violations.map(function (v) { return v.type; }).join(',') };
  }
  return { feasible: true, deltaPenalty: after - before };
}

function _swapDiffFeasible(state, ctx, cellA, cellB) {
  const baseWing = ctx.baselineWingDeficits || {};
  const baseLab = ctx.baselineLabOverflows || {};
  const slots = [[cellA.day, cellA.period], [cellB.day, cellB.period]];
  const labKeys = Object.keys(ctx.capacityBySubjectKey || {});

  for (let s = 0; s < slots.length; s++) {
    const d = slots[s][0], p = slots[s][1];

    for (let i = 0; i < labKeys.length; i++) {
      const key = labKeys[i];
      const cap = ctx.capacityBySubjectKey[key];
      if (typeof cap !== 'number') continue;
      const cnt = state.getLabCount(key, d, p);
      if (cnt <= cap) continue;
      const allowed = baseLab[key + '|' + d + '|' + p] || cap;
      if (cnt > allowed) {
        return { feasible: false, violations: [{ type: 'LAB_OVERFLOW_NEW',
          detail: key + ' (' + d + ',' + p + '): ' + cnt + ' > ' + cap }] };
      }
    }

    for (let w = 0; w < ctx.wings.length; w++) {
      const wing = ctx.wings[w];
      if ((ctx.supervisorCountByWing[wing] || 0) <= 0) continue;
      if (state.getFreeSupervisors(wing, d, p) < 1 && !baseWing[wing + '|' + d + '|' + p]) {
        return { feasible: false, violations: [{ type: 'WING_DEFICIT_NEW',
          detail: wing + ' (' + d + ',' + p + ')' }] };
      }
    }
  }

  const lastIdx = ctx.lastIdx;
  const pair = [cellA, cellB];
  for (let i = 0; i < pair.length; i++) {
    const cc = pair[i];
    if (cc.period !== lastIdx) continue;
    const cell = state.getCell(cc.classId, cc.day, cc.period);
    if (cell && cell.kind === 'LESSON' && !_lastCapGoverns(ctx, cell.civilId) &&
        isHeadOfDepartment(ctx.teacherByCivilId[String(cell.civilId)] || {})) {
      return { feasible: false, violations: [{ type: 'BROKEN_DEPT_HEAD_LAST',
        detail: 'رئيس قسم ' + cell.civilId + ' عند الأخيرة (' + cc.day + ',' + cc.period + ')' }] };
    }
  }

  return { feasible: true, violations: [] };
}

function _applySwap(state, cellA, cellB) {
  const sA = state.getCell(cellA.classId, cellA.day, cellA.period);
  const sB = state.getCell(cellB.classId, cellB.day, cellB.period);
  const cA = { kind: 'LESSON', subjectKey: sA.subjectKey, civilId: sA.civilId };
  const cB = { kind: 'LESSON', subjectKey: sB.subjectKey, civilId: sB.civilId };
  state.unplace(cellA.classId, cellA.day, cellA.period);
  state.unplace(cellB.classId, cellB.day, cellB.period);
  state.place(cellA.classId, cellA.day, cellA.period, cB);
  state.place(cellB.classId, cellB.day, cellB.period, cA);
}

function _computeChangeableBreaks(state, ctx) {
  const W = (ctx && ctx.weights) || CONSTANTS.BREAK_WEIGHTS || {};
  const wOf = function (name) {
    if (typeof W[name] === 'number') return W[name];

    throw new Error('وزنٌ غير معرّف في خريطة الأوزان: ' + name);
  };
  const dim = state.getDimensions();
  const days = dim.days, periods = dim.periods, classIds = dim.classIds, civilIds = dim.civilIds;
  const lastIdx = ctx.lastIdx;
  const counts = {};
  const add = function (type, n) { if (n > 0) counts[type] = (counts[type] || 0) + n; };

  const labKeys = Object.keys(ctx.capacityBySubjectKey || {});
  for (let i = 0; i < labKeys.length; i++) {
    const key = labKeys[i];
    const cap = ctx.capacityBySubjectKey[key];
    if (typeof cap !== 'number') continue;
    for (let d = 0; d < days; d++) {
      for (let p = 0; p < periods; p++) add('BROKEN_LAB', Math.max(0, state.getLabCount(key, d, p) - cap));
    }
  }

  const capMap = ctx.dailyCapByClassSubject || {};
  const capKeys = Object.keys(capMap);
  for (let i = 0; i < capKeys.length; i++) {
    const parts = capKeys[i].split('|');
    const classId = parts[0], subjectKey = parts.slice(1).join('|');
    const dc = capMap[capKeys[i]];
    if (typeof dc !== 'number') continue;
    for (let d = 0; d < days; d++) {
      add('BROKEN_DAILY_CAP', Math.max(0, state.getSubjectDayCount(classId, subjectKey, d) - dc));
    }
  }

  const floorMap = ctx.floorByClassSubject || {};
  const floorKeys = Object.keys(floorMap);
  for (let i = 0; i < floorKeys.length; i++) {
    const parts = floorKeys[i].split('|');
    const classId = parts[0], subjectKey = parts.slice(1).join('|');
    const fl = floorMap[floorKeys[i]];
    if (typeof fl !== 'number') continue;
    add('BROKEN_DAILY_FLOOR', floorMissDays(state, ctx, classId, subjectKey, fl).length);
  }

  let softConsecPenalty = 0, softConsecCount = 0;
  const consecSubs = ctx.consecutiveSubjects || {};
  const consecKeys = Object.keys(consecSubs);
  for (let i = 0; i < consecKeys.length; i++) {
    const key = consecKeys[i];
    const spec = consecSubs[key];
    const isHard = !!spec.hard;
    const w = isHard ? 0 : spec.weight;
    if (!isHard && (typeof w !== 'number' || w <= 0)) continue;
    for (let c = 0; c < classIds.length; c++) {
      if (!_consecClassSubjectBroken(state, classIds[c], key, days, periods)) continue;
      if (isHard) add('BROKEN_CONSEC_HARD', 1);
      else { softConsecPenalty += w; softConsecCount++; }
    }
  }

  if (lastIdx >= 0 && lastIdx < periods) {
    for (let c = 0; c < classIds.length; c++) {
      for (let d = 0; d < days; d++) {
        const cell = state.getCell(classIds[c], d, lastIdx);
        if (!cell || cell.kind !== 'LESSON') continue;
        if (ctx.bannedLastSubjectKeys[cell.subjectKey]) add('BROKEN_MATH_LAST', 1);
        if (!_lastCapGoverns(ctx, cell.civilId) &&
            isHeadOfDepartment(ctx.teacherByCivilId[String(cell.civilId)] || {})) {
          add('BROKEN_DEPT_HEAD_LAST', 1);
        }
      }
    }
  }

  let np2lPenalty = 0, np2lCount = 0;
  for (let i = 0; i < civilIds.length; i++) {
    const cid = civilIds[i];
    const t = ctx.teacherByCivilId[cid] || {};
    const L = state.getLastPeriodCount(cid);

    const capOv = ctx.lastCapByTeacher[cid];
    const hardCap = (typeof capOv === 'number') ? capOv : ctx.params.lastHard;
    add('BROKEN_LAST_OVER_HARD', Math.max(0, L - hardCap));
    const govL = _lastCapGoverns(ctx, cid);
    if (!govL && t.isWingSupervisor === true) add('BROKEN_SUP_LAST_OVER', Math.max(0, L - ctx.params.lastSupervisorMax));
    if (!govL && ctx.adminAvoidLast && t.category === ctx.adminCategoryName) add('BROKEN_ADMIN_LAST', L);
    const isPriority = !!(t.department && ctx.priorityDeptNames && ctx.priorityDeptNames.has(t.department));
    if (!isPriority && !_np2lExempt(ctx, cid)) {
      const n2 = Math.max(0, L - Math.max(0, ctx.params.lastAllowed - 1));
      if (n2 > 0) { np2lPenalty += _np2lWeight(cid, ctx) * n2; np2lCount += n2; }
    }
  }

  let hodFirstPenalty = 0, hodFirstCount = 0;
  for (let i = 0; i < civilIds.length; i++) {
    const cid = civilIds[i];
    if (!isHeadOfDepartment(ctx.teacherByCivilId[cid] || {})) continue;
    for (let d = 0; d < days; d++) {
      const lag = _hodFirstLag(state, cid, d, periods);
      if (lag > 0) { hodFirstPenalty += _hodFirstLagPenalty(lag, wOf); hodFirstCount++; }
    }
  }

  let govtPenalty = 0, govtHardCount = 0, govtSoftCount = 0;
  const gld = ctx.govtLightDay;
  if (gld && gld.enabled) {
    for (let i = 0; i < civilIds.length; i++) {
      if (_govtExempt(ctx, civilIds[i])) continue;
      const v = _teacherLightestOccupied(state, civilIds[i], days, periods);
      if (v <= gld.optimal) continue;
      if (v <= gld.maxEnd) { govtPenalty += gld.wSoft; govtSoftCount++; }
      else { govtPenalty += gld.wHard; govtHardCount++; }
    }
  }

  let dayBalPenalty = 0, dayBalHardCount = 0, dayBalSoftCount = 0;
  const dbl = ctx.dayBalance;
  if (dbl && dbl.enabled) {
    for (let i = 0; i < civilIds.length; i++) {
      const s = _dayBalanceSpread(state, ctx, civilIds[i]);
      if (s <= dbl.okSpread) continue;
      if (s <= dbl.softSpread) { dayBalPenalty += dbl.wSoft; dayBalSoftCount++; }
      else { dayBalPenalty += dbl.wHard; dayBalHardCount++; }
    }
  }

  let lastSameClassPenalty = 0, lastSameClassCount = 0;
  if (ctx.lastPreferDifferent) {
    for (let i = 0; i < civilIds.length; i++) {
      const n = _lastSameClassCount(state, ctx, civilIds[i]);
      if (n <= 0) continue;
      lastSameClassPenalty += n * ctx.weights.W_LAST_SAME_CLASS;
      lastSameClassCount += n;
    }
  }

  let firstLastPenalty = 0, firstLastCount = 0;
  const wFL = _firstLastSameDayWeight(ctx);
  if (wFL > 0) {
    for (let i = 0; i < civilIds.length; i++) {
      const n = _firstLastSameDayCount(state, ctx, civilIds[i]);
      if (n <= 0) continue;
      firstLastPenalty += n * wFL;
      firstLastCount += n;
    }
  }

  let shapePenalty = 0, shapePairCount = 0, shapeGapCount = 0, shapePairPenalty = 0;
  const shapeB = { plain: 0, recess: 0, meet: 0, both: 0 };
  for (let i = 0; i < civilIds.length; i++) {
    const gsh = _dayShapeWeight(ctx, civilIds[i]);
    if (gsh.w <= 0) continue;
    for (let d = 0; d < days; d++) {
      const shp = _dayShapeDayShape(state, ctx, civilIds[i], d, gsh.mode);
      if (shp.count < 2) continue;
      const n = (gsh.mode === 'GAP') ? _preferConsecDayUnits(ctx, civilIds[i], shp) : shp.pairs;
      if (n <= 0) continue;
      const dayPen = _dayShapePenaltyFromShape(ctx, civilIds[i], shp);
      shapePenalty += dayPen;
      if (gsh.mode === 'GAP') { shapeGapCount += n; continue; }
      shapePairCount += n;
      shapePairPenalty += dayPen;
      shapeB.plain  += shp.pairsPlain;
      shapeB.recess += shp.pairsRecess;
      shapeB.meet   += shp.pairsMeet;
      shapeB.both   += shp.pairsBoth;
    }
  }

  let deptReservePenalty = 0, deptReserveSlots = 0, deptReserveDeficitSum = 0;

  let deptReserveExemptSlots = 0, deptReserveExemptDeficit = 0;
  const wReserve = wOf('BROKEN_DEPT_RESERVE');
  const resDepts = Object.keys(ctx.reserveCandidatesByDept || {});
  const resInfo = {};
  for (let i = 0; i < resDepts.length; i++) {
    for (let d = 0; d < days; d++) {
      for (let p = 0; p < periods; p++) {
        const def = _deptReserveDeficit(state, ctx, resDepts[i], d, p, resInfo);
        if (resInfo.exempt) {
          const would = Math.max(0, resInfo.minReserve - resInfo.free);
          if (would > 0) { deptReserveExemptSlots++; deptReserveExemptDeficit += would; }
        }
        if (def <= 0) continue;
        deptReserveSlots++;
        deptReserveDeficitSum += def;
        deptReservePenalty += wReserve * def;
      }
    }
  }

  const seventhLinkTot = _seventhLinksTotal(state, ctx);

  const softSlotTot = softSlotTotal(state, ctx);

  const lateStartTot = _lateStartTotal(state, ctx);

  const classPairTot = _classPairTotal(state, ctx);

  const classDoubleTot = _classDoubleTotal(state, ctx);

  const absFreeTot = _absoluteFreeTotal(state, ctx);

  const noSyncTot = _noSyncTotal(state, ctx);

  const lastSoftTot = lastSoftCapTotal(state, ctx);
  if (absFreeTot.count > 0) add('BROKEN_FREE_DAY_HARD', absFreeTot.count);

  let penalty = 0;
  const types = Object.keys(counts);
  for (let i = 0; i < types.length; i++) penalty += counts[types[i]] * wOf(types[i]);
  penalty += softConsecPenalty;
  penalty += govtPenalty;
  penalty += dayBalPenalty;
  penalty += lastSameClassPenalty;
  penalty += firstLastPenalty;
  penalty += shapePenalty;
  penalty += np2lPenalty;
  penalty += hodFirstPenalty;
  penalty += deptReservePenalty;
  penalty += seventhLinkTot.penalty;
  penalty += softSlotTot.penalty;
  penalty += lateStartTot.penalty;
  penalty += classPairTot.penalty;
  penalty += classDoubleTot.penalty;
  penalty += noSyncTot.penalty;
  penalty += lastSoftTot.penalty;
  penalty += absFreeTot.soft.penalty;
  if (absFreeTot.soft.count > 0) counts.BROKEN_FREE_DAY = absFreeTot.soft.count;
  if (lastSoftTot.count > 0) counts.BROKEN_LAST_CAP_SOFT = lastSoftTot.count;
  const cdTypes = Object.keys(classDoubleTot.byType);
  for (let i = 0; i < cdTypes.length; i++) counts[cdTypes[i]] = classDoubleTot.byType[cdTypes[i]].count;
  const nsTypes = Object.keys(noSyncTot.byType);
  for (let i = 0; i < nsTypes.length; i++) counts[nsTypes[i]] = noSyncTot.byType[nsTypes[i]].count;
  const cpTypes = Object.keys(classPairTot.byType);
  for (let i = 0; i < cpTypes.length; i++) counts[cpTypes[i]] = classPairTot.byType[cpTypes[i]].count;
  const lateTypes = Object.keys(lateStartTot.byType);
  for (let i = 0; i < lateTypes.length; i++) counts[lateTypes[i]] = lateStartTot.byType[lateTypes[i]].count;
  if (softSlotTot.count > 0) counts.BROKEN_BLOCKED_SLOT_SOFT = softSlotTot.count;

  if (seventhLinkTot.count > 0) counts.BROKEN_SEVENTH_LINK = seventhLinkTot.count;
  if (np2lCount > 0) counts.BROKEN_NON_PRIORITY_2ND_LAST = np2lCount;
  if (hodFirstCount > 0) counts.BROKEN_DEPT_HEAD_NOT_FIRST = hodFirstCount;
  if (softConsecCount > 0) counts.BROKEN_CONSEC_SOFT = softConsecCount;
  if (govtHardCount > 0) counts.BROKEN_GOVT_LIGHTDAY_HARD = govtHardCount;
  if (govtSoftCount > 0) counts.BROKEN_GOVT_LIGHTDAY_SOFT = govtSoftCount;
  if (dayBalHardCount > 0) counts.BROKEN_DAY_BALANCE_HARD = dayBalHardCount;
  if (dayBalSoftCount > 0) counts.BROKEN_DAY_BALANCE_SOFT = dayBalSoftCount;
  if (lastSameClassCount > 0) counts.BROKEN_LAST_SAME_CLASS_SOFT = lastSameClassCount;
  if (firstLastCount > 0) counts.BROKEN_FIRST_LAST_SAME_DAY = firstLastCount;
  if (shapePairCount > 0) counts.BROKEN_ADJACENT_PAIR = shapePairCount;
  if (shapeGapCount > 0) counts.BROKEN_SINGLE_GAP = shapeGapCount;
  if (deptReserveSlots > 0) counts.BROKEN_DEPT_RESERVE = deptReserveSlots;

  return { counts: counts, penalty: penalty,
    deptReserve: { slots: deptReserveSlots, deficit: deptReserveDeficitSum,
                   penalty: deptReservePenalty,
                   exemptSlots: deptReserveExemptSlots,
                   exemptDeficit: deptReserveExemptDeficit },

    seventhLink: seventhLinkTot,
    softSlot: softSlotTot,

    lastSoftCap: lastSoftTot,
    absFreeSoft: absFreeTot.soft,

    hodFirst: { count: hodFirstCount, penalty: hodFirstPenalty },

    lateStart: lateStartTot,

    classPair: classPairTot,

    classDouble: classDoubleTot,

    noSync: noSyncTot,

    shapePairs: { total: shapePairCount, plain: shapeB.plain, recess: shapeB.recess,
                  meet: shapeB.meet, both: shapeB.both, penalty: shapePairPenalty } };
}

function _collectHardViolations(state, ctx) {
  const dim = state.getDimensions();
  const days = dim.days, periods = dim.periods, classIds = dim.classIds;
  const lastIdx = ctx.lastIdx;
  const consec = [];
  const consecSubs = ctx.consecutiveSubjects || {};
  const keys = Object.keys(consecSubs);
  for (let i = 0; i < keys.length; i++) {
    if (!consecSubs[keys[i]].hard) continue;
    for (let c = 0; c < classIds.length; c++) {
      if (_consecClassSubjectBroken(state, classIds[c], keys[i], days, periods)) {
        consec.push({ classId: classIds[c], subjectKey: keys[i], name: consecSubs[keys[i]].name });
      }
    }
  }
  const deptHeadLast = [];
  if (lastIdx >= 0 && lastIdx < periods) {
    for (let c = 0; c < classIds.length; c++) {
      for (let d = 0; d < days; d++) {
        const cell = state.getCell(classIds[c], d, lastIdx);
        if (cell && cell.kind === 'LESSON' &&
            isHeadOfDepartment(ctx.teacherByCivilId[String(cell.civilId)] || {})) {
          deptHeadLast.push({ classId: classIds[c], day: d, civilId: cell.civilId });
        }
      }
    }
  }
  return { consec: consec, deptHeadLast: deptHeadLast };
}

function _hardViolationKeys(hv) {
  const s = {};
  for (let i = 0; i < hv.consec.length; i++) s['C|' + hv.consec[i].classId + '|' + hv.consec[i].subjectKey] = true;
  for (let i = 0; i < hv.deptHeadLast.length; i++) s['D|' + hv.deptHeadLast[i].classId + '|' + hv.deptHeadLast[i].day] = true;
  return s;
}

function _hardKeyLabel(key, ctx) {
  const parts = key.split('|');
  if (parts[0] === 'C') {
    const spec = (ctx.consecutiveSubjects || {})[parts[2]] || {};
    return 'كتلة «' + (spec.name || parts[2]) + '» للصفّ ' + parts[1];
  }
  const wd = CONSTANTS.WEEK_DAYS;
  return 'رئيس قسم بالأخيرة (' + parts[1] + '، ' + (wd[parts[2]] || ('يوم ' + parts[2])) + ')';
}

function _analyzeHardConflicts(state, ctx) {
  const dim = state.getDimensions();
  const days = dim.days, periods = dim.periods;
  const wd = CONSTANTS.WEEK_DAYS;
  const ord = CONSTANTS.PERIOD_ORDINALS || [];
  const hv = _collectHardViolations(state, ctx);
  const baseKeys = _hardViolationKeys(hv);
  const rows = [];

  const _snap = state.snapshot();

  for (let vi = 0; vi < hv.consec.length; vi++) {
    const v = hv.consec[vi];

    const cells = [];
    for (let d = 0; d < days; d++) {
      for (let p = 0; p < periods; p++) {
        const cell = state.getCell(v.classId, d, p);
        if (cell && cell.kind === 'LESSON' && cell.subjectKey === v.subjectKey) cells.push({ day: d, period: p });
      }
    }
    const detail = cells.map(function (c) { return (wd[c.day] || c.day) + '/' + (ord[c.period] || ('حصّة ' + (c.period + 1))); }).join('، ');

    let cleanFix = false, anyFeasible = false, anyBlockSwap = false;
    const opposers = {};
    if (cells.length >= 2) {

      for (let ki = 0; ki < cells.length; ki++) {
        const keep = cells[ki];
        for (let mi = 0; mi < cells.length; mi++) {
          if (mi === ki) continue;
          const mover = cells[mi];
          const targets = [{ day: keep.day, period: keep.period - 1 },
                           { day: keep.day, period: keep.period + 1 }];
          for (let ti = 0; ti < targets.length; ti++) {
            const t = targets[ti];
            if (t.period < 0 || t.period >= periods) continue;
            const tcell = state.getCell(v.classId, t.day, t.period);
            if (!tcell || tcell.kind !== 'LESSON') continue;
            if (tcell.subjectKey === v.subjectKey) continue;
            const from = { classId: v.classId, day: mover.day, period: mover.period };
            const to = { classId: v.classId, day: t.day, period: t.period };
            const res = _attemptSwap(state, ctx, from, to);
            if (!res || !res.feasible) continue;
            anyFeasible = true;

            try {
              _applySwap(state, from, to);
              const nowBroken = _consecClassSubjectBroken(state, v.classId, v.subjectKey, days, periods);
              const afterKeys = _hardViolationKeys(_collectHardViolations(state, ctx));
              _applySwap(state, from, to);
              if (nowBroken) continue;
              anyBlockSwap = true;
              const newHard = Object.keys(afterKeys).filter(function (k) { return !baseKeys[k]; });
              if (newHard.length === 0) cleanFix = true;
              else for (let n = 0; n < newHard.length; n++) opposers[newHard[n]] = true;
            } catch (e) {   }
          }
        }
      }
    }

    let verdict, opsLabel = '';
    const opKeys = Object.keys(opposers);
    if (cleanFix) {
      verdict = 'تبديلٌ محقِّقٌ نظيفٌ متاح — لم يبلغه الإصلاح (قاعٌ محلّيّ/حدّ محاولات). أعِد التوليد أو راجِع.';
    } else if (anyBlockSwap && opKeys.length > 0) {
      opsLabel = opKeys.map(function (k) { return _hardKeyLabel(k, ctx); }).join(' + ');
      verdict = 'تعارضٌ صلبٌ يقينيّ: كلّ تبديلٍ محقِّقٍ للكتلة يكسر — ' + opsLabel +
        '. لحلّه: اختر أحد القيدين واكتب له مفعَّل=لا في ورقة القيود ثمّ أعِد التوليد.';
    } else if (anyFeasible) {
      verdict = 'تبديلات مجدية لا تحقّق الكتلة المزدوجة — لا مسار مباشر. أعِد التوليد أو عطّل القيد في الورقة.';
    } else {
      verdict = 'لا تبديلٌ مجدٍ داخل الصفّ (قيدٌ فيزيائيّ يمنع). عطّل القيد في الورقة إن تعذّر.';
    }
    rows.push({ material: v.name, classId: v.classId, detail: detail, verdict: verdict, opposers: opsLabel });
  }

  for (let i = 0; i < hv.deptHeadLast.length; i++) {
    const v = hv.deptHeadLast[i];
    rows.push({ material: 'رئيس قسم', classId: v.classId,
      detail: (wd[v.day] || v.day) + ' / الأخيرة (' + v.civilId + ')',
      verdict: 'قيد DEPT_HEAD_LAST صلبٌ باقٍ. عطّل قاعدته أو راجِع التوليد.', opposers: '' });
  }

  state.restore(_snap);
  return rows;
}

function _teacherPeriodLessonCells(state, ctx, cid, periodIdx) {
  const cells = [];
  for (let d = 0; d < ctx.days; d++) {
    const tc = state.getTeacherCell(cid, d, periodIdx);
    if (typeof tc === 'string' && tc.length > 0) {
      cells.push({ classId: tc, day: d, period: periodIdx });
    }
  }
  return cells;
}

function _classSubjectLessonCells(state, ctx, classId, subjectKey, dayFilter, excludeDay) {
  const cells = [];
  for (let d = 0; d < ctx.days; d++) {
    if (typeof dayFilter === 'number' && d !== dayFilter) continue;
    if (typeof excludeDay === 'number' && d === excludeDay) continue;
    for (let p = 0; p < ctx.periods; p++) {
      const cell = state.getCell(classId, d, p);
      if (cell && cell.kind === 'LESSON' && cell.subjectKey === subjectKey) {
        cells.push({ classId: classId, day: d, period: p });
      }
    }
  }
  return cells;
}

function _enumerateBreakRecords(state, ctx) {

  const wOf = function (name) {
    const w = _breakTypeWeight(name, ctx);
    if (typeof w !== 'number') {
      Logger.log('تحذير (_enumerateBreakRecords): نوع كسرٍ بلا وزن معرَّف — «' +
        name + '». يُدرَج بوزن «؟ غير معرَّف».');
      return '؟ غير معرَّف';
    }
    return w;
  };
  const dim = state.getDimensions();
  const days = dim.days, periods = dim.periods, classIds = dim.classIds, civilIds = dim.civilIds;
  const lastIdx = ctx.lastIdx;
  const out = [];
  const push = function (rec, n) {
    const times = (typeof n === 'number') ? n : 1;
    for (let k = 0; k < times; k++) {
      out.push({
        type: rec.type,
        unit: rec.unit,
        civilId: (rec.civilId != null) ? String(rec.civilId) : null,
        classId: rec.classId || null,
        subjectKey: rec.subjectKey || null,
        day: (typeof rec.day === 'number') ? rec.day : null,
        period: (typeof rec.period === 'number') ? rec.period : null,
        weight: rec.weight,
        extra: rec.extra || null,

      });
    }
  };

  const labKeys = Object.keys(ctx.capacityBySubjectKey || {});
  for (let i = 0; i < labKeys.length; i++) {
    const key = labKeys[i];
    const cap = ctx.capacityBySubjectKey[key];
    if (typeof cap !== 'number') continue;
    for (let d = 0; d < days; d++) {
      for (let p = 0; p < periods; p++) {
        const n = Math.max(0, state.getLabCount(key, d, p) - cap);
        if (n > 0) {
          push({ type: 'BROKEN_LAB', unit: 'SUBJECT_SLOT', subjectKey: key,
            day: d, period: p, weight: wOf('BROKEN_LAB') }, n);
        }
      }
    }
  }

  const capMap = ctx.dailyCapByClassSubject || {};
  const capKeys = Object.keys(capMap);
  for (let i = 0; i < capKeys.length; i++) {
    const parts = capKeys[i].split('|');
    const classId = parts[0], subjectKey = parts.slice(1).join('|');
    const dc = capMap[capKeys[i]];
    if (typeof dc !== 'number') continue;
    for (let d = 0; d < days; d++) {
      const n = Math.max(0, state.getSubjectDayCount(classId, subjectKey, d) - dc);
      if (n > 0) {
        push({ type: 'BROKEN_DAILY_CAP', unit: 'CLASS_SUBJECT_DAY', classId: classId,
          subjectKey: subjectKey, day: d, weight: wOf('BROKEN_DAILY_CAP') }, n);
      }
    }
  }

  const floorMap = ctx.floorByClassSubject || {};
  const floorKeys = Object.keys(floorMap);
  for (let i = 0; i < floorKeys.length; i++) {
    const parts = floorKeys[i].split('|');
    const classId = parts[0], subjectKey = parts.slice(1).join('|');
    const fl = floorMap[floorKeys[i]];
    if (typeof fl !== 'number') continue;
    const missD = floorMissDays(state, ctx, classId, subjectKey, fl);
    for (let k = 0; k < missD.length; k++) {
      push({ type: 'BROKEN_DAILY_FLOOR', unit: 'CLASS_SUBJECT_DAY', classId: classId,
        subjectKey: subjectKey, day: missD[k], weight: wOf('BROKEN_DAILY_FLOOR') });
    }
  }

  const consecSubs = ctx.consecutiveSubjects || {};
  const consecKeys = Object.keys(consecSubs);
  for (let i = 0; i < consecKeys.length; i++) {
    const key = consecKeys[i];
    const spec = consecSubs[key];
    const isHard = !!spec.hard;
    const w = isHard ? wOf('BROKEN_CONSEC_HARD') : spec.weight;
    if (!isHard && (typeof w !== 'number' || w <= 0)) continue;
    for (let c = 0; c < classIds.length; c++) {
      if (!_consecClassSubjectBroken(state, classIds[c], key, days, periods)) continue;
      push({ type: isHard ? 'BROKEN_CONSEC_HARD' : 'BROKEN_CONSEC_SOFT',
        unit: 'CLASS_SUBJECT', classId: classIds[c], subjectKey: key, weight: w,
        extra: { name: spec.name } });
    }
  }

  if (lastIdx >= 0 && lastIdx < periods) {
    for (let c = 0; c < classIds.length; c++) {
      for (let d = 0; d < days; d++) {
        const cell = state.getCell(classIds[c], d, lastIdx);
        if (!cell || cell.kind !== 'LESSON') continue;
        if (ctx.bannedLastSubjectKeys[cell.subjectKey]) {
          push({ type: 'BROKEN_MATH_LAST', unit: 'CELL', classId: classIds[c],
            subjectKey: cell.subjectKey, civilId: cell.civilId, day: d,
            period: lastIdx, weight: wOf('BROKEN_MATH_LAST') });
        }
        if (!_lastCapGoverns(ctx, cell.civilId) &&
            isHeadOfDepartment(ctx.teacherByCivilId[String(cell.civilId)] || {})) {
          push({ type: 'BROKEN_DEPT_HEAD_LAST', unit: 'CELL', classId: classIds[c],
            subjectKey: cell.subjectKey, civilId: cell.civilId, day: d,
            period: lastIdx, weight: wOf('BROKEN_DEPT_HEAD_LAST') });
        }
      }
    }
  }

  for (let i = 0; i < civilIds.length; i++) {
    const cid = civilIds[i];
    const t = ctx.teacherByCivilId[cid] || {};
    const L = state.getLastPeriodCount(cid);
    const capOv = ctx.lastCapByTeacher[cid];
    const hardCap = (typeof capOv === 'number') ? capOv : ctx.params.lastHard;
    push({ type: 'BROKEN_LAST_OVER_HARD', unit: 'TEACHER', civilId: cid,
      weight: wOf('BROKEN_LAST_OVER_HARD'), extra: { L: L, cap: hardCap } },
      Math.max(0, L - hardCap));
    const softCapR = _lastSoftCapOf(ctx, cid);
    if (softCapR) {
      push({ type: 'BROKEN_LAST_CAP_SOFT', unit: 'TEACHER', civilId: cid, weight: softCapR.w,
        extra: { L: L, cap: softCapR.cap, rowNumber: softCapR.row } }, Math.max(0, L - softCapR.cap));
    }
    const govL = _lastCapGoverns(ctx, cid);
    if (!govL && t.isWingSupervisor === true) {
      push({ type: 'BROKEN_SUP_LAST_OVER', unit: 'TEACHER', civilId: cid,
        weight: wOf('BROKEN_SUP_LAST_OVER'),
        extra: { L: L, cap: ctx.params.lastSupervisorMax } },
        Math.max(0, L - ctx.params.lastSupervisorMax));
    }
    if (!govL && ctx.adminAvoidLast && t.category === ctx.adminCategoryName) {
      push({ type: 'BROKEN_ADMIN_LAST', unit: 'TEACHER', civilId: cid,
        weight: wOf('BROKEN_ADMIN_LAST'), extra: { L: L } }, L);
    }
    const isPriority = !!(t.department && ctx.priorityDeptNames && ctx.priorityDeptNames.has(t.department));
    if (!isPriority && !_np2lExempt(ctx, cid)) {
      push({ type: 'BROKEN_NON_PRIORITY_2ND_LAST', unit: 'TEACHER', civilId: cid,
        weight: _np2lWeight(cid, ctx), extra: { L: L } },
        Math.max(0, L - Math.max(0, ctx.params.lastAllowed - 1)));
    }
  }

  for (let i = 0; i < civilIds.length; i++) {
    const cid = civilIds[i];
    if (!isHeadOfDepartment(ctx.teacherByCivilId[cid] || {})) continue;
    for (let d = 0; d < days; d++) {
      const lag = _hodFirstLag(state, cid, d, periods);
      if (lag > 0) {
        push({ type: 'BROKEN_DEPT_HEAD_NOT_FIRST', unit: 'TEACHER', civilId: cid,
          day: d, weight: _hodFirstLagPenalty(lag, wOf), extra: { lag: lag } });
      }
    }
  }

  const gld = ctx.govtLightDay;
  if (gld && gld.enabled) {
    for (let i = 0; i < civilIds.length; i++) {
      if (_govtExempt(ctx, civilIds[i])) continue;
      const v = _teacherLightestOccupied(state, civilIds[i], days, periods);
      if (v <= gld.optimal) continue;
      const soft = (v <= gld.maxEnd);
      push({ type: soft ? 'BROKEN_GOVT_LIGHTDAY_SOFT' : 'BROKEN_GOVT_LIGHTDAY_HARD',
        unit: 'TEACHER', civilId: civilIds[i], weight: soft ? gld.wSoft : gld.wHard,
        extra: { lightest: v, optimal: gld.optimal, maxEnd: gld.maxEnd } });
    }
  }

  const lsBy = (ctx.lateStart && ctx.lateStart.byCivilId) || {};
  const lsCids = Object.keys(lsBy);
  for (let i = 0; i < lsCids.length; i++) {
    const ev = _lateStartEval(state, ctx, lsCids[i]);
    if (!ev || ev.penalty <= 0) continue;

    push({ type: ev.type, unit: 'TEACHER', civilId: lsCids[i], weight: ev.penalty,
      extra: { bestDay: ev.bestDay, start: ev.start, optimal: ctx.lateStart.optimal, min: ctx.lateStart.min,
               rowNumber: ev.rule.rowNumber, hard: ev.rule.hard } });
  }

  if (ctx.classPair && ctx.classPair.active) {
    for (let i = 0; i < civilIds.length; i++) {
      const cpp = _classPairEval(state, ctx, civilIds[i]);
      for (let j = 0; j < cpp.length; j++) {
        push({ type: cpp[j].hard ? 'BROKEN_CLASS_PAIR_HARD' : 'BROKEN_CLASS_PAIR', unit: 'TEACHER',
          civilId: civilIds[i], classId: cpp[j].classId, subjectKey: cpp[j].subjectKey,
          day: cpp[j].day, period: cpp[j].period, weight: cpp[j].cost,
          extra: { rowNumber: cpp[j].rowNumber, hard: cpp[j].hard } });
      }
    }
  }

  if (ctx.classDouble && ctx.classDouble.active) {
    for (let i = 0; i < civilIds.length; i++) {
      const cdu = _classDoubleEval(state, ctx, civilIds[i]);
      for (let j = 0; j < cdu.length; j++) {
        push({ type: cdu[j].type, unit: 'TEACHER',
          civilId: civilIds[i], classId: cdu[j].classId, subjectKey: cdu[j].subjectKey,
          day: cdu[j].day, period: cdu[j].period, weight: cdu[j].cost,
          extra: { rowNumber: cdu[j].rowNumber, period2: cdu[j].period2 } });
      }
    }
  }

  if (ctx.noSync && ctx.noSync.active) {
    const nsp = ctx.noSync.pairs;
    for (let i = 0; i < nsp.length; i++) {
      const ev = _noSyncPairEval(state, ctx, nsp[i]);
      for (let j = 0; j < ev.length; j++) {
        push({ type: ev[j].hard ? 'BROKEN_NO_SYNC_HARD' : 'BROKEN_NO_SYNC', unit: 'TEACHER',
          civilId: nsp[i].a, day: ev[j].day, period: ev[j].period, weight: ev[j].cost,
          extra: { pairIndex: i, partner: nsp[i].b, aName: nsp[i].aName, bName: nsp[i].bName,
                   classA: ev[j].classA, classB: ev[j].classB, rowNumber: ev[j].rowNumber, hard: ev[j].hard } });
      }
    }
  }

  const absCids = _absoluteFreeCids(ctx);
  for (let i = 0; i < absCids.length; i++) {
    const ev = _absoluteFreeEval(state, ctx, absCids[i]);
    if (!ev || ev.lessons <= 0) continue;
    push({ type: ev.type, unit: 'TEACHER', civilId: absCids[i],
      weight: ev.weight,
      extra: { bestDay: ev.bestDay, lessons: ev.lessons, rowNumber: ev.rowNumber } }, ev.lessons);
  }

  const dbl = ctx.dayBalance;
  if (dbl && dbl.enabled) {
    for (let i = 0; i < civilIds.length; i++) {
      const s = _dayBalanceSpread(state, ctx, civilIds[i]);
      if (s <= dbl.okSpread) continue;
      push({ type: (s <= dbl.softSpread) ? 'BROKEN_DAY_BALANCE_SOFT' : 'BROKEN_DAY_BALANCE_HARD',
        unit: 'TEACHER', civilId: civilIds[i],
        weight: (s <= dbl.softSpread) ? dbl.wSoft : dbl.wHard, extra: { spread: s } });
    }
  }

  if (ctx.lastPreferDifferent) {
    for (let i = 0; i < civilIds.length; i++) {
      const n = _lastSameClassCount(state, ctx, civilIds[i]);
      if (n <= 0) continue;
      push({ type: 'BROKEN_LAST_SAME_CLASS_SOFT', unit: 'TEACHER', civilId: civilIds[i],
        weight: ctx.weights.W_LAST_SAME_CLASS, extra: { repeats: n } }, n);
    }
  }

  const EWsh = ctx.weights || {};
  const wPlain  = Number(EWsh.W_ADJACENT_PAIR) || 0;
  const wRecess = Number(EWsh.W_ADJACENT_PAIR_RECESS) || 0;
  const wMeet   = Number(EWsh.W_ADJACENT_PAIR_MEETING) || 0;
  for (let i = 0; i < civilIds.length; i++) {
    const gsh = _dayShapeWeight(ctx, civilIds[i]);
    if (gsh.w <= 0) continue;
    for (let d = 0; d < days; d++) {
      if (gsh.mode === 'GAP') {
        const n = _dayShapeDayCount(state, ctx, civilIds[i], d, gsh.mode);
        if (n <= 0) continue;
        push({ type: 'BROKEN_SINGLE_GAP', unit: 'TEACHER', civilId: civilIds[i],
          day: d, weight: gsh.w,
          extra: { units: n, len: preferConsecLength(ctx, civilIds[i]) } }, n);
        continue;
      }
      const shp = _dayShapeDayShape(state, ctx, civilIds[i], d, gsh.mode);
      if (shp.count < 2 || shp.pairs <= 0) continue;
      const buckets = [
        { n: shp.pairsPlain,  w: wPlain,  kind: 'PLAIN' },
        { n: shp.pairsRecess, w: wRecess, kind: 'RECESS' },
        { n: shp.pairsMeet,   w: wMeet,   kind: 'MEETING' },
        { n: shp.pairsBoth,   w: Math.min(wRecess, wMeet), kind: 'BOTH' },
      ];
      for (let b = 0; b < buckets.length; b++) {
        if (buckets[b].n <= 0) continue;
        push({ type: 'BROKEN_ADJACENT_PAIR', unit: 'TEACHER', civilId: civilIds[i],
          day: d, weight: buckets[b].w,
          extra: { units: buckets[b].n, kind: buckets[b].kind } }, buckets[b].n);
      }
    }
  }

  const wFLrec = _firstLastSameDayWeight(ctx);
  if (wFLrec > 0) {
    for (let i = 0; i < civilIds.length; i++) {
      for (let d = 0; d < days; d++) {
        if (!_firstLastSameDayHit(state, ctx, civilIds[i], d)) continue;
        push({ type: 'BROKEN_FIRST_LAST_SAME_DAY', unit: 'TEACHER', civilId: civilIds[i],
          day: d, weight: wFLrec, extra: { day: d } });
      }
    }
  }

  const sLinks = ctx.seventhLinks || [];
  for (let i = 0; i < sLinks.length; i++) {
    const n = _seventhLinkMismatch(state, ctx, sLinks[i]);
    if (n <= 0) continue;
    push({ type: 'BROKEN_SEVENTH_LINK', unit: 'TEACHER', civilId: sLinks[i].a,
      weight: sLinks[i].weight,
      extra: { linkIndex: i, partner: sLinks[i].b, aName: sLinks[i].aName,
               bName: sLinks[i].bName, rowNumber: sLinks[i].rowNumber } }, n);
  }

  const tbRec = (ctx.teacherBlocks && ctx.teacherBlocks.byCivilId) || {};
  const tbCids = Object.keys(tbRec).sort();
  for (let i = 0; i < tbCids.length; i++) {
    const hits = softSlotHits(state, ctx, tbCids[i]);
    for (let j = 0; j < hits.length; j++) {
      push({ type: 'BROKEN_BLOCKED_SLOT_SOFT', unit: 'CELL', civilId: tbCids[i],
        classId: hits[j].classId, day: hits[j].day, period: hits[j].period,
        weight: hits[j].w, extra: { rowNumber: hits[j].row, rule: hits[j].rule } }, 1);
    }
  }

  const wRes = wOf('BROKEN_DEPT_RESERVE');
  const resDeptKeys = Object.keys(ctx.reserveCandidatesByDept || {});
  for (let i = 0; i < resDeptKeys.length; i++) {
    const dep = resDeptKeys[i];
    const cands = ctx.reserveCandidatesByDept[dep] || [];
    for (let d = 0; d < days; d++) {
      for (let p = 0; p < periods; p++) {
        const def = _deptReserveDeficit(state, ctx, dep, d, p);
        if (def <= 0) continue;
        let free = 0;
        for (let k = 0; k < cands.length; k++) {
          if (state.isTeacherAvailable(cands[k], d, p)) free++;
        }
        push({ type: 'BROKEN_DEPT_RESERVE', unit: 'DEPT_SLOT', day: d, period: p,
          weight: (typeof wRes === 'number') ? wRes * def : wRes,
          extra: { departmentName: dep, free: free, required: free + def,
                   deficit: def, deptSize: cands.length } });
      }
    }
  }

  return out;
}

function _breakProbeKey(rec) {
  return rec.type + '|' + (rec.civilId || '') + '|' + (rec.classId || '') + '|' +
    (rec.subjectKey || '') + '|' + (rec.day == null ? '' : rec.day) + '|' +
    (rec.period == null ? '' : rec.period) + '|' +
    ((rec.extra && rec.extra.rule) || '') + '|' +

    ((rec.extra && rec.extra.departmentName) || '');
}

function _breakProbePlan(state, ctx, rec) {
  const lastIdx = ctx.lastIdx;
  const days = ctx.days, periods = ctx.periods;
  switch (rec.type) {
    case 'BROKEN_LAB': {
      const key = rec.subjectKey, d = rec.day, p = rec.period;
      const cap = ctx.capacityBySubjectKey[key];
      const dim = state.getDimensions();
      const anchors = [];
      for (let c = 0; c < dim.classIds.length; c++) {
        const cell = state.getCell(dim.classIds[c], d, p);
        if (cell && cell.kind === 'LESSON' && cell.subjectKey === key) {
          anchors.push({ classId: dim.classIds[c], day: d, period: p });
        }
      }
      return { anchors: anchors, valueFn: function () {
        return Math.max(0, state.getLabCount(key, d, p) - cap);
      } };
    }
    case 'BROKEN_DAILY_CAP': {
      const classId = rec.classId, subjectKey = rec.subjectKey, d = rec.day;
      const dc = (ctx.dailyCapByClassSubject || {})[classId + '|' + subjectKey];
      return {
        anchors: _classSubjectLessonCells(state, ctx, classId, subjectKey, d),
        valueFn: function () {
          return Math.max(0, state.getSubjectDayCount(classId, subjectKey, d) - dc);
        },
      };
    }
    case 'BROKEN_DAILY_FLOOR': {
      const classId = rec.classId, subjectKey = rec.subjectKey, d = rec.day;
      const fl = (ctx.floorByClassSubject || {})[classId + '|' + subjectKey];
      return {
        anchors: _classSubjectLessonCells(state, ctx, classId, subjectKey, undefined, d),
        valueFn: function () {
          return floorMissDays(state, ctx, classId, subjectKey, fl).indexOf(d) >= 0 ? 1 : 0;
        },
      };
    }
    case 'BROKEN_CONSEC_HARD':
    case 'BROKEN_CONSEC_SOFT': {
      const classId = rec.classId, subjectKey = rec.subjectKey;
      return {
        anchors: _classSubjectLessonCells(state, ctx, classId, subjectKey),
        valueFn: function () {
          return _consecClassSubjectBroken(state, classId, subjectKey, days, periods);
        },
      };
    }
    case 'BROKEN_MATH_LAST': {
      const classId = rec.classId, d = rec.day;
      return {
        anchors: [{ classId: classId, day: d, period: lastIdx }],
        valueFn: function () {
          const cell = state.getCell(classId, d, lastIdx);
          return (cell && cell.kind === 'LESSON' &&
            ctx.bannedLastSubjectKeys[cell.subjectKey]) ? 1 : 0;
        },
      };
    }
    case 'BROKEN_DEPT_HEAD_LAST': {
      const classId = rec.classId, d = rec.day;
      return {
        anchors: [{ classId: classId, day: d, period: lastIdx }],
        valueFn: function () {
          const cell = state.getCell(classId, d, lastIdx);
          return (cell && cell.kind === 'LESSON' && !_lastCapGoverns(ctx, cell.civilId) &&
            isHeadOfDepartment(ctx.teacherByCivilId[String(cell.civilId)] || {})) ? 1 : 0;
        },
      };
    }
    case 'BROKEN_LAST_OVER_HARD':
    case 'BROKEN_LAST_CAP_SOFT':
    case 'BROKEN_SUP_LAST_OVER':
    case 'BROKEN_ADMIN_LAST':
    case 'BROKEN_NON_PRIORITY_2ND_LAST': {
      const cid = rec.civilId;
      const capOv = ctx.lastCapByTeacher[cid];
      const hardCap = (typeof capOv === 'number') ? capOv : ctx.params.lastHard;
      const softCapP = _lastSoftCapOf(ctx, cid);
      const supMax = ctx.params.lastSupervisorMax;
      const type = rec.type;
      return {
        anchors: _teacherPeriodLessonCells(state, ctx, cid, lastIdx),
        valueFn: function () {
          const L = state.getLastPeriodCount(cid);
          if (type === 'BROKEN_LAST_OVER_HARD') return Math.max(0, L - hardCap);
          if (type === 'BROKEN_LAST_CAP_SOFT') return softCapP ? Math.max(0, L - softCapP.cap) : 0;
          if (type === 'BROKEN_SUP_LAST_OVER') return _lastCapGoverns(ctx, cid) ? 0 : Math.max(0, L - supMax);
          if (type === 'BROKEN_ADMIN_LAST') return _lastCapGoverns(ctx, cid) ? 0 : L;
          if (_np2lExempt(ctx, cid)) return 0;
          return Math.max(0, L - Math.max(0, ctx.params.lastAllowed - 1));
        },
      };
    }
    case 'BROKEN_DEPT_HEAD_NOT_FIRST': {
      const cid = rec.civilId, d = rec.day;
      const anchors = [];
      for (let p = 0; p < periods; p++) {
        const tc = state.getTeacherCell(cid, d, p);
        if (typeof tc === 'string' && tc.length > 0) {
          anchors.push({ classId: tc, day: d, period: p });
        }
      }
      return {
        anchors: anchors,

        valueFn: function () {
          return _hodFirstLag(state, cid, d, periods) > 0 ? 1 : 0;
        },
      };
    }
    case 'BROKEN_GOVT_LIGHTDAY_SOFT':
    case 'BROKEN_GOVT_LIGHTDAY_HARD': {
      const cid = rec.civilId;
      if (_govtExempt(ctx, cid)) return null;

      const latest = [];
      let minLatest = periods;
      for (let d = 0; d < days; d++) {
        let lt = -1;
        for (let p = periods - 1; p >= 0; p--) {
          if (state.getTeacherCell(cid, d, p)) { lt = p; break; }
        }
        latest.push(lt);
        if (lt < minLatest) minLatest = lt;
      }
      const anchors = [];
      for (let d = 0; d < days; d++) {
        if (latest[d] !== minLatest) continue;
        for (let p = periods - 1; p >= 0; p--) {
          const tc = state.getTeacherCell(cid, d, p);
          if (typeof tc === 'string') { anchors.push({ classId: tc, day: d, period: p }); break; }
        }
      }
      return {
        anchors: anchors,
        valueFn: function () { return _govtLightDayPenalty(state, ctx, cid); },
      };
    }
    case 'BROKEN_LATE_START_HARD':
    case 'BROKEN_LATE_START':
    case 'BROKEN_LATE_START_SOFT':
    case 'BROKEN_LATE_START_SEVENTH': {

      const cidL = rec.civilId;
      if (!(ctx.lateStart && ctx.lateStart.byCivilId && ctx.lateStart.byCivilId[cidL])) return null;
      return {
        anchors: _lateStartAnchors(state, ctx, cidL),
        valueFn: function () { return _lateStartPenalty(state, ctx, cidL); },
      };
    }
    case 'BROKEN_NO_SYNC_HARD':
    case 'BROKEN_NO_SYNC': {

      const pi = rec.extra ? rec.extra.pairIndex : undefined;
      const P = (typeof pi === 'number' && ctx.noSync) ? ctx.noSync.pairs[pi] : null;
      if (!P) return null;
      return {
        anchors: _noSyncAnchors({ classA: rec.extra.classA, classB: rec.extra.classB, day: rec.day, period: rec.period }),
        valueFn: function () { return _noSyncPairPenalty(state, ctx, P); },
      };
    }
    case 'BROKEN_FREE_DAY_HARD':
    case 'BROKEN_FREE_DAY': {

      const cidF = rec.civilId;
      if (!_absoluteFreeEval(state, ctx, cidF)) return null;
      return {
        anchors: _absoluteFreeAnchors(state, ctx, cidF),
        valueFn: function () { const e = _absoluteFreeEval(state, ctx, cidF); return e ? e.lessons : 0; },
      };
    }
    case 'BROKEN_CLASS_PAIR_HARD':
    case 'BROKEN_CLASS_PAIR': {

      const cidP = rec.civilId;
      if (!(ctx.classPair && ctx.classPair.active)) return null;
      return {
        anchors: [{ classId: rec.classId, day: rec.day, period: rec.period },
                  { classId: rec.classId, day: rec.day, period: rec.period + 1 }],
        valueFn: function () { return _classPairPenalty(state, ctx, cidP); },
      };
    }
    case 'BROKEN_CLASS_DOUBLE':
    case 'BROKEN_CLASS_DOUBLE_RECESS': {

      const cidD = rec.civilId;
      if (!(ctx.classDouble && ctx.classDouble.active)) return null;
      const p2 = rec.extra && typeof rec.extra.period2 === 'number' ? rec.extra.period2 : null;
      if (p2 === null) return null;
      return {
        anchors: [{ classId: rec.classId, day: rec.day, period: rec.period },
                  { classId: rec.classId, day: rec.day, period: p2 }],
        valueFn: function () { return _classDoublePenalty(state, ctx, cidD); },
      };
    }
    case 'BROKEN_DAY_BALANCE_SOFT':
    case 'BROKEN_DAY_BALANCE_HARD': {
      const cid = rec.civilId;

      const LB = _dayBalanceLoads(state, ctx, cid);
      const loads = new Array(days).fill(-1);
      let mx = 0;
      for (let i = 0; i < LB.length; i++) { loads[LB[i].d] = LB[i].v; if (LB[i].v > mx) mx = LB[i].v; }
      const anchors = [];
      for (let d = 0; d < days; d++) {
        if (loads[d] !== mx) continue;
        for (let p = 0; p < periods; p++) {
          const tc = state.getTeacherCell(cid, d, p);
          if (typeof tc === 'string') anchors.push({ classId: tc, day: d, period: p });
        }
      }
      return {
        anchors: anchors,
        valueFn: function () { return _dayBalancePenalty(state, ctx, cid); },
      };
    }
    case 'BROKEN_LAST_SAME_CLASS_SOFT': {
      const cid = rec.civilId;

      const byClass = {};
      for (let d = 0; d < days; d++) {
        const tc = state.getTeacherCell(cid, d, lastIdx);
        if (typeof tc === 'string' && tc.length > 0) byClass[tc] = (byClass[tc] || 0) + 1;
      }
      const anchors = [];
      for (let d = 0; d < days; d++) {
        const tc = state.getTeacherCell(cid, d, lastIdx);
        if (typeof tc === 'string' && byClass[tc] > 1) {
          anchors.push({ classId: tc, day: d, period: lastIdx });
        }
      }
      return {
        anchors: anchors,
        valueFn: function () { return _lastSameClassPenalty(state, ctx, cid); },
      };
    }
    case 'BROKEN_ADJACENT_PAIR':
    case 'BROKEN_SINGLE_GAP': {
      const cid = rec.civilId, sd = rec.day;
      const gsh = _dayShapeWeight(ctx, cid);
      if (gsh.w <= 0 || typeof sd !== 'number') return null;

      const anchors = [];
      const occS = _dayShapeOcc(state, ctx, cid, sd);
      const addA = function (p) {
        const tc = state.getTeacherCell(cid, sd, p);
        if (typeof tc === 'string' && tc.length > 0) {
          anchors.push({ classId: tc, day: sd, period: p });
        }
      };
      if (gsh.mode === 'GAP') {
        _preferConsecAnchorPeriods(ctx, cid, occS).forEach(addA);
      } else {
        const bpS = _dayShapeBlockPairs(state, ctx, cid, sd);
        for (let p = 0; p + 1 < periods; p++) {
          if (occS[p] && occS[p + 1] && !(bpS && bpS[p])) { addA(p); addA(p + 1); }
        }
      }
      return {
        anchors: anchors,
        valueFn: function () {

          return _dayShapeDayCount(state, ctx, cid, sd, gsh.mode);
        },
      };
    }
    case 'BROKEN_FIRST_LAST_SAME_DAY': {
      const cid = rec.civilId, fd = rec.day;
      if (_firstLastSameDayWeight(ctx) <= 0 || typeof fd !== 'number') return null;

      const anchors = [];
      const c0 = state.getTeacherCell(cid, fd, 0);
      const c7 = state.getTeacherCell(cid, fd, lastIdx);
      if (typeof c0 === 'string') anchors.push({ classId: c0, day: fd, period: 0 });
      if (typeof c7 === 'string') anchors.push({ classId: c7, day: fd, period: lastIdx });
      return {
        anchors: anchors,
        valueFn: function () { return _firstLastSameDayHit(state, ctx, cid, fd) ? 1 : 0; },
      };
    }
    case 'BROKEN_BLOCKED_SLOT_SOFT': {

      const bc = rec.civilId, bd = rec.day, bp = rec.period;
      if (typeof bd !== 'number' || typeof bp !== 'number') return null;
      return {
        anchors: [{ classId: rec.classId, day: bd, period: bp }],
        valueFn: function () {
          const v = state.getTeacherCell(bc, bd, bp);
          return (typeof v === 'string' && v.length > 0) ? 1 : 0;
        },
      };
    }
    case 'BROKEN_SEVENTH_LINK': {

      const li = rec.extra ? rec.extra.linkIndex : undefined;
      const L = (typeof li === 'number') ? (ctx.seventhLinks || [])[li] : null;
      if (!L) return null;
      return {
        anchors: _seventhLinkAnchors(state, ctx, L),
        valueFn: function () { return _seventhLinkMismatch(state, ctx, L); },
      };
    }
    case 'BROKEN_DEPT_RESERVE': {

      const wRes = (ctx.weights || {}).BROKEN_DEPT_RESERVE;
      if (typeof wRes !== 'number' || wRes <= 0) return null;
      const dep = (rec.extra && rec.extra.departmentName) || '';
      const rd = rec.day, rp = rec.period;

      return {
        anchors: _reserveProbeAnchors(state, ctx, dep, rd, rp),
        valueFn: function () { return _deptReserveDeficit(state, ctx, dep, rd, rp); },
      };
    }
    default:
      return null;
  }
}

function _swapSoftDelta(state, ctx, cellA, cellB) {
  if (typeof _diTeacherSoftPenalty !== 'function') return 0;
  const sA = state.getCell(cellA.classId, cellA.day, cellA.period);
  const sB = state.getCell(cellB.classId, cellB.day, cellB.period);
  const ids = {};
  if (sA && sA.civilId) ids[String(sA.civilId)] = true;
  if (sB && sB.civilId) ids[String(sB.civilId)] = true;
  const keys = Object.keys(ids);
  if (keys.length === 0) return 0;
  let before = 0;
  for (let i = 0; i < keys.length; i++) before += _diTeacherSoftPenalty(state, ctx, keys[i]);
  _applySwap(state, cellA, cellB);
  let after = 0;
  for (let i = 0; i < keys.length; i++) after += _diTeacherSoftPenalty(state, ctx, keys[i]);
  _applySwap(state, cellA, cellB);
  return after - before;
}

function _probeOneBreak(state, ctx, rec, cellsByClass, budget, baseCounts) {
  const plan = _breakProbePlan(state, ctx, rec);
  if (!plan) {
    return { verdict: 'STRUCTURAL', bestSwap: null, swapDelta: null,
      replacementBreaks: null, hardTypes: [] };
  }
  const before = plan.valueFn();
  let best = null, hardBlocked = false;
  const hardTypes = {};

  for (let ai = 0; ai < plan.anchors.length && !budget.truncated; ai++) {
    const a = plan.anchors[ai];
    const partners = a.partners || cellsByClass[a.classId] || [];
    for (let j = 0; j < partners.length; j++) {
      if (budget.attempts >= budget.cap) { budget.truncated = true; break; }
      const b = partners[j];
      if (a.day === b.day && a.period === b.period) continue;
      budget.attempts++;
      const r = _attemptSwap(state, ctx, a, b, true);
      if (r.feasible) {
        _applySwap(state, a, b);
        const removed = plan.valueFn() < before;
        _applySwap(state, a, b);
        if (removed) {

          const soft = _swapSoftDelta(state, ctx, a, b);
          const total = r.deltaPenalty + soft;
          if (best === null || total < best.total) {
            best = { a: a, b: b, delta: r.deltaPenalty, soft: soft, total: total };
          }
        }
      } else if (r.reason && r.reason.indexOf('GUARD') === 0) {

        try {
          _applySwap(state, a, b);
          const removed = plan.valueFn() < before;
          _applySwap(state, a, b);
          if (removed) {
            hardBlocked = true;
            const types = r.reason.replace('GUARD: ', '').split(',');
            for (let ti = 0; ti < types.length; ti++) {
              if (types[ti]) hardTypes[types[ti]] = true;
            }
          }
        } catch (e) { state.restore(budget.snap); }
      }

    }
  }

  const out = {
    verdict: best ? 'SWAP_COSTLY' : (hardBlocked ? 'HARD_BLOCKED' : 'STRUCTURAL'),
    bestSwap: best ? { a: { classId: best.a.classId, day: best.a.day, period: best.a.period },
                       b: { classId: best.b.classId, day: best.b.day, period: best.b.period } }
                   : null,
    swapDelta: best ? best.delta : null,

    swapSoftDelta: best ? best.soft : null,
    swapTotalDelta: best ? best.total : null,
    replacementBreaks: null,
    hardTypes: Object.keys(hardTypes),
  };
  if (budget.truncated && !best && !hardBlocked) out.verdict = 'UNANALYZED';

  if (best) {
    _applySwap(state, best.a, best.b);
    const after = _computeChangeableBreaks(state, ctx).counts;
    _applySwap(state, best.a, best.b);
    const inc = [];
    for (const k in after) {
      const dlt = after[k] - (baseCounts[k] || 0);
      if (dlt > 0) inc.push({ type: k, n: dlt });
    }
    out.replacementBreaks = inc;
  }
  return out;
}

function _analyzeAllBreaks(state, ctx, baseCounts) {
  const t0 = Date.now();
  const records = _enumerateBreakRecords(state, ctx);
  const dim = state.getDimensions();
  const classIds = dim.classIds;

  const anchorOut = _brokenLessonCells(state, ctx);
  const anchoredSet = {};
  const anchoredTypesSet = {};
  for (let i = 0; i < anchorOut.length; i++) {
    const bc = anchorOut[i];
    const tps = bc.types || [];
    for (let j = 0; j < tps.length; j++) {
      anchoredSet[bc.classId + '#' + bc.day + '#' + bc.period + '::' + tps[j]] = true;
      anchoredTypesSet[tps[j]] = true;
    }
  }
  const anchoredFlagByKey = {};
  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    const k = _breakProbeKey(rec);
    if (!(k in anchoredFlagByKey)) {
      const plan = _breakProbePlan(state, ctx, rec);
      let flag = false;
      if (plan && plan.anchors) {
        for (let j = 0; j < plan.anchors.length; j++) {
          const an = plan.anchors[j];
          if (anchoredSet[an.classId + '#' + an.day + '#' + an.period + '::' + rec.type]) {
            flag = true;
            break;
          }
        }
      }
      anchoredFlagByKey[k] = flag;
    }
    rec.anchoredByEngine = anchoredFlagByKey[k];
  }
  const anchoredTypes = Object.keys(anchoredTypesSet).sort();

  const cellsByClass = {};
  for (let c = 0; c < classIds.length; c++) {
    const classId = classIds[c];
    cellsByClass[classId] = [];
    for (let d = 0; d < dim.days; d++) {
      for (let p = 0; p < dim.periods; p++) {
        const cell = state.getCell(classId, d, p);
        if (cell && cell.kind === 'LESSON') {
          cellsByClass[classId].push({ classId: classId, day: d, period: p });
        }
      }
    }
  }

  const budget = { attempts: 0, cap: 25000, truncated: false, snap: state.snapshot() };
  const byKey = {};

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    const key = _breakProbeKey(rec);
    if (!byKey[key]) {
      byKey[key] = budget.truncated
        ? { verdict: 'UNANALYZED', bestSwap: null, swapDelta: null,
            replacementBreaks: null, hardTypes: [] }
        : _probeOneBreak(state, ctx, rec, cellsByClass, budget, baseCounts);
    }
    const a = byKey[key];
    rec.verdict = a.verdict;
    rec.bestSwap = a.bestSwap;
    rec.swapDelta = a.swapDelta;
    rec.swapSoftDelta = a.swapSoftDelta;
    rec.swapTotalDelta = a.swapTotalDelta;
    rec.replacementBreaks = a.replacementBreaks;
    rec.hardTypes = a.hardTypes;
  }

  state.restore(budget.snap);
  return { records: records, attempts: budget.attempts,
    truncated: budget.truncated, elapsedMs: Date.now() - t0,
    anchoredTypes: anchoredTypes };
}

function _repairedBreakExceptions(state, ctx) {
  const dim = state.getDimensions();
  const days = dim.days, classIds = dim.classIds;
  const lastIdx = ctx.lastIdx;
  const out = [];
  if (lastIdx < 0 || lastIdx >= dim.periods) return out;

  for (let c = 0; c < classIds.length; c++) {
    const classId = classIds[c];
    for (let d = 0; d < days; d++) {
      const cell = state.getCell(classId, d, lastIdx);
      if (!cell || cell.kind !== 'LESSON') continue;
      const cid = String(cell.civilId);
      const t = ctx.teacherByCivilId[cid] || {};
      const isPriority = !!(t.department && ctx.priorityDeptNames &&
        ctx.priorityDeptNames.has(t.department));
      if (isPriority) continue;
      if (_np2lExempt(ctx, cid)) continue;
      if (state.getLastPeriodCount(cid) < ctx.params.lastAllowed) continue;
      out.push({ type: 'BROKEN_NON_PRIORITY_2ND_LAST', severity: 'BROKEN',
        classId: classId, day: d, period: lastIdx });
    }
  }
  return out;
}

function _brokenLessonCells(state, ctx) {
  const dim = state.getDimensions();
  const days = dim.days, periods = dim.periods, classIds = dim.classIds;
  const lastIdx = ctx.lastIdx;
  const capMap = ctx.dailyCapByClassSubject || {};
  const out = [];
  const byKey = {};

  const push = function (classId, d, p, type) {
    const k = classId + '#' + d + '#' + p;
    let rec = byKey[k];
    if (!rec) {
      rec = { classId: classId, day: d, period: p, types: [] };
      byKey[k] = rec;
      out.push(rec);
    }
    if (type && rec.types.indexOf(type) < 0) rec.types.push(type);
  };

  for (let c = 0; c < classIds.length; c++) {
    const classId = classIds[c];
    for (let d = 0; d < days; d++) {
      for (let p = 0; p < periods; p++) {
        const cell = state.getCell(classId, d, p);
        if (!cell || cell.kind !== 'LESSON') continue;
        const cid = String(cell.civilId);
        const t = ctx.teacherByCivilId[cid] || {};
        if (p === lastIdx) {
          if (ctx.bannedLastSubjectKeys[cell.subjectKey]) push(classId, d, p, 'BROKEN_MATH_LAST');
          const govA = _lastCapGoverns(ctx, cid);
          if (!govA && isHeadOfDepartment(t)) push(classId, d, p, 'BROKEN_DEPT_HEAD_LAST');
          if (!govA && ctx.adminAvoidLast && t.category === ctx.adminCategoryName) push(classId, d, p, 'BROKEN_ADMIN_LAST');
          if (!govA && t.isWingSupervisor === true &&
              state.getLastPeriodCount(cid) > ctx.params.lastSupervisorMax) {
            push(classId, d, p, 'BROKEN_SUP_LAST_OVER');
          }

          const softCapA = _lastSoftCapOf(ctx, cid);
          if (softCapA && state.getLastPeriodCount(cid) > softCapA.cap) push(classId, d, p, 'BROKEN_LAST_CAP_SOFT');
          const isPriority = !!(t.department && ctx.priorityDeptNames && ctx.priorityDeptNames.has(t.department));
          if (!isPriority && !_np2lExempt(ctx, cid) &&
              state.getLastPeriodCount(cid) >= ctx.params.lastAllowed) {
            push(classId, d, p, 'BROKEN_NON_PRIORITY_2ND_LAST');
          }

        }
        const dc = capMap[classId + '|' + cell.subjectKey];
        if (typeof dc === 'number' && state.getSubjectDayCount(classId, cell.subjectKey, d) > dc) {
          push(classId, d, p, 'BROKEN_DAILY_CAP');
        }

        if (isHeadOfDepartment(t) && _hodFirstLag(state, cid, d, periods) > 0) {
          push(classId, d, p, 'BROKEN_DEPT_HEAD_NOT_FIRST');
        }
      }
    }
  }

  const consecSubs = ctx.consecutiveSubjects || {};
  const consecKeys = Object.keys(consecSubs);
  for (let i = 0; i < consecKeys.length; i++) {
    const key = consecKeys[i];
    const spec = consecSubs[key];

    if (!spec.hard && (typeof spec.weight !== 'number' || spec.weight <= 0)) continue;
    const ctype = spec.hard ? 'BROKEN_CONSEC_HARD' : 'BROKEN_CONSEC_SOFT';
    for (let c = 0; c < classIds.length; c++) {
      const classId = classIds[c];
      if (!_consecClassSubjectBroken(state, classId, key, days, periods)) continue;
      for (let d = 0; d < days; d++) {
        for (let p = 0; p < periods; p++) {
          const cell = state.getCell(classId, d, p);
          if (cell && cell.kind === 'LESSON' && cell.subjectKey === key) push(classId, d, p, ctype);
        }
      }
    }
  }

  const gld = ctx.govtLightDay;
  if (gld && gld.enabled) {
    const civ = dim.civilIds;
    for (let i = 0; i < civ.length; i++) {
      const cid = civ[i];
      if (_govtExempt(ctx, cid)) continue;
      const latest = [];
      let minLatest = periods;
      for (let d = 0; d < days; d++) {
        let lt = -1;
        for (let p = periods - 1; p >= 0; p--) {
          if (state.getTeacherCell(cid, d, p)) { lt = p; break; }
        }
        latest.push(lt);
        if (lt < minLatest) minLatest = lt;
      }
      if (minLatest + 1 <= gld.optimal) continue;

      const gtype = (minLatest + 1 <= gld.maxEnd) ? 'BROKEN_GOVT_LIGHTDAY_SOFT' : 'BROKEN_GOVT_LIGHTDAY_HARD';
      for (let d = 0; d < days; d++) {
        if (latest[d] !== minLatest) continue;
        for (let p = periods - 1; p >= 0; p--) {
          const tc = state.getTeacherCell(cid, d, p);
          if (typeof tc === 'string') { push(tc, d, p, gtype); break; }
        }
      }
    }
  }

  const lsByA = (ctx.lateStart && ctx.lateStart.byCivilId) || {};
  const lsCidsA = Object.keys(lsByA);
  for (let i = 0; i < lsCidsA.length; i++) {
    const evA = _lateStartEval(state, ctx, lsCidsA[i]);
    if (!evA || evA.penalty <= 0) continue;
    const la = _lateStartAnchors(state, ctx, lsCidsA[i]);
    for (let j = 0; j < la.length; j++) push(la[j].classId, la[j].day, la[j].period, evA.type);
  }

  if (ctx.noSync && ctx.noSync.active) {
    for (let i = 0; i < ctx.noSync.pairs.length; i++) {
      const evN = _noSyncPairEval(state, ctx, ctx.noSync.pairs[i]);
      for (let j = 0; j < evN.length; j++) {
        const tyN = evN[j].hard ? 'BROKEN_NO_SYNC_HARD' : 'BROKEN_NO_SYNC';
        const an = _noSyncAnchors(evN[j]);
        for (let k = 0; k < an.length; k++) push(an[k].classId, an[k].day, an[k].period, tyN);
      }
    }
  }

  const absA = _absoluteFreeCids(ctx);
  for (let i = 0; i < absA.length; i++) {
    const fa = _absoluteFreeAnchors(state, ctx, absA[i]);
    const frA = freeDayRuleOf(ctx, absA[i]);
    const tyF = (frA && frA.softW !== null) ? 'BROKEN_FREE_DAY' : 'BROKEN_FREE_DAY_HARD';
    for (let j = 0; j < fa.length; j++) push(fa[j].classId, fa[j].day, fa[j].period, tyF);
  }

  if (ctx.classPair && ctx.classPair.active) {
    const civA = dim.civilIds;
    for (let i = 0; i < civA.length; i++) {
      const cpA = _classPairEval(state, ctx, civA[i]);
      for (let j = 0; j < cpA.length; j++) {
        const ty = cpA[j].hard ? 'BROKEN_CLASS_PAIR_HARD' : 'BROKEN_CLASS_PAIR';
        push(cpA[j].classId, cpA[j].day, cpA[j].period, ty);
        push(cpA[j].classId, cpA[j].day, cpA[j].period + 1, ty);
      }
    }
  }

  if (ctx.classDouble && ctx.classDouble.active) {
    const civD = dim.civilIds;
    for (let i = 0; i < civD.length; i++) {
      const cdA = _classDoubleEval(state, ctx, civD[i]);
      for (let j = 0; j < cdA.length; j++) {
        push(cdA[j].classId, cdA[j].day, cdA[j].period, cdA[j].type);
        push(cdA[j].classId, cdA[j].day, cdA[j].period2, cdA[j].type);
      }
    }
  }

  const dbl = ctx.dayBalance;
  if (dbl && dbl.enabled) {
    const civ = dim.civilIds;
    for (let i = 0; i < civ.length; i++) {
      const cid = civ[i];

      if (_dayBalanceExempt(ctx, cid)) continue;

      const LB = _dayBalanceLoads(state, ctx, cid);
      if (LB.length === 0) continue;
      const loads = new Array(days).fill(-1);
      let mx = 0, mn = Infinity;
      for (let k = 0; k < LB.length; k++) {
        loads[LB[k].d] = LB[k].v;
        if (LB[k].v > mx) mx = LB[k].v;
        if (LB[k].v < mn) mn = LB[k].v;
      }
      if (mx - mn <= dbl.okSpread) continue;

      const btype = (mx - mn <= dbl.softSpread) ? 'BROKEN_DAY_BALANCE_SOFT' : 'BROKEN_DAY_BALANCE_HARD';
      for (let d = 0; d < days; d++) {
        if (loads[d] !== mx) continue;
        for (let p = 0; p < periods; p++) {
          const tc = state.getTeacherCell(cid, d, p);
          if (typeof tc === 'string') push(tc, d, p, btype);
        }
      }
    }
  }

  const floorMapAnchor = ctx.floorByClassSubject || {};
  const floorKeysAnchor = Object.keys(floorMapAnchor).sort();
  for (let i = 0; i < floorKeysAnchor.length; i++) {
    const fkey = floorKeysAnchor[i];
    const fl = floorMapAnchor[fkey];
    if (typeof fl !== 'number') continue;
    const fparts = fkey.split('|');
    const fClassId = fparts[0], fSubjectKey = fparts.slice(1).join('|');
    const fMiss = floorMissDays(state, ctx, fClassId, fSubjectKey, fl);
    for (let d = 0; d < days; d++) {
      if (fMiss.indexOf(d) < 0) continue;
      const fAnchors = _classSubjectLessonCells(state, ctx, fClassId, fSubjectKey, undefined, d);
      for (let j = 0; j < fAnchors.length; j++) {
        const fa = fAnchors[j];
        push(fa.classId, fa.day, fa.period, 'BROKEN_DAILY_FLOOR');
      }
    }
  }

  if (ctx.lastPreferDifferent && lastIdx >= 0 && lastIdx < periods) {
    const civLSC = dim.civilIds;
    for (let i = 0; i < civLSC.length; i++) {
      const cid = civLSC[i];
      const byClass = {};
      for (let d = 0; d < days; d++) {
        const tc = state.getTeacherCell(cid, d, lastIdx);
        if (typeof tc === 'string' && tc.length > 0) byClass[tc] = (byClass[tc] || 0) + 1;
      }
      for (let d = 0; d < days; d++) {
        const tc = state.getTeacherCell(cid, d, lastIdx);
        if (typeof tc === 'string' && byClass[tc] > 1) {
          push(tc, d, lastIdx, 'BROKEN_LAST_SAME_CLASS_SOFT');
        }
      }
    }
  }

  {
    const civSH = dim.civilIds;
    for (let i = 0; i < civSH.length; i++) {
      const cid = civSH[i];
      const gsh = _dayShapeWeight(ctx, cid);
      if (gsh.w <= 0) continue;
      const shType = (gsh.mode === 'GAP') ? 'BROKEN_SINGLE_GAP' : 'BROKEN_ADJACENT_PAIR';
      for (let d = 0; d < days; d++) {
        if (_dayShapeDayCount(state, ctx, cid, d, gsh.mode) <= 0) continue;
        const occ = _dayShapeOcc(state, ctx, cid, d);
        const anchor = function (p) {
          const tc = state.getTeacherCell(cid, d, p);
          if (typeof tc === 'string' && tc.length > 0) push(tc, d, p, shType);
        };
        if (gsh.mode === 'GAP') {
          _preferConsecAnchorPeriods(ctx, cid, occ).forEach(anchor);
        } else {

          const bp = _dayShapeBlockPairs(state, ctx, cid, d);
          for (let p = 0; p + 1 < periods; p++) {
            if (occ[p] && occ[p + 1] && !(bp && bp[p])) { anchor(p); anchor(p + 1); }
          }
        }
      }
    }
  }

  if (_firstLastSameDayWeight(ctx) > 0) {
    const civFL = dim.civilIds;
    for (let i = 0; i < civFL.length; i++) {
      const cid = civFL[i];
      for (let d = 0; d < days; d++) {
        if (!_firstLastSameDayHit(state, ctx, cid, d)) continue;
        push(state.getTeacherCell(cid, d, 0), d, 0, 'BROKEN_FIRST_LAST_SAME_DAY');
        push(state.getTeacherCell(cid, d, lastIdx), d, lastIdx, 'BROKEN_FIRST_LAST_SAME_DAY');
      }
    }
  }

  const tbA = (ctx.teacherBlocks && ctx.teacherBlocks.byCivilId) || {};
  const tbAC = Object.keys(tbA);
  for (let i = 0; i < tbAC.length; i++) {
    const hs = softSlotHits(state, ctx, tbAC[i]);
    for (let j = 0; j < hs.length; j++) push(hs[j].classId, hs[j].day, hs[j].period, 'BROKEN_BLOCKED_SLOT_SOFT');
  }

  const sLinksA = ctx.seventhLinks || [];
  for (let i = 0; i < sLinksA.length; i++) {
    if (_seventhLinkMismatch(state, ctx, sLinksA[i]) <= 0) continue;
    const la = _seventhLinkAnchors(state, ctx, sLinksA[i]);
    for (let j = 0; j < la.length; j++) push(la[j].classId, la[j].day, la[j].period, 'BROKEN_SEVENTH_LINK');
  }

  const wRes = (ctx.weights || {}).BROKEN_DEPT_RESERVE;
  if (typeof wRes !== 'number') {
    throw new Error('_brokenLessonCells: ctx.weights.BROKEN_DEPT_RESERVE مطلوبٌ (حقل السجلّ الحيّ).');
  }
  const reservePartners = {};
  if (wRes > 0) {

    const resDeps = Object.keys(ctx.reserveCandidatesByDept || {}).sort();
    const resSlots = [];
    for (let i = 0; i < resDeps.length; i++) {
      for (let d = 0; d < days; d++) {
        for (let p = 0; p < periods; p++) {
          const def = _deptReserveDeficit(state, ctx, resDeps[i], d, p);
          if (def > 0) resSlots.push({ dept: resDeps[i], day: d, period: p, def: def });
        }
      }
    }
    resSlots.sort(function (x, y) {
      if (y.def !== x.def) return y.def - x.def;
      if (x.dept !== y.dept) return (x.dept < y.dept) ? -1 : 1;
      return (x.day - y.day) || (x.period - y.period);
    });
    for (let i = 0; i < resSlots.length; i++) {
      const anchors = _reserveProbeAnchors(state, ctx, resSlots[i].dept,
        resSlots[i].day, resSlots[i].period);
      for (let j = 0; j < anchors.length; j++) {
        const an = anchors[j];
        push(an.classId, an.day, an.period, 'BROKEN_DEPT_RESERVE');
        reservePartners[an.classId + '#' + an.day + '#' + an.period] = an.partners;
      }
    }
  }

  for (let i = 0; i < out.length; i++) {
    const rec = out[i];
    if (rec.types.length !== 1 || rec.types[0] !== 'BROKEN_DEPT_RESERVE') continue;
    const pl = reservePartners[rec.classId + '#' + rec.day + '#' + rec.period];
    if (pl) rec.partners = pl;
  }

  return out;
}

function _swapSig(a, b) {
  const ka = a.classId + '#' + a.day + '#' + a.period;
  const kb = b.classId + '#' + b.day + '#' + b.period;
  return (ka < kb) ? (ka + '~' + kb) : (kb + '~' + ka);
}

function _repairHillClimb(state, ctx, opts) {
  opts = opts || {};

  if (typeof opts.initialPenalty !== 'number') {
    throw new Error('_repairHillClimb: opts.initialPenalty مطلوبٌ (الإجماليّ الحقيقيّ قبل الإصلاح).');
  }
  const initialPenalty = opts.initialPenalty;

  if (!(ctx && ctx.weights &&
        typeof ctx.weights.REPAIR_MAX_MOVES === 'number' &&
        typeof ctx.weights.REPAIR_MAX_SIDEWAYS === 'number' &&
        typeof ctx.weights.REPAIR_TABU_LEN === 'number')) {
    throw new Error('_repairHillClimb: ctx.weights.REPAIR_MAX_MOVES/REPAIR_MAX_SIDEWAYS/REPAIR_TABU_LEN مطلوبةٌ (حقول السجلّ الحيّة).');
  }
  const MAX_MOVES = (typeof opts.maxMoves === 'number') ? opts.maxMoves : ctx.weights.REPAIR_MAX_MOVES;
  const MAX_SIDEWAYS = (typeof opts.maxSideways === 'number') ? opts.maxSideways : ctx.weights.REPAIR_MAX_SIDEWAYS;
  const TABU_LEN = (typeof opts.tabuLen === 'number') ? opts.tabuLen : ctx.weights.REPAIR_TABU_LEN;

  let curPenalty = initialPenalty;
  let bestPenalty = curPenalty;
  let bestSnapshot = state.snapshot();
  const appliedLog = [];
  const tabu = [];
  const tabuHas = function (sig) { return tabu.indexOf(sig) >= 0; };
  const pushTabu = function (sig) { tabu.push(sig); if (tabu.length > TABU_LEN) tabu.shift(); };

  let appliedCount = 0, rounds = 0, sidewaysUsed = 0, sidewaysStreak = 0, totalAttempts = 0;

  const t0 = Date.now();

  if (!(ctx && ctx.weights && typeof ctx.weights.TIME_BUDGET_MS === 'number')) {
    throw new Error('_repairHillClimb: ctx.weights.TIME_BUDGET_MS مطلوبٌ (حقل السجلّ الحيّ).');
  }
  const TIME_BUDGET_MS = (typeof opts.timeBudgetMs === 'number')
    ? opts.timeBudgetMs : ctx.weights.TIME_BUDGET_MS;
  let reachedTimeCap = false;

  while (appliedCount < MAX_MOVES) {
    if (Date.now() - t0 > TIME_BUDGET_MS) { reachedTimeCap = true; break; }
    rounds++;

    const dim = state.getDimensions();
    const cellsByClass = {};
    for (let c = 0; c < dim.classIds.length; c++) cellsByClass[dim.classIds[c]] = [];
    for (let c = 0; c < dim.classIds.length; c++) {
      const classId = dim.classIds[c];
      for (let d = 0; d < dim.days; d++) {
        for (let p = 0; p < dim.periods; p++) {
          const cell = state.getCell(classId, d, p);
          if (cell && cell.kind === 'LESSON') cellsByClass[classId].push({ classId: classId, day: d, period: p });
        }
      }
    }
    const broken = _brokenLessonCells(state, ctx);

    let best = null, bestSide = null;
    for (let i = 0; i < broken.length; i++) {
      const a = broken[i];

      const partners = a.partners || cellsByClass[a.classId] || [];
      for (let j = 0; j < partners.length; j++) {
        const b = partners[j];
        if (a.day === b.day && a.period === b.period) continue;
        totalAttempts++;
        const r = _attemptSwap(state, ctx, a, b, true);
        if (!r.feasible) continue;
        if (r.deltaPenalty < 0) {
          if (best === null || r.deltaPenalty < best.delta) best = { a: a, b: b, delta: r.deltaPenalty };
        } else if (r.deltaPenalty === 0 && bestSide === null) {
          const sig = _swapSig(a, b);
          if (!tabuHas(sig)) bestSide = { a: a, b: b, sig: sig };
        }
      }
    }

    if (best !== null) {
      _applySwap(state, best.a, best.b);
      curPenalty += best.delta;
      appliedCount++;
      sidewaysStreak = 0;
      pushTabu(_swapSig(best.a, best.b));
      appliedLog.push({ kind: 'IMPROVE', a: best.a, b: best.b, delta: best.delta, penalty: curPenalty });
      if (curPenalty < bestPenalty) { bestPenalty = curPenalty; bestSnapshot = state.snapshot(); }
    } else if (bestSide !== null && sidewaysStreak < MAX_SIDEWAYS) {
      _applySwap(state, bestSide.a, bestSide.b);
      appliedCount++;
      sidewaysUsed++;
      sidewaysStreak++;
      pushTabu(bestSide.sig);
      appliedLog.push({ kind: 'SIDEWAYS', a: bestSide.a, b: bestSide.b, delta: 0, penalty: curPenalty });
    } else {
      break;
    }
  }

  state.restore(bestSnapshot);

  return {
    initialPenalty: initialPenalty,
    finalPenalty: bestPenalty,
    delta: bestPenalty - initialPenalty,
    appliedCount: appliedCount,
    rounds: rounds,
    sidewaysUsed: sidewaysUsed,
    totalAttempts: totalAttempts,
    reachedMoveCap: (appliedCount >= MAX_MOVES),
    reachedTimeCap: reachedTimeCap,
    elapsedMs: Date.now() - t0,
    log: appliedLog,
  };
}
