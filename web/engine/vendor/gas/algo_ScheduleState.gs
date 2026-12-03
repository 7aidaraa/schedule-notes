

function createScheduleState(model) {
  const LESSON = 'LESSON';
  const MEETING = 'MEETING';
  const BLOCK = 'BLOCK';

  const days = model.settings.days;
  const periods = model.settings.periods;
  const firstIdx = 0;
  const lastIdx = periods - 1;

  const classIds = [];
  for (let i = 0; i < model.classes.length; i++) {
    classIds.push(model.classes[i].displayName);
  }
  const civilIds = [];
  for (let i = 0; i < model.teachers.length; i++) {
    civilIds.push(String(model.teachers[i].civilId));
  }

  const labKeys = Object.keys(model.labSubjectTotals || {});

  const supervisorsByWing = model.supervisorsByWing || {};
  const wings = Object.keys(supervisorsByWing);
  const supervisorWingByCivilId = {};
  const supervisorCountByWing = {};
  for (let w = 0; w < wings.length; w++) {
    const wing = wings[w];
    const list = supervisorsByWing[wing] || [];
    supervisorCountByWing[wing] = list.length;
    for (let s = 0; s < list.length; s++) {
      supervisorWingByCivilId[String(list[s].civilId)] = wing;
    }
  }

  const grid2D = function (fill) {
    const g = new Array(days);
    for (let d = 0; d < days; d++) {
      const row = new Array(periods);
      for (let p = 0; p < periods; p++) row[p] = fill;
      g[d] = row;
    }
    return g;
  };
  const zeroDayArray = function () {
    const a = new Array(days);
    for (let d = 0; d < days; d++) a[d] = 0;
    return a;
  };

  let classGrid = {};
  for (let i = 0; i < classIds.length; i++) classGrid[classIds[i]] = grid2D(null);

  let teacherGrid = {};
  for (let i = 0; i < civilIds.length; i++) teacherGrid[civilIds[i]] = grid2D(null);

  let labCount = {};
  for (let i = 0; i < labKeys.length; i++) labCount[labKeys[i]] = grid2D(0);

  let freeSupervisorsByWing = {};
  for (let w = 0; w < wings.length; w++) {
    freeSupervisorsByWing[wings[w]] = grid2D(supervisorCountByWing[wings[w]]);
  }

  let subjectDayCount = {};

  let lastPeriodCount = {};
  let firstPeriodCount = {};
  let placedPeriodsByCivilId = {};
  for (let i = 0; i < civilIds.length; i++) {
    lastPeriodCount[civilIds[i]] = 0;
    firstPeriodCount[civilIds[i]] = 0;
    placedPeriodsByCivilId[civilIds[i]] = 0;
  }

  const assertDayPeriod = function (day, period) {
    if (day < 0 || day >= days || period < 0 || period >= periods) {
      throw new Error('إحداثيّات خارج النطاق: يوم ' + day + '، حصّة ' + period +
        ' (المدى: يوم 0..' + (days - 1) + '، حصّة 0..' + (periods - 1) + ')');
    }
  };

  const incSubjectDay = function (classId, subjectKey, day) {
    if (!subjectDayCount[classId]) subjectDayCount[classId] = {};
    if (!subjectDayCount[classId][subjectKey]) {
      subjectDayCount[classId][subjectKey] = zeroDayArray();
    }
    subjectDayCount[classId][subjectKey][day]++;
  };
  const decSubjectDay = function (classId, subjectKey, day) {
    if (subjectDayCount[classId] && subjectDayCount[classId][subjectKey]) {
      subjectDayCount[classId][subjectKey][day]--;
    }
  };

  const occupySupervisor = function (civilId, day, period) {
    const wing = supervisorWingByCivilId[civilId];
    if (wing && freeSupervisorsByWing[wing]) freeSupervisorsByWing[wing][day][period]--;
  };
  const freeSupervisor = function (civilId, day, period) {
    const wing = supervisorWingByCivilId[civilId];
    if (wing && freeSupervisorsByWing[wing]) freeSupervisorsByWing[wing][day][period]++;
  };

  const place = function (key, day, period, slot) {
    assertDayPeriod(day, period);
    if (!slot || (slot.kind !== LESSON && slot.kind !== MEETING && slot.kind !== BLOCK)) {
      throw new Error('خانة غير صالحة: نوع (kind) غير معروف');
    }

    if (slot.kind === LESSON) {
      const classId = key;
      const civilId = String(slot.civilId);
      if (!classGrid[classId]) throw new Error('صفّ غير معروف: ' + classId);
      if (!teacherGrid[civilId]) throw new Error('معلّم غير معروف: ' + civilId);
      if (classGrid[classId][day][period] !== null) {
        throw new Error('الخانة مشغولة للصفّ «' + classId + '» عند (' + day + ', ' + period + ')');
      }
      if (teacherGrid[civilId][day][period] !== null) {
        throw new Error('المعلّم «' + civilId + '» مشغول عند (' + day + ', ' + period + ')');
      }

      classGrid[classId][day][period] = slot;
      teacherGrid[civilId][day][period] = classId;

      placedPeriodsByCivilId[civilId]++;
      if (period === firstIdx) firstPeriodCount[civilId]++;
      if (period === lastIdx) lastPeriodCount[civilId]++;
      incSubjectDay(classId, slot.subjectKey, day);
      if (labCount[slot.subjectKey]) labCount[slot.subjectKey][day][period]++;
      occupySupervisor(civilId, day, period);
      return;
    }

    const civilId = String(key);
    if (!teacherGrid[civilId]) throw new Error('معلّم غير معروف: ' + civilId);
    if (teacherGrid[civilId][day][period] !== null) {
      throw new Error('المعلّم «' + civilId + '» مشغول عند (' + day + ', ' + period + ')');
    }

    if (slot.kind === BLOCK) {

      if (slot.lessonOnly === true) {
        teacherGrid[civilId][day][period] = { kind: BLOCK, civilId: civilId, lessonOnly: true };
        return;
      }
      teacherGrid[civilId][day][period] = { kind: BLOCK, civilId: civilId };
      occupySupervisor(civilId, day, period);
      return;
    }

    const meetingSlot = {
      kind:           MEETING,
      meeting:        slot.meeting,
      civilId:        civilId,
      departmentName: slot.departmentName,
    };
    teacherGrid[civilId][day][period] = meetingSlot;
    occupySupervisor(civilId, day, period);
  };

  const unplace = function (key, day, period) {
    assertDayPeriod(day, period);

    if (classGrid[key] && classGrid[key][day][period] !== null) {
      const slot = classGrid[key][day][period];
      const civilId = String(slot.civilId);
      classGrid[key][day][period] = null;
      teacherGrid[civilId][day][period] = null;
      placedPeriodsByCivilId[civilId]--;
      if (period === firstIdx) firstPeriodCount[civilId]--;
      if (period === lastIdx) lastPeriodCount[civilId]--;
      decSubjectDay(key, slot.subjectKey, day);
      if (labCount[slot.subjectKey]) labCount[slot.subjectKey][day][period]--;
      freeSupervisor(civilId, day, period);
      return;
    }

    if (teacherGrid[key] && teacherGrid[key][day][period] !== null) {
      const cell = teacherGrid[key][day][period];
      if (cell && typeof cell === 'object' &&
          (cell.kind === MEETING || cell.kind === BLOCK)) {
        teacherGrid[key][day][period] = null;
        if (cell.lessonOnly !== true) freeSupervisor(String(key), day, period);
        return;
      }

      throw new Error('لإزالة حصّة تدريسيّة استخدم معرّف الصفّ لا الرقم المدني (' + key + ')');
    }

    throw new Error('لا توجد خانة لإزالتها عند المفتاح «' + key + '» (' + day + ', ' + period + ')');
  };

  const isClassFree = function (classId, day, period) {
    assertDayPeriod(day, period);
    return !!classGrid[classId] && classGrid[classId][day][period] === null;
  };
  const isTeacherFree = function (civilId, day, period) {
    assertDayPeriod(day, period);
    const cid = String(civilId);
    return !!teacherGrid[cid] && teacherGrid[cid][day][period] === null;
  };

  const isTeacherAvailable = function (civilId, day, period) {
    assertDayPeriod(day, period);
    const cid = String(civilId);
    if (!teacherGrid[cid]) return false;
    const cell = teacherGrid[cid][day][period];
    return cell === null ||
      (typeof cell === 'object' && cell.kind === BLOCK && cell.lessonOnly === true);
  };
  const getCell = function (classId, day, period) {
    assertDayPeriod(day, period);
    return classGrid[classId] ? classGrid[classId][day][period] : null;
  };

  const getTeacherCell = function (civilId, day, period) {
    assertDayPeriod(day, period);
    const cid = String(civilId);
    if (!teacherGrid[cid]) return null;
    const cell = teacherGrid[cid][day][period];
    if (cell !== null && typeof cell === 'object' && cell.kind === BLOCK) return null;
    return cell;
  };

  const getLabCount = function (subjectKey, day, period) {
    assertDayPeriod(day, period);
    return labCount[subjectKey] ? labCount[subjectKey][day][period] : 0;
  };
  const getFreeSupervisors = function (wing, day, period) {
    assertDayPeriod(day, period);
    return freeSupervisorsByWing[wing] ? freeSupervisorsByWing[wing][day][period] : 0;
  };
  const getSubjectDayCount = function (classId, subjectKey, day) {
    if (day < 0 || day >= days) throw new Error('يوم خارج النطاق: ' + day);
    return (subjectDayCount[classId] && subjectDayCount[classId][subjectKey])
      ? subjectDayCount[classId][subjectKey][day] : 0;
  };
  const getLastPeriodCount = function (civilId) {
    return lastPeriodCount[String(civilId)] || 0;
  };
  const getFirstPeriodCount = function (civilId) {
    return firstPeriodCount[String(civilId)] || 0;
  };
  const getPlacedPeriods = function (civilId) {
    return placedPeriodsByCivilId[String(civilId)] || 0;
  };

  const getDimensions = function () {
    return {
      days:         days,
      periods:      periods,
      classCount:   classIds.length,
      teacherCount: civilIds.length,
      classIds:     classIds.slice(),
      civilIds:     civilIds.slice(),
      wings:        wings.slice(),
    };
  };

  const snapshot = function () {
    return JSON.parse(JSON.stringify({
      classGrid:              classGrid,
      teacherGrid:            teacherGrid,
      labCount:               labCount,
      freeSupervisorsByWing:  freeSupervisorsByWing,
      subjectDayCount:        subjectDayCount,
      lastPeriodCount:        lastPeriodCount,
      firstPeriodCount:       firstPeriodCount,
      placedPeriodsByCivilId: placedPeriodsByCivilId,
    }));
  };

  const restore = function (snap) {
    const c = JSON.parse(JSON.stringify(snap));
    classGrid              = c.classGrid;
    teacherGrid            = c.teacherGrid;
    labCount               = c.labCount;
    freeSupervisorsByWing  = c.freeSupervisorsByWing;
    subjectDayCount        = c.subjectDayCount;
    lastPeriodCount        = c.lastPeriodCount;
    firstPeriodCount       = c.firstPeriodCount;
    placedPeriodsByCivilId = c.placedPeriodsByCivilId;
  };

  return {

    place:               place,
    unplace:             unplace,

    isClassFree:         isClassFree,
    isTeacherFree:       isTeacherFree,
    isTeacherAvailable:  isTeacherAvailable,
    getCell:             getCell,
    getTeacherCell:      getTeacherCell,
    getLabCount:         getLabCount,
    getFreeSupervisors:  getFreeSupervisors,
    getSubjectDayCount:  getSubjectDayCount,
    getLastPeriodCount:  getLastPeriodCount,
    getFirstPeriodCount: getFirstPeriodCount,
    getPlacedPeriods:    getPlacedPeriods,
    getDimensions:       getDimensions,

    snapshot:            snapshot,
    restore:             restore,
  };
}
