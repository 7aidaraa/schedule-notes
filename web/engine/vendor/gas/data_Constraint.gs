

function readConstraints() {
  const result = { params: {}, paramRows: {}, departments: [], labs: [], rules: [] };

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONSTANTS.CONSTRAINTS_SHEET.NAME);
  if (!sheet) {
    Logger.log('تحذير: ورقة القيود غير موجودة');
    return result;
  }

  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const RC = CS.RULES_COLUMNS;

  const DEPT_ANCHOR  = CS.DEPT_TABLE_HEADERS[0];
  const LAB_ANCHOR   = CS.LAB_TABLE_HEADERS[0];
  const RULES_ANCHOR = RC.TARGET_TYPE.header;

  const VALUE_COL = 6;
  const PRIORITY_COL = 8;
  const valueIdx = VALUE_COL - 1;
  const priorityIdx = PRIORITY_COL - 1;

  const paramKeyByText = {};
  const _reg = getFieldRegistry();
  for (let i = 0; i < _reg.length; i++) {
    const f = _reg[i];
    if (f.sheet === 'CONSTRAINTS' && f.layout === 'SINGLE') paramKeyByText[f.label] = f.key;
  }

  const deptNames = getAllDepartmentNames();
  const targetTypes = CS.TARGET_TYPE_VOCAB;

  const trim = function (v) {
    return (v === null || v === undefined) ? '' : String(v).trim();
  };
  const isBlank = function (v) {
    return v === null || v === undefined || String(v).trim() === '';
  };

  const values = sheet.getDataRange().getValues();

  let mode = 'params';

  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const a = trim(row[0]);
    const rowNumber = i + 1;

    if (a === DEPT_ANCHOR)  { mode = 'dept';  continue; }
    if (a === LAB_ANCHOR)   { mode = 'lab';   continue; }
    if (a === RULES_ANCHOR) { mode = 'rules'; continue; }

    if (a === '') continue;

    if (mode === 'params') {

      if (Object.prototype.hasOwnProperty.call(paramKeyByText, a)) {
        result.params[paramKeyByText[a]] = row[valueIdx];
        result.paramRows[paramKeyByText[a]] = rowNumber;
      }
      continue;
    }

    if (mode === 'dept') {
      if (deptNames.indexOf(a) >= 0) {
        result.departments.push({
          name:     a,
          banned:   row[valueIdx],
          priority: row[priorityIdx],
        });
      }
      continue;
    }

    if (mode === 'lab') {

      if (isBlank(row[valueIdx])) continue;
      result.labs.push({
        subject:   a,
        capacity:  row[valueIdx],
        rowNumber: rowNumber,
      });
      continue;
    }

    if (targetTypes.indexOf(a) >= 0) {
      result.rules.push({
        targetType:  trim(row[RC.TARGET_TYPE.col - 1]),
        target:      trim(row[RC.TARGET.col - 1]),
        ruleType:    trim(row[RC.RULE_TYPE.col - 1]),
        pattern:     trim(row[RC.PATTERN.col - 1]),
        value:       row[RC.VALUE.col - 1],
        enforcement: trim(row[RC.ENFORCEMENT.col - 1]),
        weight:      row[RC.WEIGHT.col - 1],
        enabled:     trim(row[RC.ENABLED.col - 1]),
        note:        trim(row[RC.NOTE.col - 1]),
        rowNumber:   rowNumber,
      });
    }
  }

  return result;
}

function ruleTypeSpec(ruleType) {
  const t = _rcTrim(ruleType);
  if (t === '') return null;
  const s = CONSTANTS.CONSTRAINTS_SHEET.RULE_TYPE_SPECS[t];
  return s || null;
}

function ruleTypesForTarget(targetType) {
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const tt = _rcTrim(targetType);
  if (tt === '') return CS.RULE_TYPES_VOCAB.slice();
  const key = _rcTargetKey(tt);
  if (!key) return [];
  return CS.RULE_TYPES_VOCAB.filter(function (n) {
    return CS.RULE_TYPE_SPECS[n].targets.indexOf(key) >= 0;
  });
}

