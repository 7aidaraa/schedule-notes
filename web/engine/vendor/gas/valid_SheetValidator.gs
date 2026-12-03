

function _assertSheetsMatchRegistry() {
  const reg = getFieldRegistry();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetNameFor = {
    SETTINGS: CONSTANTS.SHEETS.SETTINGS,
    CONSTRAINTS: CONSTANTS.CONSTRAINTS_SHEET.NAME,
  };
  const labelSetCache = {};
  const missing = [];

  for (let i = 0; i < reg.length; i++) {
    const f = reg[i];
    if (f.status !== 'LIVE' && f.status !== 'GUARD') continue;
    if (f.sheet !== 'SETTINGS' && f.sheet !== 'CONSTRAINTS') continue;
    const shName = sheetNameFor[f.sheet];
    if (!labelSetCache[shName]) labelSetCache[shName] = _columnALabels(ss, shName);
    if (!labelSetCache[shName][String(f.label).trim()]) {
      missing.push(f.key + ' («' + f.label + '» في ' + shName + ')');
    }
  }

  if (missing.length > 0) {

    const onlyConstraints = missing.every(function (m) {
      return m.indexOf(sheetNameFor.CONSTRAINTS) >= 0;
    });
    throw new Error('الورقة أقدم من الكود: الحقول التالية LIVE بلا صفٍّ في الورقة ['
      + missing.join('، ') + ']. ' + (onlyConstraints
        ? 'شغّل «⚙ الإعداد والصيانة ← ➕ إضافة الحقول الناقصة إلى ورقة القيود» — يضيفها بلا مساسٍ بغيرها.'
        : 'شغّل rebuildAllSheetsFromRegistry.'));
  }
}

function _assertGuardsMatchCode() {
  const reg = getFieldRegistry();
  const refs = getRegistryConstantRefs();
  const params = (readConstraints() || {}).params || {};
  for (let i = 0; i < reg.length; i++) {
    const f = reg[i];
    if (f.status !== 'GUARD') continue;
    const sheetVal = params[f.key];
    const constVal = refs[f.key];
    if (Number(sheetVal) !== Number(constVal)) {
      throw new Error('الورقة تخالف الكود في حارسٍ صلب: ' + f.key +
        ' — الورقة ' + sheetVal + ' والكود ' + constVal);
    }
  }
}

function _columnALabels(ss, sheetName) {
  const set = {};
  const sh = ss.getSheetByName(sheetName);
  if (!sh) return set;
  const last = sh.getLastRow();
  if (last < 1) return set;
  const vals = sh.getRange(1, 1, last, 1).getValues();
  for (let i = 0; i < vals.length; i++) {
    const v = vals[i][0];
    if (v !== null && v !== undefined && String(v).trim() !== '') {
      set[String(v).trim()] = true;
    }
  }
  return set;
}

function validateSheets_Menu() {
  const res = validateSheets();
  _writeAlertsSheet(res.alerts, true);
  const ui = SpreadsheetApp.getUi();
  const msg = 'التدقيق: أخطاء=' + res.errors.length + ' · تحذيرات=' + res.warnings.length +
    (res.alerts.length === 0 ? '\n\n✓ لا تنبيهات — الأوراق سليمة.' :
      '\n\nالتفصيل في ورقة «' + CONSTANTS.ALERTS_SHEET.NAME + '».');
  ui.alert('تدقيق الأوراق', msg, ui.ButtonSet.OK);
}

