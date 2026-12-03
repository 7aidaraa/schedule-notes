

const CLASS_PAIR_REASONS = {
  TARGET_TYPE:    'TARGET_TYPE',
  UNKNOWN_TARGET: 'UNKNOWN_TARGET',
  ENFORCEMENT:    'ENFORCEMENT',
  NO_WEIGHT:      'NO_WEIGHT',
  BAD_WEIGHT:     'BAD_WEIGHT',
  DUPLICATE:      'DUPLICATE',
  CONSEC_SUBJECT: 'CONSEC_SUBJECT',
};

function _classPairConsecKeys(rules) {
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const text = function (v) { return (v === null || v === undefined) ? '' : String(v).trim(); };
  const out = {};
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (text(r.ruleType) !== CS.RT.DAILY) continue;
    if (text(r.targetType) !== CS.TARGET_TYPE_VOCAB[1]) continue;
    if (text(r.enabled) !== CONSTANTS.YES) continue;
    const enf = text(r.enforcement);
    if (enf === CS.ENFORCEMENT_DISABLED_LEGACY) continue;
    if (text(r.pattern) !== CS.PATTERN_VOCAB[0]) continue;
    const hard = (enf === CS.ENFORCEMENT_LEVELS[0]);
    const w = Number(r.weight);
    if (!hard && !(w > 0)) continue;
    const k = _classPairSubjectKey(text(r.target));
    if (k) out[k] = true;
  }
  return out;
}

function _classPairSubjectKey(name) {
  const S = CONSTANTS.SUBJECTS;
  const ks = Object.keys(S);
  for (let i = 0; i < ks.length; i++) if (S[ks[i]].name === name) return ks[i];
  return null;
}

function deriveClassPairRules(model) {
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const RT = CS.RT.CLASS_PAIR;
  const TT = CS.TARGET_TYPE_VOCAB;
  const HARD = CS.ENFORCEMENT_LEVELS[0];
  const WEIGHTED = CS.ENFORCEMENT_LEVELS[1];
  const DISABLED = CS.ENFORCEMENT_DISABLED_LEGACY;
  const R = CLASS_PAIR_REASONS;

  const out = { teachers: [], subjects: [], invalid: [], off: 0 };
  const rules = (model && model.constraints && model.constraints.rules) || [];
  const byShort = (model && model.civilIdByShortName) || {};
  const consec = _classPairConsecKeys(rules);
  const seenRow = {};

  const text = function (v) {
    return (v === null || v === undefined) ? '' : String(v).trim();
  };

  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (text(r.ruleType) !== RT) continue;
    if (text(r.enabled) !== CONSTANTS.YES) continue;
    const enf = text(r.enforcement);
    if (enf === DISABLED) continue;

    const target = text(r.target);
    const bad = function (reason, extra) {
      const rec = { rowNumber: r.rowNumber, target: target, reason: reason };
      if (extra) for (const k in extra) rec[k] = extra[k];
      out.invalid.push(rec);
    };

    const tt = text(r.targetType);
    let key, isTeacher;
    if (tt === TT[0]) {
      const cid = byShort[target];
      if (cid === undefined) { bad(R.UNKNOWN_TARGET); continue; }
      key = String(cid); isTeacher = true;
    } else if (tt === TT[1]) {
      const sk = _classPairSubjectKey(target);
      if (!sk) { bad(R.UNKNOWN_TARGET); continue; }
      key = sk; isTeacher = false;
    } else { bad(R.TARGET_TYPE); continue; }

    if (enf !== HARD && enf !== WEIGHTED) { bad(R.ENFORCEMENT); continue; }
    let w = null;
    if (enf === WEIGHTED) {
      if (text(r.weight) === '') { bad(R.NO_WEIGHT); continue; }
      w = Number(r.weight);
      if (isNaN(w) || w < 0) { bad(R.BAD_WEIGHT); continue; }
    }
    if (!isTeacher && consec[key]) { bad(R.CONSEC_SUBJECT); continue; }

    const seenKey = (isTeacher ? 'T:' : 'S:') + key;
    if (seenRow[seenKey] !== undefined) { bad(R.DUPLICATE, { dupRow: seenRow[seenKey] }); continue; }
    seenRow[seenKey] = r.rowNumber;

    if (w === 0) { out.off++; continue; }
    const rec = { name: target, hard: enf === HARD, weight: w, rowNumber: r.rowNumber };
    if (isTeacher) { rec.civilId = key; out.teachers.push(rec); }
    else { rec.subjectKey = key; out.subjects.push(rec); }
  }
  return out;
}

