

function loadScheduleData() {

  const teachers = readAllTeachers();
  const subjects = readAllSubjectRows();
  const classes = readAllClassRooms();
  const assignments = readAllAssignments();
  const constraints = readConstraints();

  const MT = CONSTANTS.MEETING_TYPES;

  const periods = getNumberOfPeriods();
  const deptHeadsEnabled = isMeetingEnabled(MT.DEPARTMENT_HEADS);
  const deptEnabled = isMeetingEnabled(MT.DEPARTMENT);

  const deptBlocked = _parseBlockedPeriods(getSetting('MEETING_DEPT_BLOCKED'), periods);

  const settings = {
    mode:                    getCurrentMode(),
    days:                    getNumberOfDays(),
    periods:                 periods,
    firstBreakAfter:         getFirstBreakAfterPeriod(),
    secondBreakAfter:        getSecondBreakAfterPeriod(),

    deptHeadsMeetingEnabled: deptHeadsEnabled,
    deptMeetingEnabled:      deptEnabled,

    deptHeadsMeeting: {
      enabled: deptHeadsEnabled,
      day:     _meetingDay(getSetting('MEETING_DEPT_HEADS_DAY')),
      period:  _meetingPeriod(getSetting('MEETING_DEPT_HEADS_PERIOD')),
    },
    deptMeeting: {
      enabled:        deptEnabled,
      blockedPeriods: deptBlocked,

      countByDept:    _deptMeetingCountsFromRules(constraints),

      dayRulesByDept: _deptMeetingDayRulesFromRules(constraints),

      periodRulesByDept: _deptMeetingPeriodRulesFromRules(constraints, periods, deptBlocked),

      gapWeight:      getMeetingGapWeight(),
    },
    govtDay:                 getGovtDaySettings(),
    dayBalance:              getDayBalanceSettings(),
    reportThresholds:        getReportThresholds(),
  };

  const shortNameByCivilId = buildUniqueShortNames(teachers);

  const civilIdByShortName = {};
  const civilIds = Object.keys(shortNameByCivilId);
  for (let i = 0; i < civilIds.length; i++) {
    civilIdByShortName[shortNameByCivilId[civilIds[i]]] = civilIds[i];
  }

  const periodsByClassName = {};
  for (let i = 0; i < subjects.length; i++) {
    periodsByClassName[subjects[i].className] = subjects[i].periods;
  }

  const actualLoadByCivilId = {};
  for (let i = 0; i < civilIds.length; i++) {
    actualLoadByCivilId[civilIds[i]] = 0;
  }
  const unresolvedAssignments = [];

  for (let i = 0; i < assignments.length; i++) {
    const rec = assignments[i];
    const periods = periodsByClassName[rec.className];
    const count = (periods && typeof periods[rec.subjectKey] === 'number')
      ? periods[rec.subjectKey] : 0;

    const civilId = civilIdByShortName[rec.teacherShortName];
    if (civilId === undefined) {

      unresolvedAssignments.push({
        className:        rec.className,
        subjectKey:       rec.subjectKey,
        teacherShortName: rec.teacherShortName,
        rowNumber:        rec.rowNumber,
        periods:          count,
      });
      continue;
    }
    actualLoadByCivilId[civilId] += count;
  }

  const loadedTeachers = [];
  const dataErrors = [];
  const knownDepts = getAllDepartmentNames();
  for (let i = 0; i < teachers.length; i++) {
    const t = teachers[i];
    const cid = String(t.civilId);
    const requiredLoad = t.weeklyLoad;
    const actualLoad = actualLoadByCivilId[cid] || 0;
    const hasDept = t.department !== '' && t.department !== null &&
                    t.department !== undefined;

    if (!hasDept) {
      dataErrors.push({
        civilId:   t.civilId,
        fullName:  t.fullName,
        rowNumber: t.rowNumber,
        reason:    'MISSING_DEPARTMENT',
      });
    } else if (knownDepts.indexOf(String(t.department).trim()) < 0) {

      const legacy = CONSTANTS.LEGACY_DEPARTMENT_NAMES || {};
      const dept = String(t.department).trim();
      dataErrors.push({
        civilId:     t.civilId,
        fullName:    t.fullName,
        rowNumber:   t.rowNumber,
        reason:      'UNKNOWN_DEPARTMENT',
        department:  dept,
        replacement: Object.prototype.hasOwnProperty.call(legacy, dept) ? legacy[dept].slice() : [],
      });
    }

    const skipped = hasDept && requiredLoad === 0;

    const enriched = {};
    const keys = Object.keys(t);
    for (let k = 0; k < keys.length; k++) enriched[keys[k]] = t[keys[k]];
    enriched.shortName = shortNameByCivilId[cid];
    enriched.requiredLoad = requiredLoad;
    enriched.actualLoad = actualLoad;
    enriched.skipped = skipped;
    loadedTeachers.push(enriched);
  }

  const supervisorsByWing = {};
  const wings = getAllWingNames();
  for (let i = 0; i < wings.length; i++) supervisorsByWing[wings[i]] = [];
  for (let i = 0; i < teachers.length; i++) {
    const t = teachers[i];
    if (t.isWingSupervisor !== true) continue;
    if (!supervisorsByWing[t.wing]) supervisorsByWing[t.wing] = [];
    supervisorsByWing[t.wing].push({
      civilId:   t.civilId,
      shortName: shortNameByCivilId[String(t.civilId)],
      fullName:  t.fullName,
    });
  }

  const labSubjectKeys = _labSubjectKeysFromConstraints();
  const labSubjectTotals = {};
  for (let i = 0; i < labSubjectKeys.length; i++) {
    labSubjectTotals[labSubjectKeys[i]] = 0;
  }
  for (let i = 0; i < subjects.length; i++) {
    const periods = subjects[i].periods;
    if (!periods) continue;
    for (let j = 0; j < labSubjectKeys.length; j++) {
      const key = labSubjectKeys[j];
      if (typeof periods[key] === 'number') labSubjectTotals[key] += periods[key];
    }
  }

  return {

    teachers:              loadedTeachers,
    subjects:              subjects,
    classes:               classes,
    assignments:           assignments,
    constraints:           constraints,
    settings:              settings,

    shortNameByCivilId:    shortNameByCivilId,
    civilIdByShortName:    civilIdByShortName,
    actualLoadByCivilId:   actualLoadByCivilId,
    supervisorsByWing:     supervisorsByWing,
    labSubjectTotals:      labSubjectTotals,

    dataErrors:            dataErrors,
    unresolvedAssignments: unresolvedAssignments,
  };
}

