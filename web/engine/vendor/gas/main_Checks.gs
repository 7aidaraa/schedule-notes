

function checkConstraintConflicts_Menu() {
  const ui = SpreadsheetApp.getUi();
  const T = CONSTANTS.UI_TEXT.DIALOG_TITLES;
  try {
    const conflicts = detectConstraintConflicts();
    if (!conflicts || conflicts.length === 0) {
      ui.alert('فحص تعارضات القيود', 'لا توجد تعارضات ✓', ui.ButtonSet.OK);
      return;
    }
    ui.alert('فحص تعارضات القيود',
      _formatConstraintConflicts(conflicts), ui.ButtonSet.OK);
  } catch (e) {
    ui.alert(T.ERROR, 'فشل فحص تعارضات القيود: ' + e.message, ui.ButtonSet.OK);
  }
}

function _formatConstraintConflicts(conflicts) {
  const groups = [
    { title: '▸ تعارضات صريحة (يجب حلّها):', codes: ['1.2', '1.3', '1.4', '1.5', '2.1', '3.4', '3.5', '3.6', '3.7', '3.8', '3.9', '3.10', '4.1', '4.4', '4.10', '4.12'], items: [] },
    { title: '▸ تحذيرات (راجعها):',          codes: ['2.3', '2.5', '2.6', '2.7', '3.1', '3.2', '4.2', '4.7', '4.9'], items: [] },
    { title: '▸ تنبيهات تنظيف (اختيارية):',  codes: ['2.4', '4.8'], items: [] },
    { title: '▸ معلومات (للعلم لا للإصلاح):', codes: ['4.11', '4.13', '4.14'], items: [] },
    { title: '▸ أخرى:',                       codes: null, items: [] },
  ];

  for (let i = 0; i < conflicts.length; i++) {
    const c = conflicts[i];
    let placed = false;
    for (let g = 0; g < groups.length; g++) {
      if (groups[g].codes && groups[g].codes.indexOf(c.type) >= 0) {
        groups[g].items.push(c); placed = true; break;
      }
    }
    if (!placed) groups[groups.length - 1].items.push(c);
  }

  const nHard  = groups[0].items.length;
  const nWarn  = groups[1].items.length;
  const nTidy  = groups[2].items.length;
  const nInfo  = groups[3].items.length;
  const nOther = groups[4].items.length;
  let body = 'فحص القيود — النتيجة:\n' +
    '  • تعارضات صريحة (يجب حلّها): ' + nHard + '\n' +
    '  • تحذيرات (راجعها): ' + nWarn + '\n' +
    '  • تنبيهات تنظيف (اختياريّة): ' + nTidy + '\n' +
    '  • معلومات (للعلم): ' + nInfo + '\n' +
    (nOther > 0 ? '  • أخرى: ' + nOther + '\n' : '');
  body += (nHard === 0)
    ? '\n✓ لا تعارض صريحًا يمنع التوليد.\n'
    : '\n⚠ عالج التعارضات الصريحة قبل التوليد.\n';

  for (let g = 0; g < groups.length; g++) {
    if (groups[g].items.length === 0) continue;
    body += '\n' + groups[g].title + '\n';
    for (let j = 0; j < groups[g].items.length; j++) {
      const c = groups[g].items[j];
      body += '  • صف ' + c.row + ' — «' + c.target + '»: ' + c.message + '\n';
      body += '    الإصلاح: ' + c.fix + '\n';
    }
  }
  return body;
}

function runFeasibilityCheck() {
  const ui = SpreadsheetApp.getUi();
  const T = CONSTANTS.UI_TEXT.DIALOG_TITLES;
  try {
    const model = loadScheduleData();
    const report = checkFeasibility(model);

    Logger.log(_formatFeasibilityReport(report));

    const s = report.summary;
    if (s.blockingCount === 0 && s.structuralCount === 0) {
      ui.alert('فحص جدوى الجدول',
        'مرّت ✓ — لا أخطاء بيانات تمنع التوليد، ولا ملاحظات بنيويّة.', ui.ButtonSet.OK);
      return;
    }
    _showFeasibilityPanel(report, 'فحص جدوى الجدول');
  } catch (e) {
    ui.alert(T.ERROR, 'فشل فحص جدوى الجدول: ' + e.message, ui.ButtonSet.OK);
  }
}

