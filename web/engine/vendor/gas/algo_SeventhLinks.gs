

const SEVENTH_LINK_REASONS = {
  TARGET_TYPE:     'TARGET_TYPE',
  UNKNOWN_TARGET:  'UNKNOWN_TARGET',
  NO_PARTNER:      'NO_PARTNER',
  UNKNOWN_PARTNER: 'UNKNOWN_PARTNER',
  SELF:            'SELF',
  ENFORCEMENT:     'ENFORCEMENT',
  NO_WEIGHT:       'NO_WEIGHT',
  BAD_WEIGHT:      'BAD_WEIGHT',
  DUPLICATE:       'DUPLICATE',
};

function deriveSeventhLinks(model) {
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const RT_LINK = CS.RT.SEVENTH_LINK;
  const TT = CS.TARGET_TYPE_VOCAB;
  const WEIGHTED = CS.ENFORCEMENT_LEVELS[1];
  const DISABLED = CS.ENFORCEMENT_DISABLED_LEGACY;
  const R = SEVENTH_LINK_REASONS;

  const out = { links: [], invalid: [], off: 0 };
  const rules = (model && model.constraints && model.constraints.rules) || [];
  const byShort = (model && model.civilIdByShortName) || {};
  const pairRow = {};

  const text = function (v) {
    return (v === null || v === undefined) ? '' : String(v).trim();
  };

  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (text(r.ruleType) !== RT_LINK) continue;
    if (text(r.enabled) !== CONSTANTS.YES) continue;
    const enf = text(r.enforcement);
    if (enf === DISABLED) continue;

    const target = text(r.target), value = text(r.value);
    const bad = function (reason, extra) {
      const rec = { rowNumber: r.rowNumber, target: target, value: value, reason: reason };
      if (extra) for (const k in extra) rec[k] = extra[k];
      out.invalid.push(rec);
    };

    if (text(r.targetType) !== TT[0]) { bad(R.TARGET_TYPE); continue; }
    const a = byShort[target];
    if (a === undefined) { bad(R.UNKNOWN_TARGET); continue; }
    if (value === '') { bad(R.NO_PARTNER); continue; }
    const b = byShort[value];
    if (b === undefined) { bad(R.UNKNOWN_PARTNER); continue; }
    if (String(a) === String(b)) { bad(R.SELF); continue; }
    if (enf !== WEIGHTED) { bad(R.ENFORCEMENT); continue; }

    const wRaw = r.weight;
    if (text(wRaw) === '') { bad(R.NO_WEIGHT); continue; }
    const w = Number(wRaw);
    if (isNaN(w) || w < 0) { bad(R.BAD_WEIGHT); continue; }

    const sa = String(a), sb = String(b);
    const key = (sa < sb) ? (sa + '|' + sb) : (sb + '|' + sa);
    if (pairRow[key] !== undefined) { bad(R.DUPLICATE, { dupRow: pairRow[key] }); continue; }
    pairRow[key] = r.rowNumber;

    if (w === 0) { out.off++; continue; }
    out.links.push({ a: sa, b: sb, weight: w, rowNumber: r.rowNumber,
      aName: target, bName: value });
  }
  return out;
}

function indexSeventhLinks(links) {
  const by = {};
  for (let i = 0; i < links.length; i++) {
    (by[links[i].a] = by[links[i].a] || []).push(i);
    (by[links[i].b] = by[links[i].b] || []).push(i);
  }
  return by;
}

function _seventhDayFlags(state, ctx, cid) {
  const flags = new Array(ctx.days);
  for (let d = 0; d < ctx.days; d++) {
    const c = state.getTeacherCell(cid, d, ctx.lastIdx);
    flags[d] = (typeof c === 'string' && c.length > 0);
  }
  return flags;
}

function _seventhLinkMismatch(state, ctx, link) {
  const fa = _seventhDayFlags(state, ctx, link.a);
  const fb = _seventhDayFlags(state, ctx, link.b);
  let na = 0, nb = 0, both = 0;
  for (let d = 0; d < ctx.days; d++) {
    if (fa[d]) na++;
    if (fb[d]) nb++;
    if (fa[d] && fb[d]) both++;
  }
  return Math.min(na, nb) - both;
}

function _seventhLinksPenaltyFor(state, ctx, civilIds) {
  const links = ctx.seventhLinks || [];
  if (links.length === 0) return 0;
  const by = ctx.seventhLinksByCivilId || {};
  const seen = {};
  let pen = 0;
  for (let i = 0; i < civilIds.length; i++) {
    const idx = by[civilIds[i]];
    if (!idx) continue;
    for (let k = 0; k < idx.length; k++) {
      if (seen[idx[k]]) continue;
      seen[idx[k]] = true;
      const L = links[idx[k]];
      pen += L.weight * _seventhLinkMismatch(state, ctx, L);
    }
  }
  return pen;
}

function _seventhLinksTotal(state, ctx) {
  const links = ctx.seventhLinks || [];
  let count = 0, penalty = 0;
  for (let i = 0; i < links.length; i++) {
    const n = _seventhLinkMismatch(state, ctx, links[i]);
    if (n <= 0) continue;
    count += n;
    penalty += n * links[i].weight;
  }
  return { count: count, penalty: penalty };
}

function _seventhLinkAnchors(state, ctx, link) {
  const fa = _seventhDayFlags(state, ctx, link.a);
  const fb = _seventhDayFlags(state, ctx, link.b);
  const out = [];
  const sides = [[link.a, fa, fb], [link.b, fb, fa]];
  for (let s = 0; s < sides.length; s++) {
    const cid = sides[s][0], mine = sides[s][1], other = sides[s][2];
    for (let d = 0; d < ctx.days; d++) {
      if (mine[d] && !other[d]) {
        out.push({ classId: state.getTeacherCell(cid, d, ctx.lastIdx), day: d, period: ctx.lastIdx });
      } else if (other[d] && !mine[d]) {
        for (let p = 0; p < ctx.lastIdx; p++) {
          const tc = state.getTeacherCell(cid, d, p);
          if (typeof tc === 'string' && tc.length > 0) out.push({ classId: tc, day: d, period: p });
        }
      }
    }
  }
  return out;
}

function _seventhLinkBias(ctx, daysByCid) {
  const links = ctx.seventhLinks || [];
  const bias = {};
  const count = function (flags) {
    let n = 0;
    for (let d = 0; d < ctx.days; d++) if (flags && flags[d]) n++;
    return n;
  };
  for (let i = 0; i < links.length; i++) {
    const L = links[i];
    const fa = daysByCid[L.a] || [], fb = daysByCid[L.b] || [];
    const na = count(fa), nb = count(fb);
    const follower = (na <= nb) ? L.a : L.b;
    const leaderDays = (follower === L.a) ? fb : fa;
    if (count(leaderDays) === 0) continue;
    for (let d = 0; d < ctx.days; d++) {
      if (leaderDays[d]) continue;
      const k = follower + '#' + d;
      bias[k] = (bias[k] || 0) + L.weight;
    }
  }
  return bias;
}
