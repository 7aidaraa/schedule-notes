

const NO_SYNC_REASONS = {
  TARGET_TYPE:     'TARGET_TYPE',
  UNKNOWN_TARGET:  'UNKNOWN_TARGET',
  UNKNOWN_PARTNER: 'UNKNOWN_PARTNER',
  SAME_TEACHER:    'SAME_TEACHER',
  EMPTY_VALUE:     'EMPTY_VALUE',
  BAD_VALUE:       'BAD_VALUE',
  ENFORCEMENT:     'ENFORCEMENT',
  NO_WEIGHT:       'NO_WEIGHT',
  BAD_WEIGHT:      'BAD_WEIGHT',
};

function parseNoSyncValue(text, days, periods) {
  return parseSlotCells(text, days, periods);
}

function deriveNoSyncRules(model) {
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const RT = CS.RT.NO_SYNC;
  const TT = CS.TARGET_TYPE_VOCAB;
  const HARD = CS.ENFORCEMENT_LEVELS[0];
  const WEIGHTED = CS.ENFORCEMENT_LEVELS[1];
  const DISABLED = CS.ENFORCEMENT_DISABLED_LEGACY;
  const R = NO_SYNC_REASONS;
  const days = (model && model.settings && model.settings.days) || 5;
  const periods = (model && model.settings && model.settings.periods) || 7;

  const out = { pairs: [], invalid: [], off: 0 };
  const rules = (model && model.constraints && model.constraints.rules) || [];
  const byShort = (model && model.civilIdByShortName) || {};
  const byKey = {};
  const text = function (v) { return (v === null || v === undefined) ? '' : String(v).trim(); };

  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (text(r.ruleType) !== RT) continue;
    if (text(r.enabled) !== CONSTANTS.YES) continue;
    const enf = text(r.enforcement);
    if (enf === DISABLED) continue;
    const target = text(r.target), partner = text(r.pattern);
    const bad = function (reason) {
      out.invalid.push({ rowNumber: r.rowNumber, target: target, partner: partner, reason: reason,
                         value: (r.value === null || r.value === undefined) ? '' : String(r.value) });
    };
    if (text(r.targetType) !== TT[0]) { bad(R.TARGET_TYPE); continue; }
    const a = byShort[target];
    if (a === undefined) { bad(R.UNKNOWN_TARGET); continue; }
    const b = byShort[partner];
    if (partner === '' || b === undefined) { bad(R.UNKNOWN_PARTNER); continue; }
    if (String(a) === String(b)) { bad(R.SAME_TEACHER); continue; }
    if (text(r.value) === '' && Object.prototype.toString.call(r.value) !== '[object Date]') { bad(R.EMPTY_VALUE); continue; }
    const pv = parseNoSyncValue(r.value, days, periods);
    if (pv.count === 0 || pv.unknown.length > 0) { bad(R.BAD_VALUE); continue; }
    if (enf !== HARD && enf !== WEIGHTED) { bad(R.ENFORCEMENT); continue; }
    let w = null;
    if (enf === WEIGHTED) {
      if (text(r.weight) === '') { bad(R.NO_WEIGHT); continue; }
      w = Number(r.weight);
      if (isNaN(w) || w < 0) { bad(R.BAD_WEIGHT); continue; }
    }
    if (w === 0) { out.off++; continue; }

    const sa = String(a), sb = String(b);
    const key = sa < sb ? sa + '|' + sb : sb + '|' + sa;
    let P = byKey[key];
    if (!P) {
      P = { a: sa < sb ? sa : sb, b: sa < sb ? sb : sa,
            aName: sa < sb ? target : partner, bName: sa < sb ? partner : target, cells: {}, rows: {} };
      byKey[key] = P;
      out.pairs.push(P);
    }
    P.rows[r.rowNumber] = true;
    const ds = Object.keys(pv.cells);
    for (let x = 0; x < ds.length; x++) {
      const d = Number(ds[x]);
      const ps = Object.keys(pv.cells[d]);
      for (let y = 0; y < ps.length; y++) {
        const p = Number(ps[y]);
        if (!P.cells[d]) P.cells[d] = {};
        const prev = P.cells[d][p];
        const cur = { hard: enf === HARD, weight: w, rowNumber: r.rowNumber };

        if (!prev || (cur.hard && !prev.hard) || (!cur.hard && !prev.hard && cur.weight > prev.weight)) {
          P.cells[d][p] = cur;
        }
      }
    }
  }
  return out;
}