function deptNameForRuleTarget(targetName) {
  const name = (targetName === null || targetName === undefined)
    ? '' : String(targetName).trim();
  if (name === '') return '';

  if (getAllDepartmentNames().indexOf(name) >= 0) return name;

  const subjKeys = Object.keys(CONSTANTS.SUBJECTS);
  for (let i = 0; i < subjKeys.length; i++) {
    const subj = CONSTANTS.SUBJECTS[subjKeys[i]];
    if (subj.name !== name) continue;
    const dept = CONSTANTS.DEPARTMENTS[subj.departmentCode];
    return (dept && dept.name) ? dept.name : '';
  }
  return '';
}

function getDeptMeetingDayRule(settings, deptName) {
  const dm = (settings && settings.deptMeeting) ? settings.deptMeeting : null;
  if (!dm || !dm.enabled) return null;
  const map = dm.dayRulesByDept || {};
  return map[deptName] || null;
}

function getDeptMeetingPeriodRule(settings, deptName) {
  const dm = (settings && settings.deptMeeting) ? settings.deptMeeting : null;
  if (!dm || !dm.enabled) return null;
  const map = dm.periodRulesByDept || {};
  return map[deptName] || null;
}

function getDeptMeetingCount(settings, deptName) {
  const dm = (settings && settings.deptMeeting) ? settings.deptMeeting : null;
  if (!dm || !dm.enabled) return 0;
  const map = dm.countByDept || {};
  const v = map[deptName];
  return (typeof v === 'number') ? v : CONSTANTS.DEPT_MEETING_DEFAULT_COUNT;
}

function parseMeetingDayNames(text) {
  const out = { days: [], unknown: [] };
  if (text === null || text === undefined) return out;
  const s = String(text).trim();
  if (s === '' || s === CONSTANTS.NOT_APPLICABLE) return out;

  const norm = function (t) {
    return String(t).replace(/[أإآٱ]/g, 'ا').replace(/\u0640/g, '')
      .replace(/\s+/g, ' ').trim();
  };
  const dayIdxByNorm = {};
  for (let k = 0; k < CONSTANTS.WEEK_DAYS.length; k++) {
    dayIdxByNorm[norm(CONSTANTS.WEEK_DAYS[k])] = k;
  }

  const seen = {};
  const parts = s.split(/[،,]/);
  for (let i = 0; i < parts.length; i++) {
    const token = parts[i].trim();
    if (token === '') continue;
    const found = dayIdxByNorm[norm(token)];
    const idx = (found === undefined) ? -1 : found;
    if (idx < 0) { out.unknown.push(token); continue; }
    if (seen[idx]) continue;
    seen[idx] = true;
    out.days.push(idx);
  }
  out.days.sort(function (a, b) { return a - b; });
  return out;
}