function validateSheets() {
  const AL = CONSTANTS.ALERTS_SHEET;
  const reg = getFieldRegistry();
  const isOnline = getCurrentMode() === CONSTANTS.MODES.ONLINE;
  const settingsMap = _readSettingsMap() || {};
  const constraints = readConstraints();
  const params = constraints.params || {};
  const NA = CONSTANTS.NOT_APPLICABLE;

  const alerts = [];
  const push = function (field, value, problem, level, impact) {
    alerts.push({ field: field, value: value, problem: problem, level: level, impact: impact });
  };

  for (let i = 0; i < reg.length; i++) {
    const f = reg[i];
    if (f.sheet === 'PREFERENCES') continue;
    if (f.layout === 'PREF_COL') continue;

    let value, exists = true;
    if (f.sheet === 'SETTINGS') {
      const row = settingsMap[f.label];
      if (!row) {
        exists = false;
      } else if (f.layout === 'MODE_PAIR') {
        value = isOnline ? row.c : row.b;
      } else {
        value = row.b;
      }
    } else {
      if (!Object.prototype.hasOwnProperty.call(params, f.key)) exists = false;
      else value = params[f.key];
    }

    if (!exists) {
      if (f.status === 'LIVE') {
        push(f.key, '(غائب)', 'الحقل LIVE بلا صفٍّ في الورقة', AL.LEVEL_ERROR,
          f.sheet === 'CONSTRAINTS'
            ? 'الورقة أقدم من الكود — شغّل «➕ إضافة الحقول الناقصة إلى ورقة القيود» (غير هادم)'
            : 'الورقة أقدم من الكود — شغّل rebuildAllSheetsFromRegistry');
      }
      continue;
    }

    if (value === NA || value === '' || value === null || value === undefined) continue;

    const level = (f.status === 'LIVE') ? AL.LEVEL_ERROR : AL.LEVEL_WARN;
    const problem = _checkTypeDomain(f, value);
    if (problem) {
      push(f.key, value, problem, level,
        (f.status === 'LIVE') ? 'قيمة حاكمة فاسدة — تُفسد الجدولة' : 'حقلٌ غير مستهلَك بعد (الحزمة 4/5)');
    }
  }

  _checkCrossField(settingsMap, params, isOnline, push);

  _checkGridHeaders(push);

  const errors = alerts.filter(function (a) { return a.level === AL.LEVEL_ERROR; });
  const warnings = alerts.filter(function (a) { return a.level === AL.LEVEL_WARN; });

  if (alerts.length > 0) {
    Logger.log('⚠️ تدقيق الأوراق: أخطاء=' + errors.length + '، تحذيرات=' + warnings.length);
    for (let i = 0; i < alerts.length; i++) {
      Logger.log('  • [' + alerts[i].level + '] ' + alerts[i].field + ' = ' +
        alerts[i].value + ' — ' + alerts[i].problem);
    }
  }

  return { errors: errors, warnings: warnings, alerts: alerts };
}

function _checkGridHeaders(push) {
  const AL = CONSTANTS.ALERTS_SHEET;
  const SB = CONSTANTS.SUBJECTS_SHEET;
  const COL = SB.COLUMNS;
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const ordered = Object.keys(COL).map(function (k) { return COL[k]; });
  ordered.sort(function (a, b) { return a.col - b.col; });

  const check = function (sheetName, expected) {
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) return;
    const width = expected.length;
    if (sheet.getLastColumn() < width) {
      push('رؤوس «' + sheetName + '»', sheet.getLastColumn() + ' عمودًا',
        'الورقة أضيق من الثوابت (' + width + ' عمودًا)', AL.LEVEL_WARN,
        'شغّل «🔤 مزامنة رؤوس المواد والتوزيع»');
      return;
    }
    const live = sheet.getRange(SB.HEADER_ROW, 1, 1, width).getValues()[0];
    for (let i = 0; i < width; i++) {
      const want = String(expected[i]);
      const got = String(live[i] === null || live[i] === undefined ? '' : live[i]).trim();
      if (got !== want) {
        push('رأس «' + sheetName + '» العمود ' + (i + 1), got || '(فارغ)',
          'الرأس المعروض يخالف اسم المادّة في الكود («' + want + '»)', AL.LEVEL_WARN,
          'تسميةٌ قديمة تضلّل القارئ — شغّل «🔤 مزامنة رؤوس المواد والتوزيع»');
      }
    }
  };

  check(CONSTANTS.SHEETS.SUBJECTS, ordered.map(function (c) { return c.header; }));
  check(CONSTANTS.ASSIGNMENT_SHEET.NAME,
    ordered.filter(function (c) { return c.col !== COL.TOTAL.col; })
           .map(function (c) { return c.header; }));
}

