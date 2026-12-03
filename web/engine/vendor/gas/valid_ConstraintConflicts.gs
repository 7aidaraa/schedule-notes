

function detectConstraintConflicts() {
  const conflicts = [];
  try {
    const CS = CONSTANTS.CONSTRAINTS_SHEET;
    const RC = CS.RULES_COLUMNS;
    const RT = CS.RT;
    const TT = CS.TARGET_TYPE_VOCAB;
    const EL = CS.ENFORCEMENT_LEVELS;
    const PV = CS.PATTERN_VOCAB;
    const LEGACY_OFF = CS.ENFORCEMENT_DISABLED_LEGACY;
    const NO = CONSTANTS.NO;

    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CS.NAME);
    if (!sheet) return conflicts;
    const lastRow = sheet.getLastRow();
    if (lastRow < CS.DATA_START_ROW) return conflicts;

    const numCols = RC.ENABLED.col;
    const values = sheet.getRange(1, 1, lastRow, numCols).getValues();

    const rows = [];
    for (let i = 0; i < values.length; i++) {
      const r = values[i];
      const targetType = _ccTrim(r[RC.TARGET_TYPE.col - 1]);
      if (TT.indexOf(targetType) < 0) continue;

      const enabled = _ccTrim(r[RC.ENABLED.col - 1]);
      const enforcement = _ccTrim(r[RC.ENFORCEMENT.col - 1]);
      if (enabled === NO) continue;
      if (enforcement === LEGACY_OFF) continue;

      rows.push({
        rowNum: i + 1,
        targetType: targetType,
        target: _ccTrim(r[RC.TARGET.col - 1]),
        ruleType: _ccTrim(r[RC.RULE_TYPE.col - 1]),
        pattern: _ccTrim(r[RC.PATTERN.col - 1]),
        valueRaw: r[RC.VALUE.col - 1],
        value: _ccNum(r[RC.VALUE.col - 1]),
        enforcement: enforcement,
        weight: _ccTrim(r[RC.WEIGHT.col - 1]),
        enabled: enabled,
      });
    }
    if (rows.length === 0) return conflicts;

    let ccPeriods = 0, ccBlocked = [];

    const ccDays = _ccDaysPerWeek();
    try {
      ccPeriods = _ccPeriodsPerDay() || 0;
      if (ccPeriods > 0) {
        ccBlocked = _parseBlockedPeriods(getSetting('MEETING_DEPT_BLOCKED'), ccPeriods) || [];
      }
    } catch (errPeriods) {
      ccPeriods = 0;
      Logger.log('detectConstraintConflicts: تعذّرت قراءة عدد الحصص — ' +
        'تُتخطّى فحوص «حصّة اجتماع القسم». ' + errPeriods.message);
    }

    const seen = {};
    function add(category, type, row, target, message, fix) {
      const key = type + '|' + row + '|' + message;
      if (seen[key]) return;
      seen[key] = true;
      conflicts.push({ category: category, type: type, row: row,
        target: target, message: message, fix: fix });
    }

    const fixRows = [];
    const idleRows = [];
    const noPeriodsHard = {};

    let lateMinIdx = -1;
    if (rows.some(function (r) { return r.ruleType === RT.LATE_START; })) {
      try {
        const pr = (readConstraints() || {}).params || {};
        const seedMin = getFieldRegistry().filter(function (f) { return f.key === 'LATE_START_MIN'; })[0];
        const mn = Number(Object.prototype.hasOwnProperty.call(pr, 'LATE_START_MIN')
          ? pr.LATE_START_MIN : (seedMin ? seedMin.seed : 4));
        if (!isNaN(mn) && mn >= 1) lateMinIdx = mn - 1;
      } catch (errLate) {
        Logger.log('detectConstraintConflicts: تعذّرت قراءة أبكر بدءٍ مقبول — ' + errLate.message);
      }
    }

    let lastHardMax = NaN;
    if (rows.some(function (r) { return r.ruleType === RT.LAST_CAP && r.enforcement === EL[1]; })) {
      try {
        lastHardMax = Number(((readConstraints() || {}).params || {}).LAST_HARD_MAX);
      } catch (errHard) {
        Logger.log('detectConstraintConflicts: تعذّرت قراءة السقف الصلب للسوابع — ' + errHard.message);
      }
    }

    for (let k = 0; k < rows.length; k++) {
      const x = rows[k];

      if (x.ruleType !== '' && x.target === '') {
        add(4, '4.4', x.rowNum, x.ruleType,
          'القيد «' + x.ruleType + '» بلا هدف محدّد في العمود B.',
          'حدّد الهدف في العمود B.');
      }

      const st = computeRuleRowState({ targetType: x.targetType, target: x.target,
        ruleType: x.ruleType, pattern: x.pattern, value: x.valueRaw,
        enforcement: x.enforcement, weight: x.weight, enabled: x.enabled },
        { periods: ccPeriods });

      if (x.enabled !== CONSTANTS.YES) {
        for (let m = 0; m < st.manual.length; m++) if (st.manual[m].col === 'H') idleRows.push(x.rowNum);
        if (st.fixes.length > 0 && !st.migratedFrom) fixRows.push(x.rowNum);
        continue;
      }

      if (st.migratedFrom) {
        add(3, '4.12', x.rowNum, (x.target || x.ruleType),
          'نوع القيد «' + st.migratedFrom + '» صار «' + RT.NO_PERIODS + '» — الصفّ لم يُرحَّل، ' +
          'ويوقف التوليد ما بقي.',
          'شغّل «🧩 ترابط ورقة القيود» فيرحّله بإلزامه ووزنه كما هما.');
        x.ruleType = RT.NO_PERIODS;
        for (let f = 0; f < st.fixes.length; f++) if (st.fixes[f].col === 'E') x.valueRaw = st.fixes[f].to;
      }

      if (x.ruleType !== '' && !st.spec) {
        add(3, '4.10', x.rowNum, (x.target || x.ruleType),
          'نوع القيد «' + x.ruleType + '» غير معروف للمحرّك — الصفّ بلا أثر.',
          'احذف الصفّ، أو اختر نوع قيدٍ من المنسدلة.');
        continue;
      }
      if (!st.spec) continue;

      if (!st.ruleTypeOk) {
        add(4, '4.1', x.rowNum, (x.target || x.ruleType),
          'نوع الهدف «' + x.targetType + '» لا يناسب القيد «' + x.ruleType +
          '». المتوقّع: «' + ruleTypeTargets(x.ruleType).join('» أو «') + '».',
          'صحّح نوع الهدف ليطابق نوع القيد.');
      }

      const edgeOrSlot = (x.ruleType === RT.NO_PERIODS || x.ruleType === RT.PREFER_CONSEC ||
                          x.ruleType === RT.LAST_CAP || x.ruleType === RT.FREE_DAYS);
      if (edgeOrSlot) {
        const lvl = x.enforcement === '' ? (st.spec.defaultLevel || '') : x.enforcement;
        const wNum = Number(x.weight);
        if (st.spec.levels.indexOf(lvl) < 0) {
          add(3, '3.9', x.rowNum, (x.target || x.ruleType),
            'مستوى إلزام «' + x.ruleType + '» = «' + x.enforcement + '» غير مقبول — يوقف التوليد.',
            'اختر «' + st.spec.levels.join('» أو «') + '».');
        } else if (lvl === EL[1] && (x.weight === '' || !isFinite(wNum) || wNum < 0)) {
          add(3, '3.9', x.rowNum, (x.target || x.ruleType),
            '«' + x.ruleType + '» «' + EL[1] + '» بلا وزنٍ رقميّ — يوقف التوليد.',
            'اكتب الوزن (0 = مطفأ)، أو شغّل «تسوية صفوف القواعد» فتكتب الافتراضيّ.');
        }
      }

      for (let m = 0; m < st.manual.length; m++) {
        const mm = st.manual[m];
        if ((mm.col === 'F' || mm.col === 'G') && x.ruleType !== RT.SEVENTH_LINK && !edgeOrSlot) {
          add(4, '4.2', x.rowNum, (x.target || x.ruleType), mm.why,
            'املأ الخليّة، أو غيّر مستوى الإلزام.');
        }
        if (mm.col === 'H') idleRows.push(x.rowNum);
      }

      if (st.fixes.length > 0 && !st.migratedFrom) fixRows.push(x.rowNum);

      if (x.ruleType === RT.LAST_CAP && x.enforcement === EL[1] && x.targetType === TT[0] && x.target !== '' &&
          _ccIsNonNegInt(x.value)) {
        let hardMin = null;
        for (let z = 0; z < rows.length; z++) {
          const q = rows[z];
          if (q === x || q.ruleType !== RT.LAST_CAP || q.targetType !== TT[0] || q.target !== x.target) continue;
          if (q.enforcement === EL[1] || !_ccIsNonNegInt(q.value)) continue;
          hardMin = (hardMin === null) ? q.value : Math.min(hardMin, q.value);
        }
        const effHard = (hardMin !== null) ? hardMin : lastHardMax;
        if (!isNaN(effHard) && x.value >= effHard) {
          add(3, '3.14', x.rowNum, x.target,
            '«' + RT.LAST_CAP + '» مرن موزون لـ«' + x.target + '» قيمته ' + x.value + ' وسقفه الصلب ' + effHard +
            ' — المرن يخفض ولا يرفع، فلا أثر له ويوقف التوليد.',
            'اكتب قيمةً دون ' + effHard + '، أو اجعله «' + EL[0] + '» إن أردت رفع سقفه.');
        }
      }

      if (x.ruleType === RT.DAILY && !_ccIsPosInt(x.value)) {
        add(3, '3.1', x.rowNum, (x.target || '—'),
          'قيمة القيد «' + RT.DAILY + '» للمادّة «' + (x.target || '—') +
          '» يجب أن تكون عددًا صحيحًا موجبًا.',
          'أدخِل عددًا صحيحًا موجبًا، أو احذف الصفّ.');
      }

      if (x.ruleType === RT.DAILY && x.value === 1 && x.pattern === PV[0]) {
        add(3, '3.2', x.rowNum, (x.target || '—'),
          'النمط لا معنى له حين السقف اليومي = 1 (المادّة «' + (x.target || '—') + '»).',
          'اترك النمط فارغًا، أو اجعل القيمة ≥ 2.');
      }

      if (x.ruleType === RT.DEPT_MEET_COUNT && !_ccIsNonNegInt(x.value)) {
        add(3, '3.4', x.rowNum, (x.target || '—'),
          'قيمة القيد «' + RT.DEPT_MEET_COUNT + '» للمادّة «' + (x.target || '—') +
          '» يجب أن تكون عددًا صحيحًا ≥ 0 (0 = لا اجتماع لهذا القسم).',
          'أدخِل عددًا صحيحًا ≥ 0، أو احذف الصفّ.');
      }

      if ((x.ruleType === RT.DEPT_MEET_COUNT || x.ruleType === RT.DEPT_MEET_DAY || x.ruleType === RT.DEPT_MEET_PERIOD) &&
          x.target !== '' && deptNameForRuleTarget(x.target) === '') {
        add(3, '3.5', x.rowNum, x.target,
          'الهدف «' + x.target + '» لا يُطابق مادّةً ولا قسمًا معروفًا — ' +
          'القيد «' + x.ruleType + '» لن يكون له أثر.',
          'اختر المادّة من القائمة المنسدلة في العمود B.');
      }

      if (x.ruleType === RT.DEPT_MEET_DAY) {
        const parsedDays = parseMeetingDayNames(x.valueRaw);
        if (parsedDays.unknown.length > 0) {
          add(3, '3.6', x.rowNum, (x.target || '—'),
            'أيّام غير معروفة في العمود «القيمة»: «' + parsedDays.unknown.join('» و«') +
            '». المعروف: ' + CONSTANTS.WEEK_DAYS.join('، ') + '.',
            'اكتب اسم اليوم كما هو، وافصل بين الأيّام بفاصلة.');
        } else if (parsedDays.days.length === 0) {
          add(3, '3.6', x.rowNum, (x.target || '—'),
            'القيد «' + RT.DEPT_MEET_DAY + '» بلا يومٍ في العمود «القيمة» — لن يكون له أثر.',
            'اكتب اسم يوم (مثل «' + CONSTANTS.WEEK_DAYS[1] + '») أو احذف الصفّ.');
        }
      }

      if (x.ruleType === RT.DEPT_MEET_PERIOD && ccPeriods > 0) {
        const parsedP = parseAllowedPeriods(x.valueRaw, ccPeriods);
        if (parsedP.unknown.length > 0) {
          const isDateCell = (parsedP.unknown.indexOf('DATE_CELL') >= 0);
          add(3, '3.7', x.rowNum, (x.target || '—'),
            isDateCell
              ? 'خليّة «القيمة» وصلت تاريخًا لا نصًّا (يفعلها Sheets بمثل «3-4») — لا تُقرأ حصّةً.'
              : ('حصصٌ غير معروفة في العمود «القيمة»: «' + parsedP.unknown.join('» و«') +
                 '». المقبول: رقمٌ من 1 إلى ' + ccPeriods + '، أو مدًى («3-4»)، ' +
                 'أو اسمٌ ترتيبيّ («الثالثة»).'),
            isDateCell ? 'نسّق الخليّة نصًّا عاديًّا ثمّ أعِد كتابة الرقم.'
                       : 'اكتب رقم الحصّة كما تراه (مثل «3»).');
        } else if (parsedP.periods.length === 0) {
          add(3, '3.7', x.rowNum, (x.target || '—'),
            'القيد «' + RT.DEPT_MEET_PERIOD + '» بلا حصّةٍ في العمود «القيمة» — لن يكون له أثر.',
            'اكتب رقم الحصّة (مثل «3») أو احذف الصفّ.');
        } else {
          const badP = [];
          for (let bi = 0; bi < ccBlocked.length; bi++) {
            if (parsedP.periods.indexOf(ccBlocked[bi] - 1) >= 0) badP.push(ccBlocked[bi]);
          }
          if (badP.length > 0) {
            add(3, '3.7', x.rowNum, (x.target || '—'),
              'الحصّة ' + badP.join('، ') + ' ممنوعةٌ على اجتماعات الأقسام ' +
              '(إعداد الحصص الممنوعة على اجتماع القسم) — تُسقَط ولا أثر لها.',
              'اختر حصّةً غير ممنوعة، أو عدّل الإعداد في ورقة الإعدادات.');
          }
        }
      }

      if (x.ruleType === RT.DEPT_MEET_PERIOD && x.target !== '' && ccPeriods > 0) {
        const dOfP = deptNameForRuleTarget(x.target);
        const parsedQ = parseAllowedPeriods(x.valueRaw, ccPeriods);
        if (dOfP !== '' && parsedQ.periods.length > 1) {
          let cntP = CONSTANTS.DEPT_MEETING_DEFAULT_COUNT;
          for (let z = 0; z < rows.length; z++) {
            if (rows[z].ruleType !== RT.DEPT_MEET_COUNT) continue;
            if (deptNameForRuleTarget(rows[z].target) !== dOfP) continue;
            if (_ccIsNonNegInt(rows[z].value)) cntP = Math.max(cntP, rows[z].value);
          }
          if (parsedQ.periods.length > cntP) {
            add(2, '2.7', x.rowNum, dOfP,
              'للقسم «' + dOfP + '» ' + parsedQ.periods.length + ' حصصٍ مطلوبة و' +
              cntP + ' اجتماعًا فقط — الزائد يُهمَل.',
              'اترك عدد الحصص مساويًا لعدد الاجتماعات أو أقلّ، أو ارفع العدد في ' +
              'صفّ «' + RT.DEPT_MEET_COUNT + '».');
          }
        }
      }

      if (x.ruleType === RT.DEPT_MEET_DAY && x.target !== '') {
        const dOfX = deptNameForRuleTarget(x.target);
        const parsedX = parseMeetingDayNames(x.valueRaw);
        if (dOfX !== '' && parsedX.days.length > 1) {
          let cnt = CONSTANTS.DEPT_MEETING_DEFAULT_COUNT;
          for (let z = 0; z < rows.length; z++) {
            if (rows[z].ruleType !== RT.DEPT_MEET_COUNT) continue;
            if (deptNameForRuleTarget(rows[z].target) !== dOfX) continue;
            if (_ccIsNonNegInt(rows[z].value)) cnt = Math.max(cnt, rows[z].value);
          }
          if (parsedX.days.length > cnt) {
            add(2, '2.6', x.rowNum, dOfX,
              'للقسم «' + dOfX + '» ' + parsedX.days.length + ' أيّام مطلوبة و' +
              cnt + ' اجتماعًا فقط — الزائد يُهمَل.',
              'اترك عدد الأيّام مساويًا لعدد الاجتماعات أو أقلّ، أو ارفع العدد في ' +
              'صفّ «' + RT.DEPT_MEET_COUNT + '».');
          }
        }
      }

      if ((x.ruleType === RT.FREE_DAYS || x.ruleType === RT.ALLOWED_PERIODS) && x.target !== '' &&
          _ccTrim(x.valueRaw) === '') {
        add(3, '3.4', x.rowNum, x.target,
          'القيد «' + x.ruleType + '» بلا قيمة في العمود E — الصفّ يسقط بلا أثر.',
          (x.ruleType === RT.FREE_DAYS)
            ? 'اكتب أيّام التفرّغ مفصولةً بفاصلة («الإثنين، الأربعاء»)، أو «' +
              CONSTANTS.CONSTRAINTS_SHEET.FREE_DAYS_ABSOLUTE + '» ليختار المحرّك يومًا.'
            : 'اكتب نافذة الحصص («1-2» أو «2» أو «الأولى، الثانية»).');
      }

      if (x.ruleType === RT.FREE_DAYS && _ccTrim(x.valueRaw) !== '' && !isAbsoluteFreeValue(x.valueRaw)) {
        const pd = parseMeetingDayNames(x.valueRaw);
        if (pd.days.length === 0) {
          add(3, '3.5', x.rowNum, x.target,
            'قيمة «' + RT.FREE_DAYS + '» = «' + _ccTrim(x.valueRaw) +
            '» لا تحوي اسم يومٍ صالحًا — الصفّ يسقط بلا أثر.',
            'استعمل أسماء أيّام الأسبوع: ' + CONSTANTS.WEEK_DAYS.join('، ') + '.');
        } else if (pd.days.length >= CONSTANTS.WEEK_DAYS.length) {
          add(3, '3.5', x.rowNum, x.target,
            'قيمة «' + RT.FREE_DAYS + '» تُفرّغ المعلّم «' + x.target +
            '» أيّام الأسبوع كلّها — لا خانة تبقى لنصابه.',
            'اترك يومًا حاضرًا واحدًا على الأقلّ.');
        }
      }
      if (x.ruleType === RT.ALLOWED_PERIODS && _ccTrim(x.valueRaw) !== '') {
        const pp = parseAllowedPeriods(x.valueRaw, _ccPeriodsPerDay());
        if (pp.periods.length === 0) {
          add(3, '3.5', x.rowNum, x.target,
            'قيمة «' + RT.ALLOWED_PERIODS + '» = «' + _ccTrim(x.valueRaw) +
            '» لا تحوي حصّةً صالحة — الصفّ يسقط بلا أثر.',
            'اكتب رقمًا («2») أو مدًى («1-2») أو اسمًا («الأولى») ضمن حصص اليوم.');
        }
      }

      if (x.ruleType === RT.NO_PERIODS && ccPeriods > 0) {
        if (_ccTrim(x.valueRaw) === '') {
          add(3, '3.4', x.rowNum, (x.target || x.ruleType),
            'القيد «' + RT.NO_PERIODS + '» بلا قيمةٍ في العمود E — يوقف التوليد.',
            'اكتب الحصص الممنوعة كلّ يوم («1» لا أولى، «1، ' + ccPeriods + '» الأولى والأخيرة، ' +
            '«1-2» مدًى)، أو «اليوم: الحصص» («الخميس: ' + ccPeriods + '»).');
        } else {
          const np = parseSlotCells(x.valueRaw, ccDays, ccPeriods);
          if (np.unknown.length > 0 || np.count === 0) {
            const isDate = np.dateCell;
            add(3, '3.5', x.rowNum, (x.target || x.ruleType),
              isDate
                ? 'خليّة «القيمة» وصلت تاريخًا لا نصًّا (يفعلها Sheets بمثل «1-2») — يوقف التوليد.'
                : ('قيمة «' + RT.NO_PERIODS + '» = «' + _ccTrim(x.valueRaw) + '» فيها ما لا يُفهم' +
                   (np.unknown.length > 0 ? ': «' + np.unknown.join('» و«') + '»' : ' خانةً') +
                   ' — يوقف التوليد.'),
              isDate ? 'اكتب القيمة بفاصلة («1، 2») أو نسّق الخليّة نصًّا عاديًّا ثمّ أعد كتابتها.'
                     : 'اكتب أرقامًا من 1 إلى ' + ccPeriods + ' مفصولةً بفاصلة، أو مدًى («1-2»)، ' +
                       'أو «' + CONSTANTS.LAST_PERIOD_NAME + '» — أو «اليوم: الحصص» بأسماء الأيّام ' +
                       '(«الخميس: 7»)، والمجموعات بـ«؛».');
          } else if (x.targetType === TT[0] && x.target !== '' &&
                     (x.enforcement === '' ? st.spec.defaultLevel : x.enforcement) === EL[0]) {
            if (!noPeriodsHard[x.target]) noPeriodsHard[x.target] = { rows: [], set: {} };
            noPeriodsHard[x.target].rows.push(x.rowNum);
            Object.keys(np.cells).forEach(function (d) {
              Object.keys(np.cells[d]).forEach(function (p) { noPeriodsHard[x.target].set[d + '|' + p] = true; });
            });
          }
        }
      }
    }

    for (let k = rows.length - 1; k >= 0; k--) if (rows[k].enabled !== CONSTANTS.YES) rows.splice(k, 1);

    Object.keys(noPeriodsHard).forEach(function (t) {
      const e = noPeriodsHard[t];
      if (ccPeriods > 0 && Object.keys(e.set).length >= ccDays * ccPeriods) {
        add(3, '3.5', e.rows.join(' و'), t,
          '«' + RT.NO_PERIODS + '» الصلبة تمنع عن «' + t + '» خانات الأسبوع كلّها — لا خانة تبقى لنصابه.',
          'اترك خانةً واحدة على الأقلّ، أو اجعل بعضها «' + EL[1] + '».');
      }
    });

    for (let a = 0; a < rows.length; a++) {
      for (let b = a + 1; b < rows.length; b++) {
        const p = rows[a];
        const q = rows[b];
        const pairRows = p.rowNum + ' و' + q.rowNum;

        const sameTeacher = p.targetType === TT[0] && q.targetType === TT[0] &&
          p.target !== '' && p.target === q.target;

        const sameSubject = p.targetType === TT[1] && q.targetType === TT[1] &&
          p.target !== '' && p.target === q.target;

        const sameTarget = p.targetType === q.targetType &&
          p.target !== '' && p.target === q.target;

        if (sameTeacher && ccPeriods > 0 && _ccPairIs(p.ruleType, q.ruleType, RT.NO_PERIODS, RT.LAST_CAP)) {
          const countRow = (p.ruleType === RT.LAST_CAP) ? p : q;
          const banRow = (p.ruleType === RT.LAST_CAP) ? q : p;

          const bannedC = parseSlotCells(banRow.valueRaw, ccDays, ccPeriods).cells;
          if (countRow.value !== null && countRow.value > 0 && _ccBannedEveryDay(bannedC, ccDays, ccPeriods - 1)) {
            add(1, '1.2', pairRows, p.target,
              '«' + p.target + '» عليه «' + RT.NO_PERIODS + '» تشمل الحصّة الأخيرة (' + ccPeriods +
              ') كلّ يوم و«' + RT.LAST_CAP + ' = ' + countRow.value + '» معًا. لا يمكن الجمع.',
              'احذف أحد القيدين، أو أخرج الأخيرة من قيمة «' + RT.NO_PERIODS + '».');
          }
        }

        if (sameTeacher && ccPeriods > 0 && _ccPairIs(p.ruleType, q.ruleType, RT.ALLOWED_PERIODS, RT.NO_PERIODS)) {
          const winRow = (p.ruleType === RT.ALLOWED_PERIODS) ? p : q;
          const banRow = (p.ruleType === RT.ALLOWED_PERIODS) ? q : p;
          const win = parseAllowedPeriods(winRow.valueRaw, ccPeriods).periods;
          const bannedC = parseSlotCells(banRow.valueRaw, ccDays, ccPeriods).cells;
          if (win.length > 0 && win.every(function (w) { return _ccBannedEveryDay(bannedC, ccDays, w); })) {
            add(1, '1.3', pairRows, p.target,
              'نافذة «' + p.target + '» في «' + RT.ALLOWED_PERIODS + '» كلّها حصصٌ ' +
              'يمنعها «' + banRow.ruleType + '» — لا موضع نظيف يبقى له.',
              'وسّع النافذة في العمود E، أو أخرج حصصها من قيمة «' + banRow.ruleType + '».');
          }
        }

        if (sameTeacher && ccPeriods > 0 && lateMinIdx >= 0 &&
            _ccPairIs(p.ruleType, q.ruleType, RT.LATE_START, RT.NO_PERIODS)) {
          const banRow = (p.ruleType === RT.NO_PERIODS) ? p : q;
          if (banRow.enforcement === EL[0]) {
            const bannedC = parseSlotCells(banRow.valueRaw, ccDays, ccPeriods).cells;
            let allLate = true;
            for (let pp = lateMinIdx; pp < ccPeriods; pp++) if (!_ccBannedEveryDay(bannedC, ccDays, pp)) { allLate = false; break; }
            if (allLate) {
              add(1, '1.4', pairRows, p.target,
                '«' + p.target + '» عليه «' + RT.LATE_START + '» و«' + RT.NO_PERIODS + '» صلبةٌ تمنع الحصص من ' +
                (lateMinIdx + 1) + ' إلى ' + ccPeriods + ' — لا يومَ يمكن أن يبدأ متأخّرًا.',
                'أخرج تلك الحصص من قيمة «' + RT.NO_PERIODS + '» أو اجعلها «' + EL[1] + '»، أو احذف أحد القيدين.');
            }
          }
        }
        if (sameTeacher && ccPeriods > 0 && lateMinIdx >= 0 &&
            _ccPairIs(p.ruleType, q.ruleType, RT.LATE_START, RT.ALLOWED_PERIODS)) {
          const winRow = (p.ruleType === RT.ALLOWED_PERIODS) ? p : q;
          const win = parseAllowedPeriods(winRow.valueRaw, ccPeriods).periods;
          if (win.length > 0 && win.every(function (w) { return w < lateMinIdx; })) {
            add(1, '1.5', pairRows, p.target,
              'نافذة «' + p.target + '» في «' + RT.ALLOWED_PERIODS + '» كلّها قبل الحصّة ' + (lateMinIdx + 1) +
              ' — و«' + RT.LATE_START + '» يطلب يومًا يبدأ عندها أو بعدها.',
              'وسّع النافذة، أو احذف أحد القيدين.');
          }
        }
        if (sameTeacher && _ccPairIs(p.ruleType, q.ruleType, RT.LATE_START, RT.LAST_CAP)) {
          const capRow = (p.ruleType === RT.LAST_CAP) ? p : q;
          if (capRow.value === 0) {
            add(5, '4.13', pairRows, p.target,
              '«' + p.target + '» سقف سابعاته 0 — فشقّ «سابعته في يوم الاستئذان» لا يقع، ويبقى شقّ البدء المتأخّر وحده.',
              'للعلم فقط — لا تعارض.');
          }
        }

        if (sameTeacher && (_ccPairIs(p.ruleType, q.ruleType, RT.FREE_DAYS, RT.LATE_START) ||
                            _ccPairIs(p.ruleType, q.ruleType, RT.FREE_DAYS, RT.GOVT_EXEMPT))) {
          const other = (p.ruleType === RT.FREE_DAYS) ? q.ruleType : p.ruleType;
          add(4, '4.15', pairRows, p.target,
            '«' + p.target + '» له «' + RT.FREE_DAYS + '» فهو معفًى تلقائيًّا من يوم المراجعات ومن «' +
            RT.LATE_START + '» — صفّ «' + other + '» لا يُقرأ.',
            'احذف صفّ «' + other + '» أو اتركه (لا أثر له).');
        }
        if (sameTeacher && _ccPairIs(p.ruleType, q.ruleType, RT.LATE_START, RT.GOVT_EXEMPT)) {
          add(5, '4.14', pairRows, p.target,
            '«' + p.target + '» له «' + RT.LATE_START + '» فهو معفًى تلقائيًّا من يوم المراجعات — صفّ «' +
            RT.GOVT_EXEMPT + '» تكرارٌ لا ضرر فيه.',
            'للعلم فقط — يمكن حذف صفّ الإعفاء.');
        }

        if (sameSubject && p.ruleType === RT.DAILY && q.ruleType === RT.DAILY) {

          if (_ccIsPosInt(p.value) && _ccIsPosInt(q.value) && p.value !== q.value) {
            add(2, '2.1', pairRows, p.target,
              'المادّة «' + p.target + '» لها سقفان يوميّان مختلفان (' +
              p.value + ' و' + q.value + ').',
              'اعتمد قيمة واحدة للسقف اليومي.');
          }

        }

        if (p.ruleType === RT.DEPT_MEET_COUNT && q.ruleType === RT.DEPT_MEET_COUNT &&
            _ccIsNonNegInt(p.value) && _ccIsNonNegInt(q.value) && p.value !== q.value) {
          const dp = deptNameForRuleTarget(p.target);
          const dq = deptNameForRuleTarget(q.target);
          if (dp !== '' && dp === dq) {
            add(2, '2.5', pairRows, dp,
              'القسم «' + dp + '» له عددا اجتماعات مختلفان (' + p.value + ' عبر «' +
              p.target + '» و' + q.value + ' عبر «' + q.target +
              '») — يُعتمَد الأكبر (' + Math.max(p.value, q.value) + ').',
              'وحّد العدد في صفٍّ واحد، أو احذف الزائد.');
          }
        }

        const deptScoped = (p.ruleType === RT.DEPT_MEET_DAY || p.ruleType === RT.DEPT_MEET_PERIOD);
        const pDept = deptScoped ? deptNameForRuleTarget(p.target) : '';
        const sameDeptRule = deptScoped && p.ruleType === q.ruleType && pDept !== '' &&
          pDept === deptNameForRuleTarget(q.target) && p.target !== q.target;
        if ((sameTarget || sameDeptRule) && p.ruleType !== '' && p.ruleType === q.ruleType &&
            p.ruleType !== RT.NO_PERIODS && p.enforcement !== q.enforcement) {
          add(2, '2.3', pairRows, sameDeptRule ? pDept : p.target,
            sameDeptRule
              ? ('القيد «' + p.ruleType + '» على «' + p.target + '» و«' + q.target + '» — وكلاهما القسم «' +
                 pDept + '» — بمستويَي إلزام مختلفين؛ يُطبَّق على القسم «' + EL[0] + '» إن كان أحدهما صلبًا.')
              : ('تكرار القيد «' + p.ruleType + '» على «' + p.target +
                 '» بمستويَي إلزام مختلفين.'),
            'وحّد مستوى الإلزام.');
        }

        if (sameTeacher && p.ruleType === q.ruleType &&
            (p.ruleType === RT.FREE_DAYS ||
             p.ruleType === RT.ALLOWED_PERIODS || p.ruleType === RT.MEETING_EXEMPT)) {
          add(2, '2.4', pairRows, p.target,
            'القيد «' + p.ruleType + '» مُكرَّر للمعلّم «' + p.target + '».',
            'احذف الصفّ المكرّر.');
        }

        if (sameTarget && ccPeriods > 0 && p.ruleType === RT.NO_PERIODS && q.ruleType === RT.NO_PERIODS) {
          const pc = parseSlotCells(p.valueRaw, ccDays, ccPeriods).cells;
          const qc = parseSlotCells(q.valueRaw, ccDays, ccPeriods).cells;
          const both = {};
          let nBoth = 0;
          Object.keys(pc).forEach(function (d) {
            Object.keys(pc[d]).forEach(function (h) {
              if (qc[d] && qc[d][h]) { (both[d] = both[d] || {})[h] = true; nBoth++; }
            });
          });
          if (nBoth > 0) {
            add(2, '2.4', pairRows, p.target,
              'صفّا «' + RT.NO_PERIODS + '» لـ«' + p.target + '» يتقاطعان في ' +
              _ccCellsText(both, ccDays, ccPeriods) + ' — يحكمها الصلب إن وُجد، ' +
              'وإلّا الوزن الأكبر، والآخر فيها بلا أثر.',
              'أخرج المكرَّر من أحد الصفّين.');
          }
        }
      }
    }

    const subjCapRows = [];
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].targetType === TT[1] && rows[i].ruleType === RT.LAST_CAP) {
        subjCapRows.push(rows[i]);
      }
    }
    if (subjCapRows.length > 0) {
      const allTeachers = readAllTeachers();
      const shortNames = buildUniqueShortNames(allTeachers);
      for (let s = 0; s < subjCapRows.length; s++) {
        const x = subjCapRows[s];
        const covered = [];
        let hodSkipped = 0;
        for (let t = 0; t < allTeachers.length; t++) {
          const tt = allTeachers[t];
          if (tt.subject !== x.target && tt.subject_2 !== x.target) continue;
          if (isHeadOfDepartment(tt)) { hodSkipped++; continue; }
          covered.push(shortNames[String(tt.civilId)] || String(tt.civilId));
        }
        const hodNote = hodSkipped > 0
          ? ' (مع استثناء ' + hodSkipped + ' من رؤساء الأقسام)'
          : '';
        if (covered.length === 0) {
          add(4, '4.7', x.rowNum, x.target,
            'القيد «' + RT.LAST_CAP + '» على المادّة «' + x.target +
            '» لا يشمل أيّ معلّم' + hodNote + ' — لن يكون له أثر.',
            'راجع اسم المادّة، أو استعمل نوع الهدف «' + TT[0] + '».');
        } else {

          add(5, '4.11', x.rowNum, x.target,
            'القيد «' + RT.LAST_CAP + ' = ' + _ccTrim(x.valueRaw) + '» على المادّة «' +
            x.target + '» سيشمل ' + covered.length + ' معلّمًا' + hodNote +
            ': ' + covered.join('، ') + '. السقف يُطبَّق على كلٍّ منهم على حدة.',
            'للعلم فقط — تأكّد أنّ هذه هي القائمة المقصودة.');
        }
      }
    }

    const linkRows = [];
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].ruleType === RT.SEVENTH_LINK) linkRows.push(rows[i]);
    }
    if (linkRows.length > 0) {
      const tAll = readAllTeachers();
      const sNames = buildUniqueShortNames(tAll);
      const byShort = {};
      for (let t = 0; t < tAll.length; t++) {
        const sn = sNames[String(tAll[t].civilId)];
        if (sn) byShort[sn] = String(tAll[t].civilId);
      }
      const mini = { civilIdByShortName: byShort, constraints: { rules: linkRows.map(function (x) {
        return { targetType: x.targetType, target: x.target, ruleType: x.ruleType,
                 value: x.valueRaw, enforcement: x.enforcement, weight: x.weight,
                 enabled: CONSTANTS.YES, rowNumber: x.rowNum };
      }) } };
      const lk = deriveSeventhLinks(mini);
      for (let i = 0; i < lk.invalid.length; i++) {
        const u = lk.invalid[i];
        const txt = _seventhLinkReasonAr(u);
        add(3, '3.8', u.rowNumber, (u.target || RT.SEVENTH_LINK), txt.desc + ' — يوقف التوليد.', txt.fix);
      }
    }

    const lateRows = [];
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].ruleType === RT.LATE_START) lateRows.push(rows[i]);
    }
    if (lateRows.length > 0) {
      const tAllL = readAllTeachers();
      const sNamesL = buildUniqueShortNames(tAllL);
      const byShortL = {};
      for (let t = 0; t < tAllL.length; t++) {
        const sn = sNamesL[String(tAllL[t].civilId)];
        if (sn) byShortL[sn] = String(tAllL[t].civilId);
      }
      const miniL = { civilIdByShortName: byShortL, constraints: { rules: lateRows.map(function (x) {
        return { targetType: x.targetType, target: x.target, ruleType: x.ruleType,
                 value: x.valueRaw, enforcement: x.enforcement, weight: x.weight,
                 enabled: CONSTANTS.YES, rowNumber: x.rowNum };
      }) } };
      const lsChk = deriveLateStartRules(miniL);
      for (let i = 0; i < lsChk.invalid.length; i++) {
        const u = lsChk.invalid[i];
        const txt = _lateStartReasonAr(u);
        add(3, '3.10', u.rowNumber, (u.target || RT.LATE_START), txt.desc + ' — يوقف التوليد.', txt.fix);
      }
    }

    const nsRows = [];
    for (let i = 0; i < rows.length; i++) if (rows[i].ruleType === RT.NO_SYNC) nsRows.push(rows[i]);
    if (nsRows.length > 0) {
      const tAllN = readAllTeachers();
      const sNamesN = buildUniqueShortNames(tAllN);
      const byShortN = {};
      for (let t = 0; t < tAllN.length; t++) {
        const sn = sNamesN[String(tAllN[t].civilId)];
        if (sn) byShortN[sn] = String(tAllN[t].civilId);
      }
      const miniN = { civilIdByShortName: byShortN,
        settings: { days: CONSTANTS.WEEK_DAYS.length, periods: _ccPeriodsPerDay() },
        constraints: { rules: nsRows.map(function (x) {
          return { targetType: x.targetType, target: x.target, ruleType: x.ruleType, pattern: x.pattern,
                   value: x.valueRaw, enforcement: x.enforcement, weight: x.weight,
                   enabled: CONSTANTS.YES, rowNumber: x.rowNum };
        }) } };
      const nsChk = deriveNoSyncRules(miniN);
      for (let i = 0; i < nsChk.invalid.length; i++) {
        const u = nsChk.invalid[i];
        const txt = _noSyncReasonAr(u);
        add(3, '3.12', u.rowNumber, (u.target || RT.NO_SYNC), txt.desc + ' — يوقف التوليد.', txt.fix);
      }
    }

    const pairRows = [];
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].ruleType === RT.CLASS_PAIR || rows[i].ruleType === RT.DAILY) pairRows.push(rows[i]);
    }
    if (pairRows.some(function (x) { return x.ruleType === RT.CLASS_PAIR; })) {
      const tAllP = readAllTeachers();
      const sNamesP = buildUniqueShortNames(tAllP);
      const byShortP = {};
      for (let t = 0; t < tAllP.length; t++) {
        const sn = sNamesP[String(tAllP[t].civilId)];
        if (sn) byShortP[sn] = String(tAllP[t].civilId);
      }
      const miniP = { civilIdByShortName: byShortP, constraints: { rules: pairRows.map(function (x) {
        return { targetType: x.targetType, target: x.target, ruleType: x.ruleType, pattern: x.pattern,
                 value: x.valueRaw, enforcement: x.enforcement, weight: x.weight,
                 enabled: CONSTANTS.YES, rowNumber: x.rowNum };
      }) } };
      const cpChk = deriveClassPairRules(miniP);
      for (let i = 0; i < cpChk.invalid.length; i++) {
        const u = cpChk.invalid[i];
        const txt = _classPairReasonAr(u);
        add(3, '3.11', u.rowNumber, (u.target || RT.CLASS_PAIR), txt.desc + ' — يوقف التوليد.', txt.fix);
      }
    }

    const dblRows = [];
    for (let i = 0; i < rows.length; i++) {
      const rtx = rows[i].ruleType;
      if (rtx === RT.CLASS_DOUBLE || rtx === RT.CLASS_PAIR || rtx === RT.DAILY) dblRows.push(rows[i]);
    }
    if (dblRows.some(function (x) { return x.ruleType === RT.CLASS_DOUBLE; })) {
      const tAllD = readAllTeachers();
      const sNamesD = buildUniqueShortNames(tAllD);
      const byShortD = {};
      for (let t = 0; t < tAllD.length; t++) {
        const sn = sNamesD[String(tAllD[t].civilId)];
        if (sn) byShortD[sn] = String(tAllD[t].civilId);
      }
      const miniD = { civilIdByShortName: byShortD, constraints: { rules: dblRows.map(function (x) {
        return { targetType: x.targetType, target: x.target, ruleType: x.ruleType, pattern: x.pattern,
                 value: x.valueRaw, enforcement: x.enforcement, weight: x.weight,
                 enabled: CONSTANTS.YES, rowNumber: x.rowNum };
      }) } };
      const cdChk = deriveClassDoubleRules(miniD);
      for (let i = 0; i < cdChk.invalid.length; i++) {
        const u = cdChk.invalid[i];
        const txt = _classDoubleReasonAr(u);
        add(3, '3.13', u.rowNumber, (u.target || RT.CLASS_DOUBLE), txt.desc + ' — يوقف التوليد.', txt.fix);
      }
    }

    if (fixRows.length > 0) {
      add(4, '4.8', fixRows.join('، '), '—',
        fixRows.length + ' صفًّا فيها خاناتٌ لا يقرؤها المحرّك لنوعها، أو مستوى إلزامٍ ' +
        'وحيدٌ لم يُكتب.',
        'شغّل «🧩 تسوية صفوف القواعد» — تعرض كلّ تعديلٍ قبل تنفيذه.');
    }
    if (idleRows.length > 0) {
      add(4, '4.9', idleRows.join('، '), '—',
        idleRows.length + ' صفًّا «مفعَّل» فيها فارغ — فهي خاملة لا يقرؤها المحرّك.',
        'اكتب «' + CONSTANTS.YES + '» لتفعيلها أو «' + NO + '» لتوثيق أنّها موقوفة.');
    }

  } catch (err) {
    Logger.log('detectConstraintConflicts error: ' + err.message);
  }
  return conflicts;
}

