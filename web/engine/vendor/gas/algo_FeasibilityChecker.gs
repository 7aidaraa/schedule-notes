

function checkFeasibility(model) {
  const blocking = [];
  const structural = [];

  const settings = model.settings;
  const totalSlots = settings.days * settings.periods;

  const teacherBlocks = deriveTeacherBlocks(model);

  const teacherTarget = function (cid, fullName) {
    const sn = model.shortNameByCivilId[String(cid)];
    if (sn) return sn;
    if (fullName) return fullName;
    return String(cid);
  };

  const headsSlot = (function () {
    const dh = settings.deptHeadsMeeting;
    if (!dh || !dh.enabled) return null;
    const day = CONSTANTS.WEEK_DAYS.indexOf(dh.day), period = dh.period - 1;
    return (day >= 0 && day < settings.days && period >= 0 && period < settings.periods)
      ? { day: day, period: period } : null;
  })();

  for (let i = 0; i < model.dataErrors.length; i++) {
    const e = model.dataErrors[i];
    const item = {
      type:   e.reason === 'UNKNOWN_DEPARTMENT' ? 'UNKNOWN_DEPARTMENT' : 'MISSING_DEPARTMENT',
      target: teacherTarget(e.civilId, e.fullName),
      row:    e.rowNumber,
    };
    if (item.type === 'UNKNOWN_DEPARTMENT') {
      item.department = e.department;
      item.replacement = e.replacement || [];
    }
    blocking.push(item);
  }

  for (let i = 0; i < model.teachers.length; i++) {
    const t = model.teachers[i];
    const hasDept = t.department !== '' && t.department !== null &&
                    t.department !== undefined;
    if (!hasDept) continue;

    let available = totalSlots;

    available -= teacherBlockedCellCount(teacherBlocks, t.civilId, totalSlots);

    if (!isMeetingExemptTeacher(teacherBlocks, t.civilId)) {
      available -= getDeptMeetingCount(settings, t.department);
    }
    if (settings.deptHeadsMeetingEnabled && isHeadOfDepartment(t)) {

      const hb = teacherBlocks.byCivilId ? teacherBlocks.byCivilId[String(t.civilId)] : null;
      const onAttendance = !!(hb && headsSlot && _tbAttendanceBlocked(hb, headsSlot.day, headsSlot.period));
      const onLesson = !!(hb && headsSlot && !onAttendance && _tbLessonBlocked(hb, headsSlot.day, headsSlot.period));
      if (!onAttendance && !onLesson) available -= 1;
      if (onAttendance) {
        structural.push({ type: 'HEADS_MEETING_ON_BLOCKED', target: teacherTarget(t.civilId, t.fullName),
          row: t.rowNumber, day: headsSlot.day, period: headsSlot.period });
      }
    }

    if (t.actualLoad !== t.requiredLoad) {
      blocking.push({
        type:     'LOAD_MISMATCH',
        target:   teacherTarget(t.civilId, t.fullName),
        row:      t.rowNumber,
        expected: t.requiredLoad,
        actual:   t.actualLoad,
      });
    }

    if (t.requiredLoad > 0 && t.actualLoad > available) {
      blocking.push({
        type:      'OVERLOAD',
        target:    teacherTarget(t.civilId, t.fullName),
        row:       t.rowNumber,
        actual:    t.actualLoad,
        available: available,
      });
    }
  }

  for (let i = 0; i < teacherBlocks.unresolved.length; i++) {
    const u = teacherBlocks.unresolved[i];
    blocking.push({
      type:     'TEACHER_BLOCK_UNRESOLVED',
      target:   u.target,
      row:      u.rowNumber,
      ruleType: u.ruleType,
    });
  }

  for (let i = 0; i < teacherBlocks.ineffective.length; i++) {
    const u = teacherBlocks.ineffective[i];
    blocking.push({
      type:     'TEACHER_BLOCK_INEFFECTIVE',
      target:   u.target,
      row:      u.rowNumber,
      ruleType: u.ruleType,
      value:    u.value,
      dateCell: !!u.dateCell,
      badWeight: !!u.badWeight,
      weight:   u.weight,
      badLevel: !!u.badLevel,
      level:    u.level,
      legacyType: !!u.legacyType,
      newType:  u.newType,
      unknown:  u.unknown || [],
      absoluteMix: u.reason === 'ABSOLUTE_MIX',
    });
  }

  const linkCheck = deriveSeventhLinks(model);
  for (let i = 0; i < linkCheck.invalid.length; i++) {
    const u = linkCheck.invalid[i];
    blocking.push({
      type:   'SEVENTH_LINK_INVALID',
      target: u.target,
      row:    u.rowNumber,
      value:  u.value,
      reason: u.reason,
      dupRow: u.dupRow,
    });
  }

  const lateCheck = deriveLateStartRules(model);
  for (let i = 0; i < lateCheck.invalid.length; i++) {
    const u = lateCheck.invalid[i];
    blocking.push({
      type:   'LATE_START_INVALID',
      target: u.target,
      row:    u.rowNumber,
      reason: u.reason,
      dupRow: u.dupRow,
    });
  }

  const classPairCheck = deriveClassPairRules(model);
  for (let i = 0; i < classPairCheck.invalid.length; i++) {
    const u = classPairCheck.invalid[i];
    blocking.push({
      type:   'CLASS_PAIR_INVALID',
      target: u.target,
      row:    u.rowNumber,
      reason: u.reason,
      dupRow: u.dupRow,
    });
  }

  const classDoubleCheck = deriveClassDoubleRules(model);
  for (let i = 0; i < classDoubleCheck.invalid.length; i++) {
    const u = classDoubleCheck.invalid[i];
    blocking.push({
      type:   'CLASS_DOUBLE_INVALID',
      target: u.target,
      row:    u.rowNumber,
      reason: u.reason,
      dupRow: u.dupRow,
    });
  }

  const noSyncCheck = deriveNoSyncRules(model);
  for (let i = 0; i < noSyncCheck.invalid.length; i++) {
    const u = noSyncCheck.invalid[i];
    blocking.push({
      type:    'NO_SYNC_INVALID',
      target:  u.target,
      row:     u.rowNumber,
      reason:  u.reason,
      partner: u.partner,
      value:   u.value,
    });
  }

  const nsImp = noSyncImpossiblePairs(model, noSyncCheck);
  for (let i = 0; i < nsImp.length; i++) {
    const u = nsImp[i];
    blocking.push({ type: 'NO_SYNC_IMPOSSIBLE', target: u.aName + ' ⟷ ' + u.bName, row: u.rows,
      loadA: u.loadA, loadB: u.loadB, slots: u.slots });
  }

  const lastCapProblems = deriveLastCapProblems(model);
  for (let i = 0; i < lastCapProblems.length; i++) {
    const u = lastCapProblems[i];
    blocking.push({
      type:   'LAST_CAP_INVALID',
      target: u.target,
      row:    u.rowNumber,
      reason: u.reason,
    });
  }

  const CSF = CONSTANTS.CONSTRAINTS_SHEET;
  const rulesF = (model.constraints && model.constraints.rules) || [];
  for (let i = 0; i < rulesF.length; i++) {
    const r = rulesF[i];
    if (r.ruleType !== CSF.RT.DEPT_MEET_COUNT) continue;
    if (String(r.enabled).trim() !== CONSTANTS.YES) continue;
    if (String(r.enforcement).trim() === CSF.ENFORCEMENT_DISABLED_LEGACY) continue;
    if (r.value !== null && r.value !== undefined && String(r.value).trim() !== '') continue;
    blocking.push({ type: 'DEPT_MEET_COUNT_EMPTY', target: r.target, row: r.rowNumber });
  }

  for (let i = 0; i < model.unresolvedAssignments.length; i++) {
    const u = model.unresolvedAssignments[i];
    blocking.push({
      type:       'UNRESOLVED_ASSIGNMENT',
      target:     u.teacherShortName,
      row:        u.rowNumber,
      className:  u.className,
      subjectKey: u.subjectKey,
    });
  }

  const classNames = {};
  for (let i = 0; i < model.classes.length; i++) classNames[model.classes[i].displayName] = true;
  const unknownClassSeen = {};
  for (let i = 0; i < model.assignments.length; i++) {
    const a = model.assignments[i];
    if (classNames[a.className] || unknownClassSeen[a.className]) continue;
    unknownClassSeen[a.className] = true;
    blocking.push({ type: 'ASSIGNMENT_UNKNOWN_CLASS', target: a.className, row: a.rowNumber });
  }

  const assigned = {};
  for (let i = 0; i < model.assignments.length; i++) {
    assigned[model.assignments[i].className + '|' + model.assignments[i].subjectKey] = true;
  }
  for (let i = 0; i < model.subjects.length; i++) {
    const cls = model.subjects[i];
    const pm = cls.periods || {};
    const ks = Object.keys(pm);
    for (let j = 0; j < ks.length; j++) {
      if (!(typeof pm[ks[j]] === 'number' && pm[ks[j]] > 0)) continue;
      if (assigned[cls.className + '|' + ks[j]]) continue;
      blocking.push({ type: 'MISSING_ASSIGNMENT', target: cls.className, subjectKey: ks[j],
        periods: pm[ks[j]] });
    }
  }

  const keyBySubjectName = {};
  const subjKeys = Object.keys(CONSTANTS.SUBJECTS);
  for (let i = 0; i < subjKeys.length; i++) {
    keyBySubjectName[CONSTANTS.SUBJECTS[subjKeys[i]].name] = subjKeys[i];
  }
  for (let i = 0; i < model.constraints.labs.length; i++) {
    const lab = model.constraints.labs[i];
    const key = keyBySubjectName[lab.subject];
    const demand = (key && typeof model.labSubjectTotals[key] === 'number')
      ? model.labSubjectTotals[key] : 0;
    const capacity = Number(lab.capacity);

    if (!isFinite(capacity) || capacity < 0) {
      blocking.push({
        type:            'LAB_DEMAND_EXCEEDS_CAPACITY',
        target:          lab.subject,
        row:             lab.rowNumber,
        invalidCapacity: true,
        rawCapacity:     lab.capacity,
      });
      continue;
    }
    const threshold = capacity * totalSlots;
    if (demand > threshold) {
      blocking.push({
        type:      'LAB_DEMAND_EXCEEDS_CAPACITY',
        target:    lab.subject,
        row:       lab.rowNumber,
        demand:    demand,
        capacity:  capacity,
        available: totalSlots,
        threshold: threshold,
      });
    }
  }

  for (let i = 0; i < model.subjects.length; i++) {
    const cls = model.subjects[i];
    const periodsMap = cls.periods || {};
    const subjKeysOfClass = Object.keys(periodsMap);
    let demand = 0;
    for (let j = 0; j < subjKeysOfClass.length; j++) {
      const v = periodsMap[subjKeysOfClass[j]];
      if (typeof v === 'number') demand += v;
    }
    if (demand > totalSlots) {
      blocking.push({
        type:      'CLASS_OVERLOAD',
        target:    cls.className,
        row:       cls.rowNumber,
        demand:    demand,
        available: totalSlots,
      });
    }
  }

  const minWeeklyRaw = (model.constraints.params || {}).DAILY_COVERAGE_MIN_WEEKLY;
  const minWeekly = Number(minWeeklyRaw);

  const coverageOn = String((model.constraints.params || {}).ENFORCE_DAILY_COVERAGE).trim() === CONSTANTS.YES;
  if (coverageOn && minWeeklyRaw !== undefined && minWeeklyRaw !== null &&
      String(minWeeklyRaw).trim() !== '' && !isNaN(minWeekly)) {
    const consecKeys = _consecutiveSubjectKeysFromModel(model);
    const periodsByClass = {};
    for (let i = 0; i < model.subjects.length; i++) {
      periodsByClass[model.subjects[i].className] = model.subjects[i].periods;
    }

    const needByCivilId = {};
    const pairsByCivilId = {};
    for (let i = 0; i < model.assignments.length; i++) {
      const a = model.assignments[i];
      const pm = periodsByClass[a.className];
      const count = (pm && typeof pm[a.subjectKey] === 'number') ? pm[a.subjectKey] : 0;
      if (count <= 0 || count < minWeekly) continue;
      if (consecKeys[a.subjectKey]) continue;
      const floorPerDay = Math.floor(count / settings.days);
      if (floorPerDay < 1) continue;

      const cidRaw = model.civilIdByShortName[a.teacherShortName];
      if (cidRaw === undefined) continue;
      const cid = String(cidRaw);
      needByCivilId[cid] = (needByCivilId[cid] || 0) + floorPerDay;
      if (!pairsByCivilId[cid]) pairsByCivilId[cid] = [];
      pairsByCivilId[cid].push(a.className + '|' + a.subjectKey);
    }
    const perDay = settings.periods;
    const fullDayThreshold = (settings.days - 1) * perDay;
    for (let i = 0; i < model.teachers.length; i++) {
      const t = model.teachers[i];
      const cid = String(t.civilId);
      const need = needByCivilId[cid] || 0;
      if (need <= 0) continue;
      const tooNarrow = need > perDay;
      const forcedFull = t.requiredLoad > fullDayThreshold;
      if (!tooNarrow && !forcedFull) continue;
      structural.push({
        type:         'DAILY_COVERAGE_TEACHER_SATURATED',
        target:       teacherTarget(t.civilId, t.fullName),
        row:          t.rowNumber,
        cause:        tooNarrow ? (forcedFull ? 'NEED+FULL' : 'NEED') : 'FULL',
        dailyNeed:    need,
        perDay:       perDay,
        requiredLoad: t.requiredLoad,
        fullDayLimit: fullDayThreshold,
        pairs:        pairsByCivilId[cid].length,
      });
    }
  }

  try {
    const st0 = createScheduleState(model);
    const ctx0 = _buildBuilderContext(model, st0);
    applyTeacherBlocks(st0, ctx0.teacherBlocks);
    const g0 = _deriveGroups(model, ctx0);
    const sp = planSeventhLayer(st0, ctx0, g0);
    for (let i = 0; i < sp.unfilled.length; i++) {
      structural.push({
        type:       'SEVENTH_SUPPLY_SHORT',
        target:     sp.unfilled[i].classId,
        day:        sp.unfilled[i].day,
        candidates: sp.unfilled[i].candidates,
        demand:     sp.demand,
        supplyFree: sp.supplyFree,
        supplyTotal: sp.supplyTotal,
      });
    }
  } catch (e) {
    Logger.log('فحص عرض السابعة تعذّر: ' + e.message);
  }

  const loadByCivilId = {};
  for (let i = 0; i < model.teachers.length; i++) {
    loadByCivilId[String(model.teachers[i].civilId)] = model.teachers[i].requiredLoad;
  }
  const wings = Object.keys(model.supervisorsByWing);
  for (let i = 0; i < wings.length; i++) {
    const sups = model.supervisorsByWing[wings[i]];
    const supervisorCount = sups.length;

    if (supervisorCount === 0) continue;
    let loadSum = 0;
    for (let j = 0; j < sups.length; j++) {
      const ld = loadByCivilId[String(sups[j].civilId)];
      loadSum += (typeof ld === 'number') ? ld : 0;
    }
    const raw = loadSum - (supervisorCount - 1) * totalSlots;
    const deficit = raw > 0 ? raw : 0;
    if (deficit > 0) {
      structural.push({
        type:            'SUPERVISOR_COVERAGE_DEFICIT',
        wing:            wings[i],
        deficit:         deficit,
        supervisorCount: supervisorCount,
      });
    }
  }

  const byType = {};
  for (let i = 0; i < blocking.length; i++) {
    byType[blocking[i].type] = (byType[blocking[i].type] || 0) + 1;
  }
  for (let i = 0; i < structural.length; i++) {
    byType[structural[i].type] = (byType[structural[i].type] || 0) + 1;
  }

  return {
    blocking:   blocking,
    structural: structural,
    summary: {
      blockingCount:   blocking.length,
      structuralCount: structural.length,
      byType:          byType,
      canProceed:      blocking.length === 0,
    },
  };
}
