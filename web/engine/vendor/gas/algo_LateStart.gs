

const LATE_START_REASONS = {
  TARGET_TYPE:    'TARGET_TYPE',
  UNKNOWN_TARGET: 'UNKNOWN_TARGET',
  ENFORCEMENT:    'ENFORCEMENT',
  NO_WEIGHT:      'NO_WEIGHT',
  BAD_WEIGHT:     'BAD_WEIGHT',
  DUPLICATE:      'DUPLICATE',
};

function deriveLateStartRules(model) {
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const RT_LATE = CS.RT.LATE_START;
  const TT = CS.TARGET_TYPE_VOCAB;
  const HARD = CS.ENFORCEMENT_LEVELS[0];
  const WEIGHTED = CS.ENFORCEMENT_LEVELS[1];
  const DISABLED = CS.ENFORCEMENT_DISABLED_LEGACY;
  const R = LATE_START_REASONS;

  const out = { rules: [], invalid: [], off: 0 };
  const rules = (model && model.constraints && model.constraints.rules) || [];
  const byShort = (model && model.civilIdByShortName) || {};
  const seenRow = {};

  const text = function (v) {
    return (v === null || v === undefined) ? '' : String(v).trim();
  };

  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (text(r.ruleType) !== RT_LATE) continue;
    if (text(r.enabled) !== CONSTANTS.YES) continue;
    const enf = text(r.enforcement);
    if (enf === DISABLED) continue;

    const target = text(r.target);
    const bad = function (reason, extra) {
      const rec = { rowNumber: r.rowNumber, target: target, reason: reason };
      if (extra) for (const k in extra) rec[k] = extra[k];
      out.invalid.push(rec);
    };

    if (text(r.targetType) !== TT[0]) { bad(R.TARGET_TYPE); continue; }
    const cid = byShort[target];
    if (cid === undefined) { bad(R.UNKNOWN_TARGET); continue; }
    if (enf !== HARD && enf !== WEIGHTED) { bad(R.ENFORCEMENT); continue; }

    let w = null;
    if (enf === WEIGHTED) {
      if (text(r.weight) === '') { bad(R.NO_WEIGHT); continue; }
      w = Number(r.weight);
      if (isNaN(w) || w < 0) { bad(R.BAD_WEIGHT); continue; }
    }

    const sc = String(cid);
    if (seenRow[sc] !== undefined) { bad(R.DUPLICATE, { dupRow: seenRow[sc] }); continue; }
    seenRow[sc] = r.rowNumber;

    if (w === 0) { out.off++; continue; }
    out.rules.push({ civilId: sc, name: target, hard: enf === HARD, weight: w,
      rowNumber: r.rowNumber });
  }
  return out;
}

function buildLateStartContext(rules, weights) {
  const W = weights || {};
  const by = {};
  for (let i = 0; i < rules.length; i++) by[rules[i].civilId] = rules[i];
  return {
    byCivilId: by,
    optimal:  Number(W.LATE_START_OPTIMAL) || 0,
    min:      Number(W.LATE_START_MIN) || 0,
    wSoft:    Number(W.W_LATE_START_SOFT) || 0,
    wSeventh: Number(W.W_LATE_START_SEVENTH) || 0,
    wHard:    Number(W.BROKEN_LATE_START_HARD) || 0,
  };
}

const LATE_START_TYPES = {
  HARD:    'BROKEN_LATE_START_HARD',
  FAIL:    'BROKEN_LATE_START',
  SOFT:    'BROKEN_LATE_START_SOFT',
  SEVENTH: 'BROKEN_LATE_START_SEVENTH',
};

