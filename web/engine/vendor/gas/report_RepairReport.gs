

function _attachRepairMaps(model, state, ctx) {
  const baseDef = _computeBaselineDeficits(state, ctx);
  ctx.baselineWingDeficits = baseDef.wingDeficits;
  ctx.baselineLabOverflows = baseDef.labOverflows;
  ctx.dailyCapByClassSubject = _buildDailyCapMap(model, ctx);
  ctx.floorByClassSubject = _buildFloorMap(model, ctx);
  return ctx;
}

function _writeRepairReport(SS, state, ctx, result, rep, offset, initCounts, model) {
  const supDefCount = (result.audit && result.audit.breakCounts &&
    result.audit.breakCounts.SUPERVISOR_DEFICIT) || 0;
  const supDefExpected = supDefCount * ((ctx.weights && typeof ctx.weights.SUPERVISOR_DEFICIT === 'number')
    ? ctx.weights.SUPERVISOR_DEFICIT : CONSTANTS.BREAK_WEIGHTS.SUPERVISOR_DEFICIT);
  initCounts = initCounts || {};

  const finalChangeable = _computeChangeableBreaks(state, ctx);
  const finalPenaltyRecon = offset + finalChangeable.penalty;

  const _drx = finalChangeable.deptReserve || {};
  Logger.log('احتياط القسم (46): أُعفيت ' + (_drx.exemptSlots || 0) +
    ' خانة بقاعدة «لا درسَ للقسم» (نقصٌ كان سيُنتَج ' + (_drx.exemptDeficit || 0) +
    ')؛ وبقيت ' + (_drx.slots || 0) + ' خانة استنزافٍ حقيقيّة (Σنقص ' +
    (_drx.deficit || 0) + '، مساهمة ' + (_drx.penalty || 0) + ').');
  const finalGuard = _isGloballyFeasible(state, ctx);

  const beforeCounts = {};
  for (const k in initCounts) beforeCounts[k] = initCounts[k];
  if (supDefCount > 0) beforeCounts.SUPERVISOR_DEFICIT = supDefCount;
  let breakTotalBefore = 0;
  for (const k in beforeCounts) breakTotalBefore += beforeCounts[k];

  const finalCounts = {};
  for (const k in finalChangeable.counts) finalCounts[k] = finalChangeable.counts[k];
  if (supDefCount > 0) finalCounts.SUPERVISOR_DEFICIT = supDefCount;
  let breakTotalAfter = 0;
  for (const k in finalCounts) breakTotalAfter += finalCounts[k];

  const initialPenalty = rep.initialPenalty;
  const dhlBefore = initCounts.BROKEN_DEPT_HEAD_LAST || 0;
  const dhlAfter = finalChangeable.counts.BROKEN_DEPT_HEAD_LAST || 0;
  const dhnfBefore = initCounts.BROKEN_DEPT_HEAD_NOT_FIRST || 0;
  const dhnfAfter = finalChangeable.counts.BROKEN_DEPT_HEAD_NOT_FIRST || 0;

  const weekDays = CONSTANTS.WEEK_DAYS;
  const ordinals = CONSTANTS.PERIOD_ORDINALS || [];
  const dn = function (d) { return weekDays[d] || ('يوم ' + (d + 1)); };
  const pn = function (p) { return ordinals[p] || ('حصّة ' + (p + 1)); };

  let sheet = SS.getSheetByName('_RepairReport');
  if (!sheet) {
    sheet = SS.insertSheet('_RepairReport');
  } else {
    sheet.clear();
    sheet.getRange(1, 1, sheet.getMaxRows(), sheet.getMaxColumns()).clearDataValidations();
    try {
      sheet.getRange(1, 1, sheet.getMaxRows(), sheet.getMaxColumns()).breakApart();
    } catch (e) {   }
  }
  sheet.setRightToLeft(true);

  const NCOLS = 5;
  let row = 1;
  const put = function (vals) {
    sheet.getRange(row, 1, vals.length, vals[0].length).setValues(vals);
    row += vals.length;
  };
  const blank = function () { row += 1; };
  const heading = function (text) {
    sheet.getRange(row, 1, 1, NCOLS).merge();
    sheet.getRange(row, 1).setValue(text)
      .setBackground(CONSTANTS.SECTION_COLORS.REPORT_HEADER)
      .setFontColor(CONSTANTS.SECTION_COLORS.HEADER_TEXT).setFontWeight('bold');
    row += 1;
  };
  const cols = function (arr) {
    sheet.getRange(row, 1, 1, arr.length).setValues([arr]).setFontWeight('bold');
    row += 1;
  };

  heading('تقرير الإصلاح (_RepairReport) — Hill-Climbing داخل الصفّ (قياس، بلا كتابة إنتاج)');
  blank();

  heading('القسم (أ) — الملخّص');
  cols(['المقياس', 'قبل', 'بعد', 'الفرق', '']);
  put([
    ['penalty (إجماليّ الحالة الحقيقيّ)', initialPenalty, rep.finalPenalty,
      rep.finalPenalty - initialPenalty, ''],
    ['breakTotal', breakTotalBefore, breakTotalAfter,
      breakTotalAfter - breakTotalBefore, ''],
    ['DEPT_HEAD_LAST (رئيس قسم بالأخيرة — صلب)', dhlBefore, dhlAfter, dhlAfter - dhlBefore,
      (dhlAfter === 0 ? '✅ أُزيل كلّه' : '⚠️ صامد')],
    ['DEPT_HEAD_NOT_FIRST (نحو الأولى — خفيف)', dhnfBefore, dhnfAfter, dhnfAfter - dhnfBefore,
      (dhnfAfter < dhnfBefore ? '↓ تحسّن' : (dhnfBefore === 0 ? '—' : 'بلا تغيّر'))],

  ]);
  put([
    ['تبديلات مطبَّقة', rep.appliedCount, 'منها جانبيّة', rep.sidewaysUsed, ''],
    ['جولات المسح', rep.rounds, 'إجمالي المحاولات', rep.totalAttempts, ''],
    ['الزمن (ث)', Math.round((rep.elapsedMs || 0) / 1000),
      'بلغ حدّ الزمن؟', rep.reachedTimeCap ? 'نعم ⚠️ (نتيجة جزئيّة)' : 'لا', ''],
    ['بلغ حدّ التحريكات؟', rep.reachedMoveCap ? 'نعم ⚠️' : 'لا', '', '', ''],
  ]);
  blank();

  heading('القسم (ب) — التحقّق المستقلّ');
  cols(['الفحص', 'القيمة', 'المتوقَّع', 'سليم؟', '']);
  put([

    ['offset (الثابت = SUPERVISOR_DEFICIT)', offset, supDefExpected,
      (offset === supDefExpected ? '✅' : '⚠️ راجِع'), ''],
    ['penalty النهائيّة عبر ΣΔ', rep.finalPenalty, '', '', ''],
    ['penalty النهائيّة عبر إعادة البناء', finalPenaltyRecon,
      rep.finalPenalty, (finalPenaltyRecon === rep.finalPenalty ? '✅' : '⚠️ راجِع'), ''],
    ['الحالة النهائيّة feasible', String(finalGuard.feasible),
      'true', (finalGuard.feasible ? '✅' : '❌ خلل'), ''],
    ['انتهاكات الحارس الكامل', finalGuard.violations.length, 0,
      (finalGuard.violations.length === 0 ? '✅' : '❌'), ''],
  ]);
  blank();

  heading('القسم (ج) — توزيع الكسور بعد الإصلاح');
  cols(['نوع الكسر', 'العدد', 'الوزن', 'المساهمة', '']);

  let np2lLightN = 0, np2lLightC = 0, np2lHeavyN = 0, np2lHeavyC = 0;
  const dimR = state.getDimensions();
  const np2lThr = (typeof ctx.params.np2lThreshold === 'number') ? ctx.params.np2lThreshold : 10;
  for (let i = 0; i < dimR.civilIds.length; i++) {
    const cidR = dimR.civilIds[i];
    const tR = ctx.teacherByCivilId[cidR] || {};
    const isPr = !!(tR.department && ctx.priorityDeptNames && ctx.priorityDeptNames.has(tR.department));
    if (isPr || _np2lExempt(ctx, cidR)) continue;
    const n2 = Math.max(0, state.getLastPeriodCount(cidR) - Math.max(0, ctx.params.lastAllowed - 1));
    if (n2 <= 0) continue;
    const w2 = _np2lWeight(cidR, ctx);
    const quotaR = (typeof tR.requiredLoad === 'number') ? tR.requiredLoad : 0;
    if (quotaR >= np2lThr) { np2lHeavyN += n2; np2lHeavyC += n2 * w2; }
    else { np2lLightN += n2; np2lLightC += n2 * w2; }
  }
  const typeRows = Object.keys(finalCounts)
    .filter(function (type) { return type !== 'BROKEN_NON_PRIORITY_2ND_LAST'; })
    .map(function (type) {
      const w = _breakTypeWeight(type, ctx);

      if (type === 'BROKEN_BLOCKED_SLOT_SOFT') {
        const ss = finalChangeable.softSlot || { count: 0, penalty: 0 };
        return { type: type, count: ss.count, weight: (typeof w === 'number') ? w : 'متعدّد',
          contrib: ss.penalty, note: 'وزن كلّ خانةٍ من خليّة صفّها في أقسام القواعد' };
      }

      if (type === 'BROKEN_LATE_START_HARD' || type === 'BROKEN_LATE_START' ||
          type === 'BROKEN_LATE_START_SOFT' || type === 'BROKEN_LATE_START_SEVENTH') {
        const lsb = ((finalChangeable.lateStart || {}).byType || {})[type] || { count: 0, penalty: 0 };
        return { type: type, count: lsb.count, weight: (typeof w === 'number') ? w : 'متعدّد',
          contrib: lsb.penalty, note: type === 'BROKEN_LATE_START'
            ? 'وزن الفشل من خليّة صفّ كلّ معلّم في أقسام القواعد' : '' };
      }

      if (type === 'BROKEN_NO_SYNC_HARD' || type === 'BROKEN_NO_SYNC') {
        const nsb = ((finalChangeable.noSync || {}).byType || {})[type] || { count: 0, penalty: 0 };
        return { type: type, count: nsb.count, weight: (typeof w === 'number') ? w : 'متعدّد',
          contrib: nsb.penalty, note: type === 'BROKEN_NO_SYNC'
            ? 'وزن كلّ خانةٍ من خليّة صفّها في أقسام القواعد' : '' };
      }
      if (type === 'BROKEN_CLASS_PAIR_HARD' || type === 'BROKEN_CLASS_PAIR') {
        const cpb = ((finalChangeable.classPair || {}).byType || {})[type] || { count: 0, penalty: 0 };
        return { type: type, count: cpb.count, weight: (typeof w === 'number') ? w : 'متعدّد',
          contrib: cpb.penalty, note: type === 'BROKEN_CLASS_PAIR'
            ? 'وزن كلّ زوجٍ من خليّة صفّه في أقسام القواعد' : '' };
      }

      if (type === 'BROKEN_CLASS_DOUBLE' || type === 'BROKEN_CLASS_DOUBLE_RECESS') {
        const cdb = ((finalChangeable.classDouble || {}).byType || {})[type] || { count: 0, penalty: 0 };
        return { type: type, count: cdb.count, weight: (typeof w === 'number') ? w : 'متعدّد',
          contrib: cdb.penalty, note: type === 'BROKEN_CLASS_DOUBLE'
            ? 'وزن كلّ وحدةٍ من خليّة «الوزن» في صفّها'
            : 'كلفة الفرصة من خليّة «القيمة» في صفّها (الفارغة = ثلث الوزن)' };
      }

      if (type === 'BROKEN_DEPT_HEAD_NOT_FIRST') {
        const hf = finalChangeable.hodFirst || { count: 0, penalty: 0 };
        return { type: type, count: hf.count, weight: w, contrib: hf.penalty,
          note: 'يزيد «وزن كلّ حصّةٍ يتأخّر بها رئيس القسم عن الأولى» عن كلّ خانةٍ حرّةٍ تالية' };
      }

      if (type === 'BROKEN_LAST_CAP_SOFT' || type === 'BROKEN_FREE_DAY') {
        const sv = (type === 'BROKEN_LAST_CAP_SOFT' ? finalChangeable.lastSoftCap : finalChangeable.absFreeSoft) ||
          { count: 0, penalty: 0 };
        return { type: type, count: sv.count, weight: (typeof w === 'number') ? w : 'متعدّد',
          contrib: sv.penalty, note: 'وزن كلّ معلّمٍ من خليّة صفّه في أقسام القواعد' };
      }
      if (type === 'BROKEN_SEVENTH_LINK') {
        const sl = finalChangeable.seventhLink || { count: 0, penalty: 0 };
        return { type: type, count: sl.count, weight: (typeof w === 'number') ? w : 'متعدّد',
          contrib: sl.penalty, note: 'وزن كلّ رابطٍ من خليّة صفّه في أقسام القواعد' };
      }
      if (typeof w !== 'number') {
        Logger.log('تحذير (_RepairReport ج): نوع كسرٍ بلا وزن معرَّف — «' + type +
          '» (العدد ' + finalCounts[type] + '). يُعرض «؟» بلا مساهمة.');
        return { type: type, count: finalCounts[type], weight: '؟ غير معرَّف', contrib: '؟' };
      }
      if (type === 'BROKEN_DEPT_RESERVE') {
        const dr = finalChangeable.deptReserve || { slots: 0, deficit: 0, penalty: 0 };
        return { type: type, count: dr.slots, weight: w, contrib: dr.penalty,
          note: 'مجموع النقص ' + dr.deficit + ' (المساهمة = الوزن × النقص)' };
      }

      if (type === 'BROKEN_ADJACENT_PAIR') {
        const sp = finalChangeable.shapePairs;
        if (sp && sp.total > 0) {
          const eff = Math.round(sp.penalty / sp.total);
          return { type: type, count: sp.total, weight: eff, contrib: sp.penalty,
            note: 'تتابعٌ صرف ' + sp.plain + ' · بفرصة ' + sp.recess +
                  ' · باجتماع ' + sp.meet + ' · بهما ' + sp.both +
                  ' (الوزن المعروض متوسّطٌ فعليّ)' };
        }
      }
      return { type: type, count: finalCounts[type], weight: w, contrib: finalCounts[type] * w };
    });
  if (np2lHeavyN > 0) {

    if (ctx.params.np2lWeightHeavy === 0) {
      _screamSilent('main._writeRepairReport(ج)', 'وزن «السابعة الثانية — ثقيل» = 0 قُلِب إلى 200 في العرض');
    }
    typeRows.push({ type: 'سابعة ثانية — نصاب ثقيل', count: np2lHeavyN,
      weight: ctx.params.np2lWeightHeavy, contrib: np2lHeavyC });
  }
  if (np2lLightN > 0) {
    if (ctx.params.np2lWeightLight === 0) {
      _screamSilent('main._writeRepairReport(ج)', 'وزن «السابعة الثانية — خفيف» = 0 قُلِب إلى 100 في العرض');
    }
    typeRows.push({ type: 'سابعة ثانية — نصاب خفيف', count: np2lLightN,
      weight: ctx.params.np2lWeightLight, contrib: np2lLightC });
  }
  typeRows.sort(function (a, b) {
    const ca = (typeof a.contrib === 'number') ? a.contrib : -Infinity;
    const cb = (typeof b.contrib === 'number') ? b.contrib : -Infinity;
    return cb - ca;
  });
  if (typeRows.length > 0) {
    put(typeRows.map(function (r) { return [r.type, r.count, r.weight, r.contrib, r.note || '']; }));
  } else {
    put([['— لا كسور —', 0, 0, 0, '']]);
  }
  put([['— الإجمالي —', breakTotalAfter, '', rep.finalPenalty, '']]);
  blank();

  heading('القسم (د) — سجلّ التبديلات المطبَّقة (أهمّ 60)');
  cols(['#', 'الخليّة A', 'الخليّة B', 'deltaPenalty', 'penalty بعد']);
  const LOGCAP = 60;
  const shown = rep.log.slice(0, LOGCAP);
  if (shown.length > 0) {
    put(shown.map(function (e, i) {
      return [(i + 1) + (e.kind === 'SIDEWAYS' ? ' (جانبيّ)' : ''),
        e.a.classId + ' ' + dn(e.a.day) + '/' + pn(e.a.period),
        e.b.classId + ' ' + dn(e.b.day) + '/' + pn(e.b.period),
        e.delta, e.penalty];
    }));
  } else {
    put([['—', 'لا تبديلات مطبَّقة', '', '', '']]);
  }
  if (rep.log.length > LOGCAP) {
    put([['…', 'و' + (rep.log.length - LOGCAP) + ' تبديلًا إضافيًّا (مختصَر)', '', '', '']]);
  }
  blank();

  heading('القسم (هـ) — ⚠ تعارض صلب — قرارك');
  const consecSubs = ctx.consecutiveSubjects || {};
  const hardConflicts = _analyzeHardConflicts(state, ctx);
  if (hardConflicts.length === 0) {
    put([['لا تعارض صلب — كلّ القيود الصلبة محقَّقة ✅', '', '', '', '']]);
  } else {
    cols(['القيد/المادّة', 'الصفّ', 'الحصص المعنيّة', 'التشخيص والقرار', '']);
    put(hardConflicts.map(function (r) {
      return [r.material, r.classId, r.detail, r.verdict, ''];
    }));
    put([['إرشاد', 'لحلّ أيّ تعارض: اكتب مفعَّل=لا لأحد القيدين المتعارضين في ورقة القيود ثمّ أعِد التوليد.', '', '', '']]);
  }
  blank();

  const dormant = Object.keys(consecSubs).filter(function (k) {
    return !consecSubs[k].hard && (consecSubs[k].weight == null || consecSubs[k].weight <= 0);
  });
  if (dormant.length > 0) {
    heading('القسم (و) — قواعد تتالٍ مرنة خاملة');
    put(dormant.map(function (k) {
      return ['قاعدة ' + consecSubs[k].name + ' بلا وزن — لن تُطبَّق حتى تُملأ خانة الوزن في ورقة القيود.',
        '', '', '', ''];
    }));
    blank();
  }

  sheet.autoResizeColumns(1, NCOLS);

  let breakRecords = null;
  try {

    const genInfo = 'مصدر البيانات: حالة المحرّك في الذاكرة (مخرَج التوليد/الإصلاح)' +
      '  ·  آخر توليد: ' + Utilities.formatDate(new Date(),
        Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm') +
      '  ·  آخر إعادة بناء: —  ·  تبديلات مطبَّقة: — (تُمحى مع التوليد)';
    breakRecords = _writeBreaksReport(SS, state, ctx, result, rep,
      finalChangeable.counts, supDefCount, { infoLines: [genInfo], model: model });
  } catch (brErr) {
    Logger.log('تحذير: فشل كتابة «تقرير الكسور»: ' + brErr.message);
  }

  Logger.log('_Repair: penalty ' + initialPenalty + '→' + rep.finalPenalty +
    ' (Δ' + (rep.finalPenalty - initialPenalty) + ')، تبديلات=' + rep.appliedCount +
    '، جولات=' + rep.rounds + '، feasible=' + finalGuard.feasible +
    '، DEPT_HEAD_LAST ' + dhlBefore + '→' + dhlAfter +
    '، NOT_FIRST ' + dhnfBefore + '→' + dhnfAfter +
    '، offset=' + offset + '، recon=' + finalPenaltyRecon);

  return breakRecords;
}

function _breakRecordOrder(a, b) {
  if (b.weight !== a.weight) return b.weight - a.weight;
  const txt = function (v) {
    return (v === null || v === undefined) ? '' : String(v);
  };
  const num = function (v) {
    return (typeof v === 'number') ? v : Number.MAX_SAFE_INTEGER;
  };
  if (a.type !== b.type) return (a.type < b.type) ? -1 : 1;
  const ca = txt(a.civilId), cb = txt(b.civilId);
  if (ca !== cb) return (ca < cb) ? -1 : 1;
  const da = num(a.day), db = num(b.day);
  if (da !== db) return da - db;
  const pa = num(a.period), pb = num(b.period);
  if (pa !== pb) return pa - pb;
  const la = txt(a.classId), lb = txt(b.classId);
  if (la !== lb) return (la < lb) ? -1 : 1;

  const ka = breakRecordKey(a), kb = breakRecordKey(b);
  if (ka !== kb) return (ka < kb) ? -1 : 1;
  return 0;
}

function _writeBreaksReport(SS, state, ctx, result, rep, finalCounts, supDefCount, opts) {
  const t0 = Date.now();
  const O = opts || {};
  const runNote = O.runNote ? String(O.runNote) : '';
  const infoLines = O.infoLines || [];
  const isLive = (O.sourceMode === 'LIVE');

  const baseline = isLive ? (O.baseline || null) : undefined;
  const undoOf = (typeof O.undoOf === 'function') ? O.undoOf : function () { return ''; };
  const SRC = CONSTANTS.BREAK_REPORT.SOURCE;
  const NCOLS = 6;

  const SEV_HIGH = 400;
  const SEV_MID  = 150;

  const PALETTE = {
    TITLE_BG: '#37474f', TITLE_FG: '#ffffff',
    RUN_FG: '#616161', MATCH_OK: '#2e7d32', MATCH_BAD: '#c62828',
    HEAD_BG: '#607d8b', HEAD_FG: '#ffffff',
    HIGH_BG: '#fdecea', MID_BG: '#fff4e5', LOW_BG: '#f5f5f5',
    HIGH_SOL: '#fef6f5', MID_SOL: '#fffaf2', LOW_SOL: '#fbfbfb',
    SOL_BORDER: '#ff8f00', RECUR_FG: '#00695c', GRID: '#e0e0e0',
  };
  const sevBg = function (w) {
    return (w >= SEV_HIGH) ? PALETTE.HIGH_BG : (w >= SEV_MID ? PALETTE.MID_BG : PALETTE.LOW_BG);
  };
  const solBg = function (w) {
    return (w >= SEV_HIGH) ? PALETTE.HIGH_SOL : (w >= SEV_MID ? PALETTE.MID_SOL : PALETTE.LOW_SOL);
  };

  const analysis = _analyzeAllBreaks(state, ctx, finalCounts);
  const records = analysis.records;

  const supW = (ctx && ctx.weights && typeof ctx.weights.SUPERVISOR_DEFICIT === 'number')
    ? ctx.weights.SUPERVISOR_DEFICIT : CONSTANTS.BREAK_WEIGHTS.SUPERVISOR_DEFICIT;
  const exs = (result && result.exceptions) || [];
  for (let i = 0; i < exs.length; i++) {
    const e = exs[i];
    if (e.type !== 'SUPERVISOR_DEFICIT') continue;
    records.push({ type: 'SUPERVISOR_DEFICIT', unit: 'MEETING_SLOT', civilId: null,
      classId: null, subjectKey: null,
      day: (typeof e.day === 'number') ? e.day : null,
      period: (typeof e.period === 'number') ? e.period : null,
      weight: supW,
      extra: { departmentName: e.departmentName || '', harmedWings: e.harmedWings || 0 },
      verdict: 'STRUCTURAL_MEETING', bestSwap: null, swapDelta: null,
      replacementBreaks: null, hardTypes: [] });
  }

  const tally = {};
  for (let i = 0; i < records.length; i++) {
    tally[records[i].type] = (tally[records[i].type] || 0) + 1;
  }
  const expected = {};
  for (const k in finalCounts) expected[k] = finalCounts[k];
  if (supDefCount > 0) expected.SUPERVISOR_DEFICIT = supDefCount;
  const mismatches = [];
  for (const k in expected) {
    if ((tally[k] || 0) !== expected[k]) {
      mismatches.push(k + ': متوقَّع ' + expected[k] + ' فعليّ ' + (tally[k] || 0));
    }
  }
  for (const k in tally) {
    if (expected[k] == null) mismatches.push(k + ': زائد ' + tally[k]);
  }
  const countsOk = (mismatches.length === 0);

  const dim = state.getDimensions();
  const teachers = [];
  for (let i = 0; i < dim.civilIds.length; i++) {
    const t = ctx.teacherByCivilId[dim.civilIds[i]];
    if (t) teachers.push(t);
  }
  const shortNames = buildUniqueShortNames(teachers);
  const tn = function (cid) { return shortNames[String(cid)] || String(cid || ''); };
  const weekDays = CONSTANTS.WEEK_DAYS;
  const ordinals = CONSTANTS.PERIOD_ORDINALS || [];
  const dn = function (d) { return (d == null) ? '' : (weekDays[d] || ('يوم ' + (d + 1))); };
  const pn = function (p) { return (p == null) ? '' : (ordinals[p] || ('حصّة ' + (p + 1))); };
  const sn = function (key) {
    if (!key) return '';
    const s = CONSTANTS.SUBJECTS && CONSTANTS.SUBJECTS[key];
    return (s && s.name) ? s.name : key;
  };

  const tAr = function (type) { return breakTypeLabelAr(type); };
  const GUARD_AR = { LAB_OVERFLOW_NEW: 'سعة المختبر', WING_DEFICIT_NEW: 'تغطية الجناح',
    BROKEN_DEPT_HEAD_LAST: 'رئيس قسم بالأخيرة', TEACHER_CONFLICT: 'تعارض معلّم' };

  const placeOf = function (rec) {
    if (rec.unit === 'TEACHER') {
      let s = tn(rec.civilId);
      if ((rec.type === 'BROKEN_DEPT_HEAD_NOT_FIRST' || rec.type === 'BROKEN_FIRST_LAST_SAME_DAY') &&
          rec.day != null) s += ' — ' + dn(rec.day);

      if (rec.type === 'BROKEN_SEVENTH_LINK' && rec.extra && rec.extra.partner) {
        s += ' ⟵ ' + tn(rec.extra.partner);
      }

      if (rec.type === 'BROKEN_CLASS_DOUBLE' || rec.type === 'BROKEN_CLASS_DOUBLE_RECESS') {
        s += ' — ' + rec.classId + (rec.subjectKey ? ' (' + sn(rec.subjectKey) + ')' : '') + ' — ' + dn(rec.day);
      }
      return s;
    }
    if (rec.unit === 'CLASS_SUBJECT') return rec.classId + ' — ' + sn(rec.subjectKey);
    if (rec.unit === 'CLASS_SUBJECT_DAY') {
      return rec.classId + ' — ' + sn(rec.subjectKey) + ' — ' + dn(rec.day);
    }
    if (rec.unit === 'CELL') {

      if (rec.type === 'BROKEN_BLOCKED_SLOT_SOFT') {
        return tn(rec.civilId) + ' — ' + dn(rec.day) + '/' + pn(rec.period) + ' (' + rec.classId + ')';
      }
      return rec.classId + ' — ' + dn(rec.day) + '/' + pn(rec.period);
    }
    if (rec.unit === 'SUBJECT_SLOT') {
      return sn(rec.subjectKey) + ' — ' + dn(rec.day) + '/' + pn(rec.period);
    }
    if (rec.unit === 'DEPT_SLOT') {
      return 'قسم ' + ((rec.extra && rec.extra.departmentName) || '') +
        ' — ' + dn(rec.day) + '/' + pn(rec.period);
    }
    if (rec.unit === 'MEETING_SLOT') {
      return 'قسم ' + ((rec.extra && rec.extra.departmentName) || '') +
        ' — ' + dn(rec.day) + '/' + pn(rec.period);
    }
    return '';
  };

  const contextOf = function (rec) {
    const x = rec.extra || {};
    switch (rec.type) {
      case 'BROKEN_NON_PRIORITY_2ND_LAST':
        return 'للمعلّم ' + x.L + ' حصص أخيرة والمسموح لغير الأولويّة ' +
          (ctx.params ? Math.max(0, ctx.params.lastAllowed - 1) : '؟') + '. ';
      case 'BROKEN_ADMIN_LAST':
        return 'إداريّ له ' + x.L + ' حصّة أخيرة والمطلوب 0. ';
      case 'BROKEN_LAST_OVER_HARD':
        return 'له ' + x.L + ' حصص أخيرة وسقفه الصلب ' + x.cap + '. ';
      case 'BROKEN_LAST_CAP_SOFT':
        return 'له ' + x.L + ' حصص أخيرة وسقفه المرن ' + x.cap + ' (صفّ القيود ' + x.rowNumber + '). ';
      case 'BROKEN_SUP_LAST_OVER':
        return 'مشرف جناح له ' + x.L + ' حصص أخيرة وسقف المشرف ' + x.cap + '. ';
      case 'BROKEN_GOVT_LIGHTDAY_SOFT':
      case 'BROKEN_GOVT_LIGHTDAY_HARD':
        return 'أخفّ أيّامه ينتهي بالحصّة ' + x.lightest + ' والمستهدف ' + x.optimal + '. ';
      case 'BROKEN_DAY_BALANCE_SOFT':
      case 'BROKEN_DAY_BALANCE_HARD':

        return 'فارق حمله بين أثقل يومٍ وأخفّه ' + x.spread + ' والمقبول ' +
          (ctx.dayBalance ? ctx.dayBalance.okSpread : '؟') + '. ';
      case 'BROKEN_LAST_SAME_CLASS_SOFT':
        return 'له ' + x.repeats + ' حصّة أخيرة مكرَّرة في صفٍّ سبق أن أخذ فيه أخيرة. ';
      case 'BROKEN_FIRST_LAST_SAME_DAY':
        return 'له حصّة أولى وحصّة أخيرة معًا في ' + dn(rec.day) + '. ';
      case 'BROKEN_ADJACENT_PAIR':
        return 'له ' + x.units + ' حصّتين متتاليتين في ' + dn(rec.day) +
               ' والمفضَّل فجوةٌ مفردة بينهما. ';
      case 'BROKEN_SINGLE_GAP':

        if (x.len > 0) {
          return 'يومه في ' + dn(rec.day) + ' يخالف تفضيله «' +
                 (x.len === 2 ? 'حصّتان ثمّ فجوة' : 'ثلاث حصص ثمّ فجوة') + '» بـ' + x.units + ' وحدة. ';
        }
        return 'له ' + x.units + ' فجوة مفردة في ' + dn(rec.day) +
               ' وهو يفضّل الحصص المتتابعة. ';
      case 'BROKEN_DEPT_HEAD_NOT_FIRST':
        return 'رئيس قسم له حصص في ' + dn(rec.day) + ' دون حصّةٍ أولى. ';
      case 'BROKEN_CONSEC_HARD':
      case 'BROKEN_CONSEC_SOFT':
        return 'حصّتا «' + (x.name || sn(rec.subjectKey)) + '» غير متجاورتين في يومٍ واحد. ';
      case 'BROKEN_DAILY_CAP':
        return 'حصص المادّة في هذا اليوم فوق سقفها اليوميّ. ';
      case 'BROKEN_DAILY_FLOOR':
        return 'هذا اليوم دون الحدّ الأدنى اليوميّ للمادّة. ';
      case 'BROKEN_MATH_LAST':
        return 'مادّة «' + sn(rec.subjectKey) + '» ممنوعة من الحصّة الأخيرة. ';
      case 'BROKEN_LAB':
        return 'حصص «' + sn(rec.subjectKey) + '» المتزامنة فوق سعتها في هذه الخانة. ';
      case 'BROKEN_DEPT_RESERVE':
        return 'أحرار القسم في هذه الخانة ' + x.free + ' والمطلوب ' + x.required +
          ' (نقص ' + x.deficit + ') — احتياط الغياب مستنزَف. ';
      case 'BROKEN_BLOCKED_SLOT_SOFT':

        return 'درسٌ في خانةٍ تمنعها قاعدته «' + (x.rule || CONSTANTS.CONSTRAINTS_SHEET.RT.NO_PERIODS) + '»' +
          ' «مرن موزون» (صفّ القيود ' + x.rowNumber + '، الوزن ' + rec.weight + '). ';
      case 'BROKEN_SEVENTH_LINK':
        return 'سابعةٌ للمعلّمَين المربوطَين (صفّ القيود ' + x.rowNumber +
          ') لا تقع في يومٍ من أيّام سابعات الآخر. ';

      case 'BROKEN_LATE_START_HARD':
      case 'BROKEN_LATE_START':
        return 'لا يومَ يبدأ فيه عند الحصّة ' + x.min + ' أو بعدها — أحسن أيّامه يبدأ بالحصّة ' +
          x.start + ' (صفّ القيود ' + x.rowNumber + '، ' + (x.hard ? 'صلب' : 'مرن موزون') + '). ';
      case 'BROKEN_LATE_START_SOFT':
        return 'أحسن أيّام استئذانه يبدأ بالحصّة ' + x.start + ' والمثلى ' + x.optimal +
          ' (صفّ القيود ' + x.rowNumber + '). ';
      case 'BROKEN_NO_SYNC_HARD':
      case 'BROKEN_NO_SYNC':
        return '«' + x.aName + '» (' + x.classA + ') و«' + x.bName + '» (' + x.classB + ') يدرّسان في الوقت نفسه ' +
          '(صفّ القيود ' + x.rowNumber + '، ' + (x.hard ? 'صلب' : 'مرن موزون') + '). ';
      case 'BROKEN_FREE_DAY_HARD':
      case 'BROKEN_FREE_DAY':
        return 'لم يخلُ يومٌ من دروسه — أخفّ أيّامه (' + CONSTANTS.WEEK_DAYS[x.bestDay] + ') فيه ' +
          x.lessons + ' (صفّ القيود ' + x.rowNumber + '، «' + CONSTANTS.CONSTRAINTS_SHEET.FREE_DAYS_ABSOLUTE + '»). ';
      case 'BROKEN_CLASS_PAIR_HARD':
      case 'BROKEN_CLASS_PAIR':
        return 'درسان متتابعان للمعلّم نفسه في الصفّ نفسه (صفّ القيود ' + x.rowNumber + '، ' +
          (x.hard ? 'صلب' : 'مرن موزون') + '). ';
      case 'BROKEN_CLASS_DOUBLE':
        return 'درسا المعلّم في الصفّ نفسه بينهما حصّةٌ فأكثر (الحصّتان ' + pn(rec.period) + ' و' +
          pn(x.period2) + '، صفّ القيود ' + x.rowNumber + '). ';
      case 'BROKEN_CLASS_DOUBLE_RECESS':
        return 'درسا المعلّم في الصفّ نفسه متجاوران تفصلهما فرصة (الحصّتان ' + pn(rec.period) + ' و' +
          pn(x.period2) + '، صفّ القيود ' + x.rowNumber + '). ';
      case 'BROKEN_LATE_START_SEVENTH':
        return 'يوم استئذانه يبدأ بالحصّة ' + x.start + ' لكنّ سابعته في يومٍ آخر (صفّ القيود ' +
          x.rowNumber + '). ';
      default:
        return '';
    }
  };

  const whyOf = function (rec) {
    if (rec.verdict === 'STRUCTURAL_MEETING') {
      return 'اجتماع قسم ' + ((rec.extra && rec.extra.departmentName) || '') + ' في ' +
        dn(rec.day) + '/' + pn(rec.period) + ' يسحب مشرفي الجناح (خانته اختيرت' +
        ' كأقلّ ضررًا وقت البناء). الاجتماعات لا تتحرّك في الإصلاح فلا يمسّه تبديل دروس.';
    }
    const c = contextOf(rec);
    if (rec.verdict === 'SWAP_COSTLY') {
      const d = rec.swapDelta;
      const soft = (typeof rec.swapSoftDelta === 'number') ? rec.swapSoftDelta : 0;

      if (d < 0 && soft > 0 && (d + soft) >= 0) {
        return c + 'يوجد تبديل يُنقص عدّ الكسور ' + (-d) + ' نقطة لكنّه **يُفسد جودة' +
          ' جدول المعلّمَين** (فجوات/ثلاثيّات/سقف الأولى) بمقدار +' + soft +
          ' — فالمحصّلة ' + (d + soft > 0 ? '+' : '') + (d + soft) + '. التلدين رآه' +
          ' ورفضه عن حقّ. لا تنفّذه يدويًّا ولا تُعِد التوليد لأجله.';
      }
      if (d < 0) {

        const netTxt = (soft !== 0)
          ? ' (كسور ' + d + ' وجودة ' + (soft > 0 ? '+' : '') + soft + ')'
          : '';
        if (rec.anchoredByEngine === false) {
          return c + 'هذا النوع خارج فضاء بحث الإصلاح — المحرّك لا يحاول رفعه' +
            ' (يتحسّن عرضًا فقط). يوجد تبديلٌ يدويّ يُزيله ويُخفّض المحصّلة' + netTxt + '.';
        }
        return c + 'يوجد تبديل يُزيله ويُخفّض المحصّلة' + netTxt + ' — تركه التلدين' +
          ' (يُرجع أفضل ما رأى، ولا يضمن استنفاد كلّ تبديلٍ مُحسِّن). نفّذه يدويًّا.';
      }
      if (d === 0) {
        return c + 'الإصلاح بلغ قاعًا محلّيًّا: يوجد تبديل يُزيله بلا تغييرٍ في' +
          ' الإجمالي (مقايضة متكافئة لم يلتقطها المحرّك).';
      }
      return c + 'الإصلاح بلغ قاعًا محلّيًّا: أرخص تبديلٍ يُزيله يرفع الإجمالي +' + d +
        ' نقطة، والمحرّك لا يطبّق إلا ما يُخفّض.';
    }
    if (rec.verdict === 'HARD_BLOCKED') {
      const hs = (rec.hardTypes || []).map(function (h) { return GUARD_AR[h] || h; }).join(' + ');
      return c + 'كلّ تبديلٍ يُزيله يصطدم بقيدٍ صلب (' + (hs || 'الحارس الصلب') + ').';
    }
    if (rec.verdict === 'UNANALYZED') {
      return c + 'لم يكتمل تحليل هذا الكسر (بلغ المسح سقف المحاولات).';
    }
    return c + 'لا يوجد أيّ تبديلٍ داخل الصفّ يُزيله — عالقٌ بنيويًّا (ازدحام الجدول' +
      ' والقيود الصلبة).';
  };

  const replacementLabel = function (rec) {
    const rb = rec.replacementBreaks;
    if (!rb || rb.length === 0) return '';
    return rb.map(function (x) { return tAr(x.type) + (x.n > 1 ? ' ×' + x.n : ''); }).join('، ');
  };

  const solOf = function (rec) {
    let txt;
    if (rec.verdict === 'SWAP_COSTLY' && rec.bestSwap) {
      const a = rec.bestSwap.a, b = rec.bestSwap.b;
      const repl = replacementLabel(rec);
      const softD = (typeof rec.swapSoftDelta === 'number') ? rec.swapSoftDelta : 0;
      const netD = rec.swapDelta + softD;
      let cost, tail;
      if (rec.swapDelta < 0 && softD > 0 && netD >= 0) {

        cost = 'ويُنقص العدّ ' + (-rec.swapDelta) + ' نقطة لكنّه يرفع «الجودة الناعمة» +' +
          softD + ' (المحصّلة ' + (netD > 0 ? '+' : '') + netD + ')';
        tail = '. ⚠ لا تنفّذه — يُجمّل الرقم ويُسيء لجدول المعلّم فعليًّا.';
      } else {
        if (rec.swapDelta > 0) {
          cost = 'بكلفة +' + rec.swapDelta + ' نقطة' +
            (repl ? ' (يُنشئ/يُثقّل: ' + repl + ')' : '');
        } else if (rec.swapDelta === 0) {
          cost = 'بلا تغييرٍ في الإجمالي' + (repl ? ' (يستبدله بـ: ' + repl + ')' : '');
        } else {
          cost = 'ويُخفّض المحصّلة ' + netD + ' نقطة' +
            (softD !== 0 ? ' (كسور ' + rec.swapDelta + ' · جودة ' +
              (softD > 0 ? '+' : '') + softD + ')' : '');
        }

        tail = (rec.swapDelta < 0 && rec.anchoredByEngine === false)
          ? '. إعادة التوليد لن تلتقطه (خارج فضاء الإصلاح) — نفّذه يدويًّا أو اقبل الكسر.'
          : '. نفّذه يدويًّا أو اقبل الكسر.';
      }
      txt = 'بدّل في صفّ ' + a.classId + ': درس ' + dn(a.day) + '/' + pn(a.period) +
        ' مع درس ' + dn(b.day) + '/' + pn(b.period) + ' ← يُزيل الكسر ' + cost + tail;
    } else if (rec.verdict === 'HARD_BLOCKED') {
      txt = 'كلّ تبديل يُزيله يصطدم بقيد صلب — لا حلّ يدويّ داخل صفّه.';
    } else if (rec.verdict === 'STRUCTURAL_MEETING') {
      txt = 'بنيويّ من مرحلة الاجتماعات — خانة الاجتماع اختيرت كأقلّ ضررًا؛ الأرجح قبوله.';
    } else if (rec.verdict === 'UNANALYZED') {
      txt = 'أعد التوليد لاستكمال التحليل.';
    } else {
      txt = 'لا تبديل يُزيله دون كسرٍ أغلى — ثمن الإشباع، الأرجح قبوله.';
    }

    if (rec.type === 'BROKEN_NON_PRIORITY_2ND_LAST') {
      txt = 'لقبول هذه السابعة نهائيًّا (تُوقِف احتسابها كسرًا): ورقة القيود ← القسم' +
        ' الثالث ← النوع «عدد الحصص الأخيرة» ← الهدف «معلّم» = ' + tn(rec.civilId) +
        ' (يُختار من القائمة المنسدلة — لا يُلصَق) ← القيمة 3. | بديل الإزالة: ' + txt;
    }
    return txt;
  };

  records.sort(_breakRecordOrder);

  const remaining = {};

  const consumedWeight = {};
  if (baseline) {
    for (let i = 0; i < baseline.length; i++) {
      const bk = baseline[i].key;
      remaining[bk] = (remaining[bk] || 0) + 1;
    }
  }
  const srcOf = function (rec) {
    if (baseline === undefined) return SRC.GENERATED;
    if (baseline === null) return SRC.UNKNOWN;
    const k = breakRecordKey(rec);
    if (remaining[k] > 0) {
      remaining[k]--;
      if (typeof rec.weight === 'number') consumedWeight[k] = (consumedWeight[k] || 0) + rec.weight;
      return SRC.GENERATED;
    }
    return SRC.MANUAL;
  };

  const srcCol = [];
  const rows = records.map(function (rec) {
    const src = srcOf(rec);
    srcCol.push(src);
    let sol = solOf(rec);
    if (src === SRC.MANUAL) {

      const undo = undoOf(rec);
      if (undo) sol += '\n' + undo;
    }
    return [placeOf(rec), tAr(rec.type), src, rec.weight, whyOf(rec), sol];
  });

  let arisenCount = 0, arisenWeight = 0;
  for (let i = 0; i < records.length; i++) {
    if (srcCol[i] !== SRC.MANUAL) continue;
    arisenCount++;
    if (typeof records[i].weight === 'number') arisenWeight += records[i].weight;
  }
  let vanishedCount = 0, vanishedWeight = 0, vanishedUnweighted = 0;
  if (baseline) {
    const typeByKey = {};
    const baseWeightSum = {};
    const baseWeightMissing = {};
    for (let i = 0; i < baseline.length; i++) {
      const b = baseline[i];
      typeByKey[b.key] = b.type;
      if (typeof b.weight === 'number') baseWeightSum[b.key] = (baseWeightSum[b.key] || 0) + b.weight;
      else baseWeightMissing[b.key] = true;
    }
    for (const k in remaining) {
      const n = remaining[k];
      if (!(n > 0)) continue;
      vanishedCount += n;
      if (!baseWeightMissing[k]) {
        vanishedWeight += (baseWeightSum[k] || 0) - (consumedWeight[k] || 0);
        continue;
      }
      const w = _breakTypeWeight(typeByKey[k], ctx);
      if (typeof w === 'number') vanishedWeight += w * n;
      else vanishedUnweighted += n;
    }
  }
  const hasDiff = (arisenCount > 0 || vanishedCount > 0);
  const diffLine = hasDiff
    ? ('الفرق عن التوليد:  نشأ ' + arisenCount + ' (+' + arisenWeight + ')' +
       '  ·  زال ' + vanishedCount + ' (−' + vanishedWeight + ')' +
       (vanishedUnweighted > 0 ? ' [' + vanishedUnweighted + ' بلا وزن معرَّف]' : '') +
       '  ·  صافي العقوبة ' + ((arisenWeight - vanishedWeight) >= 0 ? '+' : '') +
       (arisenWeight - vanishedWeight))
    : '';

  const SHAPE_MERGE_TYPES = { BROKEN_ADJACENT_PAIR: true, BROKEN_SINGLE_GAP: true };
  const dispRows = [], dispSrc = [], dispRecs = [];
  const mergeAt = {};
  const mergeIdx = {};
  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    if (!SHAPE_MERGE_TYPES[rec.type] || !rec.civilId) {
      dispRows.push(rows[i]); dispSrc.push(srcCol[i]); dispRecs.push(rec);
      continue;
    }
    const k = rec.type + '|' + rec.civilId;
    if (mergeAt[k] === undefined) {
      mergeAt[k] = dispRows.length;
      mergeIdx[k] = [];
      dispRows.push(null); dispSrc.push(srcCol[i]); dispRecs.push(null);
    }
    mergeIdx[k].push(i);
    if (srcCol[i] === SRC.MANUAL) dispSrc[mergeAt[k]] = SRC.MANUAL;
  }
  const mergeKeys = Object.keys(mergeAt);
  for (let g = 0; g < mergeKeys.length; g++) {
    const k = mergeKeys[g];
    const idx = mergeIdx[k];
    const first = records[idx[0]];
    let units = 0, weight = 0;
    const dayNames = [], seenDays = {};
    const kinds = { RECESS: 0, MEETING: 0, BOTH: 0 };
    let costly = 0, phantom = 0, stuck = 0, useful = 0;
    let bestRec = null, bestNet = 0;
    for (let j = 0; j < idx.length; j++) {
      const r = records[idx[j]];

      units += 1;
      if (typeof r.weight === 'number') weight += r.weight;

      if (r.extra && kinds[r.extra.kind] !== undefined) kinds[r.extra.kind] += 1;

      const newDay = (r.day == null) || (seenDays[r.day] === undefined);
      if (r.day != null && newDay) {
        seenDays[r.day] = true;
        dayNames.push(dn(r.day));
      }

      if (!newDay) continue;
      const d = r.swapDelta;
      const soft = (typeof r.swapSoftDelta === 'number') ? r.swapSoftDelta : 0;
      if (typeof d !== 'number') { stuck++; continue; }
      const net = d + soft;

      if (net < 0) { useful++; if (bestRec === null || net < bestNet) { bestRec = r; bestNet = net; } }
      else if (d < 0) phantom++;
      else costly++;
    }

    const arN = function (n, one, two, few, many) {
      if (n === 1) return one;
      if (n === 2) return two;
      return n + ' ' + ((n >= 3 && n <= 10) ? few : many);
    };
    const dayN = function (n) { return arN(n, 'يومٌ واحد', 'يومان', 'أيّام', 'يومًا'); };
    const isPair = (first.type === 'BROKEN_ADJACENT_PAIR');
    const unitTxt = isPair
      ? arN(units, 'زوجٌ من حصّتين متتاليتين', 'زوجان من الحصص المتتالية',
            'أزواج من الحصص المتتالية', 'زوجًا من الحصص المتتالية')
      : arN(units, 'فجوةٌ مفردة', 'فجوتان مفردتان', 'فجوات مفردة', 'فجوةً مفردة');
    const parts = [];

    const soft = [];
    if (kinds.RECESS > 0)  soft.push(kinds.RECESS + ' تتخلّلها الفرصة');
    if (kinds.MEETING > 0) soft.push(kinds.MEETING + ' أحد طرفيها اجتماع');
    if (kinds.BOTH > 0)    soft.push(kinds.BOTH + ' فرصةٌ واجتماع معًا');
    if (soft.length) parts.push('منها ' + soft.join(' و') + ' (سعرها أخفّ)');
    if (useful > 0) parts.push(arN(useful, 'يومٌ فيه تبديلٌ نافع', 'يومان فيهما تبديلٌ نافع', 'أيّام فيها تبديلٌ نافع', 'يومًا فيها تبديلٌ نافع'));
    if (phantom > 0) parts.push(dayN(phantom) + ' تبديلُه يُجمّل الرقم ويُفسد الجودة');
    if (costly > 0) parts.push(dayN(costly) + ' أرخصُ تبديلٍ فيه يرفع الإجمالي');
    if (stuck > 0) parts.push(dayN(stuck) + ' بلا تبديلٍ يُزيله');
    const why = 'له ' + unitTxt + ' في ' +
      arN(dayNames.length, 'يومٍ واحد', 'يومين', 'أيّام', 'يومًا') +
      ' (' + dayNames.join('، ') + ')' +
      (isPair ? ' والمفضَّل فجوةٌ مفردة بينهما' : ' وهو يفضّل الحصص المتتابعة') + '. ' +
      (parts.length ? parts.join(' · ') + '.' : '');
    const sol = bestRec
      ? ('أنفع تبديلٍ متاح: ' + solOf(bestRec))
      : (phantom > 0
          ? '⚠ لا تبديلَ نافعًا — كلّ ما يُنقص العدّ يُفسد جودة الجدول أكثر. اقبله.'
          : 'لا تبديلَ يُخفّض المحصّلة داخل صفوفه — اقبله (وزنه أخفّ من أن يُزاحم).');
    dispRows[mergeAt[k]] = [placeOf(first), tAr(first.type), dispSrc[mergeAt[k]],
      weight, why, sol];
    dispRecs[mergeAt[k]] = { type: first.type, unit: 'TEACHER',
      civilId: first.civilId, weight: weight, extra: { units: units, days: dayNames.length } };
  }

  let sheet = SS.getSheetByName('تقرير الكسور');
  if (!sheet) {
    sheet = SS.insertSheet('تقرير الكسور');
  } else {
    sheet.clear();
    sheet.getRange(1, 1, sheet.getMaxRows(), sheet.getMaxColumns()).clearDataValidations();
    try {
      sheet.getRange(1, 1, sheet.getMaxRows(), sheet.getMaxColumns()).breakApart();
    } catch (e) {   }
  }
  sheet.setRightToLeft(true);

  const analysisSec = Math.round(analysis.elapsedMs / 100) / 10;

  const matchText = (isLive && hasDiff)
    ? CONSTANTS.BREAK_REPORT.MATCH_NA_TEXT
    : ('مطابقة العدّ مع _RepairReport (ج): ' + (countsOk ? 'نعم ✅' : 'لا ⚠️ راجع السجلّ'));
  const matchOk = (isLive && hasDiff) ? null : countsOk;

  const info = infoLines.slice();
  if (diffLine) info.push(diffLine);

  const blankCols = function (first) {
    const line = new Array(NCOLS);
    for (let i = 0; i < NCOLS; i++) line[i] = '';
    line[0] = first;
    return line;
  };

  const header = [
    blankCols('تقرير الكسور — لماذا بقي كلّ كسرٍ بعد الإصلاح'),
    ['penalty=' + rep.finalPenalty,
      'إجمالي الكسور=' + records.length,
      matchText +
        '\nالأنواع المرسّاة (مشتقّة): ' +
        ((analysis.anchoredTypes && analysis.anchoredTypes.length)
          ? analysis.anchoredTypes.join(' · ') : '—'),
      'زمن التحليل: ' + analysisSec + ' ث (محاولات ' + analysis.attempts +
        (analysis.truncated ? ' — بلغ السقف ⚠️' : '') + ')' +
        (runNote ? ('\n' + runNote) : ''),
      String(new Date()), ''],
  ];
  for (let i = 0; i < info.length; i++) header.push(blankCols(info[i]));
  header.push(['المعلّم/المكان', 'نوع الكسر', 'المصدر', 'الوزن', 'لماذا بقي', 'الحلّ']);

  sheet.getRange(1, 1, header.length, NCOLS).setValues(header);
  if (dispRows.length > 0) {
    sheet.getRange(header.length + 1, 1, dispRows.length, NCOLS).setValues(dispRows);
  }

  const BS = SpreadsheetApp.BorderStyle;

  const headRow = header.length;
  const title = sheet.getRange(1, 1, 1, NCOLS);
  title.merge();
  title.setBackground(PALETTE.TITLE_BG).setFontColor(PALETTE.TITLE_FG)
    .setFontSize(15).setFontWeight('bold')
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  sheet.setRowHeight(1, 34);

  sheet.getRange(2, 1, 1, NCOLS).setFontColor(PALETTE.RUN_FG).setFontSize(9);

  sheet.getRange(2, 3)
    .setFontColor(matchOk === null ? PALETTE.RUN_FG
      : (matchOk ? PALETTE.MATCH_OK : PALETTE.MATCH_BAD))
    .setFontWeight('bold');

  for (let i = 0; i < info.length; i++) {
    const r = 3 + i;
    const rng = sheet.getRange(r, 1, 1, NCOLS);
    rng.merge();
    rng.setFontColor(PALETTE.RUN_FG).setFontSize(10)
      .setVerticalAlignment('middle');
    sheet.setRowHeight(r, 20);
  }

  sheet.getRange(headRow, 1, 1, NCOLS).setBackground(PALETTE.HEAD_BG)
    .setFontColor(PALETTE.HEAD_FG)
    .setFontWeight('bold').setHorizontalAlignment('center').setVerticalAlignment('middle');
  sheet.setRowHeight(headRow, 26);
  sheet.setFrozenRows(headRow);

  sheet.setColumnWidth(1, 185);
  sheet.setColumnWidth(2, 135);
  sheet.setColumnWidth(3, 95);
  sheet.setColumnWidth(4, 60);
  sheet.setColumnWidth(5, 330);
  sheet.setColumnWidth(6, 440);

  if (dispRows.length > 0) {
    const dataStart = header.length + 1;
    const nRows = dispRows.length;

    const teacherCount = {};
    for (let i = 0; i < dispRecs.length; i++) {
      if (dispRecs[i].unit === 'TEACHER' && dispRecs[i].civilId) {
        teacherCount[dispRecs[i].civilId] = (teacherCount[dispRecs[i].civilId] || 0) + 1;
      }
    }

    const BR = CONSTANTS.BREAK_REPORT;
    const bg = [], faA = [], notes = [], srcFg = [];
    for (let i = 0; i < dispRecs.length; i++) {
      const w = dispRecs[i].weight;
      const rb = sevBg(w);
      const manual = (dispSrc[i] === SRC.MANUAL);

      bg.push([rb, rb, manual ? BR.SOURCE_MANUAL_BG : rb, rb, rb, solBg(w)]);
      srcFg.push([manual ? BR.SOURCE_MANUAL_FG : '#000000']);
      const cid = dispRecs[i].civilId;
      const recur = (dispRecs[i].unit === 'TEACHER' && cid && teacherCount[cid] >= 2);
      faA.push([recur ? PALETTE.RECUR_FG : '#000000']);
      notes.push([recur ? ('لهذا المعلّم ' + teacherCount[cid] + ' كسور في هذا التقرير.') : '',
        '', '', '', '', '']);
    }

    const dataRange = sheet.getRange(dataStart, 1, nRows, NCOLS);
    dataRange.setBackgrounds(bg);
    dataRange.setVerticalAlignment('top');
    dataRange.setBorder(true, true, true, true, true, true, PALETTE.GRID, BS.SOLID);
    dataRange.setNotes(notes);

    sheet.getRange(dataStart, 1, nRows, 1).setFontColors(faA);

    sheet.getRange(dataStart, 3, nRows, 1).setFontColors(srcFg)
      .setHorizontalAlignment('center').setFontSize(9);

    sheet.getRange(dataStart, 5, nRows, 2).setWrap(true);
    sheet.getRange(dataStart, 4, nRows, 1).setHorizontalAlignment('center');

    sheet.getRange(dataStart, 6, nRows, 1)
      .setBorder(null, true, null, null, null, null, PALETTE.SOL_BORDER, BS.SOLID_MEDIUM);

    sheet.autoResizeRows(dataStart, nRows);
  }

  try {
    let secRow = header.length + dispRows.length + 2;

    const needRows = secRow + 40;
    if (sheet.getMaxRows() < needRows) {
      sheet.insertRowsAfter(sheet.getMaxRows(), needRows - sheet.getMaxRows());
    }
    const blank6 = function (a, b, c, d, e, f) {
      return [a || '', b || '', c || '', d || '', e || '', f || ''];
    };
    const putSection = function (titleText, headRowCells, bodyRows, titleBg) {
      sheet.getRange(secRow, 1, 1, NCOLS).setValues([blank6(titleText)]).merge()
        .setBackground(titleBg).setFontColor(PALETTE.TITLE_FG)
        .setFontWeight('bold').setHorizontalAlignment('center');
      secRow++;
      if (headRowCells) {
        sheet.getRange(secRow, 1, 1, NCOLS).setValues([headRowCells])
          .setBackground(PALETTE.HEAD_BG).setFontColor(PALETTE.HEAD_FG)
          .setFontWeight('bold').setHorizontalAlignment('center');
        secRow++;
      }
      if (bodyRows.length > 0) {
        const rng = sheet.getRange(secRow, 1, bodyRows.length, NCOLS);
        rng.setValues(bodyRows).setVerticalAlignment('top')
          .setBorder(true, true, true, true, true, true, PALETTE.GRID, BS.SOLID);
        sheet.getRange(secRow, 5, bodyRows.length, 2).setWrap(true);
        secRow += bodyRows.length;
      }
      secRow++;
    };

    const unmet = (typeof collectUnmetConstraints === 'function')
      ? collectUnmetConstraints(state, ctx, O.model || null) : [];
    const unmetRows = [];
    for (let i = 0; i < unmet.length; i++) {
      const u = unmet[i];
      unmetRows.push(blank6(u.title,
        (u.severity === 'CRITICAL') ? '⛔ حرج' : '⚠ عالٍ',
        '', '', u.detail, u.fix));
    }
    if (unmetRows.length === 0) {
      unmetRows.push(blank6('✓ لا شيء', '', '', '',
        'كلّ ما يمكن التحقّق منه من الجدول الحيّ متحقّق: لا معلّم في خانةٍ ' +
        'محجوبة، ولا حصّة ناقصة عن التوزيع، وقيود أيّام الاجتماع وحصصه مستوفاة.',
        ''));
    }
    putSection('⚠ قيودٌ لم تتحقّق — وقائع بلا وزنٍ لا تظهر في الجدول أعلاه',
      ['الواقعة', 'الشدّة', '', '', 'التفصيل', 'الحلّ'], unmetRows, '#8d6e63');

    if (typeof diSoftBreakdown === 'function') {
      const soft = diSoftBreakdown(state, ctx);
      const LABEL = {
        GAP:           'فجوات في يوم المعلّم (حصّتان فأكثر)',
        GAP_LARGE:     'فجوة كبيرة (تجاوزت العتبة)',
        GAP_HUGE:      'فجوة ضخمة',
        TRIPLE:        'ثلاث حصصٍ متتالية',
        TRIPLE_REPEAT: 'تكرار الثلاثيّات في أكثر من يوم',
        HOD_SIXTH:     'سادسةُ رئيس قسمٍ محمَّل',
        FIRST_OVER:    'تجاوز سقف الحصص الأولى',
      };
      const order = ['GAP', 'GAP_LARGE', 'GAP_HUGE', 'TRIPLE', 'TRIPLE_REPEAT',
        'HOD_SIXTH', 'FIRST_OVER'];
      const softRows = [];
      for (let i = 0; i < order.length; i++) {
        const k = order[i];
        const e = soft.byItem[k];
        if (!e || e.n === 0) continue;
        softRows.push(blank6(LABEL[k], String(e.n), '', String(e.w), '', ''));
      }
      const top5 = soft.perTeacher.slice(0, 5).map(function (t) {
        return t.shortName + ' (' + t.penalty + ')';
      });
      softRows.push(blank6('— المجموع —', '', '', String(soft.total),
        'هذا الرقم **لا يدخل** في penalty أعلاه. و«⚡ تحسين عميق» يوازن ' +
        'المجموعَين معًا (كسور + ناعم)، فقد يرفع الكسور قليلًا ليخفض هذا كثيرًا ' +
        '— وهو الصواب لا خطأ.',
        (top5.length ? ('أثقل المعلّمين: ' + top5.join(' · ') +
          '  ·  المتأثّرون: ' + soft.perTeacher.length) : '')));
      putSection('راحة المعلّمين — الطبقة الناعمة (خارج العقوبة أعلاه)',
        ['البند', 'العدد', '', 'الوزن', 'ملاحظة', ''], softRows, '#455a64');
    }
  } catch (secErr) {
    Logger.log('تحذير: تعذّرت كتابة قسمَي الذيل في تقرير الكسور — ' + secErr.message);
  }

  if (O.out) {
    O.out.arisenCount = arisenCount;
    O.out.arisenWeight = arisenWeight;
    O.out.vanishedCount = vanishedCount;
    O.out.vanishedWeight = vanishedWeight;
    O.out.vanishedUnweighted = vanishedUnweighted;
    O.out.hasDiff = hasDiff;
    O.out.countsOk = countsOk;
  }

  Logger.log('تقرير الكسور: صفوف=' + dispRows.length + ' (سجلّات ' + records.length + ')، مطابقة العدّ=' + countsOk +
    (countsOk ? '' : ' [' + mismatches.join(' | ') + ']') +
    (isLive ? ('، الفرق: نشأ ' + arisenCount + '/+' + arisenWeight +
      '، زال ' + vanishedCount + '/−' + vanishedWeight) : '') +
    '، زمن التحليل=' + analysis.elapsedMs + 'ms، محاولات=' + analysis.attempts +
    '، مبتور=' + analysis.truncated +
    '، زمن الكتابة الكلّيّ=' + (Date.now() - t0) + 'ms');

  return records;
}
