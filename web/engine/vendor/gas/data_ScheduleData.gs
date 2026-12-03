

function readScheduleData() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const SD = CONSTANTS.SCHEDULE_DATA_SHEET;
  const sheet = ss.getSheetByName(SD.NAME);
  if (!sheet) {
    Logger.log('تحذير: ورقة _ScheduleData غير موجودة');
    return { exists: false, rows: [] };
  }

  const COL = SD.COLUMNS;
  const safe = function (v) {
    return (v === null || v === undefined) ? '' : String(v).trim();
  };

  const idxKind        = COL.KIND.col - 1;
  const idxClassId     = COL.CLASS_ID.col - 1;
  const idxDay         = COL.DAY.col - 1;
  const idxPeriod      = COL.PERIOD.col - 1;
  const idxSubjectKey  = COL.SUBJECT_KEY.col - 1;
  const idxSubjectName = COL.SUBJECT_NAME.col - 1;
  const idxCivilId     = COL.CIVIL_ID.col - 1;
  const idxShortName   = COL.SHORT_NAME.col - 1;
  const idxDepartment  = COL.DEPARTMENT.col - 1;
  const idxCategory    = COL.CATEGORY.col - 1;
  const idxBreakType   = COL.BREAK_TYPE.col - 1;

  const lastCol = Object.keys(COL).length;
  const lastRow = sheet.getLastRow();

  if (lastRow < SD.DATA_START_ROW) {
    return { exists: true, rows: [] };
  }

  const numRows = lastRow - SD.DATA_START_ROW + 1;
  const values = sheet
    .getRange(SD.DATA_START_ROW, 1, numRows, lastCol)
    .getValues();

  const rows = [];
  for (let i = 0; i < values.length; i++) {
    const r = values[i];
    const breakType = safe(r[idxBreakType]);
    rows.push({
      kind:        safe(r[idxKind]),
      classId:     stripRlm(safe(r[idxClassId])),
      day:         Number(r[idxDay]),
      period:      Number(r[idxPeriod]),
      subjectKey:  safe(r[idxSubjectKey]),
      subjectName: safe(r[idxSubjectName]),
      civilId:     safe(r[idxCivilId]),
      shortName:   safe(r[idxShortName]),
      department:  safe(r[idxDepartment]),
      category:    safe(r[idxCategory]),
      breakType:   breakType,
      breakTypes:  breakType
        ? breakType.split(',').map(function (s) { return s.trim(); })
            .filter(function (s) { return s !== ''; })
        : [],
    });
  }
  return { exists: true, rows: rows };
}

function scheduleDataFingerprint(rows) {
  const parts = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    parts.push([r.kind, r.classId, r.day, r.period, r.subjectName, r.civilId,
      r.shortName, r.breakType].join('\u001f'));
  }
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5,
    parts.join('\u001e'), Utilities.Charset.UTF_8);
  return Utilities.base64Encode(digest);
}