function _checkTypeDomain(f, value) {
  const t = f.type;
  const d = f.domain;
  if (t === 'int' || t === 'number') {
    const n = Number(value);
    if (typeof value === 'string' && value.trim() === '') return '';
    if (isNaN(n)) return 'نصٌّ في خانة عدديّة';
    if (t === 'int' && Math.floor(n) !== n) return 'عددٌ غير صحيح (يجب أن يكون بلا كسور)';
    if (d && typeof d.min === 'number' && n < d.min) return 'أقلّ من الحدّ الأدنى (' + d.min + ')';
    if (d && typeof d.max === 'number' && n > d.max) return 'أكبر من الحدّ الأقصى (' + d.max + ')';
    return '';
  }
  if (t === 'bool_ar') {
    if (value !== CONSTANTS.YES && value !== CONSTANTS.NO) return 'يجب أن تكون «نعم» أو «لا»';
    return '';
  }
  if (t === 'enum') {
    if (Array.isArray(d) && d.indexOf(value) < 0) return 'قيمة خارج المفردات المسموحة';
    return '';
  }
  return '';
}

function _checkCrossField(settingsMap, params, isOnline, push) {
  const AL = CONSTANTS.ALERTS_SHEET;
  const NA = CONSTANTS.NOT_APPLICABLE;
  const activeSetting = function (label) {
    const row = settingsMap[label];
    if (!row) return null;
    const v = isOnline ? row.c : row.b;
    if (v === NA || v === '' || v === null || v === undefined) return null;
    const n = Number(v);
    return isNaN(n) ? null : n;
  };
  const SN = CONSTANTS.SETTING_NAMES;

  const optimal = activeSetting(SN.GOVT_DAY_OPTIMAL_END);
  const maxEnd  = activeSetting(SN.GOVT_DAY_MAX_END);
  if (optimal !== null && maxEnd !== null && optimal > maxEnd) {
    push('GOVT_DAY_OPTIMAL_END', optimal + ' > ' + maxEnd,
      'الحصّة المثلى أكبر من الاحتياطية القصوى', AL.LEVEL_ERROR,
      'تناقضٌ يعطّل منطق يوم المراجعة');
  }

  const numParamOr = function (key) {
    const v = params[key];
    if (v === NA || v === '' || v === null || v === undefined) return null;
    if (typeof v === 'string' && v.trim() === '') return null;
    const n = Number(v);
    return isNaN(n) ? null : n;
  };
  const desired = numParamOr('LAST_DESIRED_MAX');
  const allowed = numParamOr('LAST_ALLOWED_MAX');
  const hard    = numParamOr('LAST_HARD_MAX');
  if (desired !== null && allowed !== null && desired > allowed) {
    push('LAST_DESIRED_MAX', desired + ' > ' + allowed,
      'الحدّ المرغوب أكبر من المسموح', AL.LEVEL_ERROR, 'تناقضٌ في سقوف الحصّة الأخيرة');
  }
  if (allowed !== null && hard !== null && allowed > hard) {
    push('LAST_ALLOWED_MAX', allowed + ' > ' + hard,
      'الحدّ المسموح أكبر من الأقصى المطلق', AL.LEVEL_ERROR, 'تناقضٌ في سقوف الحصّة الأخيرة');
  }

  const gapLarge = numParamOr('GAP_LARGE_THRESHOLD');
  const gapHuge  = numParamOr('GAP_HUGE_THRESHOLD');
  if (gapLarge !== null && gapHuge !== null && gapHuge <= gapLarge) {
    push('GAP_HUGE_THRESHOLD', gapHuge + ' <= ' + gapLarge,
      'عتبة الفجوة الضخمة ليست أكبر من الكبيرة', AL.LEVEL_ERROR,
      'الفجوة الضخمة لن تُطبَّق أبدًا — عتبةٌ ميّتة');
  }

  const rLargeSize = numParamOr('DEPT_RESERVE_LARGE_SIZE');
  const rLargeMin  = numParamOr('DEPT_RESERVE_LARGE_MIN');
  const rMidSize   = numParamOr('DEPT_RESERVE_MID_SIZE');
  const rMidMin    = numParamOr('DEPT_RESERVE_MID_MIN');
  if (rLargeSize !== null && rMidSize !== null && rLargeSize <= rMidSize) {
    push('DEPT_RESERVE_LARGE_SIZE', rLargeSize + ' <= ' + rMidSize,
      'حجم القسم الكبير ليس أكبر من المتوسّط', AL.LEVEL_ERROR,
      'تراتُب أحجام الاحتياط منقلبٌ — القاعدة الكبيرة لا تُطبَّق');
  }
  if (rLargeMin !== null && rMidMin !== null && rLargeMin < rMidMin) {
    push('DEPT_RESERVE_LARGE_MIN', rLargeMin + ' < ' + rMidMin,
      'احتياط القسم الكبير أقلّ من المتوسّط', AL.LEVEL_ERROR,
      'تراتُب متطلَّبات الاحتياط منقلب');
  }
  if (rLargeMin !== null && rLargeSize !== null && rLargeMin >= rLargeSize) {
    push('DEPT_RESERVE_LARGE_MIN', rLargeMin + ' >= ' + rLargeSize,
      'الاحتياط المطلوب يبتلع القسم الكبير كلّه', AL.LEVEL_ERROR,
      'شللٌ صامت — لا مرشّح يفي بالاحتياط أبدًا');
  }

  const lsOpt = numParamOr('LATE_START_OPTIMAL');
  const lsMin = numParamOr('LATE_START_MIN');
  if (lsOpt !== null && lsMin !== null && lsMin > lsOpt) {
    push('LATE_START_MIN', lsMin + ' > ' + lsOpt,
      'أبكر بدءٍ مقبول ليوم الاستئذان بعد الحصّة المثلى', AL.LEVEL_ERROR,
      'تراتُب العتبتين منقلب — طبقة «دون المثلى» لا تقع أبدًا');
  }

  const okSpread   = activeSetting(SN.DAY_BALANCE_OK_SPREAD);
  const softSpread = activeSetting(SN.DAY_BALANCE_SOFT_SPREAD);
  if (okSpread !== null && softSpread !== null && softSpread <= okSpread) {
    push('DAY_BALANCE_SOFT_SPREAD', softSpread + ' <= ' + okSpread,
      'فارق العقوبة الناعمة ليس أكبر من الفارق المقبول', AL.LEVEL_ERROR,
      'الطبقة الناعمة لموازنة الأيّام لن تُطبَّق أبدًا');
  }
}