function ruleTypeTargets(ruleType) {
  const spec = ruleTypeSpec(ruleType);
  if (!spec) return [];
  const TK = CONSTANTS.CONSTRAINTS_SHEET.TARGET_KEYS;
  return spec.targets.map(function (k) { return TK[k]; });
}

function ruleTypeLevels(ruleType, pattern) {
  const spec = ruleTypeSpec(ruleType);
  if (!spec) return [];
  if (spec.levelsNeedConsec &&
      _rcTrim(pattern) !== CONSTANTS.CONSTRAINTS_SHEET.PATTERN_VOCAB[0]) return [];
  return spec.levels.slice();
}

function ruleTypeHint(ruleType) {
  const spec = ruleTypeSpec(ruleType);
  if (!spec) return '';
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const SOFT = CS.ENFORCEMENT_LEVELS[1];
  const VALUE_TXT = {
    NONE: 'بلا قيمة', INT_POS: 'عددٌ ≥ 1', INT_NONNEG: 'عددٌ ≥ 0 (0 مسموح)',
    DAY: 'يومٌ من المنسدلة', PERIOD: 'رقم حصّةٍ من المنسدلة',
    DAYS: 'أيّامٌ بفاصلة («الإثنين، الأربعاء»)', PERIODS: 'حصصٌ («2» أو «1، 2» أو «الأولى»)',
    SLOTS: '«اليوم: الحصص» («الخميس: 7» أو «الأحد: 1، 2»)', TEACHER: 'اسم المعلّم الآخر من المنسدلة',
    PERIODS_OR_SLOTS: 'حصصٌ لكلّ الأيّام («7» · «1، 2، 3» · «1-7») أو «اليوم: الحصص» («الأحد: 5، 6»)، والمجموعات بـ«؛»',
    CONSEC_LEN: 'طول التتابع من المنسدلة («حصّتان ثمّ فجوة» · «ثلاث حصص ثمّ فجوة» · «كلّ الحصص متتابعة»)، والفارغ = كلّ الحصص',
    RECESS_COST: 'كلفة الحصّتين حين تفصلهما فرصة (عددٌ ≥ 0)، والفارغ = ثلث الوزن',
  };
  const parts = ['الهدف: ' + ruleTypeTargets(ruleType).join(' أو '),
                 'القيمة: ' + VALUE_TXT[spec.value]];
  if (spec.pattern === 'TEACHER') parts.push('النمط (D): المعلّم الثاني من المنسدلة');
  else if (spec.pattern) parts.push('النمط: «' + CS.PATTERN_VOCAB[0] + '» للكتلة المزدوجة');
  let lv;
  if (spec.levels.length === 0) lv = 'لا ينطبق';
  else if (spec.levels.length === 1) lv = '«' + spec.levels[0] + '» تلقائيًّا';
  else lv = '«' + spec.levels.join('» أو «') + '»' +
    (spec.levelsNeedConsec ? ' (مع «' + CS.PATTERN_VOCAB[0] + '» وحده)' : '') +
    (spec.defaultLevel ? '، والافتراضيّ «' + spec.defaultLevel + '»' : '');
  parts.push('الإلزام: ' + lv);
  if (spec.weight) {
    parts.push('الوزن: مع «' + SOFT + '»' +
      (typeof spec.defaultWeight === 'number' ? ' (يبدأ ' + spec.defaultWeight + ')' : ''));
  } else if (spec.levels.indexOf(SOFT) >= 0) {
    parts.push('الوزن: عامٌّ في القسم الأوّل');
  }
  return parts.join(' · ');
}

