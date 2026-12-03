

function freeDayRuleOf(ctx, cid) {
  const tb = ctx && ctx.teacherBlocks;
  const b = (tb && tb.byCivilId) ? tb.byCivilId[String(cid)] : null;
  if (!b) return null;
  const hasFixed = !!b.freeDays && Object.keys(b.freeDays).length > 0;
  if (!hasFixed && !b.absoluteFree) return null;

  let softFixed = null;
  if (hasFixed && b.freeDaysSoft) {
    Object.keys(b.freeDaysSoft).forEach(function (d) {
      if (b.freeDaysHard && b.freeDaysHard[d]) return;
      if (!softFixed) softFixed = {};
      softFixed[d] = true;
    });
  }
  return { fixed: hasFixed ? b.freeDays : null, absolute: !!b.absoluteFree, rowNumber: b.freeDaysRow || 0,
           softW: (b.absoluteFree && typeof b.absoluteFreeW === 'number') ? b.absoluteFreeW : null,
           softFixed: softFixed };
}

function hasFreeDayRule(ctx, cid) {
  return freeDayRuleOf(ctx, cid) !== null;
}

function freeDayHasHard(ctx, cid) {
  const r = freeDayRuleOf(ctx, cid);
  if (!r) return false;
  if (r.absolute && r.softW === null) return true;
  if (r.fixed) {
    const ds = Object.keys(r.fixed);
    for (let i = 0; i < ds.length; i++) if (!(r.softFixed && r.softFixed[ds[i]])) return true;
  }
  return false;
}

function _freeDayLessons(state, ctx, cid, d) {
  let n = 0;
  for (let p = 0; p < ctx.periods; p++) {
    const tc = state.getTeacherCell(cid, d, p);
    if (typeof tc === 'string' && tc.length > 0) n++;
  }
  return n;
}

function freeDayFixedExempt(state, ctx, r, cid, d) {
  if (!r || !r.fixed || !r.fixed[d]) return false;
  if (!(r.softFixed && r.softFixed[d])) return true;
  return _freeDayLessons(state, ctx, cid, Number(d)) === 0;
}

function freeDayAbsoluteExempt(state, ctx, r, cid) {
  if (!r || !r.absolute) return false;
  if (r.softW === null) return true;
  for (let d = 0; d < ctx.days; d++) if (_freeDayLessons(state, ctx, cid, d) === 0) return true;
  return false;
}

function freeDaySoftAchieved(state, ctx, cid) {
  const r = freeDayRuleOf(ctx, cid);
  if (!r || freeDayHasHard(ctx, cid)) return false;
  if (r.absolute && freeDayAbsoluteExempt(state, ctx, r, cid)) return true;
  if (r.softFixed) {
    const ds = Object.keys(r.softFixed);
    for (let i = 0; i < ds.length; i++) if (_freeDayLessons(state, ctx, cid, Number(ds[i])) === 0) return true;
  }
  return false;
}

function softFreeClassSubjectIndex(map) {
  const out = {};
  Object.keys(map || {}).sort().forEach(function (k) {
    const e = map[k];
    if (!e || (e.softW === null && !e.softFixed)) return;
    (out[e.civilId] = out[e.civilId] || []).push(k);
  });
  return out;
}

function buildFreeDayClassSubjectMap(model, ctx) {
  const out = {};
  const as = (model && model.assignments) || [];
  const byShort = (model && model.civilIdByShortName) || {};
  for (let i = 0; i < as.length; i++) {
    const cid = byShort[as[i].teacherShortName];
    if (cid === undefined) continue;
    const r = freeDayRuleOf(ctx, cid);
    if (r) out[as[i].className + '|' + as[i].subjectKey] =
      { fixed: r.fixed, absolute: r.absolute, rowNumber: r.rowNumber, civilId: String(cid),
        softW: r.softW, softFixed: r.softFixed };
  }
  return out;
}

function floorMissDays(state, ctx, classId, subjectKey, fl) {
  const fd = (ctx.freeDayByClassSubject || {})[classId + '|' + subjectKey] || null;
  const miss = [];
  for (let d = 0; d < ctx.days; d++) {

    if (fd && fd.fixed && fd.fixed[d] && freeDayFixedExempt(state, ctx, fd, fd.civilId, d)) continue;
    if (state.getSubjectDayCount(classId, subjectKey, d) < fl) miss.push(d);
  }
  if (fd && fd.absolute && miss.length > 0 && freeDayAbsoluteExempt(state, ctx, fd, fd.civilId)) {

    let drop = 0;
    const cid = fd.civilId;
    if (cid !== undefined) {
      const ev = _absoluteFreeEval(state, ctx, cid);
      if (ev) { const k = miss.indexOf(ev.bestDay); if (k >= 0) drop = k; }
    }
    miss.splice(drop, 1);
  }
  return miss;
}

