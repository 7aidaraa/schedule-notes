

function deriveTeacherBlocks(model) {
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const TT = CS.TARGET_TYPE_VOCAB;
  const RT_FREE_DAYS   = CS.RT.FREE_DAYS;
  const RT_PERIODS     = CS.RT.ALLOWED_PERIODS;
  const RT_MEETING_EX  = CS.RT.MEETING_EXEMPT;

  const RT_NO_PERIODS  = CS.RT.NO_PERIODS;
  const LEGACY         = CS.LEGACY_RULE_TYPES;
  const RT_PREFER      = CS.RT.PREFER_CONSEC;
  const RT_GOVT_EXEMPT = CS.RT.GOVT_EXEMPT;
  const DISABLED = CS.ENFORCEMENT_DISABLED_LEGACY;
  const SOFT = CS.ENFORCEMENT_LEVELS[1];

  const days    = model.settings.days;
  const periods = model.settings.periods;

  const out = { byCivilId: {}, unresolved: [], ineffective: [], warnings: [], preferConsecW: {},
                preferConsecLen: {}, preferConsecSrc: {} };
  const rules = (model.constraints && model.constraints.rules) || [];

  const ensure = function (cid) {
    if (!out.byCivilId[cid]) {
      out.byCivilId[cid] = {
        civilId: cid,
        shortName: model.shortNameByCivilId[cid] || cid,
        freeDays: {},

        freeDaysHard: {},
        freeDaysSoft: {},

        absoluteFree: false,

        absoluteFreeW: null,
        freeDaysRow: 0,
        periodsPerDay: periods,
        allowedPeriods: null,
        meetingExempt: false,
        blockedCells: 0,

        lessonCells: {},
        lessonBlockedCells: 0,

        softCells: {},
      };
    }
    return out.byCivilId[cid];
  };

  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    const rt = String(r.ruleType).trim();
    const isLegacy = Object.prototype.hasOwnProperty.call(LEGACY, rt);
    if (rt !== RT_FREE_DAYS && rt !== RT_PERIODS && rt !== RT_MEETING_EX &&
        rt !== RT_NO_PERIODS && rt !== RT_PREFER && rt !== RT_GOVT_EXEMPT &&
        !isLegacy) continue;
    if (String(r.enabled).trim() !== CONSTANTS.YES) continue;
    if (String(r.enforcement).trim() === DISABLED) continue;

    if (isLegacy) {

      out.ineffective.push({ rowNumber: r.rowNumber, ruleType: rt, target: r.target,
        value: '', legacyType: true, newType: LEGACY[rt].to });
      continue;
    }
    if (rt === RT_NO_PERIODS) {

      _tbAddNoPeriodsRule(model, r, periods, days, out, ensure);
      continue;
    }
    if (rt === RT_PREFER) {
      _tbAddPreferConsecWeight(model, r, out);
      continue;
    }
    if (rt === RT_GOVT_EXEMPT) {

      if (String(r.targetType).trim() === CS.TARGET_KEYS.TEACHER &&
          model.civilIdByShortName[r.target] === undefined) {
        out.unresolved.push({ rowNumber: r.rowNumber, ruleType: rt, target: r.target });
      }
      continue;
    }

    if (r.targetType !== TT[0]) {
      out.warnings.push('قواعد الحضور: نوع الهدف «' + r.targetType + '» غير مدعوم ' +
        'للقيد «' + rt + '» في الصفّ ' + r.rowNumber + ' — المدعوم «' + TT[0] +
        '» وحده. تجاهُل الصفّ.');
      continue;
    }

    const cid = model.civilIdByShortName[r.target];
    if (cid === undefined) {

      out.unresolved.push({ rowNumber: r.rowNumber, ruleType: rt, target: r.target });
      continue;
    }
    const slot = ensure(String(cid));

    if (rt === RT_MEETING_EX) {
      slot.meetingExempt = true;
      continue;
    }

    if (rt === RT_FREE_DAYS) {

      const lv = _tbRowLevel(r, ruleTypeSpec(rt));
      if (lv.bad) {
        out.ineffective.push({ rowNumber: r.rowNumber, ruleType: rt, target: r.target, value: String(r.value),
          badLevel: lv.bad === 'BAD_LEVEL', badWeight: lv.bad === 'BAD_WEIGHT', level: lv.level,
          weight: String(r.weight === undefined ? '' : r.weight) });
        continue;
      }
      if (lv.off) continue;
      const isAbs = isAbsoluteFreeValue(r.value);
      const hasFixed = Object.keys(slot.freeDays).length > 0;
      if ((isAbs && (hasFixed || slot.absoluteFree)) || (!isAbs && slot.absoluteFree)) {

        out.ineffective.push({ rowNumber: r.rowNumber, ruleType: rt, target: r.target,
          value: String(r.value), reason: 'ABSOLUTE_MIX' });
        continue;
      }
      if (isAbs) {
        slot.absoluteFree = true;
        slot.absoluteFreeW = lv.soft ? lv.w : null;
        slot.freeDaysRow = r.rowNumber;
        continue;
      }
      const parsed = parseMeetingDayNames(r.value);
      for (let u = 0; u < parsed.unknown.length; u++) {
        out.warnings.push('قواعد الحضور: اسم يومٍ مجهول «' + parsed.unknown[u] +
          '» في الصفّ ' + r.rowNumber + ' للمعلّم «' + slot.shortName + '» — أُسقِط.');
      }
      if (parsed.days.length === 0) {

        out.ineffective.push({ rowNumber: r.rowNumber, ruleType: rt,
          target: r.target, value: String(r.value) });
        continue;
      }
      for (let d = 0; d < parsed.days.length; d++) {
        const dd = parsed.days[d];
        if (dd >= days) continue;
        slot.freeDays[dd] = true;
        if (lv.soft) slot.freeDaysSoft[dd] = true; else slot.freeDaysHard[dd] = true;
        if (lv.soft) {

          if (!slot.softCells[dd]) slot.softCells[dd] = {};
          for (let pp = 0; pp < periods; pp++) {
            const prev = slot.softCells[dd][pp];
            if (!prev || prev.w < lv.w) slot.softCells[dd][pp] = { w: lv.w, row: r.rowNumber, rule: rt };
          }
          continue;
        }
        if (!slot.lessonCells[dd]) slot.lessonCells[dd] = {};
        for (let pp = 0; pp < periods; pp++) slot.lessonCells[dd][pp] = true;
      }
      if (!slot.freeDaysRow) slot.freeDaysRow = r.rowNumber;
      continue;
    }

    const win = parseAllowedPeriods(r.value, periods);
    for (let u = 0; u < win.unknown.length; u++) {
      out.warnings.push('قواعد الحضور: رمز حصّةٍ مجهول أو خارج المدى [1..' + periods +
        '] «' + win.unknown[u] + '» في الصفّ ' + r.rowNumber + ' للمعلّم «' +
        slot.shortName + '» — أُسقِط.');
    }
    if (win.periods.length === 0) {

      const dateCell = (win.unknown.length === 1 && win.unknown[0] === 'DATE_CELL');
      out.ineffective.push({ rowNumber: r.rowNumber, ruleType: rt,
        target: r.target, value: String(r.value), dateCell: dateCell });
      continue;
    }

    const fresh = {};
    for (let p = 0; p < win.periods.length; p++) {
      if (slot.allowedPeriods === null || slot.allowedPeriods[win.periods[p]]) {
        fresh[win.periods[p]] = true;
      }
    }
    if (Object.keys(fresh).length === 0) {
      out.warnings.push('قواعد الحضور: صفّا «' + rt + '» للمعلّم «' + slot.shortName +
        '» لا يتقاطعان (الصفّ ' + r.rowNumber + ') — أُبقيت النافذة السابقة.');
    } else {
      slot.allowedPeriods = fresh;
    }
  }

  const cids = Object.keys(out.byCivilId);
  for (let i = 0; i < cids.length; i++) {
    const b = out.byCivilId[cids[i]];
    let n = 0, nl = 0;
    for (let d = 0; d < days; d++) {
      for (let p = 0; p < periods; p++) {
        if (_tbAttendanceBlocked(b, d, p)) n++;
        else if (_tbLessonBlocked(b, d, p)) nl++;
      }
    }

    b.blockedCells = n;
    b.lessonBlockedCells = nl;

    b.softList = [];
    const sdk = Object.keys(b.softCells);
    for (let k = 0; k < sdk.length; k++) {
      const d = Number(sdk[k]); const row = b.softCells[sdk[k]];
      const spk = Object.keys(row);
      for (let q = 0; q < spk.length; q++) {
        const p = Number(spk[q]);
        if (_tbCellBlocked(b, d, p)) continue;
        b.softList.push({ day: d, period: p, w: row[spk[q]].w, row: row[spk[q]].row,
          rule: row[spk[q]].rule });
      }
    }
    b.softList.sort(function (x, y) { return (x.day - y.day) || (x.period - y.period); });
  }

  return out;
}