function buildClassPairContext(derived, weights, model) {
  const byCivilId = {}, bySubjectKey = {};
  for (let i = 0; i < derived.teachers.length; i++) byCivilId[derived.teachers[i].civilId] = derived.teachers[i];
  for (let i = 0; i < derived.subjects.length; i++) bySubjectKey[derived.subjects[i].subjectKey] = derived.subjects[i];
  return {
    active: derived.teachers.length + derived.subjects.length > 0,
    byCivilId: byCivilId,
    bySubjectKey: bySubjectKey,
    consecKeys: _classPairConsecKeys((model && model.constraints && model.constraints.rules) || []),
    wHard: Number((weights || {}).BROKEN_CLASS_PAIR_HARD) || 0,
  };
}

const CLASS_PAIR_TYPES = {
  HARD: 'BROKEN_CLASS_PAIR_HARD',
  SOFT: 'BROKEN_CLASS_PAIR',
};

function _classPairEval(state, ctx, cid) {
  const CP = ctx && ctx.classPair;
  if (!CP || !CP.active) return [];
  const tRule = CP.byCivilId[cid] || null;

  const CD = ctx.classDouble;
  const subjOk = !(CD && CD.active && CD.byCivilId[cid]);
  const out = [];
  for (let d = 0; d < ctx.days; d++) {
    for (let p = 0; p + 1 < ctx.periods; p++) {
      const a = state.getTeacherCell(cid, d, p);
      if (typeof a !== 'string' || a.length === 0) continue;
      if (state.getTeacherCell(cid, d, p + 1) !== a) continue;
      const ca = state.getCell(a, d, p), cb = state.getCell(a, d, p + 1);
      const sa = ca && ca.subjectKey, sb = cb && cb.subjectKey;
      if (sa && sa === sb && CP.consecKeys[sa]) continue;
      let best = null;
      const take = function (rule) {
        if (!rule) return;
        const c = rule.hard ? CP.wHard : rule.weight;
        if (best === null || c > best.cost) best = { cost: c, hard: rule.hard, rowNumber: rule.rowNumber };
      };
      take(tRule);

      if (sa && sa === sb && subjOk && !tRule) take(CP.bySubjectKey[sa]);
      if (!best || !(best.cost > 0)) continue;
      out.push({ day: d, period: p, classId: a, subjectKey: sa || null,
                 cost: best.cost, hard: best.hard, rowNumber: best.rowNumber });
    }
  }
  return out;
}

function _classPairPenalty(state, ctx, cid) {
  const CP = ctx && ctx.classPair;
  if (!CP || !CP.active) return 0;
  const pairs = _classPairEval(state, ctx, cid);
  let s = 0;
  for (let i = 0; i < pairs.length; i++) s += pairs[i].cost;
  return s;
}

function _classPairTotal(state, ctx) {
  const out = { count: 0, penalty: 0, byType: {} };
  const CP = ctx && ctx.classPair;
  if (!CP || !CP.active) return out;
  const cids = state.getDimensions().civilIds;
  for (let i = 0; i < cids.length; i++) {
    const pairs = _classPairEval(state, ctx, cids[i]);
    for (let j = 0; j < pairs.length; j++) {
      const type = pairs[j].hard ? CLASS_PAIR_TYPES.HARD : CLASS_PAIR_TYPES.SOFT;
      out.count++;
      out.penalty += pairs[j].cost;
      const b = out.byType[type] || (out.byType[type] = { count: 0, penalty: 0 });
      b.count++;
      b.penalty += pairs[j].cost;
    }
  }
  return out;
}

function _classPairAnchors(state, ctx, cid) {
  const pairs = _classPairEval(state, ctx, cid);
  const out = [];
  for (let i = 0; i < pairs.length; i++) {
    out.push({ classId: pairs[i].classId, day: pairs[i].day, period: pairs[i].period });
    out.push({ classId: pairs[i].classId, day: pairs[i].day, period: pairs[i].period + 1 });
  }
  return out;
}

const CLASS_DOUBLE_REASONS = {
  TARGET_TYPE:      'TARGET_TYPE',
  UNKNOWN_TARGET:   'UNKNOWN_TARGET',
  ENFORCEMENT:      'ENFORCEMENT',
  NO_WEIGHT:        'NO_WEIGHT',
  BAD_WEIGHT:       'BAD_WEIGHT',
  BAD_VALUE:        'BAD_VALUE',
  DUPLICATE:        'DUPLICATE',
  CONSEC_SUBJECT:   'CONSEC_SUBJECT',
  CONTRADICTS_PAIR: 'CONTRADICTS_PAIR',
};