function _feasibilityLocation(it) {
  const CS = CONSTANTS.CONSTRAINTS_SHEET;
  const RC = CS.RULES_COLUMNS;
  const TC = CONSTANTS.TEACHERS_SHEET.COLUMNS;
  const SC = CONSTANTS.SUBJECTS_SHEET.COLUMNS;
  const AS_NAME = CONSTANTS.ASSIGNMENT_SHEET.NAME;

  const rowNum = function () {
    const m = String(it.row === undefined || it.row === null ? '' : it.row).match(/\d+/);
    return m ? Number(m[0]) : 0;
  };

  const subjCol = function (key) { return SC[key] ? SC[key].col : SC.CLASS_NAME.col; };
  const teacher = function (col) { return { sheet: CONSTANTS.SHEETS.TEACHERS, row: rowNum(), col: col }; };
  const rule = function (col) { return { sheet: CS.NAME, row: rowNum(), col: col }; };

  const reasonCol = function () {
    switch (it.reason) {
      case 'TARGET_TYPE': return RC.TARGET_TYPE.col;
      case 'ENFORCEMENT': return RC.ENFORCEMENT.col;
      case 'NO_WEIGHT':
      case 'BAD_WEIGHT':  return RC.WEIGHT.col;
      case 'NO_PARTNER':
      case 'EMPTY_VALUE':
      case 'BAD_VALUE':   return RC.VALUE.col;

      case 'UNKNOWN_PARTNER': return it.type === 'NO_SYNC_INVALID' ? RC.PATTERN.col : RC.VALUE.col;
      default:            return RC.TARGET.col;
    }
  };

  switch (it.type) {
    case 'MISSING_DEPARTMENT':
    case 'UNKNOWN_DEPARTMENT':
      return teacher(TC.DEPARTMENT.col);
    case 'LOAD_MISMATCH':
    case 'OVERLOAD':
      return teacher(TC.WEEKLY_LOAD.col);
    case 'HEADS_MEETING_ON_BLOCKED':
    case 'DAILY_COVERAGE_TEACHER_SATURATED':
      return teacher(TC.FULL_NAME.col);
    case 'SUPERVISOR_COVERAGE_DEFICIT':
      return { sheet: CONSTANTS.SHEETS.TEACHERS, row: 0, col: TC.WING.col };
    case 'TEACHER_BLOCK_UNRESOLVED':
      return rule(RC.TARGET.col);
    case 'TEACHER_BLOCK_INEFFECTIVE':
      return rule(it.badWeight ? RC.WEIGHT.col
                : it.badLevel ? RC.ENFORCEMENT.col
                : it.legacyType ? RC.RULE_TYPE.col
                : RC.VALUE.col);
    case 'LAST_CAP_INVALID':
      return rule(it.reason === 'BAD_LEVEL' ? RC.ENFORCEMENT.col
                : it.reason === 'BAD_WEIGHT' ? RC.WEIGHT.col
                : (it.reason === 'EMPTY_VALUE' || it.reason === 'SOFT_NOT_BELOW') ? RC.VALUE.col
                : RC.TARGET.col);
    case 'DEPT_MEET_COUNT_EMPTY':
    case 'NO_SYNC_IMPOSSIBLE':
      return rule(RC.VALUE.col);
    case 'SEVENTH_LINK_INVALID':
    case 'LATE_START_INVALID':
    case 'CLASS_PAIR_INVALID':
    case 'CLASS_DOUBLE_INVALID':
    case 'NO_SYNC_INVALID':
      return rule(reasonCol());
    case 'LAB_DEMAND_EXCEEDS_CAPACITY':
      return rule(6);
    case 'UNRESOLVED_ASSIGNMENT':
      return { sheet: AS_NAME, row: rowNum(), col: subjCol(it.subjectKey) };
    case 'ASSIGNMENT_UNKNOWN_CLASS':
      return { sheet: AS_NAME, row: rowNum(), col: SC.CLASS_NAME.col };
    case 'MISSING_ASSIGNMENT':
      return { sheet: AS_NAME, row: 0, col: subjCol(it.subjectKey), cls: String(it.target) };
    case 'SEVENTH_SUPPLY_SHORT':
      return { sheet: AS_NAME, row: 0, col: SC.CLASS_NAME.col, cls: String(it.target) };
    case 'CLASS_OVERLOAD':
      return { sheet: CONSTANTS.SHEETS.SUBJECTS, row: rowNum(), col: SC.TOTAL.col };
    default:
      return null;
  }
}

function _feasibilityWhere(loc) {
  if (!loc) return '';
  if (loc.row) return loc.sheet + ' · صفّ ' + loc.row;
  if (loc.cls) return loc.sheet + ' · الصفّ ' + loc.cls;
  return loc.sheet;
}

function _feasibilityView(report) {
  const items = [];
  const add = function (list, blocking) {
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      const d = _feasibilityDescribe(it);
      const loc = _feasibilityLocation(it);
      items.push({
        blocking: blocking,
        target:   String(it.target !== undefined ? it.target : (it.wing || '')),
        desc:     d.desc,
        fix:      d.fix,
        where:    _feasibilityWhere(loc),
        loc:      loc,
      });
    }
  };
  add(report.blocking, true);
  add(report.structural, false);
  const s = report.summary;
  return { canProceed: s.canProceed, blockingCount: s.blockingCount,
           structuralCount: s.structuralCount, items: items };
}

function _showFeasibilityPanel(report, title) {
  const out = HtmlService.createHtmlOutput(_feasibilityPanelHtml(_feasibilityView(report)))
    .setTitle(title);
  SpreadsheetApp.getUi().showSidebar(out);
}

function feasibilityViewData() {
  const report = checkFeasibility(loadScheduleData());
  Logger.log(_formatFeasibilityReport(report));
  return _feasibilityView(report);
}

function feasibilityJumpTo(loc) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(loc.sheet);
  if (!sh) throw new Error('الورقة «' + loc.sheet + '» غير موجودة.');
  let row = Number(loc.row) || 0;
  if (!row && loc.cls) {
    const last = sh.getLastRow();
    const vals = last > 0 ? sh.getRange(1, 1, last, 1).getValues() : [];
    for (let i = 0; i < vals.length; i++) {
      if (String(stripRlm(String(vals[i][0]))).trim() === loc.cls) { row = i + 1; break; }
    }
  }
  sh.activate();
  if (!row) return { found: !loc.cls };
  const col = Number(loc.col) || 1;
  sh.getRange(row, 1, 1, Math.max(sh.getLastColumn(), col)).activate();
  sh.getRange(row, col).activateAsCurrentCell();
  return { found: true };
}