function noSyncImpossiblePairs(model, derived) {
  const days = model.settings.days, periods = model.settings.periods;
  const slots = days * periods;
  const loadOf = {};
  (model.teachers || []).forEach(function (t) {
    loadOf[String(t.civilId)] = (typeof t.requiredLoad === 'number') ? t.requiredLoad : (Number(t.weeklyLoad) || 0);
  });
  const out = [];
  for (let i = 0; i < derived.pairs.length; i++) {
    const P = derived.pairs[i];
    let hard = 0;
    Object.keys(P.cells).forEach(function (d) {
      Object.keys(P.cells[d]).forEach(function (p) { if (P.cells[d][p].hard) hard++; });
    });
    if (hard < slots) continue;
    const la = loadOf[P.a] || 0, lb = loadOf[P.b] || 0;
    if (la + lb > slots) {
      out.push({ aName: P.aName, bName: P.bName, loadA: la, loadB: lb, slots: slots,
                 rows: Object.keys(P.rows).join('، ') });
    }
  }
  return out;
}

function buildNoSyncContext(derived, weights) {
  const byCivilId = {};
  for (let i = 0; i < derived.pairs.length; i++) {
    (byCivilId[derived.pairs[i].a] = byCivilId[derived.pairs[i].a] || []).push(i);
    (byCivilId[derived.pairs[i].b] = byCivilId[derived.pairs[i].b] || []).push(i);
  }
  return {
    active: derived.pairs.length > 0,
    pairs: derived.pairs,
    byCivilId: byCivilId,
    wHard: Number((weights || {}).BROKEN_NO_SYNC_HARD) || 0,
  };
}

const NO_SYNC_TYPES = { HARD: 'BROKEN_NO_SYNC_HARD', SOFT: 'BROKEN_NO_SYNC' };

function _noSyncCellCost(ns, spec) {
  return spec.hard ? ns.wHard : spec.weight;
}

function _noSyncPairEval(state, ctx, P) {
  const ns = ctx.noSync;
  const out = [];
  const ds = Object.keys(P.cells);
  for (let i = 0; i < ds.length; i++) {
    const d = Number(ds[i]);
    const ps = Object.keys(P.cells[d]);
    for (let j = 0; j < ps.length; j++) {
      const p = Number(ps[j]);
      const ca = state.getTeacherCell(P.a, d, p);
      if (typeof ca !== 'string' || ca.length === 0) continue;
      const cb = state.getTeacherCell(P.b, d, p);
      if (typeof cb !== 'string' || cb.length === 0) continue;
      const spec = P.cells[d][p];
      out.push({ day: d, period: p, cost: _noSyncCellCost(ns, spec), hard: spec.hard,
                 rowNumber: spec.rowNumber, classA: ca, classB: cb });
    }
  }
  return out;
}

function _noSyncPairPenalty(state, ctx, P) {
  const ev = _noSyncPairEval(state, ctx, P);
  let s = 0;
  for (let i = 0; i < ev.length; i++) s += ev[i].cost;
  return s;
}

function _noSyncPenaltyFor(state, ctx, civilIds) {
  const ns = ctx && ctx.noSync;
  if (!ns || !ns.active) return 0;
  const seen = {};
  let pen = 0;
  for (let i = 0; i < civilIds.length; i++) {
    const idx = ns.byCivilId[civilIds[i]];
    if (!idx) continue;
    for (let k = 0; k < idx.length; k++) {
      if (seen[idx[k]]) continue;
      seen[idx[k]] = true;
      pen += _noSyncPairPenalty(state, ctx, ns.pairs[idx[k]]);
    }
  }
  return pen;
}

function _noSyncTotal(state, ctx) {
  const out = { count: 0, penalty: 0, byType: {} };
  const ns = ctx && ctx.noSync;
  if (!ns || !ns.active) return out;
  for (let i = 0; i < ns.pairs.length; i++) {
    const ev = _noSyncPairEval(state, ctx, ns.pairs[i]);
    for (let j = 0; j < ev.length; j++) {
      const type = ev[j].hard ? NO_SYNC_TYPES.HARD : NO_SYNC_TYPES.SOFT;
      out.count++;
      out.penalty += ev[j].cost;
      const b = out.byType[type] || (out.byType[type] = { count: 0, penalty: 0 });
      b.count++;
      b.penalty += ev[j].cost;
    }
  }
  return out;
}

function _noSyncAnchors(e) {
  return [{ classId: e.classA, day: e.day, period: e.period },
          { classId: e.classB, day: e.day, period: e.period }];
}

function _noSyncBuilderCost(state, ctx, cid, day, period) {
  const ns = ctx && ctx.noSync;
  if (!ns || !ns.active) return 0;
  const idx = ns.byCivilId[String(cid)];
  if (!idx) return 0;
  let c = 0;
  for (let k = 0; k < idx.length; k++) {
    const P = ns.pairs[idx[k]];
    const spec = P.cells[day] && P.cells[day][period];
    if (!spec) continue;
    const other = (P.a === String(cid)) ? P.b : P.a;
    const oc = state.getTeacherCell(other, day, period);
    if (typeof oc === 'string' && oc.length > 0) c += _noSyncCellCost(ns, spec);
  }
  return c;
}