function _absoluteFreeEval(state, ctx, cid) {
  const r = freeDayRuleOf(ctx, cid);
  if (!r || !r.absolute) return null;
  const loads = [];
  let best = Infinity, bestDay = 0;
  for (let d = 0; d < ctx.days; d++) {
    let n = 0;
    for (let p = 0; p < ctx.periods; p++) {
      const tc = state.getTeacherCell(cid, d, p);
      if (typeof tc === 'string' && tc.length > 0) n++;
    }
    loads.push(n);
    if (n < best) { best = n; bestDay = d; }
  }

  const soft = (r.softW !== null);
  const w = soft ? r.softW : (Number((ctx.weights || {}).BROKEN_FREE_DAY_HARD) || 0);
  return { lessons: best, bestDay: bestDay, loads: loads, penalty: best * w, rowNumber: r.rowNumber,
           soft: soft, weight: w, type: soft ? 'BROKEN_FREE_DAY' : 'BROKEN_FREE_DAY_HARD' };
}

function _absoluteFreePenalty(state, ctx, cid) {
  const ev = _absoluteFreeEval(state, ctx, cid);
  return ev ? ev.penalty : 0;
}

function _absoluteFreeCids(ctx) {
  const tb = ctx && ctx.teacherBlocks;
  if (!tb || !tb.byCivilId) return [];
  return Object.keys(tb.byCivilId).filter(function (c) { return tb.byCivilId[c].absoluteFree; }).sort();
}

function _absoluteFreeTotal(state, ctx) {
  const out = { count: 0, penalty: 0, soft: { count: 0, penalty: 0 } };
  const cids = _absoluteFreeCids(ctx);
  for (let i = 0; i < cids.length; i++) {
    const ev = _absoluteFreeEval(state, ctx, cids[i]);
    if (!ev || ev.lessons <= 0) continue;
    const bucket = ev.soft ? out.soft : out;
    bucket.count += ev.lessons;
    bucket.penalty += ev.penalty;
  }
  return out;
}

function _absoluteFreeAnchors(state, ctx, cid) {
  const ev = _absoluteFreeEval(state, ctx, cid);
  if (!ev || ev.lessons <= 0) return [];
  const out = [];
  for (let d = 0; d < ctx.days; d++) {
    if (ev.loads[d] !== ev.lessons) continue;
    for (let p = 0; p < ctx.periods; p++) {
      const tc = state.getTeacherCell(cid, d, p);
      if (typeof tc === 'string' && tc.length > 0) out.push({ classId: tc, day: d, period: p });
    }
  }
  return out;
}

function planAbsoluteFreeHints(state, ctx) {
  const out = {};

  const cids = _absoluteFreeCids(ctx).filter(function (c) { return ctx.teacherBlocks.byCivilId[c].absoluteFreeW === null; });
  if (cids.length === 0) return out;
  const tb = ctx.teacherBlocks.byCivilId;
  const freeCount = new Array(ctx.days).fill(0);
  Object.keys(tb).forEach(function (c) {
    const fd = tb[c].freeDays || {};
    Object.keys(fd).forEach(function (d) { if (Number(d) < ctx.days) freeCount[Number(d)]++; });
  });
  for (let i = 0; i < cids.length; i++) {
    const cid = cids[i];
    let best = -1, bestKey = null;
    for (let d = 0; d < ctx.days; d++) {
      let meeting = 0, occupied = 0;
      for (let p = 0; p < ctx.periods; p++) {
        const tc = state.getTeacherCell(cid, d, p);
        if (tc && typeof tc === 'object' && tc.kind === 'MEETING') meeting++;
        if (!state.isTeacherFree(cid, d, p)) occupied++;
      }
      const key = [meeting > 0 ? 1 : 0, freeCount[d], -occupied, d];
      let better = bestKey === null;
      for (let k = 0; !better && k < key.length; k++) {
        if (key[k] < bestKey[k]) { better = true; break; }
        if (key[k] > bestKey[k]) break;
      }
      if (better) { best = d; bestKey = key; }
    }
    out[cid] = best;
    freeCount[best]++;
  }
  return out;
}
