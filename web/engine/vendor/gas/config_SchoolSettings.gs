

function getCurrentMode() {
  const map = _readSettingsMap();
  if (!map) return CONSTANTS.MODES.IN_PERSON;
  const row = map[CONSTANTS.SETTING_NAMES.CURRENT_MODE];
  if (!row) return CONSTANTS.MODES.IN_PERSON;

  return row.b || CONSTANTS.MODES.IN_PERSON;
}

function getSetting(key) {
  const field = _settingField(key);
  if (!field) {
    throw new Error('getSetting: مفتاح/عنوان غير معرّف في سجلّ الحقول: ' + key);
  }
  const label = field.label;
  const map = _readSettingsMap();

  if (field.status === 'LIVE' && (!map || !map[label])) {
    throw new Error('الورقة أقدم من الكود: الحقل «' + field.key + '» (' + label +
      ') لا صفّ له في ورقة الإعدادات. شغّل rebuildAllSheetsFromRegistry.');
  }

  if (!map) return _getDefaultFor(label);
  const row = map[label];
  if (!row) return _getDefaultFor(label);

  const isOnline = getCurrentMode() === CONSTANTS.MODES.ONLINE;
  const value = (isOnline && row.c !== '' && row.c !== null && row.c !== undefined)
    ? row.c
    : row.b;

  if (field.status === 'LIVE') {
    const s = (value === null || value === undefined) ? '' : String(value).trim();
    if (s === '') {
      throw new Error('الخليّة فارغة: الحقل «' + field.key + '» (' + label +
        ') في ورقة الإعدادات «' + CONSTANTS.SHEETS.SETTINGS +
        '» بلا قيمة. اكتب قيمةً صالحة (أو شغّل rebuildAllSheetsFromRegistry).');
    }
  }
  return value;
}

function _settingField(keyOrLabel) {
  const reg = getFieldRegistry();
  for (let i = 0; i < reg.length; i++) {
    const f = reg[i];
    if (f.sheet !== 'SETTINGS') continue;
    if (f.key === keyOrLabel || f.label === keyOrLabel) return f;
  }
  return null;
}

function getNumberOfPeriods() {
  return Number(getSetting('PERIODS_PER_DAY'));
}

function getNumberOfDays() {
  return Number(getSetting('DAYS_PER_WEEK'));
}

function getFirstBreakAfterPeriod() {
  const v = getSetting('FIRST_BREAK_AFTER');
  return _toNumberOrZero(v);
}

function getSecondBreakAfterPeriod() {
  const v = getSetting('SECOND_BREAK_AFTER');
  return _toNumberOrZero(v);
}

function getMeetingGapWeight() {
  return _toNumberOrZero(getSetting('MEETING_GAP_WEIGHT'));
}

function isMeetingEnabled(meetingType) {
  const key = (meetingType === CONSTANTS.MEETING_TYPES.DEPARTMENT_HEADS)
    ? 'MEETING_DEPT_HEADS_ENABLED'
    : 'MEETING_DEPT_ENABLED';
  return getSetting(key) === CONSTANTS.YES;
}

function getGovtDaySettings() {
  return {
    enabled:          getSetting('GOVT_DAY_ENABLED') === CONSTANTS.YES,
    optimalEndPeriod: _toNumberOrZero(getSetting('GOVT_DAY_OPTIMAL_END')),
    maxEndPeriod:     _toNumberOrZero(getSetting('GOVT_DAY_MAX_END')),
    wHard:            _toNumberOrZero(getSetting('GOVT_DAY_W_HARD')),
    wSoft:            _toNumberOrZero(getSetting('GOVT_DAY_W_SOFT')),
  };
}

function getDayBalanceSettings() {
  return {
    enabled:    getSetting('DAY_BALANCE_ENABLED') === CONSTANTS.YES,
    wHard:      _toNumberOrZero(getSetting('DAY_BALANCE_W_HARD')),
    wSoft:      _toNumberOrZero(getSetting('DAY_BALANCE_W_SOFT')),
    wBuilder:   _toNumberOrZero(getSetting('DAY_BALANCE_W_BUILDER')),
    okSpread:   _toNumberOrZero(getSetting('DAY_BALANCE_OK_SPREAD')),
    softSpread: _toNumberOrZero(getSetting('DAY_BALANCE_SOFT_SPREAD')),
  };
}

function getReportThresholds() {
  return {
    redAlert: _toNumberOrZero(getSetting('REPORT_RED_ALERT')),
    minimum:  _toNumberOrZero(getSetting('REPORT_MIN_SATISFACTION')),
    ideal:    _toNumberOrZero(getSetting('REPORT_IDEAL_SATISFACTION')),
  };
}

function _readSettingsMap() {
  const sheet = _getSettingsSheet();
  if (!sheet) return null;
  const lastRow = sheet.getLastRow();
  if (lastRow < 1) return {};

  const data = sheet.getRange(1, 1, lastRow, 3).getValues();
  const map = {};
  for (let i = 0; i < data.length; i++) {
    const name = data[i][0];
    if (!name || typeof name !== 'string') continue;
    map[name] = { b: data[i][1], c: data[i][2] };
  }
  return map;
}

function _getSettingsSheet() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(CONSTANTS.SHEETS.SETTINGS);
    if (!sheet) _warnMissingSheetOnce();
    return sheet;
  } catch (e) {
    _warnMissingSheetOnce();
    return null;
  }
}

function _warnMissingSheetOnce() {
  if (_warnMissingSheetOnce._done) return;
  _warnMissingSheetOnce._done = true;
  console.warn(CONSTANTS.UI_TEXT.MESSAGES.SETTINGS_SHEET_MISSING);
}

function _toNumberOrZero(v) {
  const n = Number(v);
  if (isNaN(n)) {

    if (v !== null && v !== undefined && String(v).trim() !== '' &&
        String(v).trim() !== CONSTANTS.NOT_APPLICABLE) {
      _screamSilent('cfgSettings._toNumberOrZero', 'قيمة «' + v + '» غير رقميّة — استُعمل 0');
    }
    return 0;
  }
  return n;
}

function _getDefaultFor(settingName) {
  const map = _getDefaultsMap();
  return map[settingName] !== undefined ? map[settingName] : null;
}

function _getDefaultsMap() {
  const N = CONSTANTS.SETTING_NAMES;
  const R = CONSTANTS.DEFAULTS.REPORT;
  const map = {};
  map[N.REPORT_RED_ALERT]           = R.RED_ALERT;
  map[N.REPORT_MIN_SATISFACTION]    = R.MIN_SATISFACTION;
  map[N.REPORT_IDEAL_SATISFACTION]  = R.IDEAL_SATISFACTION;
  return map;
}
