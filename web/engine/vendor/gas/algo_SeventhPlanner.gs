

function _createMinCostFlow(n) {
  const head = new Array(n).fill(-1);
  const edges = [];
  const addEdge = function (u, v, cap, cost) {
    edges.push({ to: v, cap: cap, cost: cost, next: head[u] }); head[u] = edges.length - 1;
    edges.push({ to: u, cap: 0, cost: -cost, next: head[v] }); head[v] = edges.length - 1;
    return edges.length - 2;
  };
  const run = function (s, t, maxFlow) {
    let flow = 0, cost = 0;
    const INF = Number.MAX_SAFE_INTEGER;
    while (flow < maxFlow) {
      const dist = new Array(n).fill(INF);
      const inQ = new Array(n).fill(false);
      const prevE = new Array(n).fill(-1);
      const queue = [s]; dist[s] = 0; inQ[s] = true;
      let qi = 0;
      while (qi < queue.length) {
        const u = queue[qi++]; inQ[u] = false;
        for (let e = head[u]; e !== -1; e = edges[e].next) {
          const ed = edges[e];
          if (ed.cap > 0 && dist[u] + ed.cost < dist[ed.to]) {
            dist[ed.to] = dist[u] + ed.cost;
            prevE[ed.to] = e;
            if (!inQ[ed.to]) { inQ[ed.to] = true; queue.push(ed.to); }
          }
        }
      }
      if (dist[t] === INF) break;

      let aug = maxFlow - flow;
      for (let v = t; v !== s; v = edges[prevE[v] ^ 1].to) aug = Math.min(aug, edges[prevE[v]].cap);
      for (let v = t; v !== s; v = edges[prevE[v] ^ 1].to) {
        edges[prevE[v]].cap -= aug;
        edges[prevE[v] ^ 1].cap += aug;
      }
      flow += aug;
      cost += aug * dist[t];
    }
    return { flow: flow, cost: cost };
  };
  return { addEdge: addEdge, run: run, edges: edges };
}

function _seventhRemainingCap(state, ctx, cid) {
  const t = ctx.teacherByCivilId[cid];
  const capOv = ctx.lastCapByTeacher[cid];
  let cap = (typeof capOv === 'number') ? capOv : ctx.params.lastHard;
  if (!_lastCapGoverns(ctx, cid)) {
    if (t && t.isWingSupervisor === true) cap = Math.min(cap, ctx.params.lastSupervisorMax);
    if (ctx.adminAvoidLast && t && t.category === ctx.adminCategoryName) cap = 0;
    if (t && isHeadOfDepartment(t)) cap = 0;
  }
  return Math.max(0, cap - state.getLastPeriodCount(cid));
}

function _seventhSpreadCost(ctx, g, day, days) {
  if (typeof g._spreadIdx !== 'number' || days <= 0) return 0;
  return (((day - g._spreadIdx) % days) + days) % days;
}

function _assignSpreadIndices(ctx, groupsByClass) {
  const capBySubjectKey = ctx.capacityBySubjectKey || {};
  const bySubject = {};
  const classIds = Object.keys(groupsByClass).sort();
  for (let c = 0; c < classIds.length; c++) {
    const gs = groupsByClass[classIds[c]];
    for (let j = 0; j < gs.length; j++) {
      const g = gs[j];
      if (typeof capBySubjectKey[g.subjectKey] !== 'number') continue;
      if (!bySubject[g.subjectKey]) bySubject[g.subjectKey] = [];
      bySubject[g.subjectKey].push(g);
    }
  }
  const keys = Object.keys(bySubject).sort();
  for (let k = 0; k < keys.length; k++) {
    const list = bySubject[keys[k]];
    list.sort(function (a, b) {
      return a.classId < b.classId ? -1 : (a.classId > b.classId ? 1 : 0);
    });
    for (let i = 0; i < list.length; i++) list[i]._spreadIdx = i;
  }
}

function _seventhUnitCost(ctx, cid, k) {

  return _seventhLadderCost(ctx, cid, k) + _lastSoftPenalty(ctx, cid, k) - _lastSoftPenalty(ctx, cid, k - 1);
}

function _seventhLadderCost(ctx, cid, k) {
  const t = ctx.teacherByCivilId[cid];
  const preferred = _isPriorityDept(ctx, t) || _seventhExempt(ctx, cid);

  if (k < ctx.params.lastAllowed) {

    if (preferred) return 0;
    const w = (ctx.weights && typeof ctx.weights.W_SEVENTH_PRIORITY_FIRST === 'number')
      ? ctx.weights.W_SEVENTH_PRIORITY_FIRST : 0;
    return w;
  }
  if (preferred) return 0;
  return _np2lWeight(cid, ctx);
}