function _labSubjectKeysFromConstraints() {
  const lab = CONSTANTS.LAB_CONSTRAINTS;
  const keys = Object.keys(lab);
  const result = [];
  for (let i = 0; i < keys.length; i++) {
    const m = keys[i].match(/^(.+)_MAX_CONCURRENT$/);
    if (m) result.push(m[1]);
  }
  return result;
}

function _deptMeetingCountsFromRules(constraints) {
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const RT_DEPT_MEET = CS.RT.DEPT_MEET_COUNT;
  const TT_SUBJECT   = CS.TARGET_TYPE_VOCAB[1];
  const DISABLED     = CS.ENFORCEMENT_DISABLED_LEGACY;
  const out = {};

  const rules = (constraints && constraints.rules) ? constraints.rules : [];
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (String(r.ruleType).trim() !== RT_DEPT_MEET) continue;
    if (String(r.enabled).trim() !== CONSTANTS.YES) continue;
    if (String(r.enforcement).trim() === DISABLED) continue;

    if (String(r.targetType).trim() !== TT_SUBJECT) {
      _screamSilent('DataLoader._deptMeetingCountsFromRules',
        'نوع الهدف «' + r.targetType + '» غير مدعوم للقيد «' + RT_DEPT_MEET +
        '» في الصفّ ' + r.rowNumber + ' — المدعوم «' + TT_SUBJECT + '». تجاهُل الصفّ.');
      continue;
    }

    const deptName = deptNameForRuleTarget(r.target);
    if (deptName === '') {
      _screamSilent('DataLoader._deptMeetingCountsFromRules',
        'الهدف «' + r.target + '» في الصفّ ' + r.rowNumber +
        ' لا يُطابق مادّةً ولا قسمًا معروفًا — تجاهُل الصفّ.');
      continue;
    }

    const v = Number(r.value);
    if (isNaN(v) || v < 0 || Math.floor(v) !== v) {
      _screamSilent('DataLoader._deptMeetingCountsFromRules',
        'قيمة «' + r.value + '» في الصفّ ' + r.rowNumber + ' للقسم «' + deptName +
        '» ليست عددًا صحيحًا ≥ 0 — تجاهُل الصفّ.');
      continue;
    }

    const prev = out[deptName];
    if (typeof prev === 'number' && prev !== v) {
      _screamSilent('DataLoader._deptMeetingCountsFromRules',
        'للقسم «' + deptName + '» صفّان بعددَين مختلفَين (' + prev + ' و' + v +
        '، آخرهما الصفّ ' + r.rowNumber + ') — يُعتمَد الأكبر (' +
        Math.max(prev, v) + ').');
    }
    out[deptName] = (typeof prev === 'number') ? Math.max(prev, v) : v;
  }

  return out;
}

