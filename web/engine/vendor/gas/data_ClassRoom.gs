

function createClassRoomFromRow(rowData, rowNumber) {
  const C = CONSTANTS.CLASSES_SHEET.COLUMNS;
  const safe = function (v) {
    return (v === null || v === undefined) ? '' : String(v).trim();
  };
  const num = function (v) { const n = Number(v); return isNaN(n) ? 0 : n; };

  return {
    internalId:    safe(rowData[C.INTERNAL_ID.col - 1]),

    displayName:   safe(stripRlm(rowData[C.DISPLAY_NAME.col - 1])),
    stage:         safe(rowData[C.STAGE.col - 1]),
    track:         safe(rowData[C.TRACK.col - 1]),
    studentsCount: num(rowData[C.STUDENTS_COUNT.col - 1]),
    elective1:     safe(rowData[C.ELECTIVE_1.col - 1]),
    elective2:     safe(rowData[C.ELECTIVE_2.col - 1]),
    notes:         safe(rowData[C.NOTES.col - 1]),
    rowNumber:     rowNumber,
  };
}

function readAllClassRooms() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONSTANTS.SHEETS.CLASSES);
  if (!sheet) {
    Logger.log('تحذير: ورقة الصفوف غير موجودة');
    return [];
  }
  const CL = CONSTANTS.CLASSES_SHEET;
  const nameIdx = CL.COLUMNS.DISPLAY_NAME.col - 1;
  const numCols = Object.keys(CL.COLUMNS).length;
  const values = sheet.getRange(CL.DATA_START_ROW, 1, CL.MAX_CLASSES, numCols).getValues();

  const classRooms = [];
  for (let i = 0; i < values.length; i++) {
    const rowData = values[i];
    const displayName = rowData[nameIdx];

    if (displayName === '' || displayName === null || displayName === undefined) {
      continue;
    }
    const rowNumber = CL.DATA_START_ROW + i;
    classRooms.push(createClassRoomFromRow(rowData, rowNumber));
  }
  return classRooms;
}

function getAllStageNames() {
  return CONSTANTS.STAGES.map(function (s) { return s.name; });
}

function getAllElectiveSubjects() {
  return CONSTANTS.ELECTIVE_SUBJECTS.slice();
}

function buildClassKeyIndex(model) {
  const byKey = {};
  const list = [];
  const classes = (model && model.classes) || [];
  for (let i = 0; i < classes.length; i++) {
    const label = String(classes[i].displayName || '');
    const key = stripRlm(label);
    if (key === '') continue;
    if (byKey[key] !== undefined) {
      Logger.log('تحذير (فهرس مفاتيح الصفوف): المفتاح «' + key +
        '» يتكرّر — يفوز الأوّل «' + byKey[key] + '» ويُتجاهَل «' + label + '».');
      continue;
    }
    byKey[key] = label;
    list.push({ key: key, label: label });
  }
  return { byKey: byKey, list: list };
}
