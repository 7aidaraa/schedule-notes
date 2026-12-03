

function buildSchedule(model) {

  _assertSheetsMatchRegistry();

  const t0 = Date.now();

  const state = createScheduleState(model);
  const ctx = _buildBuilderContext(model, state);
  const exceptions = [];

  const blockApply = applyTeacherBlocks(state, ctx.teacherBlocks, { only: 'ATTENDANCE' });
  for (let i = 0; i < ctx.teacherBlocks.warnings.length; i++) {
    Logger.log('تحذير: ' + ctx.teacherBlocks.warnings[i]);
  }

  for (let i = 0; i < blockApply.skipped.length; i++) {
    const sk = blockApply.skipped[i];
    exceptions.push({ type: 'TEACHER_BLOCK_SKIPPED', severity: 'STRUCTURAL',
      civilId: sk.civilId, target: sk.shortName, day: sk.day, period: sk.period });
  }

  const tMeet = Date.now();
  _placeMeetingsPhase(model, state, ctx, exceptions);
  const meetingsMs = Date.now() - tMeet;

  const lessonBlockApply = applyTeacherBlocks(state, ctx.teacherBlocks, { only: 'LESSON' });
  for (let i = 0; i < lessonBlockApply.skipped.length; i++) {
    const sk = lessonBlockApply.skipped[i];
    exceptions.push({ type: 'TEACHER_BLOCK_SKIPPED', severity: 'STRUCTURAL',
      civilId: sk.civilId, target: sk.shortName, day: sk.day, period: sk.period });
  }

  ctx.absoluteFreeHint = planAbsoluteFreeHints(state, ctx);
  const absHintCells = [];
  Object.keys(ctx.absoluteFreeHint).forEach(function (cid) {
    const d = ctx.absoluteFreeHint[cid];
    for (let p = 0; p < ctx.periods; p++) {
      if (!state.isTeacherFree(cid, d, p)) continue;
      state.place(cid, d, p, { kind: 'BLOCK', lessonOnly: true });
      absHintCells.push([cid, d, p]);
    }
  });
  if (absHintCells.length > 0) {
    Logger.log('أيام التفرّغ «مطلق» — اقتراح الباني: ' + Object.keys(ctx.absoluteFreeHint).map(function (c) {
      return (ctx.teacherBlocks.byCivilId[c].shortName || c) + ' ⟵ ' + CONSTANTS.WEEK_DAYS[ctx.absoluteFreeHint[c]];
    }).join(' · '));
  }

  const tDerive = Date.now();
  const groups = _deriveGroups(model, ctx);
  const deriveMs = Date.now() - tDerive;

  const blockedStats = _reserveBlockedTeachers(state, ctx, groups, exceptions);

  _reserveHodConstraints(state, ctx, groups, exceptions);

  const seventhStats = _reserveSeventhLayer(state, ctx, groups, exceptions);

  const blockStats = _reserveConsecutiveBlocks(state, ctx, groups, exceptions);

  const tReserve = Date.now();
  _reserveDailyCoverage(state, ctx, groups, exceptions);
  const reserveMs = Date.now() - tReserve;

  const tLoop = Date.now();
  const stats = _runGreedyLoop(state, ctx, groups, exceptions);
  const greedyMs = Date.now() - tLoop;

  for (let i = 0; i < absHintCells.length; i++) {
    state.unplace(absHintCells[i][0], absHintCells[i][1], absHintCells[i][2]);
  }

  stats.placed   += blockedStats.placed + seventhStats.placed + blockStats.placed;
  stats.unplaced += blockedStats.unplaced;
  stats.broken   += blockedStats.broken;

  const blockViolations = verifyTeacherBlocks(state, ctx.teacherBlocks);
  for (let i = 0; i < blockViolations.length; i++) {
    const v = blockViolations[i];
    Logger.log('⛔ خرق حجب (الباني): «' + v.shortName + '» في ' +
      CONSTANTS.WEEK_DAYS[v.day] + '/' + CONSTANTS.PERIOD_ORDINALS[v.period] +
      ' صفّ ' + v.classId + ' — خارج نافذته.');
    exceptions.push({ type: 'TEACHER_BLOCK_VIOLATION', severity: 'CRITICAL',
      civilId: v.civilId, target: v.shortName, classId: v.classId,
      day: v.day, period: v.period });
  }

  const audit = _buildAuditState_FromState(state, ctx, exceptions);
  const globalScore = _computeGlobalScore(state, ctx, audit);

  return {
    schedule:    state,
    ctx:         ctx,
    groups:      groups,
    audit:       audit,
    globalScore: globalScore,
    exceptions: exceptions,
    timing: {
      totalMs:     Date.now() - t0,
      perPhaseMs:  { meetings: meetingsMs, derive: deriveMs, reserve: reserveMs, greedy: greedyMs },
    },
    stats: stats,
  };
}