function _ccTrim(v) {
  return (v === null || v === undefined) ? '' : String(v).trim();
}

function _ccNum(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v))) return Number(v);
  return null;
}

function _ccIsPosInt(n) {
  return typeof n === 'number' && isFinite(n) && Math.floor(n) === n && n > 0;
}

function _ccPeriodsPerDay() {
  const n = _ccNum(getSetting('PERIODS_PER_DAY'));
  return _ccIsPosInt(n) ? n : CONSTANTS.PERIOD_ORDINALS.length;
}

function _ccDaysPerWeek() {
  let n = 0;
  try { n = _ccNum(getSetting('DAYS_PER_WEEK')); } catch (e) { n = 0; }
  return (_ccIsPosInt(n) && n <= CONSTANTS.WEEK_DAYS.length) ? n : CONSTANTS.WEEK_DAYS.length;
}

function _ccBannedEveryDay(cells, days, p) {
  for (let d = 0; d < days; d++) if (!(cells[d] && cells[d][p])) return false;
  return true;
}

function _ccCellsText(cells, days, periods) {
  const parts = [];
  for (let p = 0; p < periods; p++) {
    const ds = [];
    for (let d = 0; d < days; d++) if (cells[d] && cells[d][p]) ds.push(d);
    if (ds.length === 0) continue;
    parts.push('الحصّة ' + (p + 1) + (ds.length === days ? ' كلّ يوم'
      : ' (' + ds.map(function (d) { return CONSTANTS.WEEK_DAYS[d]; }).join('، ') + ')'));
  }
  return parts.join('، و');
}

function _ccIsNonNegInt(n) {
  return typeof n === 'number' && isFinite(n) && Math.floor(n) === n && n >= 0;
}

function _ccPairIs(v1, v2, x, y) {
  return (v1 === x && v2 === y) || (v1 === y && v2 === x);
}