function _feasibilityPanelHtml(view) {
  const data = JSON.stringify(view)
    .replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return [
    '<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><base target="_top">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<style>',
    '  :root { --red:#c62828; --red-bg:#fdecea; --amber:#b26a00; --amber-bg:#fff4e0; --green:#2e7d32;',
    '          --green-bg:#e8f5e9; --ink:#202124; --muted:#5f6368; --line:#e0e0e0; --blue:#1a73e8; }',
    '  * { box-sizing: border-box; }',
    '  body { margin:0; font-family: Tahoma, Arial, sans-serif; color:var(--ink); background:#fff;',
    '         font-size:13px; line-height:1.6; padding:8px 10px 0; }',
    '  .head { padding:10px 14px; border-radius:8px; margin:0 0 10px; font-weight:bold; }',
    '  .head.stop { background:var(--red-bg); color:var(--red); }',
    '  .head.pass { background:var(--green-bg); color:var(--green); }',
    '  .head small { display:block; font-weight:normal; color:var(--muted); }',
    '  h3 { font-size:13px; margin:14px 0 6px; color:var(--muted); }',
    '  .card { border:1px solid var(--line); border-right:4px solid var(--red); border-radius:6px;',
    '          padding:8px 10px; margin:0 0 8px; display:flex; flex-direction:column; gap:6px; }',
    '  .card.struct { border-right-color:var(--amber); }',
    '  .card.seen { opacity:.55; }',
    '  .main { min-width:0; overflow-wrap:anywhere; }',
    '  .top { display:flex; gap:8px; align-items:baseline; flex-wrap:wrap; }',
    '  .n { color:var(--muted); }',
    '  .tgt { font-weight:bold; }',
    '  .where { font-size:12px; color:var(--blue); background:#e8f0fe; border-radius:10px; padding:0 8px; }',
    '  .desc { margin-top:2px; }',
    '  details { margin-top:4px; color:var(--muted); }',
    '  summary { cursor:pointer; font-size:12px; }',
    '  button { font-family:inherit; font-size:13px; border-radius:6px; cursor:pointer; padding:5px 12px; }',
    '  .row { display:flex; justify-content:space-between; align-items:flex-start; gap:8px; }',
    '  .row details { margin-top:6px; flex:1; min-width:0; }',
    '  .go { background:var(--blue); color:#fff; border:0; white-space:nowrap; flex:none; }',
    '  .go:disabled { opacity:.6; cursor:default; }',
    '  .foot { position:sticky; bottom:0; background:#fff; border-top:1px solid var(--line);',
    '          padding:8px 0; display:flex; flex-wrap:wrap; gap:8px; align-items:center; }',
    '  .sec { background:#fff; border:1px solid #dadce0; color:var(--ink); }',
    '  #msg { color:var(--muted); font-size:12px; }',
    '</style></head><body>',
    '<div id="head"></div><div id="list"></div>',
    '<div class="foot"><button class="sec" id="re" onclick="recheck()">↻ أعِد الفحص</button>',
    '<button class="sec" onclick="google.script.host.close()">أغلق</button><span id="msg"></span></div>',
    '<script>',
    'var VIEW = ' + data + ';',
    'function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {',
    '  return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\\"": "&quot;" }[c]; }); }',
    'function msg(t) { document.getElementById("msg").textContent = t || ""; }',
    'function render(v) {',
    '  VIEW = v;',
    '  var h = document.getElementById("head");',
    '  if (v.canProceed) {',
    '    h.className = "head pass";',
    '    h.innerHTML = "مرّت ✓ — لا أخطاء بيانات تمنع التوليد." +',
    '      "<small>ملاحظات بنيويّة (لا تمنع): " + v.structuralCount + "</small>";',
    '  } else {',
    '    h.className = "head stop";',
    '    h.innerHTML = "أوقِف ✗ — " + v.blockingCount + " خطأ بيانات يجب إصلاحه قبل التوليد." +',
    '      "<small>ملاحظات بنيويّة (لا تمنع): " + v.structuralCount +',
    '      " · أصلِح في الورقة والشريط مفتوح، ثمّ «أعِد الفحص».</small>";',
    '  }',
    '  var html = "", n = 0, sec = null;',
    '  for (var i = 0; i < v.items.length; i++) {',
    '    var it = v.items[i];',
    '    if (sec !== it.blocking) {',
    '      sec = it.blocking; n = 0;',
    '      html += "<h3>" + (it.blocking ? "أخطاء تمنع التوليد" : "ملاحظات بنيويّة — للعلم، لا تمنع") + "</h3>";',
    '    }',
    '    n++;',
    '    html += "<div class=\\"card" + (it.blocking ? "" : " struct") + "\\" id=\\"c" + i + "\\"><div class=\\"main\\">" +',
    '      "<div class=\\"top\\"><span class=\\"n\\">" + n + ".</span><span class=\\"tgt\\">" + esc(it.target) + "</span>" +',
    '      (it.where ? "<span class=\\"where\\">" + esc(it.where) + "</span>" : "") + "</div>" +',
    '      "<div class=\\"desc\\">" + esc(it.desc) + "</div></div><div class=\\"row\\">" +',
    '      (it.fix ? "<details><summary>الإرشاد</summary>" + esc(it.fix) + "</details>" : "<span></span>") +',
    '      (it.loc ? "<button class=\\"go\\" onclick=\\"go(" + i + ", this)\\">اذهب ⟵</button>" : "") +',
    '      "</div></div>";',
    '  }',
    '  document.getElementById("list").innerHTML = html;',
    '}',
    'function go(i, btn) {',
    '  btn.disabled = true; msg("");',
    '  google.script.run',
    '    .withSuccessHandler(function (r) {',
    '      btn.disabled = false;',
    '      document.getElementById("c" + i).classList.add("seen");',
    '      if (!r.found) msg("فُتحت الورقة ولم يُعثر على الصفّ — ابحث عنه بيدك.");',
    '    })',
    '    .withFailureHandler(function (e) { btn.disabled = false; msg("تعذّر الانتقال: " + e.message); })',
    '    .feasibilityJumpTo(VIEW.items[i].loc);',
    '}',
    'function recheck() {',
    '  var b = document.getElementById("re"); b.disabled = true; msg("يُعاد الفحص…");',
    '  google.script.run',
    '    .withSuccessHandler(function (v) { b.disabled = false; msg("حُدِّث."); render(v); })',
    '    .withFailureHandler(function (e) { b.disabled = false; msg("فشل الفحص: " + e.message); })',
    '    .feasibilityViewData();',
    '}',
    'render(VIEW);',
    '</script></body></html>',
  ].join('\n');
}