function computeRuleRowState(row, opts) {
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const SOFT = CS.ENFORCEMENT_LEVELS[1];
  const LEGACY_OFF = CS.ENFORCEMENT_DISABLED_LEGACY;
  const r = row || {};
  const tt = _rcTrim(r.targetType), pat = _rcTrim(r.pattern);
  let rt = _rcTrim(r.ruleType), val = _rcTrim(r.value);
  const enf = _rcTrim(r.enforcement), w = _rcTrim(r.weight);
  const out = {
    ruleTypeOptions: ruleTypesForTarget(tt), ruleTypeOk: true, spec: null,
    patternMode: 'LOCK', valueKind: 'NONE', levelMode: 'LOCK', levels: [],
    weightMode: 'LOCK', fixes: [], manual: [], behaviorChange: null, migratedFrom: null,
  };
  const fix = function (col, from, to, why) { out.fixes.push({ col: col, from: from, to: to, why: why }); };
  const manual = function (col, why) { out.manual.push({ col: col, why: why }); };

  if (rt === '') return out;

  const legacy = CS.LEGACY_RULE_TYPES[rt];
  let enfIn = enf;
  if (legacy) {
    out.migratedFrom = rt;
    fix('C', rt, legacy.to, '«' + rt + '» صار «' + legacy.to + '» (قيدٌ واحد قيمته الحصص أو «اليوم: الحصص»).');
    if (!legacy.keepValue) {
      const newVal = legacy.period === 'FIRST' ? 1 : _rcLastPeriodValue(opts);
      fix('E', val, newVal, '«' + rt + '» = «' + legacy.to + '» بالحصّة ' + newVal + '.');
      val = String(newVal);
    }
    if (legacy.level && enf === '') {
      fix('F', '', legacy.level, 'إلزام «' + rt + '» الفارغ كان «' + legacy.level + '» — يُكتب صريحًا.');
      enfIn = legacy.level;
    }
    rt = legacy.to;
  }
  const spec = ruleTypeSpec(rt);
  if (!spec) {
    out.ruleTypeOk = false;
    manual('C', 'نوع القيد «' + rt + '» لم يعد موجودًا — الصفّ بلا أثر.');
    return out;
  }
  out.spec = spec;
  if (tt !== '' && out.ruleTypeOptions.indexOf(rt) < 0) {
    out.ruleTypeOk = false;
    manual('A', 'نوع الهدف «' + tt + '» لا يناسب «' + rt + '» — المقبول: «' +
      ruleTypeTargets(rt).join('» أو «') + '».');
  }

  let enfNow = enfIn;
  if (enf === LEGACY_OFF) {
    if (_rcTrim(r.enabled) !== CONSTANTS.NO) {
      fix('H', _rcTrim(r.enabled), CONSTANTS.NO, '«' + LEGACY_OFF + '» في مستوى الإلزام يُنقل إلى «مفعَّل = لا» (المعنى نفسه).');
    }
    enfNow = '';
  }

  let patNow = pat;
  if (spec.pattern === 'TEACHER') {

    out.patternMode = 'TEACHER';
    if (CS.PATTERN_VOCAB.indexOf(pat) >= 0) {
      fix('D', pat, '', 'العمود D لهذا النوع اسم المعلّم الثاني — «' + pat + '» عالقٌ من نوعٍ سابق.');
      patNow = '';
    }
    if (patNow === '') manual('D', 'اختر المعلّم الثاني من منسدلة العمود D.');
  } else if (spec.pattern) {
    out.patternMode = 'LIST';
    if (pat !== '' && CS.PATTERN_VOCAB.indexOf(pat) < 0) {
      fix('D', pat, '', 'النمط «' + pat + '» لا قارئ له — حُذف من القائمة.');
      patNow = '';
    }
  } else if (pat !== '') {
    fix('D', pat, '', 'هذا النوع لا يقرأ «النمط».');
    patNow = '';
  }

  out.valueKind = spec.value;
  if (spec.value === 'NONE' && val !== '') fix('E', val, '', 'هذا النوع بلا قيمة.');

  if (spec.value === 'CONSEC_LEN' && val !== '' && consecLenOfValue(val) === null) {
    manual('E', 'طول التتابع «' + val + '» غير معروف — اختر من المنسدلة، أو أفرغ الخليّة (= كلّ الحصص). ' +
      'يوقف التوليد ما بقي.');
  }

  if (spec.value === 'RECESS_COST' && val !== '' && !(/^[0-9]+(\.[0-9]+)?$/.test(val))) {
    manual('E', 'كلفة الفرصة «' + val + '» ليست عددًا ≥ 0 — اكتب رقمًا، أو أفرغ الخليّة (= ثلث الوزن). ' +
      'يوقف التوليد ما بقي.');
  }
  if (rt === CS.RT.NO_PERIODS && val === '') {
    manual('E', 'اكتب الحصص الممنوعة («1» لا أولى كلّ يوم، «1، 7» كلتاهما) أو «اليوم: الحصص» ' +
      '(«الخميس: 7») — فارغةً توقف التوليد.');
  }

  const levels = ruleTypeLevels(rt, patNow);
  out.levels = levels;
  let lvNow = enfNow;
  if (levels.length === 0) {
    out.levelMode = 'LOCK';
    if (enfNow !== '') fix('F', enfNow, '', 'مستوى الإلزام لا يُقرأ لهذا الصفّ.');
    lvNow = '';
  } else if (levels.length === 1) {
    out.levelMode = 'FIXED';
    if (enfNow !== levels[0]) fix('F', enfNow, levels[0], 'هذا القيد لا يعمل إلّا «' + levels[0] + '».');
    lvNow = levels[0];
  } else {
    out.levelMode = 'LIST';
    if (levels.indexOf(enfNow) < 0) {
      if (spec.defaultLevel) {
        fix('F', enfNow, spec.defaultLevel, 'المستوى الافتراضيّ لهذا القيد.');
        lvNow = spec.defaultLevel;
      } else {
        manual('F', 'اختر مستوى الإلزام: «' + levels.join('» أو «') + '».');
        lvNow = '';
      }
    }
  }
  if (enf === LEGACY_OFF && out.fixes.every(function (x) { return x.col !== 'F'; }) && lvNow === '') {
    fix('F', enf, '', '«' + LEGACY_OFF + '» حُذف من القائمة.');
  }

  for (let i = 0; i < out.fixes.length; i++) {
    if (out.fixes[i].col === 'F') out.fixes[i].from = enf;
  }

  const readsW = !!spec.weight && lvNow === SOFT;
  if (readsW) {
    out.weightMode = 'NUMBER';
    if (w === '') {
      if (typeof spec.defaultWeight === 'number') {
        fix('G', '', spec.defaultWeight, 'الوزن الافتراضيّ لهذا القيد.');
      } else {
        manual('G', 'اكتب وزنًا (مرن موزون بلا وزن).');
      }
    }
  } else if (w !== '') {
    fix('G', w, '', 'الوزن لا يُقرأ لهذا الصفّ' + (spec.weight ? ' (يُقرأ مع «' + SOFT + '» وحده).' : '.'));
  }

  if (spec.legacy) {
    let wEff = w;
    for (let i = 0; i < out.fixes.length; i++) if (out.fixes[i].col === 'G') wEff = _rcTrim(out.fixes[i].to);
    if (!(lvNow === spec.legacy.level && Number(wEff) === spec.legacy.weight)) {
      out.behaviorChange = 'كان يُطبَّق «' + spec.legacy.level + '» بوزنٍ عامّ = ' + spec.legacy.weight +
        '؛ سيُطبَّق الآن «' + (lvNow || '—') + '»' + (lvNow === SOFT ? ' بوزن ' + (wEff || '—') : '') + '.';
    }
  }

  if (_rcTrim(r.enabled) === '' ) manual('H', '«مفعَّل» فارغ ⟹ الصفّ خامل. اكتب «نعم» لتفعيله.');
  return out;
}

function consecLenOfValue(value) {
  const v = _rcTrim(value);
  if (v === '') return 0;
  const L = CONSTANTS.CONSTRAINTS_SHEET.CONSEC_LENGTHS;
  for (let i = 0; i < L.length; i++) if (L[i].label === v) return L[i].len;
  return null;
}

function _rcLastPeriodValue(opts) {
  if (opts && Number(opts.periods) > 0) return Number(opts.periods);
  try {
    const n = Number(getNumberOfPeriods());
    if (n > 0 && Math.floor(n) === n) return n;
  } catch (e) {   }
  return CONSTANTS.LAST_PERIOD_NAME;
}

function _rcTargetKey(targetType) {
  const TK = CONSTANTS.CONSTRAINTS_SHEET.TARGET_KEYS;
  const keys = Object.keys(TK);
  for (let i = 0; i < keys.length; i++) if (TK[keys[i]] === targetType) return keys[i];
  return null;
}

function _rcTrim(v) {
  return (v === null || v === undefined) ? '' : String(v).trim();
}
