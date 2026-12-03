

function getFieldRegistry() {
  const SN  = CONSTANTS.SETTING_NAMES;
  const CS  = CONSTANTS.CONSTRAINTS_SHEET;
  const P   = CS.PARAM_NAMES;
  const PC  = CONSTANTS.PREFERENCES_SHEET.COLUMNS;
  const YN  = CONSTANTS.YES_NO;
  const YES = CONSTANTS.YES;
  const NA  = CONSTANTS.NOT_APPLICABLE;
  const MODES = [CONSTANTS.MODES.IN_PERSON, CONSTANTS.MODES.ONLINE];
  const WEEK  = CONSTANTS.WEEK_DAYS;
  const ROUND = CS.ROUNDING_VOCAB;
  const BW    = CONSTANTS.BREAK_WEIGHTS;

  const F = [];
  const add = function (o) { F.push(o); };

  add({ key:'CURRENT_MODE', sheet:'SETTINGS', section:'MODE', label:SN.CURRENT_MODE,
        layout:'MODE', type:'enum', domain:MODES, seed:CONSTANTS.MODES.IN_PERSON,
        seedOnline:NA, status:'LIVE',
        consumer:'config_SchoolSettings.js getCurrentMode / getSetting', note:'' });

  add({ key:'PERIODS_PER_DAY', sheet:'SETTINGS', section:'SCHEDULE', label:SN.PERIODS_PER_DAY,
        layout:'MODE_PAIR', type:'int', domain:{min:1,max:8}, seed:7, seedOnline:5, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js:357 (lastIdx=periods-1) + كامل حلقات الشبكة', note:'' });
  add({ key:'DAYS_PER_WEEK', sheet:'SETTINGS', section:'SCHEDULE', label:SN.DAYS_PER_WEEK,
        layout:'MODE_PAIR', type:'int', domain:{min:1,max:7}, seed:5, seedOnline:5, status:'LIVE',
        consumer:'algo_RepairEngine.js:387 (ctx.days) + كامل حلقات الأيّام', note:'' });

  add({ key:'FIRST_BREAK_AFTER', sheet:'SETTINGS', section:'SCHEDULE', label:SN.FIRST_BREAK_AFTER,
        layout:'MODE_PAIR', type:'int', domain:{min:0,max:8}, seed:3, seedOnline:0, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js:1255 _recessBoundaries', note:'' });

  add({ key:'SECOND_BREAK_AFTER', sheet:'SETTINGS', section:'SCHEDULE', label:SN.SECOND_BREAK_AFTER,
        layout:'MODE_PAIR', type:'int', domain:{min:0,max:8}, seed:5, seedOnline:0, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js:1258 _recessBoundaries / :1139 (الحصّة السادسة لرئيس القسم)', note:'' });
  add({ key:'PERIOD_DURATION', sheet:'SETTINGS', section:'SCHEDULE', label:SN.PERIOD_DURATION,
        layout:'MODE_PAIR', type:'int', domain:{min:1,max:120}, seed:45, seedOnline:40, status:'PLANNED',
        consumer:'', note:'مدّة الحصّة لا يقرؤها المحرّك (لا getter ولا مستهلك) — عرضٌ فقط.' });

  add({ key:'MEETING_DEPT_HEADS_ENABLED', sheet:'SETTINGS', section:'MEETINGS', label:SN.MEETING_DEPT_HEADS_ENABLED,
        layout:'MODE_PAIR', type:'bool_ar', domain:YN, seed:YES, seedOnline:CONSTANTS.NO, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js:396 _placeMeetingsPhase', note:'' });
  add({ key:'MEETING_DEPT_HEADS_DAY', sheet:'SETTINGS', section:'MEETINGS', label:SN.MEETING_DEPT_HEADS_DAY,
        layout:'MODE_PAIR', type:'enum', domain:WEEK, seed:'الإثنين', seedOnline:NA, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js:397 _placeMeetingsPhase', note:'' });
  add({ key:'MEETING_DEPT_HEADS_PERIOD', sheet:'SETTINGS', section:'MEETINGS', label:SN.MEETING_DEPT_HEADS_PERIOD,
        layout:'MODE_PAIR', type:'int', domain:{min:1,max:8}, seed:2, seedOnline:NA, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js:398-399 _placeMeetingsPhase', note:'' });
  add({ key:'MEETING_DEPT_ENABLED', sheet:'SETTINGS', section:'MEETINGS', label:SN.MEETING_DEPT_ENABLED,
        layout:'MODE_PAIR', type:'bool_ar', domain:YN, seed:YES, seedOnline:CONSTANTS.NO, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js:421 _placeMeetingsPhase', note:'' });
  add({ key:'MEETING_DEPT_BLOCKED', sheet:'SETTINGS', section:'MEETINGS', label:SN.MEETING_DEPT_BLOCKED,
        layout:'MODE_PAIR', type:'text', domain:null, seed:'الأولى، الأخيرة', seedOnline:NA, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js:424 (blockedSet)', note:'' });
  add({ key:'MEETING_GAP_WEIGHT', sheet:'SETTINGS', section:'MEETINGS', label:SN.MEETING_GAP_WEIGHT,
        layout:'MODE_PAIR', type:'number', domain:{min:0,max:100000}, seed:100, seedOnline:NA, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js _meetingCandidateScore (عبر settings.deptMeeting.gapWeight)',
        note:'وزن انحراف الفجوة بين اجتماعَي القسم عن يومين. 0 = إطفاء القاعدة.' });

  add({ key:'GOVT_DAY_ENABLED', sheet:'SETTINGS', section:'GOVT', label:SN.GOVT_DAY_ENABLED,
        layout:'MODE_PAIR', type:'bool_ar', domain:YN, seed:YES, seedOnline:CONSTANTS.NO, status:'LIVE',
        consumer:'algo_RepairEngine.js:331 _govtLightDayPenalty', note:'' });
  add({ key:'GOVT_DAY_OPTIMAL_END', sheet:'SETTINGS', section:'GOVT', label:SN.GOVT_DAY_OPTIMAL_END,
        layout:'MODE_PAIR', type:'int', domain:{min:1,max:8}, seed:3, seedOnline:NA, status:'LIVE',
        consumer:'algo_RepairEngine.js:333 _govtLightDayPenalty', note:'' });
  add({ key:'GOVT_DAY_MAX_END', sheet:'SETTINGS', section:'GOVT', label:SN.GOVT_DAY_MAX_END,
        layout:'MODE_PAIR', type:'int', domain:{min:1,max:8}, seed:4, seedOnline:NA, status:'LIVE',
        consumer:'algo_RepairEngine.js:334 _govtLightDayPenalty', note:'' });
  add({ key:'GOVT_DAY_W_HARD', sheet:'SETTINGS', section:'GOVT', label:SN.GOVT_DAY_W_HARD,
        layout:'MODE_PAIR', type:'number', domain:{min:0,max:100000}, seed:200, seedOnline:NA, status:'LIVE',
        consumer:'algo_RepairEngine.js:335 _govtLightDayPenalty (عبر ScheduleBuilder:337)', note:'' });
  add({ key:'GOVT_DAY_W_SOFT', sheet:'SETTINGS', section:'GOVT', label:SN.GOVT_DAY_W_SOFT,
        layout:'MODE_PAIR', type:'number', domain:{min:0,max:100000}, seed:25, seedOnline:NA, status:'LIVE',
        consumer:'algo_RepairEngine.js:334 _govtLightDayPenalty (عبر ScheduleBuilder:338)', note:'' });

  add({ key:'DAY_BALANCE_ENABLED', sheet:'SETTINGS', section:'DAY_BALANCE', label:SN.DAY_BALANCE_ENABLED,
        layout:'MODE_PAIR', type:'bool_ar', domain:YN, seed:YES, seedOnline:CONSTANTS.NO, status:'LIVE',
        consumer:'algo_RepairEngine.js:406 _dayBalancePenalty / algo_ScheduleBuilder.js:1116', note:'' });
  add({ key:'DAY_BALANCE_W_HARD', sheet:'SETTINGS', section:'DAY_BALANCE', label:SN.DAY_BALANCE_W_HARD,
        layout:'MODE_PAIR', type:'number', domain:{min:0,max:100000}, seed:150, seedOnline:NA, status:'LIVE',
        consumer:'algo_RepairEngine.js:411 _dayBalancePenalty', note:'' });
  add({ key:'DAY_BALANCE_W_SOFT', sheet:'SETTINGS', section:'DAY_BALANCE', label:SN.DAY_BALANCE_W_SOFT,
        layout:'MODE_PAIR', type:'number', domain:{min:0,max:100000}, seed:20, seedOnline:NA, status:'LIVE',
        consumer:'algo_RepairEngine.js:410 _dayBalancePenalty', note:'' });

  add({ key:'DAY_BALANCE_W_BUILDER', sheet:'SETTINGS', section:'DAY_BALANCE', label:SN.DAY_BALANCE_W_BUILDER,
        layout:'MODE_PAIR', type:'number', domain:{min:0,max:100000}, seed:20, seedOnline:NA, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js:1118 _softScore (wBuilder)', note:'' });

  add({ key:'DAY_BALANCE_OK_SPREAD', sheet:'SETTINGS', section:'DAY_BALANCE', label:SN.DAY_BALANCE_OK_SPREAD,
        layout:'MODE_PAIR', type:'int', domain:{min:0,max:8}, seed:1, seedOnline:NA, status:'LIVE',
        consumer:'algo_RepairEngine.js:409/985/1419/2004 (ctx.dayBalance.okSpread)', note:'' });
  add({ key:'DAY_BALANCE_SOFT_SPREAD', sheet:'SETTINGS', section:'DAY_BALANCE', label:SN.DAY_BALANCE_SOFT_SPREAD,
        layout:'MODE_PAIR', type:'int', domain:{min:1,max:8}, seed:2, seedOnline:NA, status:'LIVE',
        consumer:'algo_RepairEngine.js:410/986/1420/2006 (ctx.dayBalance.softSpread)', note:'' });

  add({ key:'REPORT_RED_ALERT', sheet:'SETTINGS', section:'REPORT', label:SN.REPORT_RED_ALERT,
        layout:'REPORT', type:'int', domain:{min:0,max:100}, seed:30, seedOnline:null, status:'PLANNED',
        consumer:'', note:'عتبات التقرير تُحمَّل (DataLoader:91) ولا تُستهلك — لا تقرير إرضاء فعّال بعد.' });
  add({ key:'REPORT_MIN_SATISFACTION', sheet:'SETTINGS', section:'REPORT', label:SN.REPORT_MIN_SATISFACTION,
        layout:'REPORT', type:'int', domain:{min:0,max:100}, seed:70, seedOnline:null, status:'PLANNED',
        consumer:'', note:'عتبات التقرير تُحمَّل ولا تُستهلك بعد.' });
  add({ key:'REPORT_IDEAL_SATISFACTION', sheet:'SETTINGS', section:'REPORT', label:SN.REPORT_IDEAL_SATISFACTION,
        layout:'REPORT', type:'int', domain:{min:0,max:100}, seed:85, seedOnline:null, status:'PLANNED',
        consumer:'', note:'عتبات التقرير تُحمَّل ولا تُستهلك بعد.' });

  add({ key:'LAST_DESIRED_MAX', sheet:'CONSTRAINTS', section:'PARAMS', group:'قيود الحصة الأخيرة',
        label:P.LAST_DESIRED_MAX, layout:'SINGLE', type:'int', domain:{min:0,max:8}, seed:1, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js:1076', note:'' });
  add({ key:'LAST_ALLOWED_MAX', sheet:'CONSTRAINTS', section:'PARAMS', group:'قيود الحصة الأخيرة',
        label:P.LAST_ALLOWED_MAX, layout:'SINGLE', type:'int', domain:{min:0,max:8}, seed:2, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js:1073', note:'' });

  add({ key:'LAST_HARD_MAX', sheet:'CONSTRAINTS', section:'PARAMS', group:'قيود الحصة الأخيرة',
        label:P.LAST_HARD_MAX, layout:'SINGLE', type:'int', domain:{min:0,max:8}, seed:2, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js:1071 / algo_RepairEngine.js:608', note:'' });
  add({ key:'LAST_SUPERVISOR_MAX', sheet:'CONSTRAINTS', section:'PARAMS', group:'قيود الحصة الأخيرة',
        label:P.LAST_SUPERVISOR_MAX, layout:'SINGLE', type:'int', domain:{min:0,max:8}, seed:1, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js:1082', note:'' });
  add({ key:'LAST_PREFER_DIFFERENT', sheet:'CONSTRAINTS', section:'PARAMS', group:'قيود الحصة الأخيرة',
        label:P.LAST_PREFER_DIFFERENT, layout:'SINGLE', type:'bool_ar', domain:YN, seed:CONSTANTS.NO, status:'LIVE',
        consumer:'ctx.lastPreferDifferent (builder:434) → algo_RepairEngine.js:451 _lastSameClassPenalty (الدلتا:690 · إعادة البناء:1056 · الترسية:2139)',
        note:'البذرة «لا» = السلوك الحاليّ (لا حساب ولا قراءة وزن)؛ «نعم» كسرٌ ناعم تصاعديّ BROKEN_LAST_SAME_CLASS_SOFT في طبقة الإصلاح.' });

  add({ key:'FIRST_MAX_PERCENTAGE', sheet:'CONSTRAINTS', section:'PARAMS', group:'قيود الحصة الأولى',
        label:P.FIRST_MAX_PERCENTAGE, layout:'SINGLE', type:'number', domain:{min:0,max:1}, seed:0.12, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js:1101', note:'' });
  add({ key:'FIRST_ROUNDING_METHOD', sheet:'CONSTRAINTS', section:'PARAMS', group:'قيود الحصة الأولى',
        label:P.FIRST_ROUNDING_METHOD, layout:'SINGLE', type:'enum', domain:ROUND, seed:'قياسي', status:'LIVE',
        consumer:'ctx.params.firstRoundMethod (builder:353 _resolveFirstRounding) → algo_ScheduleBuilder.js:1182 _roundBy في _softScore',
        note:'قياسي=Math.round · لأعلى=Math.ceil · لأسفل=Math.floor — من مصدرٍ واحد؛ قيمة خارج القائمة ترمي (لا سقوط صامت).' });
  add({ key:'FIRST_HARD_MAX', sheet:'CONSTRAINTS', section:'PARAMS', group:'قيود الحصة الأولى',
        label:P.FIRST_HARD_MAX, layout:'SINGLE', type:'int', domain:{min:0,max:8}, seed:3, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js:1152 (ctx.params.firstHardMax) عبر :352 numParam', note:'' });
  add({ key:'FIRST_EXEMPT_CONSTRAINED', sheet:'CONSTRAINTS', section:'PARAMS', group:'قيود الحصة الأولى',
        label:P.FIRST_EXEMPT_CONSTRAINED, layout:'SINGLE', type:'bool_ar', domain:YN, seed:CONSTANTS.NO, status:'LIVE',
        consumer:'ctx.firstExemptConstrained (builder:431) → algo_ScheduleBuilder.js:1191 _softScore (إعفاء عقوبة تجاوز سقف الأولى)',
        note:'البذرة «لا» = السلوك الحاليّ (لا إعفاء)؛ «نعم» يُعفي كلّ فئةٍ غير «بلا قيود صلبة» من عقوبة تجاوز سقف الأولى.' });
  add({ key:'W_HOD_FIRST', sheet:'CONSTRAINTS', section:'PARAMS', group:'قيود الحصة الأولى',
        label:P.W_HOD_FIRST, layout:'SINGLE', type:'int', domain:{min:0,max:100000},
        seed:CONSTANTS.SCHEDULE_BUILDER.W_HOD_FIRST, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js:1125 _softScore (ctx.weights)', note:'' });

  add({ key:'W_HOD_FIRST_STEP', sheet:'CONSTRAINTS', section:'PARAMS', group:'قيود الحصة الأولى',
        label:'وزن كلّ حصّةٍ يتأخّر بها رئيس القسم عن الأولى', layout:'SINGLE', type:'int',
        domain:{min:0,max:100000}, seed:50, status:'LIVE',
        consumer:'algo_RepairEngine.js _hodFirstLagPenalty (الدلتا _localBreakPenalty · إعادة البناء _computeChangeableBreaks · السجلّ _enumerateBreakRecords · الترسية _brokenLessonCells · المَجَسّ _breakProbePlan)',
        note:'يُضاف إلى «وزن كسر: رئيس قسمٍ بلا حصّة أولى» عن كلّ خانةٍ حرّةٍ بعد الأولى المفوَّتة: الثانية = وزن الكسر، الثالثة = الكسر + هذا، السادسة = الكسر + 4 × هذا. 0 = الكسر ثنائيّ كما كان.' });

  add({ key:'W_FIRST_LAST_SAME_DAY', sheet:'CONSTRAINTS', section:'PARAMS', group:'قيود الأولى والأخيرة في يومٍ واحد',
        label:'وزن حصّةٍ أولى وأخيرة للمعلّم في يومٍ واحد', layout:'SINGLE', type:'int', domain:{min:0,max:100000},
        seed:100, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js _softScore (ctx.weights.W_FIRST_LAST_SAME_DAY) + algo_RepairEngine.js _firstLastSameDayPenalty (الدلتا _localBreakPenalty · إعادة البناء _computeChangeableBreaks · السجلّ _enumerateBreakRecords · الترسية _brokenLessonCells (ح) · المَجَسّ _breakProbePlan)',
        note:'وحدة الكسر (معلّم، يوم): كلّ يومٍ فيه للمعلّم حصّةٌ أولى وأخيرة معًا = كسرٌ واحد بهذا الوزن، في الباني والإصلاح معًا. 0 = القاعدة كأنّها غير موجودة.' });

  add({ key:'W_SEVENTH_PRIORITY_FIRST', sheet:'CONSTRAINTS', section:'PARAMS', group:'قيود الحصة الأخيرة',
        label:'وزن تفضيل أقسام الأولويّة لحمل الحصّة الأخيرة', layout:'SINGLE', type:'int', domain:{min:0,max:100000},
        seed:0, status:'LIVE',
        consumer:'algo_SeventhPlanner.js _seventhUnitCost (كلفة الوحدة الأولى في شبكة التدفّق)',
        note:'يُكلّف السابعة الأولى لمعلّمي الأقسام غير المرشَّحة فيقدّم المخطِّطُ معلّمي المواد غير الأكاديميّة عليهم — حتّى في سابعتهم الثانية. البذرة 0 (مطفأ) بالقياس: على نموذج ٥ سبتمبر تحمل أقسامُ الأولويّة 21 سابعةً من 90 بالقيمتين 0 و10 سواء (عرضها مستنفَد أصلًا: كتلةُ معلّمٍ نصابُه حصّتان تستهلك نصابه كلّه)، بينما تُكلّف 10 نحو 295 نقطة. اجعلها 10 إن رأيت في جدولك معلّم مادّةٍ غير أكاديميّة بسابعةٍ واحدة وهو قادر على ثانية، ثمّ قارن.' });

  const G_SHAPE = 'شكل يوم المعلّم';
  add({ key:'W_ADJACENT_PAIR', sheet:'CONSTRAINTS', section:'PARAMS', group:G_SHAPE,
        label:'وزن حصّتين متتاليتين للمعلّم (تفضيل الفجوة المفردة)', layout:'SINGLE',
        type:'int', domain:{min:0,max:100000}, seed:5, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js _softScore (_dayShapePenaltyFromShape) + algo_RepairEngine.js _dayShapePenalty (الدلتا _localBreakPenalty · إعادة البناء _computeChangeableBreaks · السجلّ _enumerateBreakRecords · الترسية _brokenLessonCells (ط) · المَجَسّ _breakProbePlan)',
        note:'وحدة الكسر (معلّم، يوم): كلّ زوجٍ متجاورٍ مشغول = وحدة بهذا الوزن. 0 = مطفأ (عودةٌ إلى السلوك القديم: التتابع والفجوة المفردة سواء). ⚠️ يوم المراجعات له الأولويّة بالسعر لا بالإعفاء: كسر يومٍ خفيف يكلّف 25 ناعمًا أو 200 صلبًا مقابل 10 للزوج، فالمقايسة تحسم له. (الإعفاء الصريح جُرّب فضاعف الثلاثيّات وأُزيل.)' });

  add({ key:'W_ADJACENT_PAIR_RECESS', sheet:'CONSTRAINTS', section:'PARAMS', group:G_SHAPE,
        label:'وزن حصّتين متتاليتين تتخلّلهما الفرصة', layout:'SINGLE',
        type:'int', domain:{min:0,max:100000}, seed:2, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js _dayShapePenaltyFromShape (الباني والإصلاح والتقرير معًا)',
        note:'يسري على الزوج الذي يقع بين طرفيه جرسُ فرصة (يُشتقّ من «موضع الفرصة الأولى/الثانية» في الإعدادات). البذرة 2 مقابل 5 للتتابع الصرف: الفرصة راحةٌ حقيقيّة لكنّها قصيرة، فالزوج يبقى مذمومًا وأخفّ. 0 = مجّانيّ تمامًا (إعفاء — غير موصًى به، انظر الشرح أعلاه).' });
  add({ key:'W_ADJACENT_PAIR_MEETING', sheet:'CONSTRAINTS', section:'PARAMS', group:G_SHAPE,
        label:'وزن التجاور حين يكون أحد طرفيه اجتماعًا', layout:'SINGLE',
        type:'int', domain:{min:0,max:100000}, seed:1, status:'LIVE',
        consumer:'algo_ScheduleBuilder.js _dayShapePenaltyFromShape (الباني والإصلاح والتقرير معًا)',
        note:'⚠️ خاملٌ منذ الجلسة 71: الاجتماع صار فراغًا في شكل اليوم («حصّة الاجتماع تشبه وقت الراحة»)، فدرس/اجتماع/درس فجوةٌ مفردة ولا زوجَ طرفُه اجتماع أصلًا — قيمة الخليّة لا أثر لها وتبقى كي لا يتعطّل قارئ الأوزان. وكان: خانة الاجتماع ليست تدريسًا: المعلّم فيها مستمعٌ أغلب الوقت (قرار المالك). فالدرسُ الذي يليها أو يسبقها لا يُسعَّر كدرسَين متلاصقَين. البذرة 1 — أخفّ من الفرصة لأنّ الاجتماع حصّةٌ كاملة لا دقائق. 0 = مجّانيّ تمامًا. لا علاقة له بخانة الحجب (غياب المعلّم) فتلك تُخفى أصلًا وتُعَدّ فراغًا.' });

  const G_LATE = 'يوم الاستئذان الصباحي';
  const lateConsumer = 'algo_LateStart.js _lateStartEval (الدلتا _localBreakPenalty · إعادة البناء _computeChangeableBreaks · السجلّ _enumerateBreakRecords · الترسية _brokenLessonCells · المَجَسّ _breakProbePlan)';
  add({ key:'LATE_START_OPTIMAL', sheet:'CONSTRAINTS', section:'PARAMS', group:G_LATE,
        label:'الحصّة المثلى لبدء يوم الاستئذان', layout:'SINGLE', type:'int', domain:{min:1,max:12},
        seed:5, status:'LIVE', consumer:lateConsumer,
        note:'يومٌ أوّلُ خانةٍ مشغولة فيه (درسٌ أو اجتماع) عند هذه الحصّة أو بعدها = يوم استئذانٍ مثاليّ. مرآة «الحصة المثلى للانتهاء» في يوم المراجعات.' });
  add({ key:'LATE_START_MIN', sheet:'CONSTRAINTS', section:'PARAMS', group:G_LATE,
        label:'أبكر بدءٍ مقبول ليوم الاستئذان', layout:'SINGLE', type:'int', domain:{min:1,max:12},
        seed:4, status:'LIVE', consumer:lateConsumer,
        note:'البدء عند هذه الحصّة (دون المثلى) مقبولٌ بوزن «دون المثلى»؛ وما قبلها فشلٌ تامّ بوزن الصفّ أو حارس الصلب. يجب ألّا تزيد على المثلى.' });
  add({ key:'W_LATE_START_SOFT', sheet:'CONSTRAINTS', section:'PARAMS', group:G_LATE,
        label:'وزن يوم استئذانٍ يبدأ دون المثلى', layout:'SINGLE', type:'int', domain:{min:0,max:100000},
        seed:25, status:'LIVE', consumer:lateConsumer,
        note:'أفضل أيّام المعلّم يبدأ بين «أبكر بدءٍ مقبول» والمثلى. البذرة 25 نظير «وزن دون المثاليّ» في يوم المراجعات. 0 = مجّانيّ.' });
  add({ key:'W_LATE_START_SEVENTH', sheet:'CONSTRAINTS', section:'PARAMS', group:G_LATE,
        label:'وزن سابعةٍ في غير يوم الاستئذان', layout:'SINGLE', type:'int', domain:{min:0,max:100000},
        seed:10, status:'LIVE', consumer:lateConsumer,
        note:'يوم الاستئذان مثاليّ البدء لكنّ سابعة المعلّم في يومٍ آخر. لا يُحسب على من لا سابعة له. يبقى صغيرًا عمدًا: وزنٌ كبير يدفع المحرّك إلى سحب سابعته كلّها ليتخلّص منه. 0 = مطفأ.' });

  add({ key:'ADMIN_AVOID_LAST', sheet:'CONSTRAINTS', section:'PARAMS', group:'قيود المعلم الإداري',
        label:P.ADMIN_AVOID_LAST, layout:'SINGLE', type:'bool_ar', domain:YN, seed:YES, status:'LIVE',
        consumer:'ctx.adminAvoidLast (builder:424) → algo_ScheduleBuilder.js:1135 _softScore / :1070 _collectHardBreaks / algo_RepairEngine.js:632/954/1381/1928',
        note:'زرٌّ حيّ: «نعم» = السلوك الحاليّ، «لا» يُطفئ عقوبتَي الإداريّ في الأخيرة معًا (W_ADMIN_LAST الناعمة وBROKEN_ADMIN_LAST الكسر) في كلّ مواضعهما.' });

  add({ key:'FLEX_PRIORITY_BUDGET', sheet:'CONSTRAINTS', section:'PARAMS', group:'رصيد المرونة',
        label:P.FLEX_PRIORITY_BUDGET, layout:'SINGLE', type:'number', domain:{min:0,max:100}, seed:1, status:'PLANNED',
        consumer:'', note:'خوارزميّة مكافأة المرونة غير منفَّذة؛ ورقة التفضيلات غير مقروءة (الحزمة 5).' });

  add({ key:'ENFORCE_DAILY_COVERAGE', sheet:'CONSTRAINTS', section:'PARAMS', group:'قيود التغطية اليوميّة',
        label:P.ENFORCE_DAILY_COVERAGE, layout:'SINGLE', type:'bool_ar', domain:YN, seed:YES, status:'LIVE',
        consumer:'ctx.params.enforceDailyCoverage → algo_ScheduleBuilder.js _coverageEligibleSubject، المستهلَك في _reserveDailyCoverage (حجز الباني) و algo_RepairEngine.js _buildFloorMap (العدّ والترسية) و algo_FeasibilityChecker.js',
        note:'البذرة «نعم». زرٌّ واحد يحكم الطبقات الثلاث: حجز الباني (بنيويّ)، ووزن BROKEN_DAILY_FLOOR في دفتر العقوبات (اقتصاديّ)، وترسية النوع في مولّد الحركات (علاجيّ). لا حارس صلب — حُذف DAILY_FLOOR_BREACH لأنّ البولياني يَجُبّ كلّ وزنٍ فلا يُقايَس. «لا» ⟹ القاعدة كأنّها غير موجودة.' });
  add({ key:'DAILY_COVERAGE_MIN_WEEKLY', sheet:'CONSTRAINTS', section:'PARAMS', group:'قيود التغطية اليوميّة',
        label:P.DAILY_COVERAGE_MIN_WEEKLY, layout:'SINGLE', type:'int', domain:{min:0,max:40}, seed:5, status:'LIVE',
        consumer:'ctx.params.dailyCoverageMinWeekly → algo_ScheduleBuilder.js _coverageEligibleSubject (المستهلَك في _reserveDailyCoverage) + algo_RepairEngine.js _buildFloorMap + algo_FeasibilityChecker.js (DAILY_COVERAGE_TEACHER_SATURATED)',
        note:'البذرة 5: مادّةٌ نصابها الأسبوعيّ ≥5 تستحقّ التغطية اليوميّة. مواد التتالي (النمط «متتاليتان») مستثناةٌ دومًا مهما كان النصاب — الكتلة المزدوجة تناقض النشر.' });

  const addWeight = function (key, label, group, seed, domain, type, consumer, status, note) {
    add({ key:key, sheet:'CONSTRAINTS', section:'PARAMS', group:group, label:label,
          layout:'SINGLE', type:type || 'int', domain:domain || {min:0,max:100000},
          seed:seed, status:status || 'LIVE', consumer:consumer || '', note:note || '' });
  };

  const G4 = 'أوزان السابعة الثانية';
  addWeight('LAST_2ND_LIGHT_THRESHOLD', P.LAST_2ND_LIGHT_THRESHOLD, G4, 10, {min:1,max:40}, 'int',
    'algo_ScheduleBuilder.js:315 numParam → algo_RepairEngine.js:430 _np2lWeight');
  addWeight('LAST_2ND_WEIGHT_LIGHT', P.LAST_2ND_WEIGHT_LIGHT, G4, 100, {min:0,max:100000}, 'int',
    'algo_ScheduleBuilder.js:316 numParam → algo_RepairEngine.js:431 _np2lWeight');
  addWeight('LAST_2ND_WEIGHT_HEAVY', P.LAST_2ND_WEIGHT_HEAVY, G4, 350, {min:0,max:100000}, 'int',
    'algo_ScheduleBuilder.js:317 numParam → algo_RepairEngine.js:432 _np2lWeight');

  const G5 = 'أوزان الباني الناعمة';
  const SB = 'algo_ScheduleBuilder.js:_softScore (ctx.weights)';
  addWeight('W_SUPERVISOR',        'وزن نقص تغطية المشرف',            G5, 1000, {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1078 _softScore');
  addWeight('W_LAST_HARD',         'وزن تجاوز سقف الأخيرة الصلب',     G5, 120,  {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1091 _softScore');
  addWeight('W_SUP_LAST',          'وزن تجاوز مشرف الجناح للأخيرة',   G5, 80,   {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1106 _softScore');
  addWeight('W_ADMIN_LAST',        'وزن الإداريّ في الأخيرة (ناعم)',  G5, 60,   {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1104 _softScore');
  addWeight('W_LAST_ALLOWED',      'وزن الأخيرة الثانية (المسموح)',   G5, 40,   {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1098 _softScore');
  addWeight('W_FIRST',             'وزن تجاوز سقف الأولى',            G5, 25,   {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1126 _softScore');
  addWeight('W_LAST_DESIRED',      'وزن الأخيرة الأولى (المرغوب)',    G5, 10,   {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1100 _softScore');
  addWeight('W_LAST_SAME_CLASS',   'وزن الأخيرتين في صفٍّ واحد',      G5, 40,   {min:0,max:100000}, 'int', 'algo_RepairEngine.js:451 _lastSameClassPenalty (ctx.lastPreferDifferent) — يُقرأ شرطيًّا في getEngineWeights');
  addWeight('W_SPREAD',            'وزن نثر المادّة في اليوم',        G5, 5,    {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1131 _softScore');
  addWeight('W_TRIPLE_FULL',       'وزن الثلاثيّة بلا فرصة',          G5, 300,  {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1151 _softScore');
  addWeight('W_TRIPLE_LIGHT',      'وزن الثلاثيّة بفرصة داخليّة',     G5, 150,  {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1150 _softScore');
  addWeight('W_TRIPLE_REPEAT',     'وزن تكرار الثلاثيّة في يومٍ آخر', G5, 300,  {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1154 _softScore');
  addWeight('W_HOD_SIXTH_LOAD',    'وزن السادسة لرئيس قسمٍ محمَّل',   G5, 250,  {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1165 _softScore');
  addWeight('W_TAIL_SUBJECT',      'وزن جذب موادّ النشاط إلى آخر اليوم', G5, 250, {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js _softScore (طبقة الوضع وحدها — الكتلة الصلبة لا يحرّكها الإصلاح)');
  addWeight('W_GAP_EACH',          'وزن كلّ فجوة في يوم المعلّم',     G5, 8,    {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1171 _softScore');
  addWeight('W_GAP_LARGE',         'وزن الفجوة الكبيرة (≥3)',         G5, 50,   {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1173 _softScore');
  addWeight('W_GAP_HUGE',          'وزن الفجوة الضخمة (≥4)',          G5, 100,  {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1176 _softScore');
  addWeight('W_DEPT_RESERVE',      'وزن استنزاف احتياط القسم',        G5, 300,  {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1200 _softScore');
  addWeight('W_DEPT_HEAVY_BALANCE','وزن اليوم الثقيل للقسم',          G5, 250,  {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1224 _softScore');
  addWeight('BONUS_LOW_QUOTA_2ND_LAST', 'مكافأة النصاب الأقلّ (السابعة الثانية)', G5, 5, {min:0,max:100000}, 'int', 'algo_ScheduleBuilder.js:1113 _softScore');
  addWeight('BONUS_LOW_QUOTA_THRESHOLD','عتبة نصاب مكافأة السابعة الثانية',        G5, 15, {min:1,max:40},      'int', 'algo_ScheduleBuilder.js:1112 _softScore');

  const G6 = 'أوزان الكسور';
  addWeight('BROKEN_MATH_LAST',             'وزن كسر: الرياضيات في الأخيرة',      G6, 1000, {min:0,max:100000}, 'int', 'algo_RepairEngine.js:540 wOf / algo_ScheduleBuilder.js:1671');
  addWeight('BROKEN_LAB',                   'وزن كسر: تجاوز سعة المختبر',         G6, 800,  {min:0,max:100000}, 'int', 'algo_RepairEngine.js:540 wOf');
  addWeight('SUPERVISOR_DEFICIT',           'وزن كسر: عجز تغطية المشرف',          G6, 500,  {min:0,max:100000}, 'int', 'algo_RepairEngine.js:540 wOf / main_Main.js:1055');

  addWeight('BROKEN_ADMIN_LAST',            'وزن كسر: الإداريّ في الأخيرة',       G6, 1000, {min:0,max:100000}, 'int', 'algo_RepairEngine.js:540 wOf');
  addWeight('BROKEN_SUP_LAST_OVER',         'وزن كسر: مشرف الجناح يتجاوز سقفه',   G6, 400,  {min:0,max:100000}, 'int', 'algo_RepairEngine.js:540 wOf');
  addWeight('BROKEN_NON_PRIORITY_2ND_LAST', 'وزن كسر: سابعة ثانية لغير الأولويّة', G6, 200, {min:0,max:100000}, 'int', 'algo_RepairEngine.js:540 wOf');
  addWeight('BROKEN_DEPT_HEAD_NOT_FIRST',   'وزن كسر: رئيس قسمٍ بلا حصّة أولى',   G6, 150,  {min:0,max:100000}, 'int', 'algo_RepairEngine.js:540 wOf');
  addWeight('BROKEN_DAILY_CAP',             'وزن كسر: تجاوز السقف اليوميّ للمادّة', G6, 100, {min:0,max:100000}, 'int', 'algo_RepairEngine.js:540 wOf');

  addWeight('BROKEN_DAILY_FLOOR',           'وزن كسر: الحدّ الأدنى للتوزيع اليوميّ', G6, 700, {min:0,max:100000}, 'int', 'algo_RepairEngine.js:540 wOf');

  addWeight('BROKEN_DEPT_RESERVE',          'وزن كسر: استنزاف احتياط القسم',        G6, 300,  {min:0,max:100000}, 'int', 'algo_RepairEngine.js _localBreakPenalty + _computeChangeableBreaks/_enumerateBreakRecords (المسح الختاميّ) عبر _deptReserveDeficit');

  const G7 = 'حدود التشغيل';
  addWeight('TIME_BUDGET_MS',               'ميزانيّة زمن الإصلاح (ملّي ثانية)',   G7, 300000, {min:30000,max:600000}, 'int', 'algo_RepairEngine.js:2066 _repairHillClimb');
  addWeight('MAX_LOCAL_BACKTRACK_ATTEMPTS', 'أقصى محاولات التراجُع الموضعيّ',      G7, 50,     {min:1,max:1000},       'int', 'algo_ScheduleBuilder.js:1398 _attemptBacktrack');
  addWeight('REPAIR_MAX_MOVES',             'أقصى تبديلات الإصلاح',                G7, 100000, {min:1,max:1000000},    'int', 'algo_RepairEngine.js _repairHillClimb');
  addWeight('REPAIR_MAX_SIDEWAYS',          'أقصى الخطوات الجانبيّة المتتالية',    G7, 40,     {min:0,max:1000},       'int', 'algo_RepairEngine.js _repairHillClimb');
  addWeight('REPAIR_TABU_LEN',              'طول قائمة المحظور (tabu)',           G7, 12,     {min:0,max:200},        'int', 'algo_RepairEngine.js _repairHillClimb');
  addWeight('RESERVE_PROBE_MAX_BUSY',       'أقصى مشغولي القسم لكلّ كسر احتياط',   G7, 4,      {min:0,max:40},         'int', 'algo_RepairEngine.js _reserveProbeAnchors (مرتكزات _brokenLessonCells + _breakProbePlan)');
  addWeight('RESERVE_PROBE_MAX_DEST',       'أقصى وجهات التبديل لكلّ مشغول',       G7, 6,      {min:0,max:60},         'int', 'algo_RepairEngine.js _reserveProbeAnchors (وجهات _repairHillClimb + _probeOneBreak)');

  add({ key:'ENFORCE_AS_HARD', sheet:'CONSTRAINTS', section:'PARAMS', group:G7,
        label:'إلزام قيد المختبر صلبًا', layout:'SINGLE', type:'bool_ar', domain:CONSTANTS.YES_NO,
        seed:(CONSTANTS.LAB_CONSTRAINTS.ENFORCE_AS_HARD ? CONSTANTS.YES : CONSTANTS.NO),
        status:'PLANNED', consumer:'',
        note:'لا مستهلك في المحرّك — سعة المختبر تُنفَّذ مرنةً عبر وزن الكسر BROKEN_LAB دائمًا.' });

  const GG = 'الحرّاس الصلبة (عرض — القيمة من الكود)';
  const guardNote = 'قيمة نفيٍ لا وزن — يقرأها المحرّك من الكود. الخليّة محميّة؛ يرفض المدقّق أيّ اختلاف.';
  add({ key:'BROKEN_DEPT_HEAD_LAST', sheet:'CONSTRAINTS', section:'PARAMS', group:GG,
        label:'حارس: رئيس قسمٍ في الحصّة الأخيرة', layout:'SINGLE', type:'int', domain:{min:0,max:100000},
        seed:BW.BROKEN_DEPT_HEAD_LAST, status:'GUARD',
        consumer:'algo_RepairEngine.js:594/915/1338', note:guardNote });
  add({ key:'BROKEN_CONSEC_HARD', sheet:'CONSTRAINTS', section:'PARAMS', group:GG,
        label:'حارس: متتاليتان بقاعدةٍ صلبة', layout:'SINGLE', type:'int', domain:{min:0,max:100000},
        seed:BW.BROKEN_CONSEC_HARD, status:'GUARD',
        consumer:'algo_RepairEngine.js:293/901/1314', note:guardNote });
  add({ key:'BROKEN_LAST_OVER_HARD', sheet:'CONSTRAINTS', section:'PARAMS', group:GG,
        label:'حارس: تجاوز السقف الصلب للأخيرة', layout:'SINGLE', type:'int', domain:{min:0,max:100000},
        seed:BW.BROKEN_LAST_OVER_HARD, status:'GUARD',
        consumer:'algo_RepairEngine.js:608/933/1352', note:guardNote });
  add({ key:'BROKEN_LATE_START_HARD', sheet:'CONSTRAINTS', section:'PARAMS', group:GG,
        label:'حارس: يوم الاستئذان الصباحي الصلب', layout:'SINGLE', type:'int', domain:{min:0,max:100000},
        seed:BW.BROKEN_LATE_START_HARD, status:'GUARD',
        consumer:'algo_LateStart.js _lateStartEval (صفّ «صلب» بلا يومٍ يبدأ عند أبكر بدءٍ مقبول)', note:guardNote });
  add({ key:'BROKEN_CLASS_PAIR_HARD', sheet:'CONSTRAINTS', section:'PARAMS', group:GG,
        label:'حارس: حصّتان متتابعتان للصفّ نفسه بقاعدةٍ صلبة', layout:'SINGLE', type:'int', domain:{min:0,max:100000},
        seed:BW.BROKEN_CLASS_PAIR_HARD, status:'GUARD',
        consumer:'algo_ClassPair.js _classPairEval (زوجٌ يحكمه صفّ «صلب»)', note:guardNote });
  add({ key:'BROKEN_FREE_DAY_HARD', sheet:'CONSTRAINTS', section:'PARAMS', group:GG,
        label:'حارس: درسٌ في يوم التفرّغ «المطلق»', layout:'SINGLE', type:'int', domain:{min:0,max:100000},
        seed:BW.BROKEN_FREE_DAY_HARD, status:'GUARD',
        consumer:'algo_FreeDays.js _absoluteFreeEval (كلّ درسٍ في أخفّ أيّام صاحب «مطلق»)', note:guardNote });
  add({ key:'BROKEN_NO_SYNC_HARD', sheet:'CONSTRAINTS', section:'PARAMS', group:GG,
        label:'حارس: تزامن حصص معلّمَين بقاعدةٍ صلبة', layout:'SINGLE', type:'int', domain:{min:0,max:100000},
        seed:BW.BROKEN_NO_SYNC_HARD, status:'GUARD',
        consumer:'algo_NoSync.js _noSyncPairEval (خانةٌ يدرّس فيها الطرفان، صلب)', note:guardNote });

  const G8 = 'العتبات البنيويّة';
  addWeight('SUPERVISOR_MIN_FREE',      'أدنى عدد مشرفين أحرار في الجناح',                  G8, 1, {min:0,max:10}, 'int', 'algo_ScheduleBuilder.js:521 _placeMeetingsPhase + :1090 _softScore');
  addWeight('BONUS_LOW_QUOTA_MIN_LOAD', 'أدنى نصابٍ لاستحقاق مكافأة السابعة الثانية',       G8, 5, {min:0,max:40}, 'int', 'algo_ScheduleBuilder.js:1119 _softScore');
  addWeight('HOD_SIXTH_MIN_LOAD',       'أدنى حملٍ يوميّ لتفعيل قاعدة السادسة لرئيس القسم', G8, 2, {min:0,max:8},  'int', 'algo_ScheduleBuilder.js:1172 _softScore');
  addWeight('GAP_LARGE_THRESHOLD',      'عتبة الفجوة الكبيرة (حصص)',                        G8, 3, {min:1,max:8},  'int', 'algo_ScheduleBuilder.js:1180 _softScore + :1566 _buildAuditState_FromState');
  addWeight('GAP_HUGE_THRESHOLD',       'عتبة الفجوة الضخمة (حصص)',                         G8, 4, {min:1,max:8},  'int', 'algo_ScheduleBuilder.js:1183 _softScore + :1567 _buildAuditState_FromState');
  addWeight('DEPT_RESERVE_LARGE_SIZE',  'حجم القسم الكبير (عدد مرشّحي الاحتياط)',           G8, 6, {min:1,max:40}, 'int', 'algo_ScheduleBuilder.js:1195 _softScore');
  addWeight('DEPT_RESERVE_LARGE_MIN',   'الاحتياط المطلوب للقسم الكبير',                    G8, 3, {min:0,max:20}, 'int', 'algo_ScheduleBuilder.js:1195 _softScore');
  addWeight('DEPT_RESERVE_MID_SIZE',    'حجم القسم المتوسّط (عدد مرشّحي الاحتياط)',         G8, 3, {min:1,max:40}, 'int', 'algo_ScheduleBuilder.js:1196 _softScore');
  addWeight('DEPT_RESERVE_MID_MIN',     'الاحتياط المطلوب للقسم المتوسّط',                  G8, 1, {min:0,max:20}, 'int', 'algo_ScheduleBuilder.js:1196 _softScore');
  addWeight('HEAVY_DAY_MIN_LESSONS',    'أدنى حصصٍ يُعدّ بها اليوم ثقيلًا',                 G8, 3, {min:1,max:8},  'int', 'algo_ScheduleBuilder.js:1220 _softScore + :1228');
  addWeight('HEAVY_DAY_CAP_DIVISOR',    'مقسوم سقف الثقيلين في القسم (⌈العدد ÷ س⌉)',        G8, 2, {min:1,max:10}, 'int', 'algo_ScheduleBuilder.js:1223 _softScore');

  const prefKeys = ['CIVIL_ID','TEACHER_NAME','TIMING','ANNOYING_PERIOD','DISTRIBUTION',
                    'TOP_PRIORITY','FLEXIBILITY_COUNT','NOTES','TIMESTAMP','MANUAL_LOCK','DATA_SOURCE'];
  for (let i = 0; i < prefKeys.length; i++) {
    const k = prefKeys[i];
    add({ key:'PREF_'+k, sheet:'PREFERENCES', section:'PREFS', label:PC[k].header,
          layout:'PREF_COL', type:'text', domain:null, seed:null, status:'PLANNED',
          consumer:'', note:'ورقة التفضيلات لا يقرؤها المحرّك بعد (الحزمة 5).' });
  }

  return F;
}

function getEngineWeights(model) {
  const P = (model && model.constraints && model.constraints.params) || {};
  const req = function (key) {
    if (!Object.prototype.hasOwnProperty.call(P, key)) {
      throw new Error('getEngineWeights: الوزن «' + key +
        '» غائبٌ عن ورقة القيود — الورقة أقدم من الكود. شغّل «⚙ الإعداد والصيانة ← ➕ إضافة الحقول الناقصة إلى ورقة القيود» (غير هادم).');
    }
    const n = Number(P[key]);
    if (isNaN(n)) {
      throw new Error('getEngineWeights: الوزن «' + key + '» قيمته غير رقميّة: «' + P[key] + '».');
    }
    return n;
  };
  const BW = CONSTANTS.BREAK_WEIGHTS;
  const w = {};

  const sheetKeys = [
    'LAST_2ND_LIGHT_THRESHOLD', 'LAST_2ND_WEIGHT_LIGHT', 'LAST_2ND_WEIGHT_HEAVY',
    'W_SUPERVISOR', 'W_LAST_HARD', 'W_SUP_LAST', 'W_ADMIN_LAST', 'W_LAST_ALLOWED',
    'W_FIRST', 'W_HOD_FIRST', 'W_HOD_FIRST_STEP', 'W_LAST_DESIRED', 'W_SPREAD', 'W_TRIPLE_FULL', 'W_TRIPLE_LIGHT',
    'W_TRIPLE_REPEAT', 'W_HOD_SIXTH_LOAD', 'W_TAIL_SUBJECT',
    'W_GAP_EACH', 'W_GAP_LARGE', 'W_GAP_HUGE',
    'W_DEPT_RESERVE', 'W_DEPT_HEAVY_BALANCE', 'BONUS_LOW_QUOTA_2ND_LAST', 'BONUS_LOW_QUOTA_THRESHOLD',
    'W_FIRST_LAST_SAME_DAY', 'W_SEVENTH_PRIORITY_FIRST',
    'W_ADJACENT_PAIR',
    'W_ADJACENT_PAIR_RECESS', 'W_ADJACENT_PAIR_MEETING',
    'BROKEN_MATH_LAST', 'BROKEN_LAB', 'SUPERVISOR_DEFICIT', 'BROKEN_ADMIN_LAST',
    'BROKEN_SUP_LAST_OVER', 'BROKEN_NON_PRIORITY_2ND_LAST', 'BROKEN_DEPT_HEAD_NOT_FIRST',
    'BROKEN_DAILY_CAP', 'BROKEN_DAILY_FLOOR', 'BROKEN_DEPT_RESERVE',
    'TIME_BUDGET_MS', 'MAX_LOCAL_BACKTRACK_ATTEMPTS',
    'REPAIR_MAX_MOVES', 'REPAIR_MAX_SIDEWAYS', 'REPAIR_TABU_LEN',
    'RESERVE_PROBE_MAX_BUSY', 'RESERVE_PROBE_MAX_DEST',

    'SUPERVISOR_MIN_FREE', 'BONUS_LOW_QUOTA_MIN_LOAD', 'HOD_SIXTH_MIN_LOAD',
    'GAP_LARGE_THRESHOLD', 'GAP_HUGE_THRESHOLD',
    'DEPT_RESERVE_LARGE_SIZE', 'DEPT_RESERVE_LARGE_MIN', 'DEPT_RESERVE_MID_SIZE', 'DEPT_RESERVE_MID_MIN',
    'HEAVY_DAY_MIN_LESSONS', 'HEAVY_DAY_CAP_DIVISOR',
  ];
  for (let i = 0; i < sheetKeys.length; i++) w[sheetKeys[i]] = req(sheetKeys[i]);

  const _preferDiffLast = String(P.LAST_PREFER_DIFFERENT != null ? P.LAST_PREFER_DIFFERENT : '')
    .trim() === CONSTANTS.YES;
  w.W_LAST_SAME_CLASS = _preferDiffLast ? req('W_LAST_SAME_CLASS') : 0;

  w.BROKEN_DEPT_HEAD_LAST     = BW.BROKEN_DEPT_HEAD_LAST;
  w.BROKEN_CONSEC_HARD        = BW.BROKEN_CONSEC_HARD;
  w.BROKEN_LAST_OVER_HARD     = BW.BROKEN_LAST_OVER_HARD;
  w.BROKEN_LATE_START_HARD    = BW.BROKEN_LATE_START_HARD;
  w.BROKEN_CLASS_PAIR_HARD    = BW.BROKEN_CLASS_PAIR_HARD;
  w.BROKEN_FREE_DAY_HARD      = BW.BROKEN_FREE_DAY_HARD;
  w.BROKEN_NO_SYNC_HARD       = BW.BROKEN_NO_SYNC_HARD;

  const _hasLate = (typeof deriveLateStartRules === 'function') &&
    deriveLateStartRules(model || {}).rules.length > 0;
  w.LATE_START_OPTIMAL   = _hasLate ? req('LATE_START_OPTIMAL')   : 0;
  w.LATE_START_MIN       = _hasLate ? req('LATE_START_MIN')       : 0;
  w.W_LATE_START_SOFT    = _hasLate ? req('W_LATE_START_SOFT')    : 0;
  w.W_LATE_START_SEVENTH = _hasLate ? req('W_LATE_START_SEVENTH') : 0;
  w.BROKEN_LATE_START_SOFT    = w.W_LATE_START_SOFT;
  w.BROKEN_LATE_START_SEVENTH = w.W_LATE_START_SEVENTH;

  const gd  = (model && model.settings && model.settings.govtDay)    || {};
  const dbs = (model && model.settings && model.settings.dayBalance) || {};
  w.BROKEN_GOVT_LIGHTDAY_HARD = gd.wHard;
  w.BROKEN_GOVT_LIGHTDAY_SOFT = gd.wSoft;
  w.BROKEN_DAY_BALANCE_HARD   = dbs.wHard;
  w.BROKEN_DAY_BALANCE_SOFT   = dbs.wSoft;

  w.BROKEN_LAST_SAME_CLASS_SOFT = w.W_LAST_SAME_CLASS;

  w.BROKEN_ADJACENT_PAIR = w.W_ADJACENT_PAIR;

  w.BROKEN_FIRST_LAST_SAME_DAY = w.W_FIRST_LAST_SAME_DAY;

  return w;
}

function getConstraintDeptSeeds() {
  const names = getAllDepartmentNames();
  const banned = CONSTANTS.LAST_PERIOD_RULES.BANNED_DEPARTMENTS;
  const priority = CONSTANTS.LAST_PERIOD_RULES.PRIORITY_DEPARTMENTS_FOR_SECOND;
  const out = [];
  for (let i = 0; i < names.length; i++) {
    out.push({
      name:     names[i],
      banned:   banned.indexOf(names[i]) >= 0 ? CONSTANTS.YES : CONSTANTS.NO,
      priority: priority.indexOf(names[i]) >= 0 ? CONSTANTS.YES : CONSTANTS.NO,
    });
  }
  return out;
}

function getConstraintLabSeeds() {
  const rows = _readLabSeedRows();
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    out.push({ name: rows[i].name, capacity: rows[i].capacity });
  }
  return out;
}

function getRuleSeeds() {
  return [];
}

function getRegistryConstantRefs() {
  const D  = CONSTANTS.DEFAULTS.IN_PERSON;
  const R  = CONSTANTS.DEFAULTS.REPORT;
  const FP = CONSTANTS.FIRST_PERIOD_RULES;
  const AD = CONSTANTS.ADMIN_TEACHER_CONSTRAINTS;
  const FL = CONSTANTS.FLEXIBILITY_REWARD_RULES;
  const SB = CONSTANTS.SCHEDULE_BUILDER;
  const BW = CONSTANTS.BREAK_WEIGHTS;
  const LAB = CONSTANTS.LAB_CONSTRAINTS;
  const yn = function (b) { return b ? CONSTANTS.YES : CONSTANTS.NO; };
  return {

    PERIODS_PER_DAY: D.PERIODS_PER_DAY, DAYS_PER_WEEK: D.DAYS_PER_WEEK,
    FIRST_BREAK_AFTER: D.FIRST_BREAK_AFTER,
    PERIOD_DURATION: D.PERIOD_DURATION,
    MEETING_DEPT_HEADS_ENABLED: D.MEETING_DEPT_HEADS_ENABLED,
    MEETING_DEPT_HEADS_DAY: D.MEETING_DEPT_HEADS_DAY,
    MEETING_DEPT_HEADS_PERIOD: D.MEETING_DEPT_HEADS_PERIOD,
    MEETING_DEPT_ENABLED: D.MEETING_DEPT_ENABLED, MEETING_DEPT_BLOCKED: D.MEETING_DEPT_BLOCKED,
    MEETING_GAP_WEIGHT: D.MEETING_GAP_WEIGHT,
    GOVT_DAY_ENABLED: D.GOVT_DAY_ENABLED, GOVT_DAY_OPTIMAL_END: D.GOVT_DAY_OPTIMAL_END,
    GOVT_DAY_MAX_END: D.GOVT_DAY_MAX_END, GOVT_DAY_W_HARD: D.GOVT_DAY_W_HARD, GOVT_DAY_W_SOFT: D.GOVT_DAY_W_SOFT,
    DAY_BALANCE_ENABLED: D.DAY_BALANCE_ENABLED, DAY_BALANCE_W_HARD: D.DAY_BALANCE_W_HARD,
    DAY_BALANCE_W_SOFT: D.DAY_BALANCE_W_SOFT, DAY_BALANCE_W_BUILDER: D.DAY_BALANCE_W_BUILDER,
    REPORT_RED_ALERT: R.RED_ALERT, REPORT_MIN_SATISFACTION: R.MIN_SATISFACTION,
    REPORT_IDEAL_SATISFACTION: R.IDEAL_SATISFACTION,

    FIRST_MAX_PERCENTAGE: FP.MAX_PERCENTAGE_OF_WORKLOAD,
    FIRST_ROUNDING_METHOD: _roundingArabic(FP.ROUNDING_METHOD),
    FIRST_EXEMPT_CONSTRAINED: yn(FP.EXEMPT_TEACHERS_WITH_CONSTRAINTS),
    W_HOD_FIRST: SB.W_HOD_FIRST,
    ADMIN_AVOID_LAST: yn(AD.AVOID_LAST_PERIOD),
    ADMIN_BREAK_IF_IMPOSSIBLE: yn(AD.BREAK_ONLY_IF_WORKLOAD_IMPOSSIBLE),
    FLEX_PRIORITY_BUDGET: FL.PRIORITY_BUDGET,

    W_TRIPLE_FULL: SB.W_TRIPLE_FULL, W_TRIPLE_LIGHT: SB.W_TRIPLE_LIGHT, W_TRIPLE_REPEAT: SB.W_TRIPLE_REPEAT,
    W_HOD_SIXTH_LOAD: SB.W_HOD_SIXTH_LOAD, W_TAIL_SUBJECT: SB.W_TAIL_SUBJECT,
    W_GAP_EACH: SB.W_GAP_EACH, W_GAP_LARGE: SB.W_GAP_LARGE, W_GAP_HUGE: SB.W_GAP_HUGE,
    W_DEPT_RESERVE: SB.W_DEPT_RESERVE, W_DEPT_HEAVY_BALANCE: SB.W_DEPT_HEAVY_BALANCE,
    BONUS_LOW_QUOTA_2ND_LAST: SB.BONUS_LOW_QUOTA_2ND_LAST,
    MAX_LOCAL_BACKTRACK_ATTEMPTS: SB.MAX_LOCAL_BACKTRACK_ATTEMPTS,
    BROKEN_MATH_LAST: BW.BROKEN_MATH_LAST, BROKEN_LAB: BW.BROKEN_LAB,
    SUPERVISOR_DEFICIT: BW.SUPERVISOR_DEFICIT, BROKEN_ADMIN_LAST: BW.BROKEN_ADMIN_LAST,
    BROKEN_SUP_LAST_OVER: BW.BROKEN_SUP_LAST_OVER, BROKEN_NON_PRIORITY_2ND_LAST: BW.BROKEN_NON_PRIORITY_2ND_LAST,
    BROKEN_DEPT_HEAD_NOT_FIRST: BW.BROKEN_DEPT_HEAD_NOT_FIRST, BROKEN_DAILY_CAP: BW.BROKEN_DAILY_CAP,
    BROKEN_DAILY_FLOOR: BW.BROKEN_DAILY_FLOOR,
    BROKEN_DEPT_RESERVE: BW.BROKEN_DEPT_RESERVE,
    ENFORCE_AS_HARD: yn(LAB.ENFORCE_AS_HARD),

    BROKEN_DEPT_HEAD_LAST: BW.BROKEN_DEPT_HEAD_LAST,
    BROKEN_CONSEC_HARD: BW.BROKEN_CONSEC_HARD,
    BROKEN_LAST_OVER_HARD: BW.BROKEN_LAST_OVER_HARD,
    BROKEN_LATE_START_HARD: BW.BROKEN_LATE_START_HARD,
    BROKEN_CLASS_PAIR_HARD: BW.BROKEN_CLASS_PAIR_HARD,
    BROKEN_FREE_DAY_HARD: BW.BROKEN_FREE_DAY_HARD,
    BROKEN_NO_SYNC_HARD: BW.BROKEN_NO_SYNC_HARD,
  };
}

function _assertRegistryValid() {
  const reg = getFieldRegistry();
  const bad = [];
  for (let i = 0; i < reg.length; i++) {
    const f = reg[i];
    if ((f.status === 'LIVE' || f.status === 'GUARD') &&
        (!f.consumer || String(f.consumer).trim() === '')) {
      bad.push(f.key);
    }
  }
  if (bad.length > 0) {
    throw new Error('config_FieldRegistry: حقول أُعلِنت LIVE بلا مستهلك مُثبَت: ' + bad.join('، '));
  }
}