function _buildBuilderContext(model, state) {
  const dim = state.getDimensions();
  const days = dim.days;
  const periods = dim.periods;

  const teacherByCivilId = {};
  for (let i = 0; i < model.teachers.length; i++) {
    teacherByCivilId[String(model.teachers[i].civilId)] = model.teachers[i];
  }

  const teachersByDept = {};
  const reserveCandidatesByDept = {};
  for (let i = 0; i < model.teachers.length; i++) {
    const teacher = model.teachers[i];
    if (!teacher.department) continue;
    const dep = teacher.department;
    const cid = String(teacher.civilId);
    if (!teachersByDept[dep]) teachersByDept[dep] = [];
    teachersByDept[dep].push(cid);
    if (!isHeadOfDepartment(teacher)) {
      if (!reserveCandidatesByDept[dep]) reserveCandidatesByDept[dep] = [];
      reserveCandidatesByDept[dep].push(cid);
    }
  }

  const keyBySubjectName = {};
  const subjKeys = Object.keys(CONSTANTS.SUBJECTS);
  for (let i = 0; i < subjKeys.length; i++) {
    keyBySubjectName[CONSTANTS.SUBJECTS[subjKeys[i]].name] = subjKeys[i];
  }

  const capacityBySubjectKey = {};
  for (let i = 0; i < model.constraints.labs.length; i++) {
    const lab = model.constraints.labs[i];
    const k = keyBySubjectName[lab.subject];
    if (k) capacityBySubjectKey[k] = Number(lab.capacity);
  }

  const deptCodeByName = {};
  const deptCodes = Object.keys(CONSTANTS.DEPARTMENTS);
  for (let i = 0; i < deptCodes.length; i++) {
    const d = CONSTANTS.DEPARTMENTS[deptCodes[i]];
    deptCodeByName[d.name] = d.code;
  }
  const subjectKeysByDeptCode = {};
  for (let i = 0; i < subjKeys.length; i++) {
    const code = CONSTANTS.SUBJECTS[subjKeys[i]].departmentCode;
    if (!subjectKeysByDeptCode[code]) subjectKeysByDeptCode[code] = [];
    subjectKeysByDeptCode[code].push(subjKeys[i]);
  }

  const tailSubjectKeys = {};
  const tailList = (CONSTANTS.LAST_PERIOD_RULES.TAIL_PREFERRED_SUBJECT_KEYS || []);
  for (let i = 0; i < tailList.length; i++) {
    if (CONSTANTS.SUBJECTS[tailList[i]]) tailSubjectKeys[tailList[i]] = true;
    else Logger.log('تحذير (تفضيل آخر اليوم): مفتاح مادّة غير معروف «' +
      tailList[i] + '» — تُجوهِل.');
  }

  const bannedLastSubjectKeys = {};
  const addBannedDept = function (deptName) {
    const code = deptCodeByName[deptName];
    const keys = code ? (subjectKeysByDeptCode[code] || []) : [];
    for (let j = 0; j < keys.length; j++) bannedLastSubjectKeys[keys[j]] = true;
  };
  if (model.constraints.departments.length > 0) {
    for (let i = 0; i < model.constraints.departments.length; i++) {
      const dep = model.constraints.departments[i];
      if (String(dep.banned).trim() === CONSTANTS.YES) addBannedDept(dep.name);
    }
  } else {

    const fb = CONSTANTS.LAST_PERIOD_RULES.BANNED_DEPARTMENTS;
    for (let i = 0; i < fb.length; i++) addBannedDept(fb[i]);
  }

  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const TT = CS.TARGET_TYPE_VOCAB;
  const RT_DAILY  = CS.RT.DAILY;

  const RT_LASTCAP = CS.RT.LAST_CAP;

  const RT_DEPT_MEET = CS.RT.DEPT_MEET_COUNT;
  const RT_DEPT_DAY  = CS.RT.DEPT_MEET_DAY;
  const RT_DEPT_PERIOD = CS.RT.DEPT_MEET_PERIOD;

  const RT_PREFER_CONSEC = CS.RT.PREFER_CONSEC;

  const RT_GOVT_EXEMPT = CS.RT.GOVT_EXEMPT;
  const DISABLED = CS.ENFORCEMENT_DISABLED_LEGACY;
  const ADMIN_NAME = CONSTANTS.TEACHER_CATEGORIES.ADMINISTRATIVE.name;
  const REGULAR_NAME = CONSTANTS.TEACHER_CATEGORIES.REGULAR.name;

  const priorityDeptNames = new Set();
  if (model.constraints.departments.length > 0) {
    for (let i = 0; i < model.constraints.departments.length; i++) {
      const dep = model.constraints.departments[i];
      if (String(dep.priority).trim() === CONSTANTS.YES) priorityDeptNames.add(dep.name);
    }
  } else {
    const fbp = CONSTANTS.LAST_PERIOD_RULES.PRIORITY_DEPARTMENTS_FOR_SECOND;
    for (let i = 0; i < fbp.length; i++) priorityDeptNames.add(fbp[i]);
  }

  const overrideCapBySubjectKey = {};

  const consecutiveSubjects = {};
  const PATTERN_CONSEC = CS.PATTERN_VOCAB[0];
  const ENF_HARD = CS.ENFORCEMENT_LEVELS[0];

  const prefersConsecutive = {};

  const govtExempt = {};

  const lastCapByTeacher = {};

  const capFromTeacher = {};
  const capFromSubject = {};

  const softCapFromTeacher = {};
  const softCapFromSubject = {};

  const lastCapSubjectTargets = [];

  const civilIdsBySubjectName = {};
  const hodSkippedBySubjectName = {};
  for (let i = 0; i < model.teachers.length; i++) {
    const tSubj = model.teachers[i];
    const subjNames = [tSubj.subject, tSubj.subject_2];

    const isHod = isHeadOfDepartment(tSubj);
    for (let s = 0; s < subjNames.length; s++) {
      const sn = String(subjNames[s] === null || subjNames[s] === undefined ?
        '' : subjNames[s]).trim();
      if (sn === '') continue;
      const bucket = isHod ? hodSkippedBySubjectName : civilIdsBySubjectName;
      if (!bucket[sn]) bucket[sn] = [];
      bucket[sn].push(String(tSubj.civilId));
    }
  }

  for (let i = 0; i < model.constraints.rules.length; i++) {
    const r = model.constraints.rules[i];
    if (String(r.enabled).trim() !== CONSTANTS.YES) continue;
    if (String(r.enforcement).trim() === DISABLED) continue;

    if (r.targetType === TT[1]) {
      if (r.ruleType === RT_DAILY) {

        const k = keyBySubjectName[r.target];
        const v = Number(r.value);
        if (k && !isNaN(v) && v >= 1) overrideCapBySubjectKey[k] = v;

        if (k && String(r.pattern).trim() === PATTERN_CONSEC) {
          const isHard = (String(r.enforcement).trim() === ENF_HARD);
          const wRaw = Number(r.weight);
          const w = (!isNaN(wRaw) && wRaw > 0) ? wRaw : null;
          consecutiveSubjects[k] = { hard: isHard, weight: w, name: r.target };
        }
      } else if (r.ruleType === RT_LASTCAP) {

        const vSubj = String(r.value === null || r.value === undefined ? '' : r.value)
          .trim() === '' ? NaN : Number(r.value);
        const subjCids = civilIdsBySubjectName[r.target];
        if (isNaN(vSubj) || vSubj < 0) {
          Logger.log('تحذير (سقف السابعات الفرديّ): القيمة «' + r.value +
            '» في الصفّ ' + r.rowNumber + ' للمادّة «' + r.target +
            '» ليست عددًا ≥ 0 — تجاهُل القاعدة.');
        } else if (_lastCapLevelOf(r).off || _lastCapLevelOf(r).bad) {

        } else if (_lastCapLevelOf(r).soft) {
          for (let c = 0; c < (subjCids || []).length; c++) {
            _lastSoftCapMerge(softCapFromSubject, subjCids[c], vSubj, _lastCapLevelOf(r).w, r.rowNumber);
          }
        } else if (!subjCids || subjCids.length === 0) {
          Logger.log('تحذير (سقف السابعات الفرديّ): المادّة «' + r.target +
            '» في الصفّ ' + r.rowNumber +
            ' لا معلّم مؤهَّلًا لها بعد استثناء رؤساء الأقسام — تجاهُل القاعدة.');
        } else {
          if (lastCapSubjectTargets.indexOf(r.target) < 0) {
            lastCapSubjectTargets.push(r.target);
          }
          for (let c = 0; c < subjCids.length; c++) {
            const cidS = subjCids[c];
            const prevS = capFromSubject[cidS];

            if (prevS && prevS.value !== vSubj) {
              Logger.log('تحذير (سقف السابعات الفرديّ): المعلّم «' +
                (model.shortNameByCivilId[cidS] || cidS) +
                '» يشمله صفّا «' + TT[1] + '»: «' + prevS.subject + '»=' + prevS.value +
                ' و«' + r.target + '»=' + vSubj + ' (الصفّ ' + r.rowNumber +
                ') — تُعتمَد الأصغر (' + Math.min(prevS.value, vSubj) + ').');
            }
            if (!prevS || vSubj < prevS.value) {
              capFromSubject[cidS] = { value: vSubj, subject: r.target };
            }
          }
        }
      } else if (r.ruleType !== '' && r.ruleType !== RT_DEPT_MEET &&
                 r.ruleType !== RT_DEPT_DAY && r.ruleType !== RT_DEPT_PERIOD &&

                 r.ruleType !== CS.RT.NO_PERIODS &&
                 r.ruleType !== RT_PREFER_CONSEC) {

        Logger.log('تحذير (القواعد الفرديّة): نوع القيد «' + r.ruleType +
          '» غير مدعوم لنوع الهدف «' + TT[1] + '» في الصفّ ' + r.rowNumber +
          ' — تجاهُل الصفّ.');
      }
      continue;
    }

    if (r.targetType === TT[0] || r.targetType === TT[2]) {
      let cids = [];
      if (r.targetType === TT[0]) {
        const cid = model.civilIdByShortName[r.target];
        if (cid !== undefined) cids = [String(cid)];
        else if (r.ruleType === RT_LASTCAP) {

          Logger.log('تحذير (سقف السابعات الفرديّ): الهدف «' + r.target +
            '» في الصفّ ' + r.rowNumber +
            ' لا يُطابق اسمًا قصيرًا فريدًا — تجاهُل القاعدة.');
        }
      }

      if (r.ruleType === RT_LASTCAP && r.targetType === TT[2]) {
        Logger.log('تحذير (سقف السابعات الفرديّ): نوع الهدف «' + TT[2] +
          '» غير مدعوم للقيد «' + RT_LASTCAP + '» في الصفّ ' + r.rowNumber +
          ' — المدعوم «' + TT[0] + '» أو «' + TT[1] + '». تجاهُل الصفّ.');
      }

      if ((r.ruleType === RT_PREFER_CONSEC || r.ruleType === RT_GOVT_EXEMPT) &&
          r.targetType === TT[2]) {
        Logger.log('تحذير (قيدٌ شخصيّ): نوع الهدف «' + TT[2] + '» غير مدعوم للقيد «' +
          r.ruleType + '» في الصفّ ' + r.rowNumber + ' — المدعوم «' + TT[0] +
          '» وحده. تجاهُل الصفّ.');
      }

      for (let c = 0; c < cids.length; c++) {
        if (r.ruleType === RT_PREFER_CONSEC && r.targetType === TT[0]) {
          prefersConsecutive[cids[c]] = true;
        }
        else if (r.ruleType === RT_GOVT_EXEMPT && r.targetType === TT[0]) {
          govtExempt[cids[c]] = true;
        }
        else if (r.ruleType === RT_LASTCAP && r.targetType === TT[0]) {

          const v = String(r.value === null || r.value === undefined ? '' : r.value)
            .trim() === '' ? NaN : Number(r.value);
          if (isNaN(v) || v < 0) {
            Logger.log('تحذير (سقف السابعات الفرديّ): القيمة «' + r.value +
              '» في الصفّ ' + r.rowNumber + ' ليست عددًا ≥ 0 — تجاهُل القاعدة.');
          } else if (_lastCapLevelOf(r).off || _lastCapLevelOf(r).bad) {

          } else if (_lastCapLevelOf(r).soft) {
            _lastSoftCapMerge(softCapFromTeacher, cids[c], v, _lastCapLevelOf(r).w, r.rowNumber);
          } else {

            const prevT = capFromTeacher[cids[c]];
            if (typeof prevT === 'number' && prevT !== v) {
              Logger.log('تحذير (سقف السابعات الفرديّ): للمعلّم «' +
                (model.shortNameByCivilId[cids[c]] || cids[c]) + '» صفّا «' + TT[0] +
                '» بقيمتين (' + prevT + ' و' + v + '، آخرهما الصفّ ' + r.rowNumber +
                ') — تُعتمَد الأصغر (' + Math.min(prevT, v) + ').');
            }
            capFromTeacher[cids[c]] =
              (typeof prevT === 'number') ? Math.min(prevT, v) : v;
          }
        }
      }
    }
  }

  const capSourceLabel = {};
  const subjCapCids = Object.keys(capFromSubject);
  for (let i = 0; i < subjCapCids.length; i++) {
    const cidM = subjCapCids[i];
    lastCapByTeacher[cidM] = capFromSubject[cidM].value;
    capSourceLabel[cidM] = TT[1] + ': ' + capFromSubject[cidM].subject;
  }
  const teacherCapCids = Object.keys(capFromTeacher);
  for (let i = 0; i < teacherCapCids.length; i++) {
    const cidM = teacherCapCids[i];
    lastCapByTeacher[cidM] = capFromTeacher[cidM];
    capSourceLabel[cidM] = TT[0];
  }

  const capCids = Object.keys(lastCapByTeacher);
  if (capCids.length > 0) {
    const capParts = [];
    for (let i = 0; i < capCids.length; i++) {
      capParts.push((model.shortNameByCivilId[capCids[i]] || capCids[i]) +
        ' (' + capCids[i] + ')=' + lastCapByTeacher[capCids[i]] +
        ' [' + (capSourceLabel[capCids[i]] || '') + ']');
    }
    Logger.log('سقف السابعات الفرديّ (يَجُبّ العامّ): ' + capParts.join('، '));
  }

  if (lastCapSubjectTargets.length > 0) {
    const hodParts = [];
    let hodTotal = 0;
    for (let i = 0; i < lastCapSubjectTargets.length; i++) {
      const sn = lastCapSubjectTargets[i];
      const skipped = hodSkippedBySubjectName[sn] || [];
      if (skipped.length === 0) continue;
      const hodNames = [];
      for (let k = 0; k < skipped.length; k++) {
        hodNames.push(model.shortNameByCivilId[skipped[k]] || skipped[k]);
      }
      hodTotal += skipped.length;
      hodParts.push(sn + ': ' + hodNames.join('، '));
    }
    Logger.log('توسيع «' + TT[1] + '» لسقف السابعات — مواد مستهدَفة: ' +
      lastCapSubjectTargets.join('، ') + ' | رؤساء أقسام متخطَّون: ' + hodTotal +
      (hodParts.length > 0 ? ' (' + hodParts.join(' | ') + ')' : ''));
  }

  const P = model.constraints.params || {};
  const PR = model.constraints.paramRows || {};
  const LP = CONSTANTS.LAST_PERIOD_RULES;
  const FP = CONSTANTS.FIRST_PERIOD_RULES;

  const paramError = function (key, why, fix) {
    let label = key, sheetName = CONSTANTS.CONSTRAINTS_SHEET.NAME;
    const reg = getFieldRegistry();
    for (let r = 0; r < reg.length; r++) {
      if (reg[r].key === key) {
        label = reg[r].label;
        sheetName = (reg[r].sheet === 'SETTINGS')
          ? CONSTANTS.SHEETS.SETTINGS : CONSTANTS.CONSTRAINTS_SHEET.NAME;
        break;
      }
    }
    const rowN = PR[key];
    const rowSuffix = (typeof rowN === 'number') ? ('، الصفّ ' + rowN) : '';
    return new Error('حقلٌ حيٌّ بلا قيمة صالحة: ' + key + ' (' + label + ') — ' +
      sheetName + rowSuffix + '. ' + why + '. الخليّة الفارغة ليست قيمةً افتراضيّة — ' +
      fix + ' (يُطابَق بعمود الاسم) أو أبلغ عن الحقل.');
  };
  const isEmptyRaw = function (raw) {
    return raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '');
  };
  const numParam = function (key) {
    const raw = P[key];
    const isEmpty = isEmptyRaw(raw);
    const numeric = isEmpty ? NaN : Number(raw);
    if (isEmpty || isNaN(numeric)) {
      throw paramError(key, isEmpty
        ? (raw === undefined ? 'لا مفتاح له في الورقة (صفٌّ غائب)' : 'الخليّة فارغة')
        : ('القيمة «' + raw + '» ليست رقمًا'), 'اكتب رقمًا في خليّة هذا العنوان');
    }
    return numeric;
  };

  const boolParam = function (key) {
    const raw = P[key];
    const v = isEmptyRaw(raw) ? '' : String(raw).trim();
    if (v === CONSTANTS.YES) return true;
    if (v === CONSTANTS.NO) return false;
    throw paramError(key, v === ''
      ? (raw === undefined ? 'لا مفتاح له في الورقة (صفٌّ غائب)' : 'الخليّة فارغة')
      : ('القيمة «' + raw + '» ليست «' + CONSTANTS.YES + '» ولا «' + CONSTANTS.NO + '»'),
      'اختر «' + CONSTANTS.YES + '» أو «' + CONSTANTS.NO + '» في خليّة هذا العنوان');
  };
  const params = {
    lastDesired:       numParam('LAST_DESIRED_MAX'),
    lastAllowed:       numParam('LAST_ALLOWED_MAX'),
    lastHard:          numParam('LAST_HARD_MAX'),
    lastSupervisorMax: numParam('LAST_SUPERVISOR_MAX'),

    np2lThreshold:     numParam('LAST_2ND_LIGHT_THRESHOLD'),
    np2lWeightLight:   numParam('LAST_2ND_WEIGHT_LIGHT'),
    np2lWeightHeavy:   numParam('LAST_2ND_WEIGHT_HEAVY'),
    firstMaxPct:       numParam('FIRST_MAX_PERCENTAGE'),

    firstRoundMethod:  _resolveFirstRounding(P.FIRST_ROUNDING_METHOD),
    firstHardMax:      numParam('FIRST_HARD_MAX'),

    enforceDailyCoverage:   boolParam('ENFORCE_DAILY_COVERAGE'),
    dailyCoverageMinWeekly: numParam('DAILY_COVERAGE_MIN_WEEKLY'),
  };

  const lastSoftCapByTeacher = {};
  const softMerged = Object.assign({}, softCapFromSubject, softCapFromTeacher);
  Object.keys(softMerged).sort().forEach(function (cidS) {
    const sc = softMerged[cidS];
    const capOvS = lastCapByTeacher[cidS];
    const effHard = (typeof capOvS === 'number') ? capOvS : params.lastHard;
    if (sc.cap < effHard) { lastSoftCapByTeacher[cidS] = sc; return; }
    Logger.log('تحذير (سقف السابعات المرن): «' + (model.shortNameByCivilId[cidS] || cidS) + '» سقفه المرن ' +
      sc.cap + ' (الصفّ ' + sc.row + ') ليس دون سقفه الصلب ' + effHard + ' — لا أثر له.');
  });

  const supervisorCountByWing = {};
  const wings = Object.keys(model.supervisorsByWing || {});
  for (let i = 0; i < wings.length; i++) {
    supervisorCountByWing[wings[i]] = (model.supervisorsByWing[wings[i]] || []).length;
  }

  if (!(model.settings && model.settings.govtDay)) {
    throw new Error('buildSchedule: model.settings.govtDay غائبٌ — عطلٌ بنيويّ في تحميل الإعدادات.');
  }
  const gd = model.settings.govtDay;
  const govtLightDay = {
    enabled: gd.enabled === true,
    optimal: gd.optimalEndPeriod,
    maxEnd:  gd.maxEndPeriod,
    wHard:   gd.wHard,
    wSoft:   gd.wSoft,
  };

  if (!(model.settings && model.settings.dayBalance)) {
    throw new Error('buildSchedule: model.settings.dayBalance غائبٌ — عطلٌ بنيويّ في تحميل الإعدادات.');
  }

  const hodsByClass = {};
  for (let i = 0; i < model.assignments.length; i++) {
    const a = model.assignments[i];

    const hcid = model.civilIdByShortName[a.teacherShortName];
    const ht = hcid ? teacherByCivilId[String(hcid)] : null;
    if (!ht || !isHeadOfDepartment(ht)) continue;
    if (!hodsByClass[a.className]) hodsByClass[a.className] = [];
    if (hodsByClass[a.className].indexOf(String(hcid)) < 0) hodsByClass[a.className].push(String(hcid));
  }

  const seventhLinks = deriveSeventhLinks(model).links;
  if (seventhLinks.length > 0) {
    Logger.log('ربط السابعات: ' + seventhLinks.map(function (L) {
      return L.aName + ' ⟵ ' + L.bName + ' (وزن ' + L.weight + '، الصفّ ' + L.rowNumber + ')';
    }).join(' · '));
  }

  const teacherBlocks = deriveTeacherBlocks(model);
  const tbCtx = { teacherBlocks: teacherBlocks };
  const freeDayByClassSubject = buildFreeDayClassSubjectMap(model, tbCtx);

  Object.keys(teacherBlocks.preferConsecW || {}).forEach(function (c) { prefersConsecutive[c] = true; });
  Object.keys(teacherBlocks.byCivilId).forEach(function (c) {
    if (freeDayHasHard(tbCtx, c)) govtExempt[c] = true;
  });
  const lateStartRules = deriveLateStartRules(model).rules.filter(function (r) {
    return !freeDayHasHard(tbCtx, r.civilId);
  });
  for (let i = 0; i < lateStartRules.length; i++) govtExempt[lateStartRules[i].civilId] = true;
  if (lateStartRules.length > 0) {
    Logger.log('يوم الاستئذان الصباحي: ' + lateStartRules.map(function (r) {
      return r.name + ' (' + (r.hard ? 'صلب' : 'وزن ' + r.weight) + '، الصفّ ' + r.rowNumber + ')';
    }).join(' · '));
  }
  const engineWeights = getEngineWeights(model);

  const noSyncDerived = deriveNoSyncRules(model);
  if (noSyncDerived.pairs.length > 0) {
    Logger.log('عدم تزامن الحصص: ' + noSyncDerived.pairs.map(function (P) {
      return P.aName + ' ⟷ ' + P.bName + ' (الصفوف ' + Object.keys(P.rows).join('، ') + ')';
    }).join(' · '));
  }

  const classPairDerived = deriveClassPairRules(model);
  if (classPairDerived.teachers.length + classPairDerived.subjects.length > 0) {
    Logger.log('لا حصّتين متتابعتين للصفّ نفسه: ' + classPairDerived.teachers.concat(classPairDerived.subjects)
      .map(function (r) {
        return r.name + ' (' + (r.hard ? 'صلب' : 'وزن ' + r.weight) + '، الصفّ ' + r.rowNumber + ')';
      }).join(' · '));
  }

  const classDoubleDerived = deriveClassDoubleRules(model);
  if (classDoubleDerived.teachers.length + classDoubleDerived.subjects.length > 0) {
    Logger.log('حصّتا الصفّ في اليوم متتاليتان: ' + classDoubleDerived.teachers.concat(classDoubleDerived.subjects)
      .map(function (r) {
        return r.name + ' (وزن ' + r.weight + '، الفرصة ' + r.recessCost + '، الصفّ ' + r.rowNumber + ')';
      }).join(' · '));
  }

  const dbs = model.settings.dayBalance;
  const dayBalance = {
    enabled:    dbs.enabled === true,
    wHard:      dbs.wHard,
    wSoft:      dbs.wSoft,
    wBuilder:   dbs.wBuilder,
    okSpread:   dbs.okSpread,
    softSpread: dbs.softSpread,
  };

  return {
    days:                  days,
    periods:               periods,
    lastIdx:               periods - 1,

    firstBreakAfter:       model.settings.firstBreakAfter,
    secondBreakAfter:      model.settings.secondBreakAfter,
    teacherByCivilId:      teacherByCivilId,
    teachersByDept:        teachersByDept,
    reserveCandidatesByDept: reserveCandidatesByDept,
    keyBySubjectName:      keyBySubjectName,
    capacityBySubjectKey:  capacityBySubjectKey,
    bannedLastSubjectKeys: bannedLastSubjectKeys,
    tailSubjectKeys:       tailSubjectKeys,
    overrideCapBySubjectKey: overrideCapBySubjectKey,
    consecutiveSubjects:   consecutiveSubjects,
    hodsByClass:           hodsByClass,
    govtLightDay:          govtLightDay,
    dayBalance:            dayBalance,

    teacherBlocks:         teacherBlocks,

    freeDayByClassSubject: freeDayByClassSubject,

    softFreeClassSubjectsByCid: softFreeClassSubjectIndex(freeDayByClassSubject),
    prefersConsecutive:    prefersConsecutive,
    govtExempt:            govtExempt,

    seventhLinks:          seventhLinks,
    seventhLinksByCivilId: indexSeventhLinks(seventhLinks),

    lateStart:             buildLateStartContext(lateStartRules, engineWeights),

    classPair:             buildClassPairContext(classPairDerived, engineWeights, model),

    classDouble:           buildClassDoubleContext(classDoubleDerived, classPairDerived, model),

    noSync:                buildNoSyncContext(noSyncDerived, engineWeights),
    lastCapByTeacher:      lastCapByTeacher,

    lastSoftCapByTeacher:  lastSoftCapByTeacher,
    params:                params,

    weights:               engineWeights,
    wings:                 wings,
    supervisorCountByWing: supervisorCountByWing,
    adminCategoryName:     ADMIN_NAME,
    regularCategoryName:   REGULAR_NAME,

    firstExemptConstrained:boolParam('FIRST_EXEMPT_CONSTRAINED'),

    lastPreferDifferent:   boolParam('LAST_PREFER_DIFFERENT'),

    adminAvoidLast:        boolParam('ADMIN_AVOID_LAST'),
    priorityDeptNames:     priorityDeptNames,
  };
}