function _seventhLinkReasonAr(it) {
  const R = SEVENTH_LINK_REASONS;
  const RT = CONSTANTS.CONSTRAINTS_SHEET.RT.SEVENTH_LINK;
  const EL = CONSTANTS.CONSTRAINTS_SHEET.ENFORCEMENT_LEVELS;
  const TT = CONSTANTS.CONSTRAINTS_SHEET.TARGET_TYPE_VOCAB;
  switch (it.reason) {
    case R.TARGET_TYPE:
      return { desc: 'قيد «' + RT + '» نوع هدفه ليس «' + TT[0] + '»',
               fix:  'اجعل «نوع الهدف» = «' + TT[0] + '» واختر المعلّم من المنسدلة.' };
    case R.UNKNOWN_TARGET:
      return { desc: 'الهدف «' + it.target + '» لا يطابق أيّ معلّم',
               fix:  'اختر اسم المعلّم من منسدلة العمود «الهدف».' };
    case R.NO_PARTNER:
      return { desc: 'قيد «' + RT + '» بلا معلّمٍ مربوطٍ به في العمود «القيمة»',
               fix:  'اكتب في «القيمة» اسم المعلّم الذي تُربَط به سابعاته.' };
    case R.UNKNOWN_PARTNER:
      return { desc: 'القيمة «' + it.value + '» لا تطابق أيّ معلّم',
               fix:  'اكتب الاسم كما يظهر في منسدلة الهدف (اسم الشهرة).' };
    case R.SELF:
      return { desc: 'المعلّم مربوطٌ بنفسه',
               fix:  'اكتب في «القيمة» اسم معلّمٍ آخر.' };
    case R.ENFORCEMENT:
      return { desc: 'مستوى الإلزام ليس «' + EL[1] + '» — الربط لا يكون صلبًا',
               fix:  'اجعل مستوى الإلزام «' + EL[1] + '» واكتب الوزن.' };
    case R.NO_WEIGHT:
      return { desc: 'خليّة الوزن فارغة — الوزن لا يُفترَض',
               fix:  'اكتب الوزن في العمود «الوزن» (0 = مطفأ).' };
    case R.BAD_WEIGHT:
      return { desc: 'الوزن ليس عددًا ≥ 0',
               fix:  'اكتب رقمًا في العمود «الوزن» (0 = مطفأ).' };
    case R.DUPLICATE:
      return { desc: 'الزوج نفسه مربوطٌ في الصفّ ' + it.dupRow + ' (بأيّ اتّجاه) — التكرار يضاعف الوزن',
               fix:  'احذف أحد الصفّين. وللمجموعة اربط كلّ عضوٍ بمحورٍ واحد (أ ⟵ ج، ب ⟵ ج).' };
    default:
      return { desc: 'صفّ «' + RT + '» معيب (' + it.reason + ')', fix: 'راجع الصفّ.' };
  }
}

function _noSyncReasonAr(it) {
  const R = NO_SYNC_REASONS;
  const RT = CONSTANTS.CONSTRAINTS_SHEET.RT.NO_SYNC;
  const EL = CONSTANTS.CONSTRAINTS_SHEET.ENFORCEMENT_LEVELS;
  const TT = CONSTANTS.CONSTRAINTS_SHEET.TARGET_TYPE_VOCAB;
  switch (it.reason) {
    case R.TARGET_TYPE:
      return { desc: 'قيد «' + RT + '» نوع هدفه ليس «' + TT[0] + '»',
               fix:  'اجعل «نوع الهدف» = «' + TT[0] + '» واختر المعلّم الأوّل من منسدلة «الهدف».' };
    case R.UNKNOWN_TARGET:
      return { desc: 'المعلّم الأوّل «' + it.target + '» لا يطابق أيّ معلّم',
               fix:  'اختر المعلّم من منسدلة العمود «الهدف».' };
    case R.UNKNOWN_PARTNER:
      return { desc: (it.partner ? 'المعلّم الثاني «' + it.partner + '» لا يطابق أيّ معلّم'
                                 : 'المعلّم الثاني فارغ') + ' — يُكتب في العمود «النمط» (D)',
               fix:  'اختر المعلّم الثاني من منسدلة العمود «النمط» (D).' };
    case R.SAME_TEACHER:
      return { desc: 'المعلّم نفسه في «الهدف» وفي «النمط»', fix: 'اختر في «النمط» معلّمًا آخر.' };
    case R.EMPTY_VALUE:
      return { desc: '«القيمة» فارغة — والفراغ ليس «كلّ الحصص»',
               fix:  'اكتب الحصص («7» أو «1، 2، 3» أو «1-7» لكلّ الأيّام) أو «اليوم: الحصص» («الأحد: 5، 6»).' };
    case R.BAD_VALUE:
      return { desc: 'القيمة «' + it.value + '» لا تُنتج حصّةً صالحة أو فيها رمزٌ غير مفهوم',
               fix:  'اكتب الحصص («7» · «1، 2، 3» · «1-7») أو «اليوم: الحصص» («الإثنين، الأربعاء: 4، 5»)، ' +
                     'وافصل المجموعات بـ«؛». وإن صارت الخليّة تاريخًا فاكتبها بفاصلة بدل الشرطة.' };
    case R.ENFORCEMENT:
      return { desc: 'مستوى الإلزام ليس «' + EL[0] + '» ولا «' + EL[1] + '»',
               fix:  'اختر «' + EL[0] + '» أو «' + EL[1] + '».' };
    case R.NO_WEIGHT:
      return { desc: '«' + EL[1] + '» وخليّة الوزن فارغة', fix: 'اكتب الوزن (0 = مطفأ)، أو اجعله «' + EL[0] + '».' };
    case R.BAD_WEIGHT:
      return { desc: 'الوزن ليس عددًا ≥ 0', fix: 'اكتب رقمًا في «الوزن» (0 = مطفأ).' };
    default:
      return { desc: 'صفّ «' + RT + '» معيب (' + it.reason + ')', fix: 'راجع الصفّ.' };
  }
}

function _classPairReasonAr(it) {
  const R = CLASS_PAIR_REASONS;
  const RT = CONSTANTS.CONSTRAINTS_SHEET.RT.CLASS_PAIR;
  const EL = CONSTANTS.CONSTRAINTS_SHEET.ENFORCEMENT_LEVELS;
  const TT = CONSTANTS.CONSTRAINTS_SHEET.TARGET_TYPE_VOCAB;
  switch (it.reason) {
    case R.TARGET_TYPE:
      return { desc: 'قيد «' + RT + '» نوع هدفه ليس «' + TT[0] + '» ولا «' + TT[1] + '»',
               fix:  'اجعل «نوع الهدف» = «' + TT[0] + '» أو «' + TT[1] + '» واختر الهدف من المنسدلة.' };
    case R.UNKNOWN_TARGET:
      return { desc: 'الهدف «' + it.target + '» لا يطابق أيّ معلّمٍ أو مادّة',
               fix:  'اختر الهدف من منسدلة العمود «الهدف».' };
    case R.ENFORCEMENT:
      return { desc: 'مستوى الإلزام ليس «' + EL[0] + '» ولا «' + EL[1] + '»',
               fix:  'اختر «' + EL[0] + '» أو «' + EL[1] + '» من منسدلة «مستوى الإلزام».' };
    case R.NO_WEIGHT:
      return { desc: '«' + EL[1] + '» وخليّة الوزن فارغة — الوزن لا يُفترَض',
               fix:  'اكتب الوزن في العمود «الوزن» (المقترح 100، و0 = مطفأ)، أو اجعله «' + EL[0] + '».' };
    case R.BAD_WEIGHT:
      return { desc: 'الوزن ليس عددًا ≥ 0',
               fix:  'اكتب رقمًا في العمود «الوزن» (0 = مطفأ).' };
    case R.DUPLICATE:
      return { desc: 'الهدف نفسه له صفّ «' + RT + '» في الصفّ ' + it.dupRow,
               fix:  'احذف أحد الصفّين.' };
    case R.CONSEC_SUBJECT:
      return { desc: 'المادّة «' + it.target + '» عليها «متتاليتان» (حصّتان متجاورتان مطلوبتان) — والقيد نقيضها',
               fix:  'احذف أحد الصفّين: «متتاليتان» في «توزيع المادّة في اليوم» أو هذا الصفّ.' };
    default:
      return { desc: 'صفّ «' + RT + '» معيب (' + it.reason + ')', fix: 'راجع الصفّ.' };
  }
}

