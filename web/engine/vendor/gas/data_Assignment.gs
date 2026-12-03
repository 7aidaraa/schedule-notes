

function readAllAssignments() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONSTANTS.ASSIGNMENT_SHEET.NAME);
  if (!sheet) {
    Logger.log('تحذير: ورقة التوزيع غير موجودة');
    return [];
  }

  const AS = CONSTANTS.ASSIGNMENT_SHEET;
  const COL = CONSTANTS.SUBJECTS_SHEET.COLUMNS;
  const safe = function (v) {
    return (v === null || v === undefined) ? '' : String(v).trim();
  };

  const classNameIdx = COL.CLASS_NAME.col - 1;
  const subjectCols = _assignmentSubjectColumnDefs();

  let lastCol = COL.CLASS_NAME.col;
  for (let j = 0; j < subjectCols.length; j++) {
    if (subjectCols[j].col > lastCol) lastCol = subjectCols[j].col;
  }
  const values = sheet
    .getRange(AS.DATA_START_ROW, 1, AS.MAX_ROWS, lastCol)
    .getValues();

  const records = [];
  for (let i = 0; i < values.length; i++) {
    const rowData = values[i];

    const className = stripRlm(safe(rowData[classNameIdx]));

    if (className === '') continue;

    const rowNumber = AS.DATA_START_ROW + i;
    for (let j = 0; j < subjectCols.length; j++) {
      const teacherShortName = safe(rowData[subjectCols[j].idx]);

      if (teacherShortName === '') continue;
      records.push({
        className:        className,
        subjectKey:       subjectCols[j].key,
        teacherShortName: teacherShortName,
        rowNumber:        rowNumber,
      });
    }
  }
  return records;
}

function _assignmentSubjectColumnDefs() {
  const COL = CONSTANTS.SUBJECTS_SHEET.COLUMNS;
  const defs = [];
  const keys = Object.keys(COL);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (key === 'CLASS_NAME' || key === 'TOTAL') continue;
    defs.push({ key: key, col: COL[key].col, idx: COL[key].col - 1 });
  }
  defs.sort(function (a, b) { return a.col - b.col; });
  return defs;
}