function _placeMeetingsPhase(model, state, ctx, exceptions) {
  const days = ctx.days;
  const periods = ctx.periods;
  const EW = ctx.weights;

  const dh = model.settings.deptHeadsMeeting;
  if (dh && dh.enabled) {
    const day = CONSTANTS.WEEK_DAYS.indexOf(dh.day);
    const period = dh.period - 1;
    if (day >= 0 && day < days && period >= 0 && period < periods) {
      for (let i = 0; i < model.teachers.length; i++) {
        const t = model.teachers[i];
        if (!isHeadOfDepartment(t)) continue;
        const cid = String(t.civilId);
        if (state.isTeacherFree(cid, day, period)) {
          state.place(cid, day, period,
            { kind: 'MEETING', meeting: 'DEPT_HEADS', departmentName: t.department });
        } else {
          exceptions.push({ type: 'CRITICAL_UNPLACED', severity: 'CRITICAL',
            kind: 'MEETING', meeting: 'DEPT_HEADS', civilId: cid, day: day, period: period });
        }
      }
    } else {
      exceptions.push({ type: 'CRITICAL_UNPLACED', severity: 'CRITICAL',
        kind: 'MEETING', meeting: 'DEPT_HEADS', reason: 'INVALID_COORDS',
        day: day, period: period });
    }
  }

  const dm = model.settings.deptMeeting;
  if (!dm || !dm.enabled) return;

  const blockedSet = {};
  for (let i = 0; i < dm.blockedPeriods.length; i++) {
    blockedSet[dm.blockedPeriods[i] - 1] = true;
  }

  const gapWeight = Number(dm.gapWeight) || 0;

  const byDept = {};
  for (let i = 0; i < model.teachers.length; i++) {
    const t = model.teachers[i];
    const dep = t.department;
    if (!dep) continue;
    if (isMeetingExemptTeacher(ctx.teacherBlocks, t.civilId)) continue;
    if (!byDept[dep]) byDept[dep] = [];
    byDept[dep].push(t);
  }

  const deptMeetingsAt = [];
  for (let d = 0; d < days; d++) {
    deptMeetingsAt.push([]);
    for (let p = 0; p < periods; p++) deptMeetingsAt[d].push(0);
  }

  const deptMeetingsPerDay = [];
  for (let d = 0; d < days; d++) deptMeetingsPerDay.push(0);

  let hodMeetingDay = -1;
  const dhCfg = model.settings.deptHeadsMeeting;
  if (dhCfg && dhCfg.enabled) {
    const dIdx = CONSTANTS.WEEK_DAYS.indexOf(dhCfg.day);
    if (dIdx >= 0 && dIdx < days) hodMeetingDay = dIdx;
  }

  const deptNames = getAllDepartmentNames();
  for (let di = 0; di < deptNames.length; di++) {
    const deptName = deptNames[di];
    const members = byDept[deptName];
    if (!members || members.length === 0) continue;

    const meetingCount = getDeptMeetingCount(model.settings, deptName);
    if (meetingCount <= 0) continue;

    const memberSupByWing = {};
    for (let m = 0; m < members.length; m++) {
      const t = members[m];
      if (t.isWingSupervisor === true && t.wing) {
        memberSupByWing[t.wing] = (memberSupByWing[t.wing] || 0) + 1;
      }
    }

    const dayRule = getDeptMeetingDayRule(model.settings, deptName);

    const ruleDaysLeft = {};
    if (dayRule) for (let k = 0; k < dayRule.days.length; k++) ruleDaysLeft[dayRule.days[k]] = true;

    const periodRule = getDeptMeetingPeriodRule(model.settings, deptName);
    const rulePeriodsLeft = {};
    if (periodRule) {
      for (let k = 0; k < periodRule.periods.length; k++) rulePeriodsLeft[periodRule.periods[k]] = true;
    }

    const ownDays = {};
    const ownDayList = [];

    for (let n = 0; n < meetingCount; n++) {

      const wantDays = (dayRule && Object.keys(ruleDaysLeft).length > 0)
        ? ruleDaysLeft : null;

      const wantPeriods = (periodRule && Object.keys(rulePeriodsLeft).length > 0)
        ? rulePeriodsLeft : null;

      const search = function (restrictDays, restrictPeriods) {
        let bestIn = null;
        for (let d = 0; d < days; d++) {
          if (restrictDays && !restrictDays[d]) continue;
          for (let p = 0; p < periods; p++) {
            if (blockedSet[p]) continue;
            if (restrictPeriods && !restrictPeriods[p]) continue;

            let allFree = true;
            for (let m = 0; m < members.length; m++) {
              if (!state.isTeacherFree(String(members[m].civilId), d, p)) { allFree = false; break; }
            }
            if (!allFree) continue;

            let harmed = 0;
            for (let w = 0; w < ctx.wings.length; w++) {
              const wing = ctx.wings[w];
              if (ctx.supervisorCountByWing[wing] <= 0) continue;
              const after = state.getFreeSupervisors(wing, d, p) - (memberSupByWing[wing] || 0);
              if (after < EW.SUPERVISOR_MIN_FREE) harmed++;
            }
            const cand = {
              day: d,
              period: p,
              harmedWings: harmed,
              gapDev: _meetingGapDeviation(d, ownDays, ownDayList),
              dayMiss: (wantDays && !wantDays[d]) ? 1 : 0,
              dayWeight: dayRule ? dayRule.weight : 0,
              periodMiss: (wantPeriods && !wantPeriods[p]) ? 1 : 0,
              periodWeight: periodRule ? periodRule.weight : 0,
              hodDayPenalty: (d === hodMeetingDay ? 1 : 0),
              dayLoad: deptMeetingsPerDay[d],
              occupancy: deptMeetingsAt[d][p]
            };
            cand.score = _meetingCandidateScore(cand, gapWeight);
            if (bestIn === null || _meetingCandidateBetter(cand, bestIn)) bestIn = cand;
          }
        }
        return bestIn;
      };

      const restrictD = (dayRule    && dayRule.hard    && wantDays)    ? wantDays    : null;
      const restrictP = (periodRule && periodRule.hard && wantPeriods) ? wantPeriods : null;
      let best = search(restrictD, restrictP);
      if (best === null && restrictP) best = search(restrictD, null);
      if (best === null && restrictD) best = search(null, null);

      if (best !== null && restrictP && !restrictP[best.period]) {
        exceptions.push({ type: 'MEETING_PERIOD_FALLBACK', severity: 'STRUCTURAL',
          kind: 'MEETING', meeting: 'DEPT', departmentName: deptName,
          requestedPeriods: periodRule.raw, day: best.day, period: best.period,
          meetingIndex: n, meetingCount: meetingCount });
      }
      if (best !== null && restrictD && !restrictD[best.day]) {
        exceptions.push({ type: 'MEETING_DAY_FALLBACK', severity: 'STRUCTURAL',
          kind: 'MEETING', meeting: 'DEPT', departmentName: deptName,
          requestedDays: dayRule.raw, day: best.day, period: best.period,
          meetingIndex: n, meetingCount: meetingCount });
      }

      if (best === null) {

        exceptions.push({ type: 'CRITICAL_UNPLACED', severity: 'CRITICAL',
          kind: 'MEETING', meeting: 'DEPT', departmentName: deptName,
          reason: 'NO_FEASIBLE_CELL', meetingIndex: n, meetingCount: meetingCount });
        break;
      }

      for (let m = 0; m < members.length; m++) {
        const cid = String(members[m].civilId);
        state.place(cid, best.day, best.period,
          { kind: 'MEETING', meeting: 'DEPT', departmentName: deptName });
      }
      deptMeetingsAt[best.day][best.period]++;
      deptMeetingsPerDay[best.day]++;
      if (!ownDays[best.day]) { ownDays[best.day] = true; ownDayList.push(best.day); }
      delete ruleDaysLeft[best.day];
      delete rulePeriodsLeft[best.period];

      if (best.harmedWings > 0) {
        exceptions.push({ type: 'SUPERVISOR_DEFICIT', severity: 'STRUCTURAL',
          cause: 'DEPT_MEETING', departmentName: deptName,
          day: best.day, period: best.period, harmedWings: best.harmedWings });
      }
    }
  }
}