const CLASS_DOUBLE_TYPES = {
  GAP:    'BROKEN_CLASS_DOUBLE',
  RECESS: 'BROKEN_CLASS_DOUBLE_RECESS',
};

function deriveClassDoubleRules(model) {
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const RT = CS.RT.CLASS_DOUBLE;
  const TT = CS.TARGET_TYPE_VOCAB;
  const WEIGHTED = CS.ENFORCEMENT_LEVELS[1];
  const DISABLED = CS.ENFORCEMENT_DISABLED_LEGACY;
  const R = CLASS_DOUBLE_REASONS;

  const out = { teachers: [], subjects: [], invalid: [], off: 0, offTeachers: [] };
  const rules = (model && model.constraints && model.constraints.rules) || [];
  const byShort = (model && model.civilIdByShortName) || {};
  const consec = _classPairConsecKeys(rules);

  const pairRows = {};
  const pairD = deriveClassPairRules(model);
  for (let i = 0; i < pairD.teachers.length; i++) pairRows['T:' + pairD.teachers[i].civilId] = pairD.teachers[i].rowNumber;
  for (let i = 0; i < pairD.subjects.length; i++) pairRows['S:' + pairD.subjects[i].subjectKey] = pairD.subjects[i].rowNumber;
  const seenRow = {};

  const text = function (v) {
    return (v === null || v === undefined) ? '' : String(v).trim();
  };

  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (text(r.ruleType) !== RT) continue;
    if (text(r.enabled) !== CONSTANTS.YES) continue;
    const enf = text(r.enforcement);
    if (enf === DISABLED) continue;

    const target = text(r.target);
    const bad = function (reason, extra) {
      const rec = { rowNumber: r.rowNumber, target: target, reason: reason };
      if (extra) for (const k in extra) rec[k] = extra[k];
      out.invalid.push(rec);
    };

    const tt = text(r.targetType);
    let key, isTeacher;
    if (tt === TT[0]) {
      const cid = byShort[target];
      if (cid === undefined) { bad(R.UNKNOWN_TARGET); continue; }
      key = String(cid); isTeacher = true;
    } else if (tt === TT[1]) {
      const sk = _classPairSubjectKey(target);
      if (!sk) { bad(R.UNKNOWN_TARGET); continue; }
      key = sk; isTeacher = false;
    } else { bad(R.TARGET_TYPE); continue; }

    if (enf !== WEIGHTED) { bad(R.ENFORCEMENT); continue; }
    if (text(r.weight) === '') { bad(R.NO_WEIGHT); continue; }
    const w = Number(r.weight);
    if (isNaN(w) || w < 0) { bad(R.BAD_WEIGHT); continue; }
    let rc;
    if (text(r.value) === '') rc = Math.round(w / 3);
    else {
      rc = Number(r.value);
      if (isNaN(rc) || rc < 0) { bad(R.BAD_VALUE); continue; }
    }
    if (!isTeacher && consec[key]) { bad(R.CONSEC_SUBJECT); continue; }

    const seenKey = (isTeacher ? 'T:' : 'S:') + key;
    if (pairRows[seenKey] !== undefined) { bad(R.CONTRADICTS_PAIR, { dupRow: pairRows[seenKey] }); continue; }
    if (seenRow[seenKey] !== undefined) { bad(R.DUPLICATE, { dupRow: seenRow[seenKey] }); continue; }
    seenRow[seenKey] = r.rowNumber;

    if (w === 0) {
      out.off++;

      if (isTeacher) out.offTeachers.push(key);
      continue;
    }
    const rec = { name: target, weight: w, recessCost: rc, rowNumber: r.rowNumber };
    if (isTeacher) { rec.civilId = key; out.teachers.push(rec); }
    else { rec.subjectKey = key; out.subjects.push(rec); }
  }
  return out;
}

