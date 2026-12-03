

function createTeacherFromRow(rowData, rowNumber) {
  const C = CONSTANTS.TEACHERS_SHEET.COLUMNS;
  const safe = function (v) {
    return (v === null || v === undefined) ? '' : String(v).trim();
  };
  const num = function (v) { const n = Number(v); return isNaN(n) ? 0 : n; };
  const subject = safe(rowData[C.SUBJECT.col - 1]);
  const subject2 = safe(rowData[C.SUBJECT_2.col - 1]);

  return {
    civilId:          safe(rowData[C.CIVIL_ID.col - 1]),
    fullName:         safe(rowData[C.FULL_NAME.col - 1]),
    subject:          subject,

    subject_2:        subject2 === subject ? '' : subject2,
    department:       safe(rowData[C.DEPARTMENT.col - 1]),
    weeklyLoad:       num(rowData[C.WEEKLY_LOAD.col - 1]),
    category:         safe(rowData[C.CATEGORY.col - 1]),
    wing:             safe(rowData[C.WING.col - 1]),
    isWingSupervisor: _normalizeYesNo(rowData[C.IS_WING_SUPERVISOR.col - 1]),
    email:            safe(rowData[C.EMAIL.col - 1]),
    notes:            safe(rowData[C.NOTES.col - 1]),

    nickname:         safe(stripRlm(rowData[C.NICKNAME.col - 1])),
    userId:           safe(rowData[C.USER_ID.col - 1]),
    rowNumber:        rowNumber,
  };
}

function readAllTeachers() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONSTANTS.SHEETS.TEACHERS);
  if (!sheet) {
    Logger.log('تحذير: ورقة المعلمين غير موجودة');
    return [];
  }
  const T = CONSTANTS.TEACHERS_SHEET;
  const numCols = Object.keys(T.COLUMNS).length;
  const values = sheet
    .getRange(T.DATA_START_ROW, 1, T.MAX_TEACHERS, numCols)
    .getValues();

  const teachers = [];
  for (let i = 0; i < values.length; i++) {
    const teacher = createTeacherFromRow(values[i], T.DATA_START_ROW + i);

    if (teacher.civilId === '' && teacher.fullName === '') continue;
    teachers.push(teacher);
  }
  return teachers;
}

function getAllSubjectNames() {
  const result = [];
  const deptCodes = Object.keys(CONSTANTS.DEPARTMENTS);
  const subjectKeys = Object.keys(CONSTANTS.SUBJECTS);
  for (let i = 0; i < deptCodes.length; i++) {
    for (let j = 0; j < subjectKeys.length; j++) {
      const s = CONSTANTS.SUBJECTS[subjectKeys[j]];
      if (s.departmentCode === deptCodes[i]) result.push(s.name);
    }
  }
  return result;
}

function getAllDepartmentNames() {
  const keys = Object.keys(CONSTANTS.DEPARTMENTS);
  return keys.map(function (k) { return CONSTANTS.DEPARTMENTS[k].name; });
}

function getAllCategoryNames() {
  const cats = Object.keys(CONSTANTS.TEACHER_CATEGORIES).map(function (k) {
    return CONSTANTS.TEACHER_CATEGORIES[k];
  });
  cats.sort(function (a, b) { return a.order - b.order; });
  return cats.map(function (c) { return c.name; });
}

function getAllWingNames() {
  return CONSTANTS.WINGS.slice();
}

function isHeadOfDepartment(teacher) {
  return teacher.category === CONSTANTS.TEACHER_CATEGORIES.HEAD_OF_DEPARTMENT.name;
}

function _normalizeYesNo(value) {
  if (value === true || value === false) return value;
  if (value === null || value === undefined) return false;
  const s = String(value).trim();
  if (s === CONSTANTS.YES) return true;
  if (s === CONSTANTS.NO) return false;
  return false;
}