function _tbAddNoPeriodsRule(model, r, periods, days, out, ensure) {
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const TK = CS.TARGET_KEYS;
  const HARD = CS.ENFORCEMENT_LEVELS[0], SOFT = CS.ENFORCEMENT_LEVELS[1];
  const rt = String(r.ruleType).trim();
  const tt = String(r.targetType).trim();
  const spec = ruleTypeSpec(rt);

  let cids = [];
  if (tt === TK.TEACHER) {
    const cid = model.civilIdByShortName[r.target];
    if (cid === undefined) {

      out.unresolved.push({ rowNumber: r.rowNumber, ruleType: rt, target: r.target });
      return;
    }
    cids = [String(cid)];
  } else if (tt === TK.ROLE) {
    cids = civilIdsForRole(model.teachers, String(r.target).trim());
    if (cids.length === 0) {
      out.warnings.push('«' + rt + '»: الدور «' + r.target + '» في الصفّ ' + r.rowNumber +
        ' لا أعضاء له — لا أثر للصفّ.');
      return;
    }
  } else if (tt === TK.SUBJECT) {
    const name = String(r.target === null || r.target === undefined ? '' : r.target).trim();
    if (_tbSubjectKeyByName(name) === null) {
      out.unresolved.push({ rowNumber: r.rowNumber, ruleType: rt, target: r.target });
      return;
    }
    cids = civilIdsForSubject(model, name);
    if (cids.length === 0) {
      out.warnings.push('«' + rt + '»: المادّة «' + name + '» في الصفّ ' + r.rowNumber +
        ' لا معلّم لها في ورقة التوزيع — لا أثر للصفّ.');
      return;
    }
  } else {
    out.warnings.push('«' + rt + '»: نوع الهدف «' + tt + '» غير مدعوم في الصفّ ' + r.rowNumber +
      ' — المدعوم «' + ruleTypeTargets(rt).join('» أو «') + '». تجاهُل الصفّ.');
    return;
  }

  const valueText = (r.value === null || r.value === undefined) ? '' : String(r.value);

  const sc = parseSlotCells(r.value, days, periods);
  if (sc.count === 0 || sc.unknown.length > 0) {
    out.ineffective.push({ rowNumber: r.rowNumber, ruleType: rt, target: r.target,
      value: valueText, dateCell: sc.dateCell === true, unknown: sc.unknown.filter(function (u) {
        return u !== 'DATE_CELL'; }) });
    return;
  }

  let level = String(r.enforcement === null || r.enforcement === undefined ? '' : r.enforcement).trim();
  if (level === '') level = spec.defaultLevel;
  if (level !== HARD && level !== SOFT) {
    out.ineffective.push({ rowNumber: r.rowNumber, ruleType: rt, target: r.target,
      value: valueText, badLevel: true, level: level });
    return;
  }
  let w = 0;
  if (level === SOFT) {
    const raw = r.weight;
    w = (raw === '' || raw === null || raw === undefined) ? NaN : Number(raw);
    if (!isFinite(w) || w < 0) {
      out.ineffective.push({ rowNumber: r.rowNumber, ruleType: rt, target: r.target,
        value: valueText, badWeight: true, weight: String(raw === undefined ? '' : raw) });
      return;
    }
    if (w === 0) return;
  }
  const dks = Object.keys(sc.cells);
  for (let c = 0; c < cids.length; c++) {
    const slot = ensure(cids[c]);
    for (let i = 0; i < dks.length; i++) {
      const d = Number(dks[i]);
      const pks = Object.keys(sc.cells[dks[i]]);
      for (let k = 0; k < pks.length; k++) {
        const period = Number(pks[k]);
        if (level === HARD) {
          if (!slot.lessonCells[d]) slot.lessonCells[d] = {};
          slot.lessonCells[d][period] = true;
        } else {
          if (!slot.softCells[d]) slot.softCells[d] = {};
          const prev = slot.softCells[d][period];
          if (!prev || prev.w < w) slot.softCells[d][period] = { w: w, row: r.rowNumber, rule: rt };
        }
      }
    }
  }
}