function _seventhTrimPlan(plan, state, ctx, lastIdx) {
  const sorted = plan.slice().sort(function (a, b) {
    return (a.cost - b.cost) || (a.day - b.day) || (a.classId < b.classId ? -1 : (a.classId > b.classId ? 1 : 0));
  });
  const usedByGk = {}, lastBySd = {}, prevBySd = {};
  const caps = ctx.capacityBySubjectKey || {};
  const out = [];
  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i];
    const perUnit = p.block ? 2 : 1;
    const allowed = Math.floor(p.group.remaining / perUnit);
    if ((usedByGk[p.gk] || 0) >= allowed) continue;
    const cap = caps[p.group.subjectKey];
    const sd = p.group.subjectKey + '#' + p.day;
    if (typeof cap === 'number') {
      const roomLast = Math.max(0, cap - state.getLabCount(p.group.subjectKey, p.day, lastIdx));
      if ((lastBySd[sd] || 0) >= roomLast) continue;
      if (p.block && lastIdx >= 1) {
        const roomPrev = Math.max(0, cap - state.getLabCount(p.group.subjectKey, p.day, lastIdx - 1));
        if ((prevBySd[sd] || 0) >= roomPrev) continue;
      }
      lastBySd[sd] = (lastBySd[sd] || 0) + 1;
      if (p.block) prevBySd[sd] = (prevBySd[sd] || 0) + 1;
    }
    usedByGk[p.gk] = (usedByGk[p.gk] || 0) + 1;
    out.push(p);
  }
  return out;
}