function _classDoubleReasonAr(it) {
  const R = CLASS_DOUBLE_REASONS;
  const CSx = CONSTANTS.CONSTRAINTS_SHEET;
  const RT = CSx.RT.CLASS_DOUBLE;
  const EL = CSx.ENFORCEMENT_LEVELS;
  const TT = CSx.TARGET_TYPE_VOCAB;
  switch (it.reason) {
    case R.TARGET_TYPE:
      return { desc: 'قيد «' + RT + '» نوع هدفه ليس «' + TT[0] + '» ولا «' + TT[1] + '»',
               fix:  'اجعل «نوع الهدف» = «' + TT[0] + '» أو «' + TT[1] + '» واختر الهدف من المنسدلة.' };
    case R.UNKNOWN_TARGET:
      return { desc: 'الهدف «' + it.target + '» لا يطابق أيّ معلّمٍ أو مادّة',
               fix:  'اختر الهدف من منسدلة العمود «الهدف».' };
    case R.ENFORCEMENT:
      return { desc: 'هذا القيد لا يعمل إلّا «' + EL[1] + '» — فلا يضرّ ما هو أَلزَم منه',
               fix:  'اختر «' + EL[1] + '» في «مستوى الإلزام» (أو اضغط «🧩 ترابط ورقة القيود»).' };
    case R.NO_WEIGHT:
      return { desc: '«' + EL[1] + '» وخليّة الوزن فارغة — الوزن لا يُفترَض',
               fix:  'اكتب الوزن في العمود «الوزن» (المقترح 30، و0 = مطفأ).' };
    case R.BAD_WEIGHT:
      return { desc: 'الوزن ليس عددًا ≥ 0',
               fix:  'اكتب رقمًا في العمود «الوزن» (0 = مطفأ).' };
    case R.BAD_VALUE:
      return { desc: '«القيمة» (كلفة الحصّتين حين تفصلهما فرصة) ليست عددًا ≥ 0',
               fix:  'اكتب رقمًا في «القيمة»، أو أفرغها فتكون ثلث الوزن.' };
    case R.DUPLICATE:
      return { desc: 'الهدف نفسه له صفّ «' + RT + '» في الصفّ ' + it.dupRow,
               fix:  'احذف أحد الصفّين.' };
    case R.CONSEC_SUBJECT:
      return { desc: 'المادّة «' + it.target + '» عليها «متتاليتان» — حصصها الأسبوعيّة كتلةٌ واحدة بقاعدتها',
               fix:  'احذف هذا الصفّ؛ «متتاليتان» تكفيها.' };
    case R.CONTRADICTS_PAIR:
      return { desc: 'الهدف «' + it.target + '» له صفّ «' + CSx.RT.CLASS_PAIR + '» في الصفّ ' + it.dupRow +
                     ' — والقيدان نقيضان (هذا يجمع الحصّتين وذاك يفرّقهما)',
               fix:  'احذف أحد الصفّين، أو اجعل «مفعَّل» = «لا» في أحدهما.' };
    default:
      return { desc: 'صفّ «' + RT + '» معيب (' + it.reason + ')', fix: 'راجع الصفّ.' };
  }
}

function _lateStartReasonAr(it) {
  const R = LATE_START_REASONS;
  const RT = CONSTANTS.CONSTRAINTS_SHEET.RT.LATE_START;
  const EL = CONSTANTS.CONSTRAINTS_SHEET.ENFORCEMENT_LEVELS;
  const TT = CONSTANTS.CONSTRAINTS_SHEET.TARGET_TYPE_VOCAB;
  switch (it.reason) {
    case R.TARGET_TYPE:
      return { desc: 'قيد «' + RT + '» نوع هدفه ليس «' + TT[0] + '»',
               fix:  'اجعل «نوع الهدف» = «' + TT[0] + '» واختر المعلّم من المنسدلة.' };
    case R.UNKNOWN_TARGET:
      return { desc: 'الهدف «' + it.target + '» لا يطابق أيّ معلّم',
               fix:  'اختر اسم المعلّم من منسدلة العمود «الهدف».' };
    case R.ENFORCEMENT:
      return { desc: 'مستوى الإلزام ليس «' + EL[0] + '» ولا «' + EL[1] + '»',
               fix:  'اختر «' + EL[0] + '» أو «' + EL[1] + '» من منسدلة «مستوى الإلزام».' };
    case R.NO_WEIGHT:
      return { desc: '«' + EL[1] + '» وخليّة الوزن فارغة — الوزن لا يُفترَض',
               fix:  'اكتب الوزن في العمود «الوزن» (المقترح 200، و0 = مطفأ)، أو اجعله «' + EL[0] + '».' };
    case R.BAD_WEIGHT:
      return { desc: 'الوزن ليس عددًا ≥ 0',
               fix:  'اكتب رقمًا في العمود «الوزن» (0 = مطفأ).' };
    case R.DUPLICATE:
      return { desc: 'المعلّم نفسه له صفّ «' + RT + '» في الصفّ ' + it.dupRow,
               fix:  'احذف أحد الصفّين — للمعلّم يوم استئذانٍ واحد.' };
    default:
      return { desc: 'صفّ «' + RT + '» معيب (' + it.reason + ')', fix: 'راجع الصفّ.' };
  }
}