function _deptMeetingDayRulesFromRules(constraints) {
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const RT_DEPT_DAY = CS.RT.DEPT_MEET_DAY;
  const TT_SUBJECT  = CS.TARGET_TYPE_VOCAB[1];
  const ENF_HARD    = CS.ENFORCEMENT_LEVELS[0];
  const DISABLED    = CS.ENFORCEMENT_DISABLED_LEGACY;
  const out = {};

  const rules = (constraints && constraints.rules) ? constraints.rules : [];
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (String(r.ruleType).trim() !== RT_DEPT_DAY) continue;
    if (String(r.enabled).trim() !== CONSTANTS.YES) continue;
    if (String(r.enforcement).trim() === DISABLED) continue;

    if (String(r.targetType).trim() !== TT_SUBJECT) {
      _screamSilent('DataLoader._deptMeetingDayRulesFromRules',
        'نوع الهدف «' + r.targetType + '» غير مدعوم للقيد «' + RT_DEPT_DAY +
        '» في الصفّ ' + r.rowNumber + ' — المدعوم «' + TT_SUBJECT + '». تجاهُل الصفّ.');
      continue;
    }

    const deptName = deptNameForRuleTarget(r.target);
    if (deptName === '') {
      _screamSilent('DataLoader._deptMeetingDayRulesFromRules',
        'الهدف «' + r.target + '» في الصفّ ' + r.rowNumber +
        ' لا يُطابق مادّةً ولا قسمًا معروفًا — تجاهُل الصفّ.');
      continue;
    }

    const parsed = parseMeetingDayNames(r.value);
    if (parsed.unknown.length > 0) {
      _screamSilent('DataLoader._deptMeetingDayRulesFromRules',
        'أيّام مجهولة في الصفّ ' + r.rowNumber + ' للقسم «' + deptName + '»: «' +
        parsed.unknown.join('» و«') + '» — تُتجاهَل. المعروف: ' +
        CONSTANTS.WEEK_DAYS.join('، ') + '.');
    }
    if (parsed.days.length === 0) {
      _screamSilent('DataLoader._deptMeetingDayRulesFromRules',
        'القيمة «' + r.value + '» في الصفّ ' + r.rowNumber + ' للقسم «' + deptName +
        '» لا تحوي يومًا صالحًا — تجاهُل الصفّ.');
      continue;
    }

    const isHard = (String(r.enforcement).trim() === ENF_HARD);
    const wRaw = Number(r.weight);
    const weight = (!isNaN(wRaw) && wRaw > 0) ? wRaw : 0;
    const raw = String(r.value === null || r.value === undefined ? '' : r.value).trim();

    const prev = out[deptName];
    if (!prev) {
      out[deptName] = { days: parsed.days, hard: isHard, weight: weight, raw: raw };
      continue;
    }

    if (prev.hard !== isHard || prev.weight !== weight) {
      _screamSilent('DataLoader._deptMeetingDayRulesFromRules',
        'للقسم «' + deptName + '» صفّا «' + RT_DEPT_DAY + '» بإلزامٍ أو وزنٍ مختلف ' +
        '(آخرهما الصفّ ' + r.rowNumber + ') — يغلب «' + ENF_HARD + '» ويُؤخَذ أكبر وزن.');
    }
    const merged = {};
    for (let a = 0; a < prev.days.length; a++)   merged[prev.days[a]] = true;
    for (let b = 0; b < parsed.days.length; b++) merged[parsed.days[b]] = true;
    const days = Object.keys(merged).map(Number);
    days.sort(function (x, y) { return x - y; });
    out[deptName] = {
      days:   days,
      hard:   prev.hard || isHard,
      weight: Math.max(prev.weight, weight),
      raw:    prev.raw + '، ' + raw,
    };
  }

  return out;
}

