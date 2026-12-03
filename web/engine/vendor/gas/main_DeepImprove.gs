

const DEEP_IMPROVE = {
  PFX:              'DEEP_IMPROVE_',
  ROUND_BUDGET_MS:  200000,
  MAX_ROUNDS:       6,
  MIN_GAIN:         40,
  T0_SCHEDULE:      [120, 60, 40, 30, 25, 20],
  TRIGGER_DELAY_MS: 30000,
  REPORT_SHEET:     '_DeepImproveReport',
  CONTINUE_FN:      'deepImproveContinue',
  FINALIZE_FN:      'deepImproveFinalize',

  STALE_MS:         7 * 60 * 1000,
};

function deepImproveRunningInfo() {
  const P = PropertiesService.getScriptProperties();
  const K = DEEP_IMPROVE.PFX;
  const act = P.getProperty(K + 'ACTIVE');
  if (!act) return null;
  const beat = Number(P.getProperty(K + 'BEAT') || act);
  const pending = _deepImproveTriggerCount() > 0;
  if (!pending && Date.now() - beat > DEEP_IMPROVE.STALE_MS) {
    Logger.log('⚡ تحسين عميق: راية «جارٍ» عالقة بلا مشغّلٍ ولا نبضة — فُكّت.');
    _deepImproveClearActive();
    return null;
  }
  return { round: Number(P.getProperty(K + 'ROUND') || '0'),
           stop: P.getProperty(K + 'STOP') === '1',
           finale: P.getProperty(K + 'PHASE') === 'FINALE' };
}

function _deepImproveBlocks(title) {
  const info = deepImproveRunningInfo();
  if (!info) return false;
  const where = info.finale ? 'يُكتب الختام الآن (تُعاد الأوراق البشريّة)'
    : info.stop ? 'أُوقف، والجولة الجارية تُكمل ثمّ يُكتب الختام'

    : ('الجولة ' + Math.min(info.round + 1, DEEP_IMPROVE.MAX_ROUNDS) + ' من ' + DEEP_IMPROVE.MAX_ROUNDS);
  const msg = '⚡ التحسين العميق جارٍ — ' + where + '.\n\n' +
    'لا يُتاح «' + title + '» حتّى ينتهي، وإلّا كتبت الجولة التالية فوق عملك.\n\n' +
    (info.stop || info.finale
      ? 'انتظر دقائق معدودة حتّى يظهر سطر «ختام» في ' + DEEP_IMPROVE.REPORT_SHEET + '.'
      : 'لإنهائه الآن اضغط «⏹ إيقاف التحسين العميق»، ثمّ انتظر سطر «ختام» في ' +
        DEEP_IMPROVE.REPORT_SHEET + '.');
  Logger.log('⛔ ' + title + ': ' + msg.replace(/\n+/g, ' '));
  try { SpreadsheetApp.getUi().alert('⚡ التحسين العميق جارٍ', msg, SpreadsheetApp.getUi().ButtonSet.OK); }
  catch (e) {   }
  return true;
}

function _deepImproveSetActive() {
  const P = PropertiesService.getScriptProperties();
  const now = String(Date.now());
  P.setProperty(DEEP_IMPROVE.PFX + 'ACTIVE', now);
  P.setProperty(DEEP_IMPROVE.PFX + 'BEAT', now);
}

function _deepImproveBeat(phase) {
  const P = PropertiesService.getScriptProperties();
  P.setProperty(DEEP_IMPROVE.PFX + 'BEAT', String(Date.now()));
  P.setProperty(DEEP_IMPROVE.PFX + 'PHASE', phase);
}

function _deepImproveClearActive() {
  const P = PropertiesService.getScriptProperties();
  P.deleteProperty(DEEP_IMPROVE.PFX + 'ACTIVE');
  P.deleteProperty(DEEP_IMPROVE.PFX + 'BEAT');
  P.deleteProperty(DEEP_IMPROVE.PFX + 'PHASE');
}