function _feasibilityDescribe(it) {
  switch (it.type) {
    case 'MISSING_DEPARTMENT':
      return { desc: 'لا قسم محدَّد للمعلّم',
               fix:  'حدِّد قسم المعلّم في ورقة المعلمين.' };
    case 'UNKNOWN_DEPARTMENT':
      if (it.replacement && it.replacement.length > 0) {

        const alts = '«' + it.replacement.join('» أو «') + '»';
        return { desc: 'القسم «' + it.department + '» أُلغي، وبديله ' + alts,
                 fix:  'شغّل «⚙ الإعداد والصيانة ← تحديث القوائم المنسدلة ← قوائم ورقة المعلمين» ' +
                       'فتعود صيغة عمود القسم وتكتب القسم وحدها حيث للمادّة قسمٌ واحد؛ ' +
                       'وحيث تبقى الخليّة فارغةً اختر ' + alts + ' من القائمة المنسدلة.' };
      }
      return { desc: 'القسم «' + it.department + '» ليس من أقسام النظام — ' +
                     'لا اجتماع له ولا صفحة في كتاب الأقسام',
               fix:  'اختر قسم المعلّم من القائمة المنسدلة في ورقة المعلمين.' };
    case 'LOAD_MISMATCH':
      return { desc: 'النصاب الفعلي ' + it.actual + ' ≠ المطلوب ' + it.expected,
               fix:  'أكمِل/صحّح توزيع حصص المعلّم حتّى يساوي نصابه.' };
    case 'OVERLOAD':
      return { desc: 'الفعلي ' + it.actual + ' يتجاوز الخانات المتاحة ' + it.available,
               fix:  'قلّل حصص المعلّم أو راجِع إعدادات الأيّام/الحصص.' };
    case 'UNRESOLVED_ASSIGNMENT':
      return { desc: 'اسم في التوزيع لا يطابق أيّ معلّم (صفّ ' + it.className +
                     '، مادّة ' + it.subjectKey + ')',
               fix:  'صحّح الاسم في ورقة التوزيع أو أضِف المعلّم في ورقة المعلمين.' };
    case 'TEACHER_BLOCK_INEFFECTIVE':
      if (it.badConsecLen) {

        return { desc: 'قاعدة «' + it.ruleType + '» قيمتها «' + it.value + '» ليست طول تتابعٍ معروفًا — ' +
                       'يوقف التوليد (لا طولَ يُخترَع)',
                 fix:  'اختر من منسدلة «القيمة»: ' + CONSTANTS.CONSTRAINTS_SHEET.CONSEC_LENGTHS
                         .map(function (x) { return '«' + x.label + '»'; }).join(' أو ') +
                       '، أو أفرغ الخليّة (= كلّ الحصص).' };
      }
      if (it.absoluteMix) {

        const ABS = CONSTANTS.CONSTRAINTS_SHEET.FREE_DAYS_ABSOLUTE;
        return { desc: 'للمعلّم صفّا «' + it.ruleType + '» أحدهما «' + ABS + '» — والمعنيان لا يجتمعان',
                 fix:  'أبقِ صفًّا واحدًا: إمّا «' + ABS + '» (يومٌ يختاره المحرّك) وإمّا أيّامًا مسمّاة.' };
      }
      if (it.legacyType) {
        return { desc: 'نوع القيد «' + it.ruleType + '» صار «' + it.newType +
                       '» (قيدٌ واحد قيمته الحصص أو «اليوم: الحصص») — الصفّ لم يُرحَّل بعد',
                 fix:  'شغّل «🧩 ترابط ورقة القيود» فيرحّل الصفوف القديمة كلّها ' +
                       '(«خانات محجوبة» ⟵ «لا حصّة» بقيمتها كما هي، و«لا حصّة أولى» ⟵ «لا حصّة» | 1، ' +
                       'و«لا حصّة أخيرة» ⟵ «لا حصّة» | رقم الأخيرة) بإلزامها ووزنها كما هما.' };
      }
      if (it.badLevel) {
        return { desc: 'قاعدة «' + it.ruleType + '» مستوى إلزامها «' + it.level +
                       '» غير مقبول — الصفّ ساقطٌ في المحرّك',

                 fix:  'اختر «' + ((ruleTypeSpec(it.ruleType) || {}).levels || ['صلب', 'مرن موزون']).join('» أو «') +
                       '» من منسدلة «مستوى الإلزام»، أو شغّل «تسوية صفوف القواعد».' };
      }
      if (it.badWeight) {
        return { desc: 'قاعدة «' + it.ruleType + '» «مرن موزون» ووزنها «' + it.weight +
                       '» ليس رقمًا صالحًا — الصفّ ساقطٌ في المحرّك',
                 fix:  'اكتب في العمود «الوزن» رقمًا (0 = مطفأ)، أو اجعل «مستوى الإلزام» ' +
                       '«صلب» ليصير حجبًا، أو «مفعَّل» = لا. (وزن «مرن موزون» الفارغ: ' +
                       '«🧩 ترابط ورقة القيود» تكتب له الافتراضيّ 50 لقاعدة «لا حصّة».)' };
      }
      if (it.ruleType === CONSTANTS.CONSTRAINTS_SHEET.RT.NO_PERIODS && !it.dateCell) {

        return { desc: 'قاعدة «' + it.ruleType + '» قيمتها «' + it.value + '» ' +
                       ((it.unknown && it.unknown.length > 0)
                         ? 'فيها ما لا يُفهم: «' + it.unknown.join('» و«') + '»'
                         : 'بلا خانة') + ' — يوقف التوليد (لا يُسقَط يومٌ أو حصّةٌ صامتًا)',
                 fix:  'اكتب في «القيمة» أرقام الحصص الممنوعة كلّ يوم ضمن حصص اليوم («1» لا أولى، ' +
                       '«1، 7» كلتاهما، «1-2» مدًى، «الأخيرة»)، أو «اليوم: الحصص» بأسماء الأيّام كما ' +
                       'في المنسدلة («الخميس: 7» أو «الإثنين، الأربعاء: 4-5»)، والمجموعات بـ«؛». ' +
                       'أو اجعل «مفعَّل» = لا.' };
      }
      return { desc: 'قاعدة «' + it.ruleType + '» مفعَّلة وقيمتها «' + it.value +
                     '» لا تُنتج يومًا/حصّةً صالحة — الصفّ ساقطٌ في المحرّك' +
                     (it.dateCell ? ' (الخليّة تحوّلت إلى تاريخ)' : ''),
               fix:  it.dateCell
                 ? 'حوّلت Google Sheets مدى الحصص إلى تاريخ. اكتب القيمة ' +
                   'بفاصلة بدل الشرطة («1، 2») — أو نسّق الخليّة «نص عادي» ' +
                   'ثمّ أعد كتابتها.'
                 : 'صحّح العمود «القيمة»: أيّام الأسبوع بأسمائها مفصولةً ' +
                   'بفاصلة لقاعدة «أيام التفرّغ»، ورقمٌ أو مدًى («1-2») أو ' +
                   'قائمة («1، 2») لقاعدة «الحصص المسموحة»، والحصص أو «اليوم: الحصص» ' +
                   '(«الخميس: 7» أو «الأحد: 1، 2، 3») لقاعدة «لا حصّة». ' +
                   'أو اجعل «مفعَّل» = لا.' };
    case 'TEACHER_BLOCK_UNRESOLVED':
      return { desc: 'هدف قاعدة «' + it.ruleType + '» لا يطابق أيّ معلّم' +

                     (it.ruleType === CONSTANTS.CONSTRAINTS_SHEET.RT.NO_PERIODS ? ' ولا مادّة' : ''),
               fix:  'صحّح الاسم في العمود «الهدف» بقسمه من أقسام القواعد في ورقة القيود ' +
                     '(المنسدلة تحمل الأسماء الصالحة). قواعد الحضور تُنفَّذ حجبًا ' +
                     'لا عقوبة، فلو تُخطّيت لخرج جدولٌ يبدو سليمًا والمعلّم يدرّس ' +
                     'في أيّام تفرّغه — ولذلك تمنع التوليد.' };
    case 'LAST_CAP_INVALID': {
      const RTL = CONSTANTS.CONSTRAINTS_SHEET.RT.LAST_CAP;
      if (it.reason === 'EMPTY_VALUE') {
        return { desc: 'صفّ «' + RTL + '» خانة قيمته فارغة — والفراغ ليس صفرًا ولا افتراضًا',
                 fix:  'اكتب في «القيمة» عدد السوابع المسموح (0 = لا سابعة)، أو اجعل «مفعَّل» = «لا».' };
      }

      if (it.reason === 'BAD_LEVEL') {
        return { desc: 'صفّ «' + RTL + '» مستوى إلزامه «' + it.level + '» غير مقبول — يوقف التوليد',
                 fix:  'اختر «صلب» أو «مرن موزون» من منسدلة «مستوى الإلزام».' };
      }
      if (it.reason === 'BAD_WEIGHT') {
        return { desc: 'صفّ «' + RTL + '» «مرن موزون» ووزنه «' + it.weight + '» ليس رقمًا ≥ 0 — يوقف التوليد',
                 fix:  'اكتب في «الوزن» ثمن كلّ سابعةٍ فوق السقف (0 = مطفأ)، أو اجعله «صلب».' };
      }
      if (it.reason === 'SOFT_NOT_BELOW') {
        return { desc: 'صفّ «' + RTL + '» «مرن موزون» بقيمة ' + it.cap + ' وسقفه الصلب ' + it.hard +
                       ' — المرن يخفض ولا يرفع، فلا أثر له',
                 fix:  'اكتب قيمةً دون ' + it.hard + '، أو اجعله «صلب» إن أردت رفع سقفه فوق العامّ.' };
      }
      return { desc: 'هدف قاعدة «' + RTL + '» لا يطابق أيّ معلّم — فلن يُطبَّق السقف',
               fix:  'اختر اسم المعلّم من منسدلة العمود «الهدف» بقسمه من أقسام القواعد في ورقة القيود.' };
    }
    case 'SEVENTH_LINK_INVALID':
      return _seventhLinkReasonAr(it);
    case 'LATE_START_INVALID':
      return _lateStartReasonAr(it);
    case 'CLASS_PAIR_INVALID':
      return _classPairReasonAr(it);
    case 'CLASS_DOUBLE_INVALID':
      return _classDoubleReasonAr(it);
    case 'NO_SYNC_INVALID':
      return _noSyncReasonAr(it);
    case 'NO_SYNC_IMPOSSIBLE':
      return { desc: '«' + CONSTANTS.CONSTRAINTS_SHEET.RT.NO_SYNC + '» صلبٌ في كلّ الحصص ونصابا المعلّمَين ' +
                     it.loadA + ' + ' + it.loadB + ' = ' + (it.loadA + it.loadB) + ' أكثر من خانات الأسبوع (' +
                     it.slots + ') — لا يتّسع الأسبوع لدروسهما منفصلةً',
               fix:  'ضيّق «القيمة» إلى الحصص التي تهمّ فعلًا (كـ«7»)، أو اجعله «' +
                     CONSTANTS.CONSTRAINTS_SHEET.ENFORCEMENT_LEVELS[1] + '».' };
    case 'DEPT_MEET_COUNT_EMPTY':
      return { desc: 'صفّ «' + CONSTANTS.CONSTRAINTS_SHEET.RT.DEPT_MEET_COUNT + '» خانة قيمته فارغة — ' +
                     'كان يُقرأ صفرًا فيبقى القسم بلا اجتماعٍ صامتًا',
               fix:  'اكتب في «القيمة» عدد اجتماعات القسم (0 = لا اجتماع)، أو اجعل «مفعَّل» = «لا».' };
    case 'HEADS_MEETING_ON_BLOCKED':
      return { desc: 'رئيس القسم محجوب الحضور في موعد اجتماع رؤساء الأقسام (' +
                     CONSTANTS.WEEK_DAYS[it.day] + ' / الحصّة ' + (it.period + 1) + ') — لن يُوضع له الاجتماع',
               fix:  'ارفع الحجب عن هذه الخانة في ورقة القيود، أو غيّر موعد اجتماع رؤساء الأقسام في الإعدادات.' };
    case 'ASSIGNMENT_UNKNOWN_CLASS':
      return { desc: 'الصفّ «' + it.target + '» في ورقة التوزيع وليس في ورقة الصفوف',
               fix:  'إن أُلغي الصفّ فامسح صفّه في «التوزيع» (المحتوى لا الصفّ)؛ وإلّا صحّح اسمه ليطابق ورقة الصفوف.' };
    case 'MISSING_ASSIGNMENT':
      return { desc: 'مادّة «' + (CONSTANTS.SUBJECTS[it.subjectKey] ? CONSTANTS.SUBJECTS[it.subjectKey].name : it.subjectKey) +
                     '» للصفّ ' + it.target + ' فيها ' + it.periods + ' حصّة ولا معلّم لها في «التوزيع» — ستختفي حصصها صامتة',
               fix:  'اختر المعلّم في خليّة المادّة بورقة التوزيع (الخليّة الورديّة)، أو اجعل حصصها 0 في «المواد».' };
    case 'LAB_DEMAND_EXCEEDS_CAPACITY':
      if (it.invalidCapacity) {
        return { desc: 'سعة المختبر «' + it.rawCapacity + '» ليست عددًا — فلا حدّ له في المحرّك',
                 fix:  'اكتب السعة رقمًا (1، 2…) بالأرقام اللاتينيّة في ورقة القيود.' };
      }
      return { desc: 'الطلب ' + it.demand + ' حصّة يتجاوز السعة الإجماليّة ' +
                     it.threshold + ' (سعة ' + it.capacity + ' × ' + it.available + ')',
               fix:  'زِد سعة المختبر في ورقة القيود أو قلّل حصص المادّة.' };
    case 'CLASS_OVERLOAD':
      return { desc: 'خطّة الصفّ ' + it.demand + ' حصّة تتجاوز خانات شبكته ' +
                     it.available + ' — الفائض ' + (it.demand - it.available) +
                     ' حصّة يسقط بصمت بلا أثرٍ في تقرير الكسور',
               fix:  'راجِع «الوضع» في الإعدادات أوّلًا (الحضوري والأونلاين ' +
                     'يختلفان في عدد الحصص اليوميّة)، أو قلّل حصص الصفّ في ' +
                     'ورقة المواد.' };
    case 'SEVENTH_SUPPLY_SHORT':
      return { desc: 'لا معلّم مؤهّلًا للسابعة يوم ' + CONSTANTS.WEEK_DAYS[it.day] +
                     ' تحت السقوف الصلبة (مرشّحون ' + it.candidates + '؛ عرض المدرسة ' +
                     it.supplyFree + ' مجّانيّ / ' + it.supplyTotal + ' كلّيّ لـ' + it.demand + ' خانة)',
               fix:  'الكسر هنا حتميّ مهما وُزّع: أسنِد أحد صفوف هذا الصفّ لمعلّمٍ مؤهّل ' +
                     'للسابعة، أو ارفع سقف أحد معلّميه (تشخيص، لا يمنع التوليد).' };
    case 'SUPERVISOR_COVERAGE_DEFICIT':
      return { desc: 'عجز تغطية = ' + it.deficit + ' مع ' + it.supervisorCount + ' مشرفين',
               fix:  'أضِف مشرفًا للجناح أو خفّف نصاب مشرفيه (تشخيص، لا يمنع التوليد).' };
    case 'DAILY_COVERAGE_TEACHER_SATURATED':
      return { desc: (it.cause === 'FULL'
                        ? 'نصابه ' + it.requiredLoad + ' يتجاوز ' + it.fullDayLimit +
                          ' فيمتلئ يومٌ كامل بالضرورة'
                        : 'أزواجه الملزَمة بالتغطية (' + it.pairs + ') تطلب ' +
                          it.dailyNeed + ' حصّة يوميًّا وحصص اليوم ' + it.perDay) +
                     (it.cause === 'NEED+FULL'
                        ? ' — ومعها نصابه ' + it.requiredLoad + ' > ' + it.fullDayLimit : ''),
               fix:  'لا يُحَلّ بالتبديل بل بالتوزيع: خفّف نصابه، أو انقل أحد صفوفه ' +
                     'لمعلّم آخر، أو ارفع «أدنى نصابٍ أسبوعيّ لإلزام التغطية» ' +
                     '(تشخيص، لا يمنع التوليد).' };
    default:
      return { desc: '(نوع غير معروف)', fix: '' };
  }
}