function _deptMeetingPeriodRulesFromRules(constraints, periods, blockedPeriods) {
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const RT_DEPT_PERIOD = CS.RT.DEPT_MEET_PERIOD;
  const TT_SUBJECT     = CS.TARGET_TYPE_VOCAB[1];
  const ENF_HARD       = CS.ENFORCEMENT_LEVELS[0];
  const DISABLED       = CS.ENFORCEMENT_DISABLED_LEGACY;
  const out = {};

  const blocked = {};
  const bp = blockedPeriods || [];
  for (let b = 0; b < bp.length; b++) blocked[bp[b] - 1] = true;

  const rules = (constraints && constraints.rules) ? constraints.rules : [];
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (String(r.ruleType).trim() !== RT_DEPT_PERIOD) continue;
    if (String(r.enabled).trim() !== CONSTANTS.YES) continue;
    if (String(r.enforcement).trim() === DISABLED) continue;

    if (String(r.targetType).trim() !== TT_SUBJECT) {
      _screamSilent('DataLoader._deptMeetingPeriodRulesFromRules',
        'نوع الهدف «' + r.targetType + '» غير مدعوم للقيد «' + RT_DEPT_PERIOD +
        '» في الصفّ ' + r.rowNumber + ' — المدعوم «' + TT_SUBJECT + '». تجاهُل الصفّ.');
      continue;
    }

    const deptName = deptNameForRuleTarget(r.target);
    if (deptName === '') {
      _screamSilent('DataLoader._deptMeetingPeriodRulesFromRules',
        'الهدف «' + r.target + '» في الصفّ ' + r.rowNumber +
        ' لا يُطابق مادّةً ولا قسمًا معروفًا — تجاهُل الصفّ.');
      continue;
    }

    const parsed = parseAllowedPeriods(r.value, periods);
    if (parsed.unknown.length > 0) {
      const isDate = (parsed.unknown.indexOf('DATE_CELL') >= 0);
      _screamSilent('DataLoader._deptMeetingPeriodRulesFromRules', isDate
        ? ('خليّة «القيمة» في الصفّ ' + r.rowNumber + ' للقسم «' + deptName +
           '» وصلت تاريخًا لا نصًّا (يفعلها Sheets بمثل «3-4») — نسّقها نصًّا ' +
           'عاديًّا ثمّ أعِد كتابتها.')
        : ('حصصٌ مجهولة في الصفّ ' + r.rowNumber + ' للقسم «' + deptName + '»: «' +
           parsed.unknown.join('» و«') + '» — تُتجاهَل. المقبول: رقمٌ من 1 إلى ' +
           periods + '، أو مدًى («3-4»)، أو اسمٌ ترتيبيّ («الثالثة»).'));
    }

    const kept = [], dropped = [];
    for (let k = 0; k < parsed.periods.length; k++) {
      if (blocked[parsed.periods[k]]) dropped.push(parsed.periods[k] + 1);
      else kept.push(parsed.periods[k]);
    }
    if (dropped.length > 0) {
      _screamSilent('DataLoader._deptMeetingPeriodRulesFromRules',
        'الحصّة ' + dropped.join('، ') + ' في الصفّ ' + r.rowNumber + ' للقسم «' +
        deptName + '» ممنوعةٌ على اجتماعات الأقسام (إعداد MEETING_DEPT_BLOCKED) — ' +
        'تُسقَط. الممنوع: ' + (bp.length ? bp.join('، ') : 'لا شيء') + '.');
    }
    if (kept.length === 0) {
      _screamSilent('DataLoader._deptMeetingPeriodRulesFromRules',
        'القيمة «' + r.value + '» في الصفّ ' + r.rowNumber + ' للقسم «' + deptName +
        '» لا تحوي حصّةً صالحة — تجاهُل الصفّ.');
      continue;
    }

    const isHard = (String(r.enforcement).trim() === ENF_HARD);
    const wRaw = Number(r.weight);
    const weight = (!isNaN(wRaw) && wRaw > 0) ? wRaw : 0;
    const raw = String(r.value === null || r.value === undefined ? '' : r.value).trim();

    const prev = out[deptName];
    if (!prev) {
      out[deptName] = { periods: kept, hard: isHard, weight: weight, raw: raw };
      continue;
    }

    if (prev.hard !== isHard || prev.weight !== weight) {
      _screamSilent('DataLoader._deptMeetingPeriodRulesFromRules',
        'للقسم «' + deptName + '» صفّا «' + RT_DEPT_PERIOD + '» بإلزامٍ أو وزنٍ ' +
        'مختلف (آخرهما الصفّ ' + r.rowNumber + ') — يغلب «' + ENF_HARD +
        '» ويُؤخَذ أكبر وزن.');
    }
    const merged = {};
    for (let a = 0; a < prev.periods.length; a++) merged[prev.periods[a]] = true;
    for (let c = 0; c < kept.length; c++)          merged[kept[c]] = true;
    const all = Object.keys(merged).map(Number);
    all.sort(function (x, y) { return x - y; });
    out[deptName] = {
      periods: all,
      hard:    prev.hard || isHard,
      weight:  Math.max(prev.weight, weight),
      raw:     prev.raw + '، ' + raw,
    };
  }

  return out;
}

function _meetingDay(v) {
  if (v === null || v === undefined || String(v).trim() === '') {
    _screamSilent('DataLoader._meetingDay',
      'يوم اجتماع رؤساء الأقسام فارغ — استُعمل الافتراض «' +
      CONSTANTS.DEFAULTS.IN_PERSON.MEETING_DEPT_HEADS_DAY + '»');
    return CONSTANTS.DEFAULTS.IN_PERSON.MEETING_DEPT_HEADS_DAY;
  }
  return String(v).trim();
}

function _meetingPeriod(v) {
  const n = Number(v);
  if (isNaN(n) || n <= 0) {

    if (v !== null && v !== undefined && String(v).trim() !== '' &&
        String(v).trim() !== CONSTANTS.NOT_APPLICABLE) {
      _screamSilent('DataLoader._meetingPeriod',
        'حصّة اجتماع رؤساء الأقسام «' + v + '» غير صالحة — استُعمل الافتراض');
    }
    return CONSTANTS.DEFAULTS.IN_PERSON.MEETING_DEPT_HEADS_PERIOD;
  }
  return n;
}

function _parseBlockedPeriods(text, periods) {

  const pp = parseAllowedPeriods(text, periods);
  for (let i = 0; i < pp.unknown.length; i++) {
    _screamSilent('DataLoader._parseBlockedPeriods',
      'رمز حصّة محظورة مجهول أو خارج المدى [1..' + periods + ']: «' + pp.unknown[i] + '» — أُسقِط');
  }
  return pp.periods.map(function (p) { return p + 1; });
}