function _meetingGapDeviation(day, ownDays, ownDayList) {
  if (ownDayList.length === 0) return 0;
  const GAP = CONSTANTS.SCHEDULE_BUILDER.MEETING_PLACEMENT.IDEAL_DAY_GAP;
  if (ownDays[day]) return GAP;
  let best = GAP;
  for (let i = 0; i < ownDayList.length; i++) {
    const dev = Math.abs(Math.abs(day - ownDayList[i]) - GAP);
    if (dev < best) best = dev;
  }
  return best;
}

function _meetingCandidateScore(cand, gapWeight) {
  const MP = CONSTANTS.SCHEDULE_BUILDER.MEETING_PLACEMENT;
  return gapWeight          * cand.gapDev
       + cand.dayWeight     * cand.dayMiss
       + cand.periodWeight  * cand.periodMiss
       + MP.W_HOD_DAY     * cand.hodDayPenalty
       + MP.W_DAY_LOAD    * cand.dayLoad
       + MP.W_OCCUPANCY   * cand.occupancy;
}

function _meetingCandidateBetter(a, b) {
  if (a.harmedWings !== b.harmedWings) return a.harmedWings < b.harmedWings;
  if (a.score       !== b.score)       return a.score       < b.score;
  if (a.day         !== b.day)         return a.day         < b.day;
  return a.period < b.period;
}

function _deriveGroups(model, ctx) {
  const periodsByClass = {};
  for (let i = 0; i < model.subjects.length; i++) {
    periodsByClass[model.subjects[i].className] = model.subjects[i].periods;
  }

  const groups = [];
  for (let i = 0; i < model.assignments.length; i++) {
    const a = model.assignments[i];
    const cid = model.civilIdByShortName[a.teacherShortName];
    if (cid === undefined) continue;

    const periodsMap = periodsByClass[a.className];
    const count = (periodsMap && typeof periodsMap[a.subjectKey] === 'number')
      ? periodsMap[a.subjectKey] : 0;
    if (count <= 0) continue;

    const override = ctx.overrideCapBySubjectKey[a.subjectKey];
    const derivedCap = (typeof override === 'number')
      ? override : Math.ceil(count / ctx.days);

    const dailyCap = (ctx.consecutiveSubjects && ctx.consecutiveSubjects[a.subjectKey])
      ? Math.max(derivedCap, 2) : derivedCap;

    groups.push({
      classId:       a.className,
      subjectKey:    a.subjectKey,
      civilId:       String(cid),
      required:      count,
      remaining:     count,
      dailyCap:      dailyCap,
      capOverridden: (typeof override === 'number'),
    });
  }
  return groups;
}

function _reserveBlockedTeachers(state, ctx, groups, exceptions) {
  const blocked = [];
  for (let i = 0; i < groups.length; i++) {

    if (isBlockedTeacher(ctx, groups[i].civilId) || freeDayHasHard(ctx, groups[i].civilId)) blocked.push(groups[i]);
  }
  if (blocked.length === 0) return { placed: 0, unplaced: 0, broken: 0 };

  const stats = _runGreedyLoop(state, ctx, blocked, exceptions);
  Logger.log('حجز أصحاب الحجب: مجموعات=' + blocked.length +
    '، موضوعة=' + stats.placed + '، غير موضوعة=' + stats.unplaced +
    '، مكسورة=' + stats.broken);
  return stats;
}

function _reserveHodConstraints(state, ctx, groups, exceptions) {

  const hodGroupsByCivil = {};
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    const t = ctx.teacherByCivilId[g.civilId];
    if (!t || !isHeadOfDepartment(t)) continue;

    if ((ctx.consecutiveSubjects || {})[g.subjectKey]) continue;
    if (!hodGroupsByCivil[g.civilId]) hodGroupsByCivil[g.civilId] = [];
    hodGroupsByCivil[g.civilId].push(g);
  }
  const hodCivilIds = Object.keys(hodGroupsByCivil).sort();
  if (hodCivilIds.length === 0) return;

  const deptTotalLoad = {};
  const allCids = Object.keys(ctx.teacherByCivilId);
  for (let i = 0; i < allCids.length; i++) {
    const tt = ctx.teacherByCivilId[allCids[i]];
    if (tt.skipped) continue;
    const dep = tt.department || '';
    const load = (typeof tt.requiredLoad === 'number') ? tt.requiredLoad : 0;
    deptTotalLoad[dep] = (deptTotalLoad[dep] || 0) + load;
  }
  const nisabOf = function (cid) {
    const t = ctx.teacherByCivilId[cid];
    return (t && typeof t.requiredLoad === 'number') ? t.requiredLoad : 0;
  };
  const deptLoadOf = function (cid) {
    const t = ctx.teacherByCivilId[cid];
    return (t && deptTotalLoad[t.department || '']) || 0;
  };

  const firstCountByCivil = {};
  for (let i = 0; i < hodCivilIds.length; i++) firstCountByCivil[hodCivilIds[i]] = 0;

  const hasRemaining = function (gs) {
    for (let j = 0; j < gs.length; j++) if (gs[j].remaining > 0) return true;
    return false;
  };
  const hasLessonThatDay = function (cid, d) {
    for (let p = 0; p < ctx.periods; p++) {
      if (typeof state.getTeacherCell(cid, d, p) === 'string') return true;
    }
    return false;
  };

  const bestGroupAt = function (gs, d, p) {
    let bestG = null, bestScore = 0;
    for (let j = 0; j < gs.length; j++) {
      const g = gs[j];
      if (g.remaining <= 0) continue;
      if (!state.isClassFree(g.classId, d, p) || !state.isTeacherFree(g.civilId, d, p)) continue;
      if (_collectHardBreaks(state, ctx, g, d, p).length !== 0) continue;
      const sc = _softScore(state, ctx, g, d, p);
      if (bestG === null || sc > bestScore || (sc === bestScore && g.classId < bestG.classId)) {
        bestG = g; bestScore = sc;
      }
    }
    return bestG;
  };
  const placeGroup = function (g, d, p) {
    state.place(g.classId, d, p,
      { kind: 'LESSON', subjectKey: g.subjectKey, civilId: g.civilId });
    g.remaining--;
  };

  for (let d = 0; d < ctx.days; d++) {
    const active = [];
    for (let i = 0; i < hodCivilIds.length; i++) {
      if (hasRemaining(hodGroupsByCivil[hodCivilIds[i]])) active.push(hodCivilIds[i]);
    }

    active.sort(function (x, y) {
      if (firstCountByCivil[x] !== firstCountByCivil[y]) return firstCountByCivil[x] - firstCountByCivil[y];
      if (nisabOf(x) !== nisabOf(y)) return nisabOf(y) - nisabOf(x);
      if (deptLoadOf(x) !== deptLoadOf(y)) return deptLoadOf(y) - deptLoadOf(x);
      return x < y ? -1 : (x > y ? 1 : 0);
    });
    for (let a = 0; a < active.length; a++) {
      const cid = active[a];
      const bestG = bestGroupAt(hodGroupsByCivil[cid], d, 0);
      if (bestG !== null) {
        placeGroup(bestG, d, 0);
        firstCountByCivil[cid]++;
      }

    }
  }

  const LATE = [1, 2];
  for (let d = 0; d < ctx.days; d++) {
    for (let i = 0; i < hodCivilIds.length; i++) {
      const cid = hodCivilIds[i];
      const gs = hodGroupsByCivil[cid];
      if (!hasRemaining(gs)) continue;
      if (hasLessonThatDay(cid, d)) continue;
      for (let ei = 0; ei < LATE.length; ei++) {
        const p = LATE[ei];
        if (p >= ctx.periods) continue;
        const bestG = bestGroupAt(gs, d, p);
        if (bestG !== null) { placeGroup(bestG, d, p); break; }
      }
    }
  }
}

