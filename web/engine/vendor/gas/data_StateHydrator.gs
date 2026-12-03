

function hydrateStateFromScheduleData(model) {
  const SD = CONSTANTS.SCHEDULE_DATA_SHEET;
  const sd = readScheduleData();
  if (!sd.exists) {
    throw new Error('ورقة ' + SD.NAME + ' غير موجودة. ولّد الجدول أوّلًا ' +
      '(القائمة › 📅 توليد الجدول) ثمّ أعد المحاولة.');
  }
  if (sd.rows.length === 0) {
    throw new Error('ورقة ' + SD.NAME + ' فارغة — لا جدول لإعادة بنائه.');
  }

  const state = createScheduleState(model);
  const classIndex = buildClassKeyIndex(model);
  const meetingKeyByLabel = _shMeetingKeyByLabel();

  const lessons = [];
  const meetings = [];

  for (let i = 0; i < sd.rows.length; i++) {
    const r = sd.rows[i];
    const rowNo = SD.DATA_START_ROW + i;
    const day = _shCoord(r.day, 'اليوم', rowNo);
    const period = _shCoord(r.period, 'الحصّة', rowNo);

    if (r.kind === SD.KIND_LESSON) {
      const classId = classIndex.byKey[r.classId];
      if (classId === undefined) {
        throw new Error('تعذّر حلّ اسم الصفّ في ' + SD.NAME + ' الصفّ ' + rowNo +
          ': «' + r.classId + '» (' + _shBytes(r.classId) + ') لا يطابق أيّ صفٍّ ' +
          'في ورقة «الصفوف». صفوف النموذج: ' +
          classIndex.list.map(function (c) { return c.key; }).join('، ') +
          '. أصلِح ورقة «الصفوف» أو أعد التوليد — لا يُتخطّى الصفّ صامتًا.');
      }
      if (r.subjectKey === '') {
        throw new Error('صفّ حصّةٍ بلا مفتاح مادّة في ' + SD.NAME + ' الصفّ ' + rowNo + '.');
      }
      if (r.civilId === '') {
        throw new Error('صفّ حصّةٍ بلا رقم مدني في ' + SD.NAME + ' الصفّ ' + rowNo + '.');
      }
      lessons.push({ classId: classId, day: day, period: period,
        subjectKey: r.subjectKey, civilId: r.civilId, rowNo: rowNo });
      continue;
    }

    if (r.kind === SD.KIND_MEETING) {
      const meetingKey = meetingKeyByLabel[r.subjectName];
      if (meetingKey === undefined) {
        throw new Error('تسمية اجتماعٍ مجهولة في ' + SD.NAME + ' الصفّ ' + rowNo +
          ': «' + r.subjectName + '». المعروف: ' +
          Object.keys(meetingKeyByLabel).join('، ') + '.');
      }
      if (r.civilId === '') {
        throw new Error('صفّ اجتماعٍ بلا رقم مدني في ' + SD.NAME + ' الصفّ ' + rowNo + '.');
      }
      meetings.push({ civilId: r.civilId, day: day, period: period,
        meeting: meetingKey, departmentName: r.department, rowNo: rowNo });
      continue;
    }

    throw new Error('نوع صفٍّ مجهول في ' + SD.NAME + ' الصفّ ' + rowNo +
      ': «' + r.kind + '». المعروف: ' + SD.KIND_LESSON + ' / ' + SD.KIND_MEETING + '.');
  }

  meetings.sort(function (a, b) {
    if (a.civilId !== b.civilId) return (a.civilId < b.civilId) ? -1 : 1;
    if (a.day !== b.day) return a.day - b.day;
    return a.period - b.period;
  });
  lessons.sort(function (a, b) {
    if (a.classId !== b.classId) return (a.classId < b.classId) ? -1 : 1;
    if (a.day !== b.day) return a.day - b.day;
    return a.period - b.period;
  });

  for (let i = 0; i < meetings.length; i++) {
    const m = meetings[i];
    try {
      state.place(m.civilId, m.day, m.period,
        { kind: SD.KIND_MEETING, meeting: m.meeting, departmentName: m.departmentName });
    } catch (e) {
      throw new Error('تعذّر إرساء اجتماعٍ من ' + SD.NAME + ' الصفّ ' + m.rowNo +
        ' (رقم مدني ' + m.civilId + '، ' + m.day + '/' + m.period + '): ' + e.message);
    }
  }
  for (let i = 0; i < lessons.length; i++) {
    const L = lessons[i];
    try {
      state.place(L.classId, L.day, L.period,
        { kind: SD.KIND_LESSON, subjectKey: L.subjectKey, civilId: L.civilId });
    } catch (e) {
      throw new Error('تعذّر إرساء حصّةٍ من ' + SD.NAME + ' الصفّ ' + L.rowNo +
        ' (صفّ ' + L.classId + '، ' + L.day + '/' + L.period + '): ' + e.message);
    }
  }

  const blocks = deriveTeacherBlocks(model);
  const applied = applyTeacherBlocks(state, blocks);
  for (let i = 0; i < applied.skipped.length; i++) {
    const sk = applied.skipped[i];
    Logger.log('تحذير (تمييه): خانة حجبٍ مشغولة للمعلّم «' + sk.shortName +
      '» عند (' + sk.day + ', ' + sk.period + ') — الجدول المكتوب أقدم من قاعدة ' +
      'الحضور. أعد التوليد لتطبيقها.');
  }

  Logger.log('تمييه الحالة: صفوف=' + sd.rows.length + '، حصص=' + lessons.length +
    '، اجتماعات=' + meetings.length + '، حجب=' + applied.placed +
    (applied.skipped.length > 0 ? ' (متخطّى=' + applied.skipped.length + ')' : ''));
  return { state: state, lessons: lessons.length,
    meetings: meetings.length, rows: sd.rows.length,
    blocks: applied.placed, blocksSkipped: applied.skipped.length };
}

function _shMeetingKeyByLabel() {
  const labels = CONSTANTS.SCHEDULE_DATA_SHEET.MEETING_LABELS || {};
  const out = {};
  const keys = Object.keys(labels);
  for (let i = 0; i < keys.length; i++) out[labels[keys[i]]] = keys[i];
  return out;
}

function _shCoord(value, label, rowNo) {
  const n = Number(value);
  if (isNaN(n) || n < 0 || Math.floor(n) !== n) {
    throw new Error('قيمة «' + label + '» غير صالحة في ' +
      CONSTANTS.SCHEDULE_DATA_SHEET.NAME + ' الصفّ ' + rowNo + ': «' + value + '».');
  }
  return n;
}

function _shBytes(text) {
  const s = String(text === null || text === undefined ? '' : text);
  const parts = [];
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i).toString(16).toUpperCase();
    parts.push('U+' + ('0000' + code).slice(-4));
  }
  return parts.join(' ');
}