function buildClassDoubleContext(derived, pairDerived, model) {
  const byCivilId = {}, bySubjectKey = {}, pairTeachers = {};
  for (let i = 0; i < derived.teachers.length; i++) byCivilId[derived.teachers[i].civilId] = derived.teachers[i];
  for (let i = 0; i < derived.subjects.length; i++) bySubjectKey[derived.subjects[i].subjectKey] = derived.subjects[i];
  const pt = (pairDerived && pairDerived.teachers) || [];
  for (let i = 0; i < pt.length; i++) pairTeachers[pt[i].civilId] = true;
  const offTeachers = {};
  const ot = derived.offTeachers || [];
  for (let i = 0; i < ot.length; i++) offTeachers[ot[i]] = true;
  return {
    active: derived.teachers.length + derived.subjects.length > 0,
    byCivilId: byCivilId,
    bySubjectKey: bySubjectKey,
    pairTeachers: pairTeachers,
    offTeachers: offTeachers,
    consecKeys: _classPairConsecKeys((model && model.constraints && model.constraints.rules) || []),
  };
}

function _classDoubleRuleOf(CD, cid, sk) {
  if (!sk || CD.consecKeys[sk]) return null;
  const tRule = CD.byCivilId[cid];
  if (tRule) return tRule;
  if (CD.pairTeachers[cid] || CD.offTeachers[cid]) return null;
  return CD.bySubjectKey[sk] || null;
}

function _classDoubleGoverns(ctx, cid, sa, sb) {
  const CD = ctx && ctx.classDouble;
  if (!CD || !CD.active) return false;
  const ra = _classDoubleRuleOf(CD, cid, sa);
  return !!ra && ra === _classDoubleRuleOf(CD, cid, sb);
}

function _classDoubleEval(state, ctx, cid) {
  const CD = ctx && ctx.classDouble;
  if (!CD || !CD.active) return [];
  const recess = _ctxRecessMap(ctx);
  const out = [];
  for (let d = 0; d < ctx.days; d++) {

    const groups = {};
    for (let p = 0; p < ctx.periods; p++) {
      const c = state.getTeacherCell(cid, d, p);
      if (typeof c !== 'string' || c.length === 0) continue;
      const cell = state.getCell(c, d, p);
      if (!cell || cell.kind !== 'LESSON') continue;
      const rule = _classDoubleRuleOf(CD, cid, cell.subjectKey);
      if (!rule) continue;
      const gk = c + '|' + rule.rowNumber;
      const g = groups[gk] || (groups[gk] = { classId: c, rule: rule, ps: [] });
      g.ps.push(p);
    }
    const gks = Object.keys(groups);
    for (let i = 0; i < gks.length; i++) {
      const g = groups[gks[i]];
      for (let j = 0; j + 1 < g.ps.length; j++) {
        const a = g.ps[j], b = g.ps[j + 1];
        let type, cost;
        if (b - a > 1) { type = CLASS_DOUBLE_TYPES.GAP; cost = g.rule.weight; }
        else if (recess[a]) { type = CLASS_DOUBLE_TYPES.RECESS; cost = g.rule.recessCost; }
        else continue;
        if (!(cost > 0)) continue;
        out.push({ day: d, period: a, period2: b, classId: g.classId,
                   subjectKey: g.rule.subjectKey || null, type: type, cost: cost,
                   rowNumber: g.rule.rowNumber });
      }
    }
  }
  return out;
}

function _classDoublePenalty(state, ctx, cid) {
  const CD = ctx && ctx.classDouble;
  if (!CD || !CD.active) return 0;
  const us = _classDoubleEval(state, ctx, cid);
  let s = 0;
  for (let i = 0; i < us.length; i++) s += us[i].cost;
  return s;
}

function _classDoubleTotal(state, ctx) {
  const out = { count: 0, penalty: 0, byType: {} };
  const CD = ctx && ctx.classDouble;
  if (!CD || !CD.active) return out;
  const cids = state.getDimensions().civilIds;
  for (let i = 0; i < cids.length; i++) {
    const us = _classDoubleEval(state, ctx, cids[i]);
    for (let j = 0; j < us.length; j++) {
      out.count++;
      out.penalty += us[j].cost;
      const b = out.byType[us[j].type] || (out.byType[us[j].type] = { count: 0, penalty: 0 });
      b.count++;
      b.penalty += us[j].cost;
    }
  }
  return out;
}

function _classDoubleAnchors(state, ctx, cid) {
  const us = _classDoubleEval(state, ctx, cid);
  const out = [];
  for (let i = 0; i < us.length; i++) {
    out.push({ classId: us[i].classId, day: us[i].day, period: us[i].period });
    out.push({ classId: us[i].classId, day: us[i].day, period: us[i].period2 });
  }
  return out;
}