function planSeventhLayer(state, ctx, groups) {
  const lastIdx = ctx.lastIdx;
  const days = ctx.days;

  const classIds = state.getDimensions().classIds;
  const slots = [];
  for (let c = 0; c < classIds.length; c++) {
    for (let d = 0; d < days; d++) {
      if (state.isClassFree(classIds[c], d, lastIdx)) slots.push({ classId: classIds[c], day: d });
    }
  }

  const groupsByClass = {};
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    if (g.remaining <= 0) continue;
    if (ctx.bannedLastSubjectKeys[g.subjectKey]) continue;

    const isBlock = !!(ctx.consecutiveSubjects || {})[g.subjectKey];
    if (isBlock && (g.remaining < 2 || lastIdx < 1)) continue;
    g._seventhBlock = isBlock;
    if (!groupsByClass[g.classId]) groupsByClass[g.classId] = [];
    groupsByClass[g.classId].push(g);
  }

  _assignSpreadIndices(ctx, groupsByClass);

  const teacherNode = {};
  const teacherDayNode = {};
  let n = 2 + slots.length;
  const slotNode = function (i) { return 2 + i; };
  const cids = [];
  const remainingCap = {};
  const candidateEdges = [];
  const pending = [];

  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    const gs = groupsByClass[s.classId] || [];
    for (let j = 0; j < gs.length; j++) {
      const g = gs[j];
      const cid = String(g.civilId);
      if (!(cid in remainingCap)) {
        remainingCap[cid] = _seventhRemainingCap(state, ctx, cid);
        if (remainingCap[cid] > 0) { teacherNode[cid] = n++; cids.push(cid); }
      }
      if (remainingCap[cid] <= 0) continue;
      if (!state.isTeacherFree(cid, s.day, lastIdx)) continue;
      if (isCellBlockedFor(ctx.teacherBlocks, cid, s.day, lastIdx)) continue;
      if (g._seventhBlock) {

        if (!state.isClassFree(s.classId, s.day, lastIdx - 1)) continue;
        if (!state.isTeacherFree(cid, s.day, lastIdx - 1)) continue;
        if (isCellBlockedFor(ctx.teacherBlocks, cid, s.day, lastIdx - 1)) continue;
      } else if (state.getSubjectDayCount(s.classId, g.subjectKey, s.day) >= g.dailyCap) continue;
      const tdKey = cid + '#' + s.day;
      if (!(tdKey in teacherDayNode)) teacherDayNode[tdKey] = n++;

      const tailBonus = ctx.tailSubjectKeys && ctx.tailSubjectKeys[g.subjectKey] &&
        !isHeadOfDepartment(ctx.teacherByCivilId[cid] || {});
      pending.push({ slotIdx: i, tdNode: teacherDayNode[tdKey], group: g,
        cost: _seventhSpreadCost(ctx, g, s.day, days) + (tailBonus ? 0 : days) });
    }
  }

  const links = ctx.seventhLinks || [];
  let bias = {};
  let best = null;
  let plan = [], filled = {}, supplyFree = 0, supplyTotal = 0, res = { flow: 0, cost: 0 };
  let excluded = {};

  let quotaExcl = {};
  let capExcl = {};

  const MAX_ITER = 60;
  let pruned = 0;
  for (let linkRound = 0; linkRound < (links.length > 0 ? 4 : 1); linkRound++) {
    excluded = {}; quotaExcl = {}; capExcl = {};
    for (let iter = 0; iter < MAX_ITER; iter++) {
      const net = _createMinCostFlow(n);
      candidateEdges.length = 0;
      for (let i = 0; i < slots.length; i++) net.addEdge(0, slotNode(i), 1, 0);
      for (let k = 0; k < pending.length; k++) {
        const p = pending[k];
        const gk = p.group.classId + '|' + p.group.subjectKey + '|' + String(p.group.civilId);
        if (excluded[gk + '#' + slots[p.slotIdx].day]) continue;
        const e = net.addEdge(slotNode(p.slotIdx), p.tdNode, 1, p.cost || 0);

        candidateEdges.push({ edge: e, slotIdx: p.slotIdx, group: p.group, gk: gk, cost: p.cost || 0 });
      }
      const tdKeys = Object.keys(teacherDayNode);
      for (let k = 0; k < tdKeys.length; k++) {
        const cid = tdKeys[k].split('#')[0];
        net.addEdge(teacherDayNode[tdKeys[k]], teacherNode[cid], 1, bias[tdKeys[k]] || 0);
      }
      supplyFree = 0; supplyTotal = 0;
      for (let k = 0; k < cids.length; k++) {
        const cid = cids[k];
        const already = state.getLastPeriodCount(cid);

        let prevCost = 0;
        for (let u = 1; u <= remainingCap[cid]; u++) {
          const cost = Math.max(prevCost, _seventhUnitCost(ctx, cid, already + u));
          prevCost = cost;
          net.addEdge(teacherNode[cid], 1, 1, cost);
          supplyTotal++;
          if (cost === 0) supplyFree++;
        }
      }

      res = net.run(0, 1, slots.length);

      plan = []; filled = {};
      const perGroup = {};
      for (let k = 0; k < candidateEdges.length; k++) {
        const ce = candidateEdges[k];
        if (net.edges[ce.edge].cap === 0) {
          plan.push({ classId: slots[ce.slotIdx].classId, day: slots[ce.slotIdx].day, group: ce.group, gk: ce.gk, block: !!ce.group._seventhBlock,
            slotIdx: ce.slotIdx, cost: ce.cost });
          filled[ce.slotIdx] = true;
          if (!perGroup[ce.gk]) perGroup[ce.gk] = [];
          perGroup[ce.gk].push({ day: slots[ce.slotIdx].day, cost: ce.cost });
        }
      }
      pruned = 0;
      const gks = Object.keys(perGroup);
      for (let k = 0; k < gks.length; k++) {
        const gk = gks[k];

        const days = perGroup[gk].slice()
          .sort(function (a, b) { return (a.cost - b.cost) || (a.day - b.day); })
          .map(function (x) { return x.day; });
        const g0 = plan.filter(function (x) { return x.gk === gk; })[0].group;
        const perUnit = g0._seventhBlock ? 2 : 1;
        const allowed = Math.floor(g0.remaining / perUnit);
        for (let j = allowed; j < days.length; j++) {
          const qk = gk + '#' + days[j];
          excluded[qk] = true;
          (quotaExcl[gk] || (quotaExcl[gk] = [])).push(qk);
          pruned++;
        }
      }

      const capBySubjectKey = ctx.capacityBySubjectKey || {};
      const bySubjectDay = {};
      for (let k = 0; k < plan.length; k++) {
        const p = plan[k];
        if (typeof capBySubjectKey[p.group.subjectKey] !== 'number') continue;
        const sdKey = p.group.subjectKey + '#' + p.day;
        if (!bySubjectDay[sdKey]) bySubjectDay[sdKey] = [];
        bySubjectDay[sdKey].push(p);
      }
      const sdKeys = Object.keys(bySubjectDay).sort();
      for (let k = 0; k < sdKeys.length; k++) {
        const units = bySubjectDay[sdKeys[k]];
        const sKey = units[0].group.subjectKey;
        const d = units[0].day;
        const cap = capBySubjectKey[sKey];
        const roomLast = Math.max(0, cap - state.getLabCount(sKey, d, lastIdx));
        const roomPrev = (lastIdx >= 1)
          ? Math.max(0, cap - state.getLabCount(sKey, d, lastIdx - 1)) : units.length;

        const daysLeft = function (gk) {
          let n = 0;
          for (let dd = 0; dd < days; dd++) if (!excluded[gk + '#' + dd]) n++;
          return n;
        };
        units.sort(function (a, b) {
          const da = daysLeft(a.gk), db = daysLeft(b.gk);
          if (da !== db) return da - db;
          return a.classId < b.classId ? -1 : (a.classId > b.classId ? 1 : 0);
        });
        let kept = 0, keptBlocks = 0;
        for (let j = 0; j < units.length; j++) {
          const u = units[j];
          const fitsLast = kept < roomLast;
          const fitsPrev = !u.block || keptBlocks < roomPrev;
          if (fitsLast && fitsPrev) { kept++; if (u.block) keptBlocks++; continue; }

          excluded[u.gk + '#' + d] = true;
          capExcl[u.gk + '#' + d] = true;
          pruned++;

          const qs = quotaExcl[u.gk] || [];
          for (let q = 0; q < qs.length; q++) if (!capExcl[qs[q]]) delete excluded[qs[q]];
          quotaExcl[u.gk] = [];
        }
      }

      if (pruned === 0) break;
    }
    if (pruned > 0) {
      plan = _seventhTrimPlan(plan, state, ctx, lastIdx);
      filled = {};
      for (let k = 0; k < plan.length; k++) filled[plan[k].slotIdx] = true;
      Logger.log('⚠ SEVENTH_PLAN: بلغ سقف التكرارات (' + MAX_ITER + ') والتقليم جارٍ — قُصّت الخطّة ' +
        'على نصاب المجموعات وسعة القاعات (' + plan.length + ' وحدة). أبلِغ عن النموذج.');
    }

    if (links.length === 0) break;
    const daysByCid = {};
    const mark = function (cid, d) {
      if (!daysByCid[cid]) daysByCid[cid] = new Array(days).fill(false);
      daysByCid[cid][d] = true;
    };
    for (let i = 0; i < links.length; i++) {
      const pair = [links[i].a, links[i].b];
      for (let s = 0; s < 2; s++) {
        for (let d = 0; d < days; d++) {
          const c = state.getTeacherCell(pair[s], d, lastIdx);
          if (typeof c === 'string' && c.length > 0) mark(pair[s], d);
        }
      }
    }
    for (let k = 0; k < plan.length; k++) mark(String(plan[k].group.civilId), plan[k].day);
    const nextBias = _seventhLinkBias(ctx, daysByCid);
    const same = JSON.stringify(nextBias) === JSON.stringify(bias);
    let broken = 0, linkPen = 0;
    for (let i = 0; i < links.length; i++) {
      const fa = daysByCid[links[i].a] || [], fb = daysByCid[links[i].b] || [];
      let na = 0, nb = 0, both = 0;
      for (let d = 0; d < days; d++) { if (fa[d]) na++; if (fb[d]) nb++; if (fa[d] && fb[d]) both++; }
      broken += Math.min(na, nb) - both;
      linkPen += links[i].weight * (Math.min(na, nb) - both);
    }

    let biasPaid = 0;
    for (let k = 0; k < plan.length; k++) {
      biasPaid += bias[String(plan[k].group.civilId) + '#' + plan[k].day] || 0;
    }
    const trueCost = res.cost - biasPaid + linkPen;
    Logger.log('SEVENTH_LINK: جولة ' + (linkRound + 1) + ' — وحدات غير مربوطة في الخطّة=' +
      broken + '، الكلفة الحقيقيّة=' + trueCost + (same ? ' (استقرّ الانحياز)' : ''));
    if (!best || trueCost < best.trueCost) {
      best = { trueCost: trueCost, round: linkRound + 1, plan: plan, filled: filled,
        supplyFree: supplyFree, supplyTotal: supplyTotal, res: res, excluded: excluded,
        candidateEdges: candidateEdges.slice() };
    }
    if (same || broken === 0) break;
    bias = nextBias;
  }
  if (best && links.length > 0) {
    plan = best.plan; filled = best.filled; supplyFree = best.supplyFree;
    supplyTotal = best.supplyTotal; res = best.res; excluded = best.excluded;
    candidateEdges.length = 0;
    for (let k = 0; k < best.candidateEdges.length; k++) candidateEdges.push(best.candidateEdges[k]);
    Logger.log('SEVENTH_LINK: اعتُمدت الجولة ' + best.round + ' (الأرخص حقيقةً).');
  }
  const unfilled = [];
  const candCount = {};
  for (let k = 0; k < candidateEdges.length; k++) candCount[candidateEdges[k].slotIdx] = (candCount[candidateEdges[k].slotIdx] || 0) + 1;
  for (let i = 0; i < slots.length; i++) {
    if (!filled[i]) unfilled.push({ classId: slots[i].classId, day: slots[i].day, candidates: candCount[i] || 0 });
  }

  if (ctx.tailSubjectKeys) {
    let tailPlanned = 0;
    const named = [];
    for (let i = 0; i < plan.length; i++) {
      if (!ctx.tailSubjectKeys[plan[i].group.subjectKey]) continue;
      tailPlanned++;
      named.push(plan[i].classId + '/' + plan[i].group.subjectKey +
        (plan[i].block ? ' (كتلة 6+7)' : ' (مفردة 7)'));
    }
    Logger.log('TAIL_SUBJECTS: نالت طبقةَ السابعة ' + tailPlanned + ' وحدةً من موادّ النشاط' +
      (named.length > 0 ? ' — ' + named.join(' · ') : ' (ولا واحدة!)'));

    const wonGk = {};
    for (let i = 0; i < plan.length; i++) wonGk[plan[i].gk] = true;
    const candDays = {}, excDays = {};
    for (let i = 0; i < pending.length; i++) {
      const g = pending[i].group;
      if (!ctx.tailSubjectKeys[g.subjectKey]) continue;
      const gk = g.classId + '|' + g.subjectKey + '|' + String(g.civilId);
      candDays[gk] = (candDays[gk] || 0) + 1;
      if (excluded[gk + '#' + slots[pending[i].slotIdx].day]) excDays[gk] = (excDays[gk] || 0) + 1;
    }
    const seenGk = {};
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      if (!ctx.tailSubjectKeys[g.subjectKey] || g.remaining <= 0) continue;
      const gk = g.classId + '|' + g.subjectKey + '|' + String(g.civilId);
      if (wonGk[gk] || seenGk[gk]) continue;
      seenGk[gk] = true;
      const cand = candDays[gk] || 0;
      const exc = excDays[gk] || 0;
      const why = (cand === 0) ? 'بلا ترشيح (سقفٌ صفر أو الذيل مشغول)'
        : (exc >= cand ? 'رُشِّحت ثمّ قُلّمت من كلّ أيّامها' : 'رُشِّحت ولم تفز بالمطابقة');
      Logger.log('TAIL_MISS: ' + g.classId + '/' + g.subjectKey +
        ' (معلّم ' + g.civilId + ') — أيّام مرشَّحة=' + cand +
        '، مقلَّمة=' + exc + ' ⟹ ' + why);
    }
  }

  return { plan: plan, unfilled: unfilled, demand: slots.length,
           supplyFree: supplyFree, supplyTotal: supplyTotal, cost: res.cost };
}