function _tbRowLevel(r, spec) {
  const EL = CONSTANTS.CONSTRAINTS_SHEET.ENFORCEMENT_LEVELS;
  let level = String(r.enforcement === null || r.enforcement === undefined ? '' : r.enforcement).trim();
  if (level === '') level = (spec && spec.defaultLevel) || EL[0];
  if (level === EL[0]) return { soft: false, w: null, off: false, bad: null, level: level };
  if (level !== EL[1]) return { soft: false, w: null, off: false, bad: 'BAD_LEVEL', level: level };
  const raw = r.weight;
  const w = (raw === '' || raw === null || raw === undefined) ? NaN : Number(raw);
  if (!isFinite(w) || w < 0) return { soft: true, w: null, off: false, bad: 'BAD_WEIGHT', level: level };
  return { soft: true, w: w, off: w === 0, bad: null, level: level };
}

function _tbSubjectKeyByName(name) {
  const keys = Object.keys(CONSTANTS.SUBJECTS);
  for (let i = 0; i < keys.length; i++) {
    if (CONSTANTS.SUBJECTS[keys[i]].name === name) return keys[i];
  }
  return null;
}

function civilIdsForSubject(model, subjectName) {
  const key = _tbSubjectKeyByName(String(subjectName).trim());
  const out = [];
  if (key === null) return out;
  const seen = {};
  const asg = (model && model.assignments) || [];
  for (let i = 0; i < asg.length; i++) {
    if (asg[i].subjectKey !== key) continue;
    const cid = model.civilIdByShortName[asg[i].teacherShortName];
    if (cid === undefined || seen[cid]) continue;
    seen[cid] = true;
    out.push(String(cid));
  }
  return out;
}