function deepImprove_Menu() {
  const ui = SpreadsheetApp.getUi();
  const T = CONSTANTS.UI_TEXT.DIALOG_TITLES;
  if (_deepImproveBlocks('⚡ تحسين عميق')) return;
  try {
    const go = ui.alert('⚡ تحسين عميق',
      'يقرأ الجدول الحاليّ من _ScheduleData ويحسّنه بالتلدين المحاكي (دالّة هدفٍ ' +
      'تشمل الكسور والفجوات والثلاثيّات، وقواعد السابعة لا تُكسر بأيّ ثمن).\n\n' +
      '• الجولة الأولى الآن (~' + Math.round(DEEP_IMPROVE.ROUND_BUDGET_MS / 60000) +
      ' دقائق، الحوار ينتظرها)، ثمّ جولاتٌ تالية تلقائيًّا في الخلفيّة حتّى ' +
      DEEP_IMPROVE.MAX_ROUNDS + ' جولات أو حتّى يتضاءل المكسب أو تضغط «⏹ إيقاف».\n' +
      '• يُكتب الأفضل فقط — الجدول لا يسوء.\n' +
      '• التبديلات اليدويّة في «سجل التبديلات» يُمحى أثرها كما في التوليد.\n' +
      '• الأوراق البشريّة تُعاد في تنفيذٍ ختاميّ بعد آخر جولة (تابع ' +
      DEEP_IMPROVE.REPORT_SHEET + ').\n\nهل تريد المتابعة؟',
      ui.ButtonSet.YES_NO);
    if (go !== ui.Button.YES) {
      ui.alert(T.WARNING, 'أُلغي. لم يتغيّر شيء.', ui.ButtonSet.OK);
      return;
    }
    _deepImproveResetState();
    _deepImproveDeleteTriggers();
    _deepImproveSetActive();
    const out = _deepImproveExecute(true);
    if (!out.ran) {
      _deepImproveClearActive();
      ui.alert('⚡ تحسين عميق', 'لم تُشغَّل الجولة: ' + out.reason, ui.ButtonSet.OK);
      return;
    }
    const r = out.res;
    ui.alert('⚡ تحسين عميق — الجولة ' + out.round,
      'الهدف الموحَّد: ' + r.start.total + ' ← ' + r.best.total + ' (مكسب ' + out.gain + ')\n' +
      'الكسور: ' + r.start.breaks + ' ← ' + r.best.breaks + '\n' +
      'الناعم (فجوات/ثلاثيّات/أوائل): ' + r.start.soft + ' ← ' + r.best.soft + '\n' +
      'حركات مجرَّبة: ' + r.iters + '، مقبولة: ' + r.accepted + '، مرفوضة بحارس السابعة: ' + r.hardRejected + '\n' +
      (out.written > 0 ? 'كُتب في _ScheduleData (' + out.written + ' صفًّا).\n' : 'لا تحسّن — لم يُكتب شيء.\n') +
      (out.continueMore
        ? '\nجولةٌ تالية مجدولة تلقائيًّا بعد ' + Math.round(DEEP_IMPROVE.TRIGGER_DELAY_MS / 1000) +
          ' ثانية. تابع ' + DEEP_IMPROVE.REPORT_SHEET + '، أو اضغط «⏹ إيقاف».'

        : '\nلا جولة تالية (' + out.stopReason + ').' +
          (isOutputsStale()
            ? '\n⚠ الأوراق البشريّة بائتة: ختامٌ مجدول بعد ' +
              Math.round(DEEP_IMPROVE.TRIGGER_DELAY_MS / 1000) + ' ثانية. إن لم يظهر سطر ' +
              '«ختام» في ' + DEEP_IMPROVE.REPORT_SHEET + ' خلال دقيقتين فشغّل ' +
              '«🔄 تحديث المخرجات (بلا توليد)» بنفسك.'
            : '\nالأوراق البشريّة مطابقة للجدول — لا ختام يلزم.')),
      ui.ButtonSet.OK);
  } catch (e) {
    _deepImproveDeleteTriggers();
    _deepImproveClearActive();
    ui.alert(T.ERROR, 'فشل التحسين العميق: ' + e.message, ui.ButtonSet.OK);
  }
}