function _reserveSeventhLayer(state, ctx, groups, exceptions) {
  const res = planSeventhLayer(state, ctx, groups);
  for (let i = 0; i < res.plan.length; i++) {
    const p = res.plan[i];
    const slot = { kind: 'LESSON', subjectKey: p.group.subjectKey, civilId: String(p.group.civilId) };
    if (p.block) {
      state.place(p.classId, p.day, ctx.lastIdx - 1, slot);
      p.group.remaining--;
    }
    state.place(p.classId, p.day, ctx.lastIdx, slot);
    p.group.remaining--;
  }
  for (let i = 0; i < res.unfilled.length; i++) {
    const u = res.unfilled[i];
    exceptions.push({ type: 'SEVENTH_UNPLANNED', severity: 'STRUCTURAL',
      classId: u.classId, day: u.day, candidates: u.candidates });
  }
  Logger.log('تخطيط السابعة: مطلوب=' + res.demand + '، موضوع=' + res.plan.length +
    '، متعذّر=' + res.unfilled.length + '، عرضٌ مجّانيّ=' + res.supplyFree +
    '، عرضٌ كلّيّ=' + res.supplyTotal + '، كلفة=' + res.cost);
  return { placed: res.plan.length, unfilled: res.unfilled.length, demand: res.demand,
           supplyFree: res.supplyFree, supplyTotal: res.supplyTotal, cost: res.cost };
}