function _tbAddPreferConsecWeight(model, r, out) {
  const TK = CONSTANTS.CONSTRAINTS_SHEET.TARGET_KEYS;
  const rt = String(r.ruleType).trim();
  const tt = String(r.targetType).trim();

  let cids = [];
  if (tt === TK.TEACHER) {
    const cid = model.civilIdByShortName[r.target];

    if (cid === undefined) {
      out.unresolved.push({ rowNumber: r.rowNumber, ruleType: rt, target: r.target });
      return;
    }
    cids = [String(cid)];
  } else if (tt === TK.SUBJECT) {
    const name = String(r.target === null || r.target === undefined ? '' : r.target).trim();
    if (_tbSubjectKeyByName(name) === null) {
      out.unresolved.push({ rowNumber: r.rowNumber, ruleType: rt, target: r.target });
      return;
    }
    cids = civilIdsForSubject(model, name);
    if (cids.length === 0) {
      out.warnings.push('«' + rt + '»: المادّة «' + name + '» في الصفّ ' + r.rowNumber +
        ' لا معلّم لها في ورقة التوزيع — لا أثر للصفّ.');
      return;
    }
  } else {
    return;
  }

  const len = consecLenOfValue(r.value);
  if (len === null) {
    out.ineffective.push({ rowNumber: r.rowNumber, ruleType: rt, target: r.target,
      value: String(r.value), badConsecLen: true });
    return;
  }

  const lvlP = String(r.enforcement === null || r.enforcement === undefined ? '' : r.enforcement).trim();
  const specP = ruleTypeSpec(rt);
  if (specP && specP.levels && specP.levels.indexOf(lvlP) < 0) {
    out.ineffective.push({ rowNumber: r.rowNumber, ruleType: rt, target: r.target,
      value: '', badLevel: true, level: lvlP });
    return;
  }
  const raw = r.weight;
  const w = (raw === '' || raw === null || raw === undefined) ? NaN : Number(raw);
  if (!isFinite(w) || w < 0) {
    out.ineffective.push({ rowNumber: r.rowNumber, ruleType: rt, target: r.target,
      value: '', badWeight: true, weight: String(raw === undefined ? '' : raw) });
    return;
  }

  const src = (tt === TK.TEACHER) ? 'TEACHER' : 'SUBJECT';
  for (let c = 0; c < cids.length; c++) {
    const k = cids[c];
    const had = out.preferConsecSrc[k];
    const take = !had || (had === 'SUBJECT' && src === 'TEACHER') ||
                 (had === src && out.preferConsecW[k] < w);
    if (!take) continue;
    out.preferConsecW[k] = w;
    out.preferConsecSrc[k] = src;
    if (len > 0) out.preferConsecLen[k] = len; else delete out.preferConsecLen[k];
  }
}