function deepImproveStop_Menu() {
  const ui = SpreadsheetApp.getUi();
  PropertiesService.getScriptProperties().setProperty(DEEP_IMPROVE.PFX + 'STOP', '1');
  const n = _deepImproveDeleteTriggers();
  const lock = LockService.getScriptLock();
  const idle = lock.tryLock(0);
  if (idle) {
    lock.releaseLock();
    _deepImproveClearActive();
    _deepImproveResetState();
    ui.alert('⏹ إيقاف التحسين العميق',
      'توقّف التحسين (حُذف ' + n + ' مشغّل)، ولا جولة جارية — فالأزرار متاحةٌ الآن.\n' +
      (isOutputsStale()
        ? '⚠ الأوراق البشريّة متخلّفة عن آخر جولة: شغّل «🔄 تحديث المخرجات (بلا توليد)».'
        : 'الأوراق البشريّة مطابقة للجدول.'),
      ui.ButtonSet.OK);
    return;
  }
  ui.alert('⏹ إيقاف التحسين العميق',
    'رُفع علم الإيقاف وحُذف ' + n + ' مشغّل. جولةٌ جارية الآن: ستُكمل وتحفظ أفضلها ' +
    '(دقائق معدودة)، ثمّ يُكتب الختام وحده.\n\n' +
    'الأزرار التي تمسّ الجدول تبقى مقفلة حتّى يظهر سطر «ختام» في ' +
    DEEP_IMPROVE.REPORT_SHEET + '.',
    ui.ButtonSet.OK);
}

function deepImproveContinue() {
  try {
    _deepImproveExecute(false);
  } catch (e) {
    Logger.log('⚡ تحسين عميق (مشغّل): فشلت الجولة — ' + e.message);
    _deepImproveDeleteTriggers();
    _deepImproveClearActive();
  }
}

function deepImproveFinalize() {
  _deepImproveDeleteTriggers();

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(60000)) {
    Logger.log('⚡ تحسين عميق (ختام): القفل مشغول — أُعيدت جدولة الختام.');
    try {
      ScriptApp.newTrigger(DEEP_IMPROVE.FINALIZE_FN).timeBased()
        .after(DEEP_IMPROVE.TRIGGER_DELAY_MS).create();
    } catch (trigErr) {
      Logger.log('⚡ تحسين عميق (ختام): تعذّرت إعادة الجدولة — ' + trigErr.message);
      _deepImproveClearActive();
    }
    return;
  }
  _deepImproveBeat('FINALE');
  try {
    const r = _rebuildHumanOutputs({ rebuildBreakReport: true });
    Logger.log('⚡ تحسين عميق (ختام): ' + (r.ran ? ('أُعيدت ' + r.done.length + ' ورقة، فشلت ' +
      r.failed.length + '، ' + r.seconds + ' ث') : r.reason));

    const okNote = 'أُعيدت الأوراق البشريّة (' + r.done.length + ')' +
      (r.failed.length > 0 ? ' ⚠ وفشلت ' + r.failed.length + ': ' + r.failed.join('؛ ') +
        ' — شغّل «🔄 تحديث المخرجات»' : '');
    _deepImproveAppendReportLine(['—', _deepImproveStamp(), 'ختام', '', '', '', '', '', '', '', '', '', '',
      r.ran ? (r.seconds + ' ث') : '', r.ran ? okNote : r.reason]);
  } catch (e) {
    Logger.log('⚡ تحسين عميق (ختام): فشل تحديث المخرجات — ' + e.message +
      ' — شغّل «🔄 تحديث المخرجات» يدويًّا.');

    try {
      _deepImproveAppendReportLine(['—', _deepImproveStamp(), 'ختام', '', '', '', '', '', '', '', '', '', '',
        '', '⚠ فشل الختام: ' + e.message + ' — شغّل «🔄 تحديث المخرجات» يدويًّا']);
    } catch (logErr) {
      Logger.log('⚡ تحسين عميق (ختام): تعذّرت كتابة سطر الفشل — ' + logErr.message);
    }
  }
  _deepImproveResetState();
  lock.releaseLock();
}