function _reserveConsecutiveBlocks(state, ctx, groups, exceptions) {
  const spec = ctx.consecutiveSubjects || {};
  const recess = _recessBoundaries(ctx);
  const stats = { groups: 0, placed: 0, unplanned: 0 };

  const eligible = [];
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    const s = spec[g.subjectKey];
    if (!s) continue;
    const active = s.hard || (typeof s.weight === 'number' && s.weight > 0);

    if (!active || g.required < 2 || g.remaining < 1) continue;
    eligible.push({
      g:      g,
      aCount: _countValidCells(state, ctx, g.classId, g.civilId),
      ratio:  g.required / Math.max(1, _teacherFreeCellCount(state, ctx, g.civilId)),
    });
  }
  eligible.sort(function (x, y) {
    if (x.aCount !== y.aCount) return x.aCount - y.aCount;
    if (x.ratio !== y.ratio) return y.ratio - x.ratio;
    if (x.g.civilId !== y.g.civilId) return x.g.civilId < y.g.civilId ? -1 : 1;
    return x.g.classId < y.g.classId ? -1 : (x.g.classId > y.g.classId ? 1 : 0);
  });

  for (let e = 0; e < eligible.length; e++) {
    const g = eligible[e].g;
    const n = g.remaining;
    const cid = String(g.civilId);
    const slot = { kind: 'LESSON', subjectKey: g.subjectKey, civilId: cid };
    stats.groups++;

    let placedDay = -1, runF = -1, runL = -1, placedCount = 0, multiDay = false;
    for (let d = 0; d < ctx.days; d++) {
      for (let p = 0; p < ctx.periods; p++) {
        const c = state.getCell(g.classId, d, p);
        if (c && c.kind === 'LESSON' && c.subjectKey === g.subjectKey) {
          placedCount++;
          if (placedDay < 0) placedDay = d; else if (placedDay !== d) multiDay = true;
          if (runF < 0) runF = p; runL = p;
        }
      }
    }

    const starts = [];
    if (placedCount === 0) {
      for (let d = 0; d < ctx.days; d++) for (let p0 = 0; p0 + n - 1 < ctx.periods; p0++) starts.push([d, p0]);
    } else if (!multiDay && (runL - runF + 1) === placedCount) {
      if (runF - n >= 0) starts.push([placedDay, runF - n]);
      if (runL + n < ctx.periods) starts.push([placedDay, runL + 1]);
    }
    let best = null;
    for (let si = 0; si < starts.length; si++) {
      const d = starts[si][0], p0 = starts[si][1];
      {
        let fits = true;
        for (let k = 0; k < n && fits; k++) {
          const p = p0 + k;
          if (!state.isClassFree(g.classId, d, p) || !state.isTeacherFree(cid, d, p) ||
              isCellBlockedFor(ctx.teacherBlocks, cid, d, p)) fits = false;
        }
        if (!fits) continue;

        const cands = [];
        let weight = 0, score = 0;
        for (let k = 0; k < n; k++) {
          const c = _slotCandidate(state, ctx, g, d, p0 + k);
          cands.push(c); weight += c.weight; score += c.score;
          state.place(g.classId, d, p0 + k, slot);
        }
        for (let k = n - 1; k >= 0; k--) state.unplace(g.classId, d, p0 + k);
        let crosses = false;
        const runStart = (placedCount > 0) ? Math.min(p0, runF) : p0;
        const runEnd = (placedCount > 0) ? Math.max(p0 + n - 1, runL) : (p0 + n - 1);
        for (let p = runStart; p < runEnd; p++) if (recess[p]) crosses = true;
        const cand = { day: d, period: p0, weight: weight, crosses: crosses, score: score, cands: cands };
        if (best === null ||
            cand.weight < best.weight ||
            (cand.weight === best.weight && !cand.crosses && best.crosses) ||
            (cand.weight === best.weight && cand.crosses === best.crosses && cand.score > best.score)) {
          best = cand;
        }
      }
    }
    if (best === null) {
      stats.unplanned++;
      exceptions.push({ type: 'CONSEC_BLOCK_UNPLANNED', severity: 'STRUCTURAL',
        classId: g.classId, subjectKey: g.subjectKey, civilId: cid, count: n });
      continue;
    }
    for (let k = 0; k < n; k++) {
      state.place(g.classId, best.day, best.period + k, slot);
      g.remaining--;
      stats.placed++;
      const br = best.cands[k].breaks;
      for (let b = 0; b < br.length; b++) {
        exceptions.push({ type: br[b], severity: 'BROKEN', classId: g.classId,
          subjectKey: g.subjectKey, civilId: cid, day: best.day, period: best.period + k });
      }
    }
  }
  Logger.log('حجز الكتل المزدوجة: مجموعات=' + stats.groups + '، حصص موضوعة=' +
    stats.placed + '، متعذّر=' + stats.unplanned);
  return stats;
}

function _reserveDailyCoverage(state, ctx, groups, exceptions) {
  const FLOOR_BREAK = CONSTANTS.SCHEDULE_BUILDER.BROKEN_DAILY_FLOOR;

  const eligible = [];
  const boundPairs = {};
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    const floorPerDay = Math.floor(g.required / ctx.days);
    if (floorPerDay < 1) continue;
    if (!_coverageEligibleSubject(ctx, g.subjectKey, g.required)) continue;
    boundPairs[g.classId + '|' + g.subjectKey] = true;
    const aCount = _countValidCells(state, ctx, g.classId, g.civilId);
    const freeCells = _teacherFreeCellCount(state, ctx, g.civilId);
    eligible.push({
      g:           g,
      floorPerDay: floorPerDay,
      aCount:      aCount,
      ratio:       g.required / (freeCells > 0 ? freeCells : 1),
    });
  }

  eligible.sort(function (x, y) {
    if (x.aCount !== y.aCount) return x.aCount - y.aCount;
    if (x.ratio !== y.ratio) return y.ratio - x.ratio;
    if (x.g.civilId !== y.g.civilId) return x.g.civilId < y.g.civilId ? -1 : 1;
    if (x.g.classId < y.g.classId) return -1;
    return x.g.classId > y.g.classId ? 1 : 0;
  });

  const groupByKey = {};
  for (let i = 0; i < groups.length; i++) {
    const gi = groups[i];
    groupByKey[gi.classId + '|' + gi.subjectKey + '|' + String(gi.civilId)] = gi;
  }

  for (let e = 0; e < eligible.length; e++) {
    const g = eligible[e].g;
    const floorPerDay = eligible[e].floorPerDay;

    const fdr = (ctx.freeDayByClassSubject || {})[g.classId + '|' + g.subjectKey] || null;
    const hint = (ctx.absoluteFreeHint || {})[String(g.civilId)];
    for (let d = 0; d < ctx.days; d++) {
      if (fdr && fdr.fixed && fdr.fixed[d]) continue;
      if (typeof hint === 'number' && hint === d) continue;
      for (let k = 0; k < floorPerDay; k++) {
        if (g.remaining <= 0) break;

        if (state.getSubjectDayCount(g.classId, g.subjectKey, d) >= floorPerDay) break;
        let chosen = _bestCellInDay(state, ctx, g, d);
        if (chosen === null) {

          const snap = state.snapshot();
          const victim = _evictNonBoundLessonInDay(state, ctx, g, d, boundPairs, groupByKey);
          if (victim !== null) {
            chosen = _bestCellInDay(state, ctx, g, d);
            if (chosen === null) {

              state.restore(snap);
              victim.group.remaining--;
            }
          }
        }
        if (chosen === null) {

          exceptions.push({ type: FLOOR_BREAK, severity: 'BROKEN',
            classId: g.classId, subjectKey: g.subjectKey, civilId: g.civilId, day: d });
          break;
        }
        state.place(g.classId, chosen.day, chosen.period,
          { kind: 'LESSON', subjectKey: g.subjectKey, civilId: g.civilId });
        g.remaining--;

        for (let b = 0; b < chosen.breaks.length; b++) {
          exceptions.push({ type: chosen.breaks[b], severity: 'BROKEN',
            classId: g.classId, subjectKey: g.subjectKey, civilId: g.civilId,
            day: chosen.day, period: chosen.period });
        }
      }
    }
  }
}

function _evictNonBoundLessonInDay(state, ctx, group, day, boundPairs, groupByKey) {
  for (let p = 0; p < ctx.periods; p++) {
    const classFree = state.isClassFree(group.classId, day, p);
    const teacherFree = state.isTeacherFree(group.civilId, day, p);
    let victimClassId = null;
    if (classFree && !teacherFree) {
      const occ = state.getTeacherCell(group.civilId, day, p);
      if (typeof occ !== 'string') continue;
      victimClassId = occ;
    } else if (!classFree && teacherFree) {
      victimClassId = group.classId;
    } else {
      continue;
    }
    const slot = state.getCell(victimClassId, day, p);
    if (!slot || slot.kind !== 'LESSON') continue;
    if (boundPairs[victimClassId + '|' + slot.subjectKey]) continue;

    if ((ctx.consecutiveSubjects || {})[slot.subjectKey]) continue;
    const vg = groupByKey[victimClassId + '|' + slot.subjectKey + '|' + String(slot.civilId)];
    if (!vg) continue;
    state.unplace(victimClassId, day, p);
    vg.remaining++;
    return { classId: victimClassId, day: day, period: p, group: vg };
  }
  return null;
}

function _bestCellInDay(state, ctx, group, day) {
  let best = null;
  for (let p = 0; p < ctx.periods; p++) {
    if (!state.isClassFree(group.classId, day, p) ||
        !state.isTeacherFree(group.civilId, day, p)) continue;
    if (isCellBlockedFor(ctx.teacherBlocks, group.civilId, day, p)) continue;
    const cand = _slotCandidate(state, ctx, group, day, p);
    if (best === null || _slotCandidateBetter(cand, best)) best = cand;
  }
  return best;
}

function _runGreedyLoop(state, ctx, groups, exceptions) {
  const stats = { placed: 0, unplaced: 0, broken: 0 };

  while (true) {
    const group = _selectGroupMRV(state, ctx, groups);
    if (!group) break;

    const placed = _placeOneLesson(state, ctx, group, exceptions, stats);
    group.remaining--;
    if (!placed) {
      stats.unplaced++;
      exceptions.push({ type: 'CRITICAL_UNPLACED', severity: 'CRITICAL',
        kind: 'LESSON', classId: group.classId, subjectKey: group.subjectKey,
        civilId: group.civilId });
    } else {
      stats.placed++;
    }
  }
  return stats;
}

function _selectGroupMRV(state, ctx, groups) {
  let best = null;
  let bestACount = 0;
  let bestRatio = -1;

  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    if (g.remaining <= 0) continue;

    const aCount = _countValidCells(state, ctx, g.classId, g.civilId);
    const freeCells = _teacherFreeCellCount(state, ctx, g.civilId);
    const ratio = g.required / (freeCells > 0 ? freeCells : 1);

    if (best === null ||
        aCount < bestACount ||
        (aCount === bestACount && ratio > bestRatio) ||
        (aCount === bestACount && ratio === bestRatio && g.civilId < best.civilId) ||
        (aCount === bestACount && ratio === bestRatio && g.civilId === best.civilId &&
         g.classId < best.classId)) {
      best = g; bestACount = aCount; bestRatio = ratio;
    }
  }
  return best;
}

function _countValidCells(state, ctx, classId, civilId) {
  let n = 0;
  for (let d = 0; d < ctx.days; d++) {
    for (let p = 0; p < ctx.periods; p++) {
      if (state.isClassFree(classId, d, p) && state.isTeacherFree(civilId, d, p) &&
          !isCellBlockedFor(ctx.teacherBlocks, civilId, d, p)) n++;
    }
  }
  return n;
}

function _teacherFreeCellCount(state, ctx, civilId) {
  let n = 0;
  for (let d = 0; d < ctx.days; d++) {
    for (let p = 0; p < ctx.periods; p++) {
      if (state.isTeacherFree(civilId, d, p) &&
          !isCellBlockedFor(ctx.teacherBlocks, civilId, d, p)) n++;
    }
  }
  return n;
}

function _placeOneLesson(state, ctx, group, exceptions, stats) {
  const classId = group.classId;
  const civilId = group.civilId;
  const subjectKey = group.subjectKey;

  const clean = [];
  const breaking = [];
  for (let d = 0; d < ctx.days; d++) {
    for (let p = 0; p < ctx.periods; p++) {
      if (!state.isClassFree(classId, d, p) || !state.isTeacherFree(civilId, d, p)) continue;
      if (isCellBlockedFor(ctx.teacherBlocks, civilId, d, p)) continue;
      const cand = _slotCandidate(state, ctx, group, d, p);
      if (cand.breaks.length === 0) clean.push(cand);
      else breaking.push(cand);
    }
  }

  if (clean.length === 0 && breaking.length === 0) {
    return _attemptBacktrack(state, ctx, group);
  }

  const pool = clean.length > 0 ? clean : breaking;
  let chosen = null;
  for (let i = 0; i < pool.length; i++) {
    if (chosen === null || _slotCandidateBetter(pool[i], chosen)) chosen = pool[i];
  }

  state.place(classId, chosen.day, chosen.period,
    { kind: 'LESSON', subjectKey: subjectKey, civilId: civilId });

  if (chosen.breaks.length > 0) {
    stats.broken++;
    for (let i = 0; i < chosen.breaks.length; i++) {
      exceptions.push({ type: chosen.breaks[i], severity: 'BROKEN',
        classId: classId, subjectKey: subjectKey, civilId: civilId,
        day: chosen.day, period: chosen.period });
    }
  }
  return true;
}