function preferConsecLength(ctx, civilId) {
  const tb = ctx && ctx.teacherBlocks;
  const m = tb && tb.preferConsecLen;
  const L = m ? m[String(civilId)] : undefined;
  return (typeof L === 'number' && L > 0) ? L : 0;
}

function preferConsecLenUnits(shape, L) {
  if (!shape || shape.count < 2 || !(L > 0)) return 0;
  const runs = shape.runs || [];
  let units = 0;
  for (let i = 0; i < runs.length; i++) if (runs[i] > L) units += runs[i] - L;
  const need = Math.ceil(shape.count / L);
  if (runs.length > need) units += runs.length - need;
  return units;
}

function preferConsecGapWeight(ctx, civilId) {
  const tb = ctx && ctx.teacherBlocks;
  const m = tb && tb.preferConsecW;
  const w = m ? m[String(civilId)] : undefined;
  return (typeof w === 'number' && w > 0) ? w : 0;
}

function civilIdsForRole(teachers, roleName) {
  const ROLE = CONSTANTS.CONSTRAINTS_SHEET.ROLE_VOCAB;
  const ADMIN_NAME = CONSTANTS.TEACHER_CATEGORIES.ADMINISTRATIVE.name;
  const out = [];
  for (let i = 0; i < (teachers || []).length; i++) {
    const t = teachers[i];
    let match = false;
    if (roleName === ROLE[0]) match = isHeadOfDepartment(t);
    else if (roleName === ROLE[1]) match = (t.isWingSupervisor === true);
    else if (roleName === ROLE[2]) match = (t.category === ADMIN_NAME);
    if (match) out.push(String(t.civilId));
  }
  return out;
}