function _deepImproveExecute(fromMenu) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    Logger.log('⚡ تحسين عميق: تنفيذٌ آخر يحمل القفل — تُتخطّى هذه الجولة.');
    return { ran: false, reason: 'تنفيذٌ آخر جارٍ (توليد أو جولة). أعد المحاولة بعد انتهائه.' };
  }
  try {
    const P = PropertiesService.getScriptProperties();
    const K = DEEP_IMPROVE.PFX;
    if (P.getProperty(K + 'STOP') === '1') {
      _deepImproveDeleteTriggers();
      _deepImproveClearActive();
      return { ran: false, reason: 'علم الإيقاف مرفوع. اضغط «⚡ تحسين عميق» من جديد للبدء.' };
    }
    const round = Number(P.getProperty(K + 'ROUND') || '0') + 1;
    _deepImproveBeat('ROUND');
    let seedBase = Number(P.getProperty(K + 'SEED') || '0');
    if (!seedBase) { seedBase = (Date.now() % 1000000) || 1; P.setProperty(K + 'SEED', String(seedBase)); }

    const model = loadScheduleData();
    const hyd = hydrateStateFromScheduleData(model);
    const state = hyd.state;
    const ctx = _buildBuilderContext(model, state);
    applyTeacherBlocks(state, ctx.teacherBlocks);
    _attachRepairMaps(model, state, ctx);

    const sched = DEEP_IMPROVE.T0_SCHEDULE;
    const T0 = sched[Math.min(round - 1, sched.length - 1)];
    const sheetBudget = (ctx.weights && typeof ctx.weights.TIME_BUDGET_MS === 'number')
      ? ctx.weights.TIME_BUDGET_MS : DEEP_IMPROVE.ROUND_BUDGET_MS;
    const budget = Math.min(DEEP_IMPROVE.ROUND_BUDGET_MS, sheetBudget);
    const res = deepImproveRound(state, ctx, { seed: seedBase + round, timeBudgetMs: budget, t0: T0 });
    const gain = res.start.total - res.best.total;

    let written = 0;
    if (gain > 0) {
      const breakExceptions = _repairedBreakExceptions(state, ctx);
      written = writeScheduleData(state, breakExceptions, model);

      _markOutputsStale();

      try {
        const recs = _enumerateBreakRecords(state, ctx);
        const old = readBreakBaseline();
        for (let i = 0; i < old.rows.length; i++) {
          if (old.rows[i].type === 'SUPERVISOR_DEFICIT') recs.push(old.rows[i]);
        }
        writeBreakBaseline(recs, _deepImproveStamp());
      } catch (bbErr) {
        Logger.log('⚡ تحسين عميق: تعذّرت كتابة خطّ الأساس — ' + bbErr.message);
      }
      P.setProperty(K + 'WRITTEN', String(Number(P.getProperty(K + 'WRITTEN') || '0') + 1));
    }
    P.setProperty(K + 'ROUND', String(round));

    let stopReason = '';
    if (P.getProperty(K + 'STOP') === '1') stopReason = 'أُوقف يدويًّا';
    else if (gain < DEEP_IMPROVE.MIN_GAIN) stopReason = 'المكسب ' + gain + ' دون الحدّ ' + DEEP_IMPROVE.MIN_GAIN;
    else if (round >= DEEP_IMPROVE.MAX_ROUNDS) stopReason = 'بلغ أقصى الجولات ' + DEEP_IMPROVE.MAX_ROUNDS;
    const continueMore = (stopReason === '');

    _deepImproveDeleteTriggers();
    const wroteThisSession = Number(P.getProperty(K + 'WRITTEN') || '0') > 0;
    const needsFinale = wroteThisSession || isOutputsStale();
    let note;
    if (continueMore) {
      try {
        ScriptApp.newTrigger(DEEP_IMPROVE.CONTINUE_FN).timeBased()
          .after(DEEP_IMPROVE.TRIGGER_DELAY_MS).create();
        note = 'جولة تالية مجدولة';
      } catch (trigErr) {
        note = '⚠ تعذّرت جدولة الجولة التالية (' + trigErr.message +
          ') — اضغط «⚡ تحسين عميق» من جديد';
        _deepImproveClearActive();
        Logger.log('⚡ تحسين عميق: فشل إنشاء مشغّل الاستمرار — ' + trigErr.message);
      }
    } else if (needsFinale) {
      try {
        ScriptApp.newTrigger(DEEP_IMPROVE.FINALIZE_FN).timeBased()
          .after(DEEP_IMPROVE.TRIGGER_DELAY_MS).create();
        note = 'توقّف: ' + stopReason + ' — ختامٌ مجدول';
      } catch (trigErr) {
        note = 'توقّف: ' + stopReason + ' — ⚠ تعذّرت جدولة الختام (' +
          trigErr.message + ') — شغّل «🔄 تحديث المخرجات» يدويًّا';
        _deepImproveClearActive();
        Logger.log('⚡ تحسين عميق: فشل إنشاء مشغّل الختام — ' + trigErr.message);
      }
    } else {
      _deepImproveResetState();
      note = 'توقّف: ' + stopReason + ' — لا ختام (لم يُكتب جديد، فالأوراق البشريّة مطابقة)';
    }

    _deepImproveAppendReportLine([
      round, _deepImproveStamp(), T0, seedBase + round,
      res.start.total, res.best.total, gain,
      res.start.breaks + ' ← ' + res.best.breaks,
      res.start.soft + ' ← ' + res.best.soft,
      res.iters, res.accepted, res.hardRejected,
      Math.round(res.elapsedMs / 1000) + ' ث', written, note,
    ]);

    Logger.log('⚡ تحسين عميق — الجولة ' + round + ': ' + res.start.total + ' ← ' + res.best.total +
      ' (كسور ' + res.best.breaks + ' + ناعم ' + res.best.soft + ')، حركات ' + res.iters +
      '، مقبولة ' + res.accepted + '، كُتب=' + written + '، ' + (continueMore ? 'تستمرّ' : stopReason));
    return { ran: true, round: round, res: res, gain: gain, written: written,
             continueMore: continueMore, stopReason: stopReason };
  } finally {
    lock.releaseLock();
  }
}