function _lateStartEval(state, ctx, cid) {
  const L = ctx && ctx.lateStart;
  const rule = L && L.byCivilId ? L.byCivilId[cid] : null;
  if (!rule) return null;

  const days = ctx.days, periods = ctx.periods, lastIdx = ctx.lastIdx;
  const starts = new Array(days);
  const hasSeventhDay = new Array(days);
  let anySeventh = false;
  for (let d = 0; d < days; d++) {
    let first = periods;
    for (let p = 0; p < periods; p++) {
      if (state.getTeacherCell(cid, d, p)) { first = p; break; }
    }
    starts[d] = first + 1;
    const c7 = state.getTeacherCell(cid, d, lastIdx);
    hasSeventhDay[d] = (typeof c7 === 'string' && c7.length > 0);
    if (hasSeventhDay[d]) anySeventh = true;
  }

  const wFail = rule.hard ? L.wHard : (rule.weight || 0);
  const T = LATE_START_TYPES;
  let best = null, bestDay = -1, bestType = null;
  for (let d = 0; d < days; d++) {
    let cost, type;
    if (starts[d] > periods) { cost = 0; type = null; }
    else if (starts[d] >= L.optimal) {
      if (anySeventh && !hasSeventhDay[d]) { cost = L.wSeventh; type = T.SEVENTH; }
      else { cost = 0; type = null; }
    } else if (starts[d] >= L.min) { cost = L.wSoft; type = T.SOFT; }
    else { cost = wFail; type = rule.hard ? T.HARD : T.FAIL; }
    if (best === null || cost < best) { best = cost; bestDay = d; bestType = type; }
  }
  if (best === null) best = 0;

  if (best > 0 && freeDaySoftAchieved(state, ctx, cid)) best = 0;
  return { penalty: best, type: best > 0 ? bestType : null, bestDay: bestDay,
           start: bestDay >= 0 ? starts[bestDay] : 0, starts: starts,
           hasSeventhDay: hasSeventhDay, anySeventh: anySeventh, rule: rule };
}

function _lateStartPenalty(state, ctx, cid) {
  const ev = _lateStartEval(state, ctx, cid);
  return ev ? ev.penalty : 0;
}

function _lateStartTotal(state, ctx) {
  const L = ctx && ctx.lateStart;
  const out = { count: 0, penalty: 0, byType: {} };
  if (!L || !L.byCivilId) return out;
  const cids = Object.keys(L.byCivilId);
  for (let i = 0; i < cids.length; i++) {
    const ev = _lateStartEval(state, ctx, cids[i]);
    if (!ev || ev.penalty <= 0) continue;
    out.count++;
    out.penalty += ev.penalty;
    const b = out.byType[ev.type] || (out.byType[ev.type] = { count: 0, penalty: 0 });
    b.count++;
    b.penalty += ev.penalty;
  }
  return out;
}

function _lateStartAnchors(state, ctx, cid) {
  const ev = _lateStartEval(state, ctx, cid);
  if (!ev || ev.penalty <= 0) return [];
  const L = ctx.lateStart;
  const days = ctx.days, lastIdx = ctx.lastIdx;
  const optIdx = Math.max(0, L.optimal - 1);
  const out = [];

  if (ev.type === LATE_START_TYPES.SEVENTH) {
    for (let d = 0; d < days; d++) {
      const goodDay = ev.starts[d] >= L.optimal && ev.starts[d] <= ctx.periods;
      for (let p = 0; p < ctx.periods; p++) {
        const tc = state.getTeacherCell(cid, d, p);
        if (typeof tc !== 'string' || tc.length === 0) continue;
        if ((goodDay && p !== lastIdx) || (!goodDay && p === lastIdx)) {
          out.push({ classId: tc, day: d, period: p });
        }
      }
    }
    return out;
  }

  let minEarly = Infinity;
  const early = new Array(days);
  for (let d = 0; d < days; d++) {
    let n = 0, meeting = false;
    for (let p = 0; p < optIdx && p < ctx.periods; p++) {
      const tc = state.getTeacherCell(cid, d, p);
      if (!tc) continue;
      if (typeof tc === 'string') n++; else meeting = true;
    }
    early[d] = meeting ? Infinity : n;
    if (early[d] < minEarly) minEarly = early[d];
  }
  if (minEarly === Infinity) return out;
  for (let d = 0; d < days; d++) {
    if (early[d] !== minEarly) continue;
    for (let p = 0; p < optIdx && p < ctx.periods; p++) {
      const tc = state.getTeacherCell(cid, d, p);
      if (typeof tc === 'string' && tc.length > 0) out.push({ classId: tc, day: d, period: p });
    }
  }
  return out;
}