function _isPriorityDept(ctx, teacher) {
  return !!(teacher && teacher.department &&
            ctx.priorityDeptNames.has(teacher.department));
}

function _seventhExempt(ctx, cid) {
  const cap = ctx.lastCapByTeacher ? ctx.lastCapByTeacher[cid] : undefined;
  if (typeof cap !== 'number') return false;

  return cap >= ctx.params.lastAllowed;
}

function _np2lExempt(ctx, cid) {
  return _seventhExempt(ctx, cid) || !!_lastSoftCapOf(ctx, cid);
}

function _lastCapGoverns(ctx, cid) {
  const m = ctx && ctx.lastCapByTeacher;
  return !!m && typeof m[String(cid)] === 'number';
}

function _coverageEligibleSubject(ctx, subjectKey, weeklyCount) {

  if (!ctx.params || ctx.params.enforceDailyCoverage !== true) return false;
  if ((ctx.consecutiveSubjects || {})[subjectKey]) return false;
  const minWeekly = ctx.params ? ctx.params.dailyCoverageMinWeekly : undefined;

  if (typeof minWeekly !== 'number') return false;
  return weeklyCount >= minWeekly;
}

function _consecutiveSubjectKeysFromModel(model) {
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const TT = CS.TARGET_TYPE_VOCAB;
  const RT_DAILY = CS.RT.DAILY;
  const DISABLED = CS.ENFORCEMENT_DISABLED_LEGACY;
  const PATTERN_CONSEC = CS.PATTERN_VOCAB[0];
  const keyBySubjectName = {};
  const subjKeys = Object.keys(CONSTANTS.SUBJECTS);
  for (let i = 0; i < subjKeys.length; i++) {
    keyBySubjectName[CONSTANTS.SUBJECTS[subjKeys[i]].name] = subjKeys[i];
  }
  const out = {};
  const rules = (model.constraints && model.constraints.rules) || [];
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];

    if (String(r.enabled).trim() !== CONSTANTS.YES) continue;
    if (String(r.enforcement).trim() === DISABLED) continue;
    if (r.targetType !== TT[1] || r.ruleType !== RT_DAILY) continue;
    if (String(r.pattern).trim() !== PATTERN_CONSEC) continue;
    const k = keyBySubjectName[r.target];
    if (k) out[k] = true;
  }
  return out;
}

function deriveLastCapProblems(model) {
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const TT = CS.TARGET_TYPE_VOCAB;
  const out = [];
  const rules = (model.constraints && model.constraints.rules) || [];
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (r.ruleType !== CS.RT.LAST_CAP) continue;
    if (String(r.enabled).trim() !== CONSTANTS.YES) continue;
    if (String(r.enforcement).trim() === CS.ENFORCEMENT_DISABLED_LEGACY) continue;
    const base = { rowNumber: r.rowNumber, target: r.target };
    const lv = _lastCapLevelOf(r);
    if (r.value === null || r.value === undefined || String(r.value).trim() === '') {
      out.push(Object.assign({ reason: 'EMPTY_VALUE' }, base));
    } else if (r.targetType === TT[0] && model.civilIdByShortName[r.target] === undefined) {
      out.push(Object.assign({ reason: 'UNKNOWN_TARGET' }, base));
    } else if (lv.bad) {

      out.push(Object.assign({ reason: lv.bad, level: lv.level, weight: String(r.weight === undefined ? '' : r.weight) }, base));
    } else if (lv.soft && !lv.off && r.targetType === TT[0]) {

      const v = Number(r.value);
      let hardMin = null;
      for (let j = 0; j < rules.length; j++) {
        const q = rules[j];
        if (q === r || q.ruleType !== CS.RT.LAST_CAP || q.targetType !== TT[0] || q.target !== r.target) continue;
        if (String(q.enabled).trim() !== CONSTANTS.YES || _lastCapLevelOf(q).soft || _lastCapLevelOf(q).bad) continue;
        const qv = Number(q.value);
        if (String(q.value).trim() !== '' && !isNaN(qv) && qv >= 0) hardMin = (hardMin === null) ? qv : Math.min(hardMin, qv);
      }
      const eff = (hardMin !== null) ? hardMin : Number((model.constraints && model.constraints.params || {}).LAST_HARD_MAX);
      if (!isNaN(v) && !isNaN(eff) && v >= eff) out.push(Object.assign({ reason: 'SOFT_NOT_BELOW', cap: v, hard: eff }, base));
    }
  }
  return out;
}

function _lastCapLevelOf(r) {
  const EL = CONSTANTS.CONSTRAINTS_SHEET.ENFORCEMENT_LEVELS;
  const level = String(r.enforcement === null || r.enforcement === undefined ? '' : r.enforcement).trim() || EL[0];
  if (level === EL[0]) return { soft: false, w: null, off: false, bad: null, level: level };
  if (level !== EL[1]) return { soft: false, w: null, off: false, bad: 'BAD_LEVEL', level: level };
  const raw = r.weight;
  const w = (raw === '' || raw === null || raw === undefined) ? NaN : Number(raw);
  if (!isFinite(w) || w < 0) return { soft: true, w: null, off: false, bad: 'BAD_WEIGHT', level: level };
  return { soft: true, w: w, off: w === 0, bad: null, level: level };
}

function _lastSoftCapMerge(map, cid, cap, w, row) {
  const prev = map[cid];
  if (!prev || cap < prev.cap || (cap === prev.cap && w > prev.w)) map[cid] = { cap: cap, w: w, row: row };
}

function _lastSoftCapOf(ctx, cid) {
  const m = ctx && ctx.lastSoftCapByTeacher;
  return (m && m[cid]) || null;
}

function _lastSoftPenalty(ctx, cid, L) {
  const sc = _lastSoftCapOf(ctx, cid);
  return sc ? sc.w * Math.max(0, L - sc.cap) : 0;
}

function lastSoftCapTotal(state, ctx) {
  const out = { count: 0, penalty: 0 };
  const m = (ctx && ctx.lastSoftCapByTeacher) || {};
  const cids = Object.keys(m).sort();
  for (let i = 0; i < cids.length; i++) {
    const L = state.getLastPeriodCount(cids[i]);
    const ex = Math.max(0, L - m[cids[i]].cap);
    if (ex <= 0) continue;
    out.count += ex;
    out.penalty += m[cids[i]].w * ex;
  }
  return out;
}

function _breakWeight(state, ctx, group, period, breaks, day) {
  const EW = ctx.weights;
  let weight = 0;
  for (let i = 0; i < breaks.length; i++) {

    if (breaks[i] === 'BROKEN_BLOCKED_SLOT_SOFT') {
      weight += softSlotWeightAt(ctx.teacherBlocks, group.civilId, day, period);
      continue;
    }

    if (breaks[i] === 'BROKEN_LAST_CAP_SOFT') {
      weight += _lastSoftPenalty(ctx, group.civilId, state.getLastPeriodCount(group.civilId) + 1);
      continue;
    }
    const w = EW[breaks[i]];

    if (typeof w !== 'number') {
      throw new Error('_breakWeight: وزنٌ غير معرّف لنوع الكسر: ' + breaks[i]);
    }
    weight += w;
  }

  if (period === ctx.lastIdx) {

    const capOv = ctx.lastCapByTeacher[group.civilId];
    const hardCap = (typeof capOv === 'number') ? capOv : ctx.params.lastHard;
    const excess = (state.getLastPeriodCount(group.civilId) + 1) - hardCap;
    if (excess > 1) weight += EW.BROKEN_LAST_OVER_HARD * (excess - 1);
  }
  return weight;
}

function _slotCandidate(state, ctx, group, day, period) {
  const breaks = _collectHardBreaks(state, ctx, group, day, period);
  return {
    day:    day,
    period: period,
    breaks: breaks,
    score:  _softScore(state, ctx, group, day, period),
    weight: _breakWeight(state, ctx, group, period, breaks, day),
  };
}

function _collectHardBreaks(state, ctx, group, day, period) {
  const breaks = [];
  const subjectKey = group.subjectKey;

  if (state.getSubjectDayCount(group.classId, subjectKey, day) >= group.dailyCap) {
    breaks.push('BROKEN_DAILY_CAP');
  }

  const cap = ctx.capacityBySubjectKey[subjectKey];
  if (typeof cap === 'number' && state.getLabCount(subjectKey, day, period) >= cap) {
    breaks.push('BROKEN_LAB');
  }

  if (period === ctx.lastIdx && ctx.bannedLastSubjectKeys[subjectKey]) {
    breaks.push('BROKEN_MATH_LAST');
  }

  if (period === ctx.lastIdx) {
    const tLast = ctx.teacherByCivilId[group.civilId];
    const lcAfter = state.getLastPeriodCount(group.civilId) + 1;
    const SB = CONSTANTS.SCHEDULE_BUILDER;

    const capOv = ctx.lastCapByTeacher[group.civilId];
    const hardCap = (typeof capOv === 'number') ? capOv : ctx.params.lastHard;
    if (lcAfter > hardCap) breaks.push(SB.BROKEN_LAST_OVER_HARD);

    const softCap = _lastSoftCapOf(ctx, group.civilId);
    if (softCap && lcAfter > softCap.cap) breaks.push('BROKEN_LAST_CAP_SOFT');
    const govL = _lastCapGoverns(ctx, group.civilId);
    if (!govL && tLast && tLast.isWingSupervisor === true &&
        lcAfter > ctx.params.lastSupervisorMax) {
      breaks.push(SB.BROKEN_SUP_LAST_OVER);
    }
    if (!govL && ctx.adminAvoidLast && tLast && tLast.category === ctx.adminCategoryName) {
      breaks.push(SB.BROKEN_ADMIN_LAST);
    }
    if (tLast && !_isPriorityDept(ctx, tLast) &&
        !_np2lExempt(ctx, group.civilId) && lcAfter >= ctx.params.lastAllowed) {
      breaks.push(SB.BROKEN_NON_PRIORITY_2ND_LAST);
    }
  }

  if (softSlotWeightAt(ctx.teacherBlocks, group.civilId, day, period) > 0) {
    breaks.push('BROKEN_BLOCKED_SLOT_SOFT');
  }
  return breaks;
}

function _resolveFirstRounding(arabicMethod) {
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const tech = CS.ROUNDING_METHOD_MAP[String(arabicMethod).trim()];
  if (tech === 'round' || tech === 'floor' || tech === 'ceil') return tech;
  throw new Error('منهج تقريب سقف الحصّة الأولى غير معروف: «' + arabicMethod +
    '» — المسموح: ' + CS.ROUNDING_VOCAB.join('، ') + '.');
}

function _roundBy(method, x) {
  if (method === 'round') return Math.round(x);
  if (method === 'ceil')  return Math.ceil(x);
  if (method === 'floor') return Math.floor(x);
  throw new Error('_roundBy: منهج تقريب غير معروف: «' + method + '».');
}