function teacherBlockedCellCount(blocks, civilId, totalSlots) {
  const b = (blocks && blocks.byCivilId) ? blocks.byCivilId[String(civilId)] : null;
  if (!b) return 0;

  const abs = (b.absoluteFree && b.absoluteFreeW === null) ? (b.periodsPerDay || 0) : 0;
  return Math.min(b.blockedCells + (b.lessonBlockedCells || 0) + abs, totalSlots);
}

function isBlockedTeacher(ctx, civilId) {
  const tb = ctx && ctx.teacherBlocks;
  if (!tb || !tb.byCivilId) return false;
  const b = tb.byCivilId[String(civilId)];
  return !!(b && b.blockedCells > 0);
}

function isMeetingExemptTeacher(blocks, civilId) {
  const b = (blocks && blocks.byCivilId) ? blocks.byCivilId[String(civilId)] : null;
  return !!(b && b.meetingExempt);
}

function applyTeacherBlocks(state, blocks, opts) {

  const only = (opts && opts.only) || '';
  const result = { placed: 0, skipped: [], coexist: 0 };
  if (!blocks || !blocks.byCivilId) return result;

  const dim = state.getDimensions();
  const cids = Object.keys(blocks.byCivilId).sort();

  for (let i = 0; i < cids.length; i++) {
    const cid = cids[i];
    const b = blocks.byCivilId[cid];
    for (let d = 0; d < dim.days; d++) {
      for (let p = 0; p < dim.periods; p++) {
        const att = _tbAttendanceBlocked(b, d, p);
        const les = !att && _tbLessonBlocked(b, d, p);
        if (!att && !les) continue;
        if (att && only === 'LESSON') continue;
        if (les && only === 'ATTENDANCE') continue;
        if (!state.isTeacherFree(cid, d, p)) {

          if (les && typeof state.getTeacherCell(cid, d, p) !== 'string') { result.coexist++; continue; }
          result.skipped.push({ civilId: cid, shortName: b.shortName, day: d, period: p });
          continue;
        }
        state.place(cid, d, p, les ? { kind: 'BLOCK', lessonOnly: true } : { kind: 'BLOCK' });
        result.placed++;
      }
    }
  }
  return result;
}

function isCellBlockedFor(blocks, civilId, day, period) {
  if (!blocks || !blocks.byCivilId) return false;
  const b = blocks.byCivilId[String(civilId)];
  if (!b) return false;
  return _tbCellBlocked(b, day, period);
}

function verifyTeacherBlocks(state, blocks) {
  const out = [];
  if (!blocks || !blocks.byCivilId) return out;
  const dim = state.getDimensions();
  const cids = Object.keys(blocks.byCivilId).sort();
  for (let i = 0; i < cids.length; i++) {
    const cid = cids[i];
    const b = blocks.byCivilId[cid];
    for (let d = 0; d < dim.days; d++) {
      for (let p = 0; p < dim.periods; p++) {
        if (!_tbCellBlocked(b, d, p)) continue;
        const cell = state.getTeacherCell(cid, d, p);

        if (typeof cell !== 'string' || cell === '') continue;
        out.push({ civilId: cid, shortName: b.shortName,
          day: d, period: p, classId: cell });
      }
    }
  }
  return out;
}

function softSlotHits(state, ctx, civilId) {
  const tb = ctx && ctx.teacherBlocks;
  const b = (tb && tb.byCivilId) ? tb.byCivilId[String(civilId)] : null;
  if (!b || !b.softList || b.softList.length === 0) return [];
  const out = [];
  for (let i = 0; i < b.softList.length; i++) {
    const c = b.softList[i];
    const v = state.getTeacherCell(civilId, c.day, c.period);
    if (typeof v === 'string' && v.length > 0) {
      out.push({ classId: v, day: c.day, period: c.period, w: c.w, row: c.row, rule: c.rule });
    }
  }
  return out;
}