function _deepImproveStamp() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
}

function _deepImproveResetState() {
  const P = PropertiesService.getScriptProperties();
  const K = DEEP_IMPROVE.PFX;
  P.deleteProperty(K + 'STOP');
  P.deleteProperty(K + 'ROUND');
  P.deleteProperty(K + 'SEED');
  P.deleteProperty(K + 'WRITTEN');
  _deepImproveClearActive();
}

function _deepImproveTriggerCount() {
  const triggers = ScriptApp.getProjectTriggers();
  let n = 0;
  for (let i = 0; i < triggers.length; i++) {
    const fn = triggers[i].getHandlerFunction();
    if (fn === DEEP_IMPROVE.CONTINUE_FN || fn === DEEP_IMPROVE.FINALIZE_FN) n++;
  }
  return n;
}

function _deepImproveDeleteTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  let n = 0;
  for (let i = 0; i < triggers.length; i++) {
    const fn = triggers[i].getHandlerFunction();
    if (fn === DEEP_IMPROVE.CONTINUE_FN || fn === DEEP_IMPROVE.FINALIZE_FN) {
      ScriptApp.deleteTrigger(triggers[i]);
      n++;
    }
  }
  return n;
}

function _deepImproveAppendReportLine(values) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(DEEP_IMPROVE.REPORT_SHEET);
  const HEADER = ['الجولة', 'الوقت', 'T0', 'البذرة', 'الهدف قبل', 'الهدف بعد', 'المكسب',
    'الكسور قبل ← بعد', 'الناعم قبل ← بعد', 'حركات', 'مقبولة', 'مرفوضة (حارس السابعة)',
    'الزمن', 'صفوف مكتوبة', 'الحالة'];
  if (!sheet) {
    sheet = ss.insertSheet(DEEP_IMPROVE.REPORT_SHEET);
    sheet.setRightToLeft(true);
    sheet.getRange(1, 1, 1, HEADER.length).setValues([HEADER]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  const row = values.slice();
  while (row.length < HEADER.length) row.push('');
  sheet.appendRow(row);
}