function _softScore(state, ctx, group, day, period) {

  const EW = ctx.weights;
  const W_SUPERVISOR   = EW.W_SUPERVISOR;
  const W_LAST_HARD    = EW.W_LAST_HARD;
  const W_SUP_LAST     = EW.W_SUP_LAST;
  const W_ADMIN_LAST   = EW.W_ADMIN_LAST;
  const W_LAST_ALLOWED = EW.W_LAST_ALLOWED;
  const W_FIRST        = EW.W_FIRST;
  const W_LAST_DESIRED = EW.W_LAST_DESIRED;
  const W_SPREAD       = EW.W_SPREAD;

  let score = 0;
  const t = ctx.teacherByCivilId[group.civilId];
  const isLast = (period === ctx.lastIdx);
  const isFirst = (period === 0);

  if (t && t.isWingSupervisor === true && t.wing) {
    if (ctx.supervisorCountByWing[t.wing] > 0) {
      const after = state.getFreeSupervisors(t.wing, day, period) - 1;
      if (after < EW.SUPERVISOR_MIN_FREE) score -= W_SUPERVISOR;
    }
  }

  if (ctx.tailSubjectKeys[group.subjectKey] && !isHeadOfDepartment(t || {}) &&
      ctx.secondBreakAfter >= 1 && period >= ctx.secondBreakAfter) {
    score += EW.W_TAIL_SUBJECT;
  }

  if (isLast) {
    const lcAfter = state.getLastPeriodCount(group.civilId) + 1;

    if (!_seventhExempt(ctx, group.civilId)) {
      if (lcAfter >= ctx.params.lastHard) {

        score -= W_LAST_HARD * (lcAfter - ctx.params.lastHard + 1);
      } else if (lcAfter >= ctx.params.lastAllowed) {

        if (!(_isPriorityDept(ctx, t) && lcAfter === ctx.params.lastAllowed)) score -= W_LAST_ALLOWED;
      } else if (lcAfter >= ctx.params.lastDesired) {
        score -= W_LAST_DESIRED;
      }
    }

    const govS = _lastCapGoverns(ctx, group.civilId);
    if (!govS && ctx.adminAvoidLast && t && t.category === ctx.adminCategoryName) score -= W_ADMIN_LAST;
    if (!govS && t && t.isWingSupervisor === true && lcAfter > ctx.params.lastSupervisorMax) {
      score -= W_SUP_LAST;
    }

    if (t && !_isPriorityDept(ctx, t) && lcAfter === ctx.params.lastAllowed &&
        t.requiredLoad >= EW.BONUS_LOW_QUOTA_MIN_LOAD) {
      score += Math.max(0, EW.BONUS_LOW_QUOTA_THRESHOLD - t.requiredLoad) *
               EW.BONUS_LOW_QUOTA_2ND_LAST;
    }
  }

  if (isFirst) {
    if (t && isHeadOfDepartment(t)) {

      score += EW.W_HOD_FIRST;
    } else {
      const fc = state.getFirstPeriodCount(group.civilId);
      const required = (t && typeof t.requiredLoad === 'number') ? t.requiredLoad : 0;
      let firstCap = _roundBy(ctx.params.firstRoundMethod, ctx.params.firstMaxPct * required);
      if (firstCap > ctx.params.firstHardMax) firstCap = ctx.params.firstHardMax;

      if (fc >= firstCap && !isBlockedTeacher(ctx, group.civilId) &&
          !(ctx.firstExemptConstrained && t && t.category !== ctx.regularCategoryName)) {
        score -= W_FIRST;
      }

      const hods = ctx.hodsByClass[group.classId];
      if (hods) {
        for (let hi = 0; hi < hods.length; hi++) {
          const ht = ctx.teacherByCivilId[hods[hi]];
          if (ht && state.isTeacherFree(hods[hi], day, 0) &&
              state.getPlacedPeriods(hods[hi]) < ht.requiredLoad) {
            score -= EW.W_HOD_FIRST;
            break;
          }
        }
      }
    }
  }

  if (EW.W_FIRST_LAST_SAME_DAY > 0 && ctx.lastIdx > 0 && (isFirst || isLast)) {
    const oc = state.getTeacherCell(group.civilId, day, isFirst ? ctx.lastIdx : 0);
    if (typeof oc === 'string' && oc.length > 0) score -= EW.W_FIRST_LAST_SAME_DAY;
  }

  score -= state.getSubjectDayCount(group.classId, group.subjectKey, day) * W_SPREAD;

  score -= _noSyncBuilderCost(state, ctx, group.civilId, day, period);

  if (ctx.dayBalance && ctx.dayBalance.enabled && ctx.dayBalance.wBuilder > 0) {
    score -= _teacherTeachingLoad(state, ctx, group.civilId, day) *
      ctx.dayBalance.wBuilder;
  }

  const prefersConsec = !!(ctx.prefersConsecutive && ctx.prefersConsecutive[group.civilId]);
  const tripleInfo = prefersConsec ? { completesTriple: false }
    : _evaluateConsecutiveTriple(state, ctx, group, day, period);
  if (tripleInfo.completesTriple) {
    const base = tripleInfo.hasRecessInside
      ? EW.W_TRIPLE_LIGHT
      : EW.W_TRIPLE_FULL;
    let penalty = base;
    if (_teacherHasTripleOnOtherDay(state, ctx, group.civilId, day)) {
      penalty += EW.W_TRIPLE_REPEAT;
    }
    score -= penalty;
  }

  if (t && isHeadOfDepartment(t) && ctx.secondBreakAfter >= 1 &&
      period === ctx.secondBreakAfter &&
      _teacherDayLoad(state, ctx, group.civilId, day) >= EW.HOD_SIXTH_MIN_LOAD) {
    score -= EW.W_HOD_SIXTH_LOAD;
  }

  const gapsInfo = _gapsAfterPlace(state, ctx, group, day, period);
  if (gapsInfo.wide > 0) {
    score -= gapsInfo.wide * EW.W_GAP_EACH;
    if (gapsInfo.max >= EW.GAP_LARGE_THRESHOLD) {
      score -= EW.W_GAP_LARGE;
    }
    if (gapsInfo.max >= EW.GAP_HUGE_THRESHOLD) {
      score -= EW.W_GAP_HUGE;
    }
  }

  score -= _dayShapePenaltyFromShape(ctx, group.civilId, gapsInfo);

  if (t && t.department && !isHeadOfDepartment(t)) {
    const reserveCids = ctx.reserveCandidatesByDept[t.department] || [];
    const deptSize = reserveCids.length;
    let minReserve = 0;
    if (deptSize >= EW.DEPT_RESERVE_LARGE_SIZE) minReserve = EW.DEPT_RESERVE_LARGE_MIN;
    else if (deptSize >= EW.DEPT_RESERVE_MID_SIZE) minReserve = EW.DEPT_RESERVE_MID_MIN;

    if (minReserve > 0) {
      const currentCid = String(group.civilId);
      let freeInDept = 0;
      for (let i = 0; i < reserveCids.length; i++) {
        const other = reserveCids[i];
        if (other === currentCid) continue;
        if (state.isTeacherAvailable(other, day, period)) freeInDept++;
      }

      if (freeInDept < minReserve) {
        score -= EW.W_DEPT_RESERVE;
      }
    }
  }

  if (t && t.department) {
    const currentCid = String(group.civilId);

    const candidateTeachingAfter = _teacherTeachingLoad(state, ctx, currentCid, day) + 1;
    if (candidateTeachingAfter >= EW.HEAVY_DAY_MIN_LESSONS) {

      const deptAll = ctx.teachersByDept[t.department] || [];
      const heavyCap = Math.ceil(deptAll.length / EW.HEAVY_DAY_CAP_DIVISOR);
      let heavyInDept = 0;
      for (let i = 0; i < deptAll.length; i++) {
        const other = deptAll[i];
        if (other === currentCid) continue;
        if (_teacherTeachingLoad(state, ctx, other, day) >= EW.HEAVY_DAY_MIN_LESSONS) heavyInDept++;
      }

      if (heavyInDept + 1 > heavyCap) {
        score -= EW.W_DEPT_HEAVY_BALANCE;
      }
    }
  }

  return score;
}

function _teacherDayLoad(state, ctx, civilId, day) {
  let load = 0;
  for (let p = 0; p < ctx.periods; p++) {
    if (state.getTeacherCell(civilId, day, p) !== null) load++;
  }
  return load;
}

function _teacherTeachingLoad(state, ctx, civilId, day) {
  let count = 0;
  for (let p = 0; p < ctx.periods; p++) {
    const cell = state.getTeacherCell(civilId, day, p);
    if (typeof cell === 'string' && cell.length > 0) count++;

  }
  return count;
}

function _recessBoundaries(ctx) {
  const b = {};
  if (typeof ctx.firstBreakAfter === 'number' && ctx.firstBreakAfter >= 1) {
    b[ctx.firstBreakAfter - 1] = true;
  }
  if (typeof ctx.secondBreakAfter === 'number' && ctx.secondBreakAfter >= 1) {
    b[ctx.secondBreakAfter - 1] = true;
  }
  return b;
}

function _ctxRecessMap(ctx) {
  if (!ctx.recessMap) ctx.recessMap = _recessBoundaries(ctx);
  return ctx.recessMap;
}

function _teacherDayLessons(state, ctx, civilId, day) {
  const les = new Array(ctx.periods);
  for (let p = 0; p < ctx.periods; p++) {
    const v = state.getTeacherCell(civilId, day, p);
    les[p] = (typeof v === 'string' && v.length > 0);
  }
  return les;
}

function _evaluateConsecutiveTriple(state, ctx, group, day, period) {
  const recess = _recessBoundaries(ctx);
  const profile = _teacherDayLessons(state, ctx, group.civilId, day);
  const occ = function (p) { return profile[p] || p === period; };
  let completes = false;
  let hasRecessInside = true;
  for (let a = 0; a + 2 < ctx.periods; a++) {
    if (!occ(a) || !occ(a + 1) || !occ(a + 2)) continue;
    if (period !== a && period !== a + 1 && period !== a + 2) continue;
    completes = true;
    if (!(recess[a] || recess[a + 1])) { hasRecessInside = false; break; }
  }
  return { completesTriple: completes, hasRecessInside: completes ? hasRecessInside : false };
}

function _teacherHasTripleOnOtherDay(state, ctx, civilId, currentDay) {
  const isLesson = function (d, p) {
    const v = state.getTeacherCell(civilId, d, p);
    return typeof v === 'string' && v.length > 0;
  };
  for (let d = 0; d < ctx.days; d++) {
    if (d === currentDay) continue;
    for (let a = 0; a + 2 < ctx.periods; a++) {
      if (isLesson(d, a) && isLesson(d, a + 1) && isLesson(d, a + 2)) {
        return true;
      }
    }
  }
  return false;
}

function _gapsAfterPlace(state, ctx, group, day, period) {
  const occ = _teacherDayLessons(state, ctx, group.civilId, day);
  occ[period] = true;
  let bp = _dayShapeBlockPairs(state, ctx, group.civilId, day);

  const cs = ctx.consecutiveSubjects;
  const cd = !!(ctx.classDouble && ctx.classDouble.active);
  if ((cs && cs[group.subjectKey]) || cd) {
    const nb = [period - 1, period + 1];
    for (let i = 0; i < nb.length; i++) {
      const q = nb[i];
      if (q < 0 || q >= ctx.periods) continue;
      const cell = state.getCell(group.classId, day, q);
      if (!cell || cell.kind !== 'LESSON') continue;
      if (String(cell.civilId) !== String(group.civilId)) continue;
      const isBlock = (cs && cs[group.subjectKey] && cell.subjectKey === group.subjectKey) ||
        (cd && _classDoubleGoverns(ctx, group.civilId, group.subjectKey, cell.subjectKey));
      if (!isBlock) continue;
      if (!bp) bp = [];
      bp[Math.min(period, q)] = true;
    }
  }
  return _dayShapeFromOcc(occ, ctx.periods, bp, null, _ctxRecessMap(ctx));
}

function _dayShapeFromOcc(occ, periods, blockPair, meet, recess) {
  let first = -1, last = -1;
  for (let p = 0; p < periods; p++) {
    if (occ[p]) { if (first === -1) first = p; last = p; }
  }
  if (first === -1) {
    return { total: 0, wide: 0, singles: 0, pairs: 0, pairsPlain: 0, pairsRecess: 0,
             pairsMeet: 0, pairsBoth: 0, max: 0, first: -1, last: -1, count: 0 };
  }
  let total = 0, run = 0, max = 0, singles = 0, wide = 0, pairs = 0, count = 0;

  const runs = [];
  let cur = 0;
  for (let p = first; p <= last; p++) {
    if (occ[p]) {
      count++;
      cur++;
      if (recess && recess[p]) { runs.push(cur); cur = 0; }
      if (run === 1) singles++;
      else if (run >= 2) wide += run;
      run = 0;
    } else {
      if (cur > 0) { runs.push(cur); cur = 0; }
      run++; total++;
      if (run > max) max = run;
    }
  }
  if (cur > 0) runs.push(cur);

  let pairsPlain = 0, pairsRecess = 0, pairsMeet = 0, pairsBoth = 0;
  for (let p = first; p < last; p++) {
    if (!occ[p] || !occ[p + 1] || (blockPair && blockPair[p])) continue;
    pairs++;
    const hasMeet = !!(meet && (meet[p] || meet[p + 1]));
    const hasRecess = !!(recess && recess[p]);
    if (hasMeet && hasRecess) pairsBoth++;
    else if (hasMeet) pairsMeet++;
    else if (hasRecess) pairsRecess++;
    else pairsPlain++;
  }
  return { total: total, wide: wide, singles: singles, pairs: pairs,
           pairsPlain: pairsPlain, pairsRecess: pairsRecess,
           pairsMeet: pairsMeet, pairsBoth: pairsBoth,
           max: max, first: first, last: last, count: count, runs: runs };
}