function _formatFeasibilityReport(report) {
  const describe = _feasibilityDescribe;

  const lineOf = function (it) {
    const d = describe(it);
    const target = (it.target !== undefined) ? it.target : (it.wing || '');

    const loc = _feasibilityLocation(it);
    const rowPart = (loc && (loc.row || loc.cls)) ? (_feasibilityWhere(loc) + ' — ')
      : ((it.row !== undefined) ? ('صف ' + it.row + ' — ') : '');
    let line = '  • ' + rowPart + '[' + it.type + '] «' + target + '»: ' + d.desc + '\n';
    if (d.fix) line += '    الإرشاد: ' + d.fix + '\n';
    return line;
  };

  const s = report.summary;
  let body = '=== فحص جدوى الجدول ===\n';
  body += (s.canProceed ? 'الحكم: مرّت ✓\n' : 'الحكم: أوقِف ✗\n');
  body += 'أخطاء بيانات (تمنع): ' + s.blockingCount +
          ' | ملاحظات بنيويّة: ' + s.structuralCount + '\n';

  body += '\n▸ أخطاء البيانات (يجب إصلاحها):\n';
  if (report.blocking.length === 0) {
    body += '  لا شيء ✓\n';
  } else {
    for (let i = 0; i < report.blocking.length; i++) body += lineOf(report.blocking[i]);
  }

  body += '\n▸ ملاحظات بنيويّة (تُبلَّغ فقط):\n';
  if (report.structural.length === 0) {
    body += '  لا شيء ✓\n';
  } else {
    for (let i = 0; i < report.structural.length; i++) body += lineOf(report.structural[i]);
  }

  body += '=== انتهى ===';
  return body;
}