function softSlotPenalty(state, ctx, civilId) {
  const tb = ctx && ctx.teacherBlocks;
  const b = (tb && tb.byCivilId) ? tb.byCivilId[String(civilId)] : null;
  if (!b || !b.softList || b.softList.length === 0) return 0;
  let pen = 0;
  for (let i = 0; i < b.softList.length; i++) {
    const c = b.softList[i];
    const v = state.getTeacherCell(civilId, c.day, c.period);
    if (typeof v === 'string' && v.length > 0) pen += c.w;
  }
  return pen;
}

function softSlotTotal(state, ctx) {
  const tb = ctx && ctx.teacherBlocks;
  const out = { count: 0, penalty: 0 };
  if (!tb || !tb.byCivilId) return out;
  const cids = Object.keys(tb.byCivilId);
  for (let i = 0; i < cids.length; i++) {
    const hits = softSlotHits(state, ctx, cids[i]);
    for (let j = 0; j < hits.length; j++) { out.count++; out.penalty += hits[j].w; }
  }
  return out;
}

function softSlotWeightAt(blocks, civilId, day, period) {
  const b = (blocks && blocks.byCivilId) ? blocks.byCivilId[String(civilId)] : null;
  if (!b || !b.softList || b.softList.length === 0) return 0;
  const m = b.softCells[day];
  const c = m ? m[period] : null;
  return (c && !_tbCellBlocked(b, day, period)) ? c.w : 0;
}

function softSlotUniformWeight(ctx) {
  const tb = ctx && ctx.teacherBlocks;
  if (!tb || !tb.byCivilId) return null;
  let w = null;
  const cids = Object.keys(tb.byCivilId);
  for (let i = 0; i < cids.length; i++) {
    const L = tb.byCivilId[cids[i]].softList || [];
    for (let j = 0; j < L.length; j++) {
      if (w === null) w = L[j].w; else if (w !== L[j].w) return null;
    }
  }
  return w;
}

function parseAllowedPeriods(text, periods) {
  const out = { periods: [], unknown: [] };
  if (text === null || text === undefined) return out;

  if (Object.prototype.toString.call(text) === '[object Date]') {
    out.unknown.push('DATE_CELL');
    return out;
  }
  const s = _tbNormalizeDigitsAndDashes(String(text)).trim();
  if (s === '' || s === CONSTANTS.NOT_APPLICABLE) return out;

  const ordinals = CONSTANTS.PERIOD_ORDINALS;
  const lastName = CONSTANTS.LAST_PERIOD_NAME;
  const seen = {};
  const push = function (n1) {
    if (n1 < 1 || n1 > periods) return false;
    if (!seen[n1]) { seen[n1] = true; out.periods.push(n1 - 1); }
    return true;
  };

  const DASH = /-/;

  const parts = s.split(/[،,]/);
  for (let i = 0; i < parts.length; i++) {
    const token = parts[i].trim();
    if (token === '') continue;

    const dashParts = token.split(DASH);
    if (dashParts.length === 2) {
      const a = _tbTokenToPeriod(dashParts[0].trim(), ordinals, lastName, periods);
      const b = _tbTokenToPeriod(dashParts[1].trim(), ordinals, lastName, periods);
      if (a > 0 && b > 0) {
        const lo = Math.min(a, b), hi = Math.max(a, b);
        let ok = true;
        for (let n = lo; n <= hi; n++) if (!push(n)) ok = false;
        if (ok) continue;
      }
      out.unknown.push(token);
      continue;
    }

    const n = _tbTokenToPeriod(token, ordinals, lastName, periods);
    if (n > 0 && push(n)) continue;
    out.unknown.push(token);
  }

  out.periods.sort(function (a, b) { return a - b; });
  return out;
}