function _dayShapeBlockPairs(state, ctx, civilId, day) {
  const cs = ctx.consecutiveSubjects;

  const cd = !!(ctx.classDouble && ctx.classDouble.active);
  if (!cs && !cd) return null;
  let out = null;
  for (let p = 0; p + 1 < ctx.periods; p++) {
    const a = state.getTeacherCell(civilId, day, p);
    if (typeof a !== 'string' || a.length === 0) continue;
    const b = state.getTeacherCell(civilId, day, p + 1);
    if (b !== a) continue;
    const sa = state.getCell(a, day, p);
    const sb = state.getCell(a, day, p + 1);
    if (!sa || !sb || sa.kind !== 'LESSON' || sb.kind !== 'LESSON') continue;
    const isBlock = (cs && sa.subjectKey === sb.subjectKey && cs[sa.subjectKey]) ||
      (cd && _classDoubleGoverns(ctx, civilId, sa.subjectKey, sb.subjectKey));
    if (!isBlock) continue;
    if (!out) out = [];
    out[p] = true;
  }
  return out;
}

function _dayShapePenaltyFromShape(ctx, civilId, shape) {
  if (!shape || shape.count < 2) return 0;
  const EW = ctx.weights || {};
  if (ctx.prefersConsecutive && ctx.prefersConsecutive[civilId]) {
    const wg = preferConsecGapWeight(ctx, civilId);

    const L = preferConsecLength(ctx, civilId);
    if (L > 0) return wg > 0 ? preferConsecLenUnits(shape, L) * wg : 0;
    return (wg > 0 && shape.singles > 0) ? shape.singles * wg : 0;
  }
  if (shape.pairs <= 0) return 0;

  const wp = Number(EW.W_ADJACENT_PAIR) || 0;
  const wr = Number(EW.W_ADJACENT_PAIR_RECESS) || 0;
  const wm = Number(EW.W_ADJACENT_PAIR_MEETING) || 0;
  return shape.pairsPlain  * wp +
         shape.pairsRecess * wr +
         shape.pairsMeet   * wm +
         shape.pairsBoth   * Math.min(wr, wm);
}

function _slotCandidateBetter(a, b) {
  if (a.weight !== b.weight) return a.weight < b.weight;
  if (a.score !== b.score) return a.score > b.score;
  if (a.day !== b.day) return a.day < b.day;
  return a.period < b.period;
}

function _attemptBacktrack(state, ctx, group) {
  const classId = group.classId;
  const civilId = group.civilId;
  const MAX = ctx.weights.MAX_LOCAL_BACKTRACK_ATTEMPTS;
  let attempts = 0;

  for (let d = 0; d < ctx.days && attempts < MAX; d++) {
    for (let p = 0; p < ctx.periods && attempts < MAX; p++) {

      if (isCellBlockedFor(ctx.teacherBlocks, civilId, d, p)) continue;
      const classFree = state.isClassFree(classId, d, p);
      const teacherFree = state.isTeacherFree(civilId, d, p);
      if (classFree && teacherFree) continue;

      if (classFree && !teacherFree) {
        const occClassId = state.getTeacherCell(civilId, d, p);
        if (typeof occClassId !== 'string') continue;
        const occSlot = state.getCell(occClassId, d, p);
        attempts++;
        if (occSlot && _tryRelocate(state, ctx, occClassId, occSlot, d, p)) {
          state.place(classId, d, p, { kind: 'LESSON', subjectKey: group.subjectKey, civilId: civilId });
          return true;
        }
        continue;
      }

      if (!classFree && teacherFree) {
        const occSlot = state.getCell(classId, d, p);
        if (!occSlot || occSlot.kind !== 'LESSON') continue;
        attempts++;
        if (_tryRelocate(state, ctx, classId, occSlot, d, p)) {
          state.place(classId, d, p, { kind: 'LESSON', subjectKey: group.subjectKey, civilId: civilId });
          return true;
        }
      }
    }
  }
  return false;
}

function _tryRelocate(state, ctx, classId, slot, fromD, fromP) {

  if ((ctx.consecutiveSubjects || {})[slot.subjectKey]) return false;
  const snap = state.snapshot();
  state.unplace(classId, fromD, fromP);

  for (let d = 0; d < ctx.days; d++) {
    for (let p = 0; p < ctx.periods; p++) {
      if (d === fromD && p === fromP) continue;
      if (isCellBlockedFor(ctx.teacherBlocks, String(slot.civilId), d, p)) continue;
      if (state.isClassFree(classId, d, p) && state.isTeacherFree(String(slot.civilId), d, p)) {
        state.place(classId, d, p,
          { kind: 'LESSON', subjectKey: slot.subjectKey, civilId: String(slot.civilId) });
        return true;
      }
    }
  }

  state.restore(snap);
  return false;
}

function _buildAuditState_FromState(state, ctx, exceptions) {
  const dim = state.getDimensions();
  const days = dim.days;
  const periods = dim.periods;
  const classIds = dim.classIds;
  const civilIds = dim.civilIds;
  const lastIdx = ctx.lastIdx;
  const hasLast = (lastIdx >= 0 && lastIdx < periods);
  const EW = ctx.weights;

  const recess = {};
  if (typeof ctx.firstBreakAfter === 'number' && ctx.firstBreakAfter >= 1) {
    recess[ctx.firstBreakAfter - 1] = true;
  }
  if (typeof ctx.secondBreakAfter === 'number' && ctx.secondBreakAfter >= 1) {
    recess[ctx.secondBreakAfter - 1] = true;
  }

  const str = function (v) { return (typeof v === 'string') ? v : ''; };

  const perTeacher = {};
  for (let i = 0; i < civilIds.length; i++) {
    const cid = civilIds[i];

    const occLesson = new Array(days);
    for (let d = 0; d < days; d++) {
      occLesson[d] = new Array(periods);
      for (let p = 0; p < periods; p++) {
        const v = state.getTeacherCell(cid, d, p);
        occLesson[d][p] = (typeof v === 'string');
      }
    }

    let triDays = 0, triNoRecess = 0, triWithRecess = 0;
    for (let d = 0; d < days; d++) {
      let dayHasTriple = false;
      for (let a = 0; a + 2 < periods; a++) {
        if (occLesson[d][a] && occLesson[d][a + 1] && occLesson[d][a + 2]) {
          dayHasTriple = true;
          if (recess[a] || recess[a + 1]) triWithRecess++; else triNoRecess++;
        }
      }
      if (dayHasTriple) triDays++;
    }
    const triRepeat = (triDays >= 2) ? 1 : 0;

    let gapTotal = 0, gapMax = 0, gapDaysGe3 = 0, gapDaysGe4 = 0;
    for (let d = 0; d < days; d++) {
      let first = -1, last = -1;
      for (let p = 0; p < periods; p++) {
        if (occLesson[d][p]) { if (first === -1) first = p; last = p; }
      }
      if (first === -1) continue;
      let total = 0, run = 0, mx = 0;
      for (let p = first; p <= last; p++) {
        if (occLesson[d][p]) { run = 0; }
        else { run++; total++; if (run > mx) mx = run; }
      }
      gapTotal += total;
      if (mx > gapMax) gapMax = mx;
      if (mx >= EW.GAP_LARGE_THRESHOLD) gapDaysGe3++;
      if (mx >= EW.GAP_HUGE_THRESHOLD) gapDaysGe4++;
    }

    let seventhDays = 0;
    if (hasLast) {
      for (let d = 0; d < days; d++) if (occLesson[d][lastIdx]) seventhDays++;
    }

    const t = ctx.teacherByCivilId[cid] || {};
    perTeacher[cid] = {
      meta: {
        civilId:      cid,
        shortName:    str(t.shortName),
        fullName:     str(t.fullName),
        department:   str(t.department),
        category:     str(t.category),
        requiredLoad: (typeof t.requiredLoad === 'number') ? t.requiredLoad : 0,
      },
      seventh:     { days: seventhDays },
      lastCount:   state.getLastPeriodCount(cid),
      firstCount:  state.getFirstPeriodCount(cid),
      placedTotal: state.getPlacedPeriods(cid),
      triples:     { days: triDays, noRecess: triNoRecess,
                     withRecess: triWithRecess, repeat: triRepeat },
      gaps:        { total: gapTotal, max: gapMax,
                     daysGe3: gapDaysGe3, daysGe4: gapDaysGe4 },
    };
  }

  const totals = {
    triples: { teachersWithAny: 0, totalDays: 0, repeatTeachers: 0 },
    gaps:    { teachersWithAny: 0, totalGaps: 0, maxGap: 0 },
    seventh: { grandTotalSeventhSlots: 0, byDeptCounts: {} },
  };
  const cids = Object.keys(perTeacher);
  for (let i = 0; i < cids.length; i++) {
    const a = perTeacher[cids[i]];
    if (a.triples.days > 0) totals.triples.teachersWithAny++;
    totals.triples.totalDays += a.triples.days;
    if (a.triples.repeat === 1) totals.triples.repeatTeachers++;

    if (a.gaps.total > 0) totals.gaps.teachersWithAny++;
    totals.gaps.totalGaps += a.gaps.total;
    if (a.gaps.max > totals.gaps.maxGap) totals.gaps.maxGap = a.gaps.max;

    totals.seventh.grandTotalSeventhSlots += a.seventh.days;
    const dep = a.meta.department || '(بلا قسم)';
    totals.seventh.byDeptCounts[dep] =
      (totals.seventh.byDeptCounts[dep] || 0) + a.seventh.days;
  }

  const classByDay = {};
  const missingSeventh = [];
  for (let c = 0; c < classIds.length; c++) {
    const classId = classIds[c];
    const dayArr = new Array(days);
    for (let d = 0; d < days; d++) {
      const cells = new Array(periods);
      for (let p = 0; p < periods; p++) {
        cells[p] = (state.getCell(classId, d, p) !== null);
      }
      const seventhCovered = hasLast ? cells[lastIdx] : false;
      dayArr[d] = { day: d, periods: cells, seventhCovered: seventhCovered };
      if (!seventhCovered) missingSeventh.push({ classId: classId, day: d });
    }
    classByDay[classId] = dayArr;
  }

  const breakCounts = {};
  let breakTotal = 0;
  const exs = exceptions || [];
  for (let i = 0; i < exs.length; i++) {
    const e = exs[i];
    const isBreak = (e.severity === 'BROKEN') || (e.type === 'SUPERVISOR_DEFICIT');
    if (!isBreak) continue;
    breakCounts[e.type] = (breakCounts[e.type] || 0) + 1;
    breakTotal++;
  }

  return {
    perTeacher:  perTeacher,
    totals:      totals,
    coverage:    { classByDay: classByDay, missingSeventh: missingSeventh },
    breakCounts: breakCounts,
    breakTotal:  breakTotal,
  };
}

function _computeGlobalScore(state, ctx, audit) {
  const weights = (ctx && ctx.weights) || CONSTANTS.BREAK_WEIGHTS || {};
  const counts = (audit && audit.breakCounts) || {};
  let penalty = 0;
  const breakdown = {};

  const types = Object.keys(counts);
  for (let i = 0; i < types.length; i++) {
    const type = types[i];

    if (type === 'BROKEN_BLOCKED_SLOT_SOFT') {
      breakdown[type] = softSlotTotal(state, ctx).penalty;
      penalty += breakdown[type];
      continue;
    }

    if (type === 'BROKEN_LAST_CAP_SOFT') {
      breakdown[type] = lastSoftCapTotal(state, ctx).penalty;
      penalty += breakdown[type];
      continue;
    }
    const w = weights[type];
    if (typeof w !== 'number') {

      throw new Error('وزنٌ غير معرّف في خريطة الأوزان: ' + type);
    }
    breakdown[type] = counts[type] * w;
    penalty += breakdown[type];
  }

  return { score: -penalty, penalty: penalty, breakdown: breakdown };
}
