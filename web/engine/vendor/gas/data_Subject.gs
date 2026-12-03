

function readAllSubjectRows() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONSTANTS.SHEETS.SUBJECTS);
  if (!sheet) {
    Logger.log('تحذير: ورقة المواد غير موجودة');
    return [];
  }
  const SB = CONSTANTS.SUBJECTS_SHEET;
  const nameIdx = SB.COLUMNS.CLASS_NAME.col - 1;
  const numCols = Object.keys(SB.COLUMNS).length;
  const values = sheet.getRange(SB.DATA_START_ROW, 1, SB.MAX_ROWS, numCols).getValues();

  const subjectRows = [];
  for (let i = 0; i < values.length; i++) {
    const rowData = values[i];
    const className = rowData[nameIdx];

    if (className === '' || className === null || className === undefined) {
      continue;
    }
    const rowNumber = SB.DATA_START_ROW + i;
    subjectRows.push(_parseSubjectRow(rowData, rowNumber));
  }
  return subjectRows;
}

function _parseSubjectRow(rowData, rowNumber) {
  const COL = CONSTANTS.SUBJECTS_SHEET.COLUMNS;
  const safe = function (v) {
    return (v === null || v === undefined) ? '' : String(v).trim();
  };
  const num = function (v) { const n = Number(v); return isNaN(n) ? 0 : n; };

  const periods = {};
  const keys = Object.keys(COL);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (key === 'CLASS_NAME' || key === 'TOTAL') continue;
    periods[key] = num(rowData[COL[key].col - 1]);
  }

  return {

    className: stripRlm(safe(rowData[COL.CLASS_NAME.col - 1])),
    periods:   periods,
    total:     num(rowData[COL.TOTAL.col - 1]),
    rowNumber: rowNumber,
  };
}