function parseBlockedSlots(text, periods) {
  const out = { days: [], periods: [], unknown: [], dateCell: false };
  if (text === null || text === undefined) return out;
  if (Object.prototype.toString.call(text) === '[object Date]') {
    out.dateCell = true; out.unknown.push('DATE_CELL');
    return out;
  }
  const s = String(text).trim();
  if (s === '') return out;
  const k = s.search(/[:：]/);
  if (k < 0) { out.unknown.push(s); return out; }
  const dayPart = s.slice(0, k).trim(), perPart = s.slice(k + 1).trim();
  const dd = parseMeetingDayNames(dayPart);
  const pp = parseAllowedPeriods(perPart, periods);
  out.days = dd.days;
  out.periods = pp.periods;
  out.unknown = (dd.unknown || []).concat(pp.unknown || []);
  if (out.days.length === 0 && dayPart !== '' && dd.unknown.length === 0) out.unknown.push(dayPart);
  return out;
}

function parseSlotCells(text, days, periods) {
  const out = { cells: {}, count: 0, unknown: [], dateCell: false };
  if (text === null || text === undefined) return out;
  if (Object.prototype.toString.call(text) === '[object Date]') {
    out.dateCell = true; out.unknown.push('DATE_CELL'); return out;
  }
  const groups = String(text).split(/[\u061B;\n]/);
  const add = function (d, p) {
    if (d < 0 || d >= days || p < 0 || p >= periods) return;
    if (!out.cells[d]) out.cells[d] = {};
    if (!out.cells[d][p]) { out.cells[d][p] = true; out.count++; }
  };
  for (let g = 0; g < groups.length; g++) {
    const s = groups[g].trim();
    if (s === '') continue;
    if (/[:：]/.test(s)) {
      const x = parseBlockedSlots(s, periods);
      out.unknown = out.unknown.concat(x.unknown || []);
      for (let i = 0; i < x.days.length; i++) for (let j = 0; j < x.periods.length; j++) add(x.days[i], x.periods[j]);
    } else {
      const x = parseAllowedPeriods(s, periods);
      out.unknown = out.unknown.concat(x.unknown || []);
      for (let d = 0; d < days; d++) for (let j = 0; j < x.periods.length; j++) add(d, x.periods[j]);
    }
  }
  return out;
}

function _tbCellBlocked(b, day, period) {
  return _tbAttendanceBlocked(b, day, period) || _tbLessonBlocked(b, day, period);
}

function _tbAttendanceBlocked(b, day, period) {
  if (b.allowedPeriods === null) return false;
  return !b.allowedPeriods[period];
}

function _tbLessonBlocked(b, day, period) {
  const m = b.lessonCells && b.lessonCells[day];
  return !!(m && m[period]);
}

function isAbsoluteFreeValue(value) {
  const s = String(value === null || value === undefined ? '' : value)
    .replace(/[\u064B-\u0652\u0640]/g, '').trim();
  return s === CONSTANTS.CONSTRAINTS_SHEET.FREE_DAYS_ABSOLUTE;
}

function _tbNormalizeDigitsAndDashes(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0x0660 && c <= 0x0669) {
      out += String.fromCharCode(0x30 + (c - 0x0660));
    } else if (c >= 0x06F0 && c <= 0x06F9) {
      out += String.fromCharCode(0x30 + (c - 0x06F0));
    } else if (c === 0x2212 || c === 0x2043 || c === 0xFE63 || c === 0xFF0D ||
               (c >= 0x2010 && c <= 0x2015)) {
      out += '-';
    } else if (c === 0x00A0 || c === 0x200F || c === 0x200E) {
      out += (c === 0x00A0) ? ' ' : '';
    } else {
      out += s.charAt(i);
    }
  }
  return out;
}

function _tbTokenToPeriod(token, ordinals, lastName, periods) {
  if (token === '') return 0;
  if (token === lastName) return periods;
  const idx = ordinals.indexOf(token);
  if (idx >= 0) return idx + 1;
  if (/^[0-9]+$/.test(token)) return Number(token);
  return 0;
}