function _writeAlertsSheet(alerts, writeOk) {
  const AL = CONSTANTS.ALERTS_SHEET;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(AL.NAME);

  if (alerts.length === 0 && !writeOk) {

    if (sheet) ss.deleteSheet(sheet);
    return;
  }

  if (!sheet) sheet = ss.insertSheet(AL.NAME);
  sheet.clear();
  _removeAllProtections(sheet);
  applyRTL(sheet);

  const headerRange = sheet.getRange(1, 1, 1, AL.HEADERS.length);
  headerRange.setValues([AL.HEADERS]);
  formatSectionHeader(headerRange, AL.HEADER_COLOR);

  if (alerts.length === 0) {
    const okRow = sheet.getRange(2, 1, 1, AL.HEADERS.length);
    okRow.setValues([['—', '—', '✓ لا تنبيهات — الأوراق سليمة', '—', '—']]);
    okRow.setBackground(AL.COLOR_OK);
  } else {
    const grid = [];
    for (let i = 0; i < alerts.length; i++) {
      const a = alerts[i];
      grid.push([a.field, a.value, a.problem, a.level, a.impact]);
    }
    const body = sheet.getRange(2, 1, grid.length, AL.HEADERS.length);
    body.setValues(grid);

    for (let i = 0; i < alerts.length; i++) {
      const color = (alerts[i].level === AL.LEVEL_ERROR) ? AL.COLOR_ERROR : AL.COLOR_WARN;
      sheet.getRange(2 + i, 1, 1, AL.HEADERS.length).setBackground(color);
    }
  }

  const widths = [220, 160, 300, 80, 320];
  for (let i = 0; i < widths.length; i++) sheet.setColumnWidth(i + 1, widths[i]);
  sheet.setFrozenRows(1);
  applyFont(sheet.getRange(1, 1, alerts.length + 1, AL.HEADERS.length),
    CONSTANTS.FONTS.DEFAULT_SIZE, CONSTANTS.FONTS.WEIGHT_NORMAL);
}

function _preGenerationGate() {
  _assertSheetsMatchRegistry();
  _assertGuardsMatchCode();
  const res = validateSheets();
  _writeAlertsSheet(res.alerts, false);
  if (res.errors.length > 0) {
    throw new Error('تدقيق الأوراق: ' + res.errors.length +
      ' خطأ يمنع التوليد — انظر ورقة «' + CONSTANTS.ALERTS_SHEET.NAME + '».');
  }
  return true;
}

function _screamSilent(where, detail) {
  Logger.log('⚠️ افتراض صامت [' + where + ']: ' + detail);
}
