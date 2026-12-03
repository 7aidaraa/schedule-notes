

const _RT_NAMES = {
  DAILY:            'توزيع المادّة في اليوم',
  NO_PERIODS:       'لا حصّة',
  LAST_CAP:         'عدد الحصص الأخيرة',
  DEPT_MEET_COUNT:  'عدد حصص اجتماع القسم',
  DEPT_MEET_DAY:    'يوم اجتماع القسم',
  FREE_DAYS:        'أيام التفرّغ',
  ALLOWED_PERIODS:  'الحصص المسموحة',
  MEETING_EXEMPT:   'إعفاء من اجتماع القسم',
  PREFER_CONSEC:    'يفضّل الحصص المتتابعة',
  GOVT_EXEMPT:      'يستثنى من يوم المراجعات',
  DEPT_MEET_PERIOD: 'حصّة اجتماع القسم',
  SEVENTH_LINK:     'ربط السابعات',
  LATE_START:       'يوم الاستئذان الصباحي',
  CLASS_PAIR:       'لا حصّتين متتابعتين للصفّ نفسه',
  NO_SYNC:          'عدم تزامن الحصص',
  CLASS_DOUBLE:     'حصّتا الصفّ في اليوم متتاليتان',
};

const CONSTANTS = {

  SHEETS: {
    SETTINGS: 'الإعدادات',
    TEACHERS: 'المعلمون',
    CLASSES: 'الصفوف',
    SUBJECTS: 'المواد',
  },

  ALERTS_SHEET: {
    NAME: 'تنبيهات',
    HEADERS: ['الحقل', 'القيمة', 'المشكلة', 'المستوى', 'الأثر'],
    HEADER_COLOR: '#c62828',
    LEVEL_ERROR: 'خطأ',
    LEVEL_WARN: 'تحذير',
    COLOR_ERROR: '#ffcdd2',
    COLOR_WARN: '#fff3cd',
    COLOR_OK: '#d4edda',
  },

  MODES: {
    IN_PERSON: 'حضوري',
    ONLINE: 'أونلاين',
  },

  WEEK_DAYS: ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'],

  PERIOD_ORDINALS: [
    'الأولى', 'الثانية', 'الثالثة', 'الرابعة',
    'الخامسة', 'السادسة', 'السابعة', 'الثامنة',
  ],

  LAST_PERIOD_NAME: 'الأخيرة',

  YES: 'نعم',
  NO: 'لا',
  YES_NO: ['نعم', 'لا'],

  NOT_APPLICABLE: '—',

  FONTS: {
    FAMILY: 'Tajawal',
    DEFAULT_SIZE: 11,
    HEADER_SIZE: 14,
    WEIGHT_BOLD: 'bold',
    WEIGHT_NORMAL: 'normal',
  },

  SECTION_COLORS: {
    HEADER_TEXT:     '#FFFFFF',
    EDITABLE_CELL:   '#FFF9C4',
    PROTECTED_CELL:  '#EEEEEE',
    GUARD_CELL:      '#D1C4E9',
    MODE_HEADER:     '#1565C0',
    SCHEDULE_HEADER: '#2E7D32',
    MEETINGS_HEADER: '#6A1B9A',
    GOVT_HEADER:     '#EF6C00',
    DAY_BALANCE_HEADER: '#00695C',
    REPORT_HEADER:   '#37474F',

    TEACHERS_HEADER: '#26a69a',

    WARNING_SOFT: '#fff3cd',
    WARNING_STRONG: '#ffcdd2',
    SUCCESS_SOFT: '#d4edda',

    OPTIONAL_CELL: '#fafafa',
  },

  COLUMN_WIDTHS: {
    SETTINGS: [300, 200, 200],
  },

  SECTION_TITLES: {
    MODE:     'وضع الدراسة',
    SCHEDULE: 'إعدادات الدوام',
    MEETINGS: 'إعدادات الاجتماعات',
    GOVT:     'يوم المراجعات الحكومية',
    DAY_BALANCE: 'موازنة حصص المعلّم',
    REPORT:   'إعدادات التقرير',
  },

  SUB_HEADERS: {
    PER_MODE: ['الإعداد', 'الوضع الحضوري', 'الوضع الأونلاين'],
    SINGLE_VALUE: ['الإعداد', 'القيمة'],
  },

  SETTING_NAMES: {
    CURRENT_MODE:               'وضع الدراسة الحالي',
    PERIODS_PER_DAY:            'عدد الحصص اليومية',
    DAYS_PER_WEEK:              'عدد أيام الدوام الأسبوعي',
    FIRST_BREAK_AFTER:          'موضع الفرصة الأولى (بعد الحصة)',
    SECOND_BREAK_AFTER:         'موضع الفرصة الثانية (بعد الحصة)',
    PERIOD_DURATION:            'مدة الحصة بالدقائق',
    MEETING_DEPT_HEADS_ENABLED: 'تفعيل اجتماع رؤساء الأقسام',
    MEETING_DEPT_HEADS_DAY:     'يوم اجتماع رؤساء الأقسام',
    MEETING_DEPT_HEADS_PERIOD:  'حصة اجتماع رؤساء الأقسام',
    MEETING_DEPT_ENABLED:       'تفعيل اجتماع القسم',
    MEETING_DEPT_BLOCKED:       'الحصص المحظورة لاجتماع القسم',
    MEETING_GAP_WEIGHT:         'وزن فجوة اجتماعَي القسم (يوم فراغ بينهما)',
    GOVT_DAY_ENABLED:           'تفعيل يوم المراجعات',
    GOVT_DAY_OPTIMAL_END:       'الحصة المثلى للانتهاء',
    GOVT_DAY_MAX_END:           'الحصة الاحتياطية القصوى',
    GOVT_DAY_W_HARD:            'وزن المخالفة (تجاوز الاحتياطية)',
    GOVT_DAY_W_SOFT:            'وزن دون المثاليّ',
    DAY_BALANCE_ENABLED:        'تفعيل موازنة حصص المعلّم',
    DAY_BALANCE_W_HARD:         'وزن المخالفة (فارق 3 فأكثر)',
    DAY_BALANCE_W_SOFT:         'وزن دون المثاليّ (فارق 2)',
    DAY_BALANCE_W_BUILDER:      'وزن التوجيه في البناء',
    DAY_BALANCE_OK_SPREAD:      'الفارق المقبول بين أثقل يومٍ وأخفّه (بلا عقوبة)',
    DAY_BALANCE_SOFT_SPREAD:    'الفارق الذي تُطبَّق عنده العقوبة الناعمة',
    REPORT_RED_ALERT:           'حد التنبيه الأحمر (%)',
    REPORT_MIN_SATISFACTION:    'الهدف الأدنى لنسبة الإرضاء (%)',
    REPORT_IDEAL_SATISFACTION:  'الهدف المثالي لنسبة الإرضاء (%)',
  },

  MEETING_TYPES: {
    DEPARTMENT_HEADS: 'department_heads',
    DEPARTMENT:       'department',
  },

  DEPT_MEETING_DEFAULT_COUNT: 1,

  DEFAULTS: {
    IN_PERSON: {
      PERIODS_PER_DAY: 7,
      DAYS_PER_WEEK: 5,

      FIRST_BREAK_AFTER: 3,
      PERIOD_DURATION: 45,
      MEETING_DEPT_HEADS_ENABLED: 'نعم',
      MEETING_DEPT_HEADS_DAY: 'الإثنين',
      MEETING_DEPT_HEADS_PERIOD: 2,
      MEETING_DEPT_ENABLED: 'نعم',
      MEETING_DEPT_BLOCKED: 'الأولى، الأخيرة',

      MEETING_GAP_WEIGHT: 100,
      GOVT_DAY_ENABLED: 'نعم',
      GOVT_DAY_OPTIMAL_END: 3,
      GOVT_DAY_MAX_END: 4,
      GOVT_DAY_W_HARD: 200,
      GOVT_DAY_W_SOFT: 25,
      DAY_BALANCE_ENABLED: 'نعم',
      DAY_BALANCE_W_HARD: 150,
      DAY_BALANCE_W_SOFT: 20,

      DAY_BALANCE_W_BUILDER: 20,
    },
    ONLINE: {
      PERIODS_PER_DAY: 5,
      DAYS_PER_WEEK: 5,
      FIRST_BREAK_AFTER: 0,
      SECOND_BREAK_AFTER: 0,
      PERIOD_DURATION: 40,
      MEETING_DEPT_HEADS_ENABLED: 'لا',
      MEETING_DEPT_HEADS_DAY: '—',
      MEETING_DEPT_HEADS_PERIOD: '—',
      MEETING_DEPT_ENABLED: 'لا',
      MEETING_DEPT_BLOCKED: '—',
      MEETING_GAP_WEIGHT: '—',
      GOVT_DAY_ENABLED: 'لا',
      GOVT_DAY_OPTIMAL_END: '—',
      GOVT_DAY_MAX_END: '—',
      GOVT_DAY_W_HARD: '—',
      GOVT_DAY_W_SOFT: '—',
      DAY_BALANCE_ENABLED: 'لا',
      DAY_BALANCE_W_HARD: '—',
      DAY_BALANCE_W_SOFT: '—',
      DAY_BALANCE_W_BUILDER: '—',
    },

    REPORT: {
      RED_ALERT: 30,
      MIN_SATISFACTION: 70,
      IDEAL_SATISFACTION: 85,
    },
  },

  UI_TEXT: {
    DIALOG_TITLES: {
      WARNING: 'تنبيه',
      SUCCESS: 'تم بنجاح',
      ERROR:   'خطأ',
      CONFIRM: 'تأكيد',
      START:   'بدء التأسيس',
    },
    MESSAGES: {
      SETTINGS_EXISTS:       'ورقة "الإعدادات" موجودة سلفًا. هل تريد إعادة تكوينها؟',
      SETUP_STARTING:        'سيتم الآن إنشاء ورقة الإعدادات. قد تستغرق العملية بضع ثوانٍ.',
      REBUILD_CONFIRM:       'سيتم حذف ورقة الإعدادات الحالية وإنشاء واحدة جديدة. هل أنت متأكد؟',
      REBUILD_DONE:          'تم إعادة بناء ورقة الإعدادات.',
      SETUP_FAILED:          'فشل التأسيس: ',
      REBUILD_FAILED:        'فشلت إعادة البناء: ',
      SETTINGS_SHEET_MISSING:'تحذير: لم يتم العثور على ورقة الإعدادات. سيتم استخدام القيم الافتراضية.',
    },
    PROTECTION_DESCRIPTION: 'حماية الورقة — فقط الخلايا الصفراء قابلة للتعديل',
  },

  DEPARTMENTS: {
    ARABIC:              { code: 'ARABIC',              name: 'اللغة العربية' },
    ISLAMIC:             { code: 'ISLAMIC',             name: 'التربية الإسلامية' },
    ENGLISH:             { code: 'ENGLISH',             name: 'اللغة الإنجليزية' },
    MATH:                { code: 'MATH',                name: 'الرياضيات' },
    PHYSICS_CHEMISTRY:   { code: 'PHYSICS_CHEMISTRY',   name: 'الفيزياء والكيمياء' },
    BIOLOGY_GEOLOGY:     { code: 'BIOLOGY_GEOLOGY',     name: 'الأحياء والجيولوجيا' },
    GEOGRAPHY_HISTORY:   { code: 'GEOGRAPHY_HISTORY',   name: 'الجغرافيا والتاريخ' },
    PHILOSOPHY_SCIENCES: { code: 'PHILOSOPHY_SCIENCES', name: 'العلوم الفلسفية' },
    COMPUTER:            { code: 'COMPUTER',            name: 'الحاسوب' },
    PE:                  { code: 'PE',                  name: 'التربية البدنية' },
    ART:                 { code: 'ART',                 name: 'التربية الفنية' },
    MUSIC:               { code: 'MUSIC',               name: 'التربية الموسيقية' },
    FRENCH:              { code: 'FRENCH',              name: 'اللغة الفرنسية' },
    LIBRARY:             { code: 'LIBRARY',             name: 'المكتبات' },
    PRACTICAL_STUDIES:   { code: 'PRACTICAL_STUDIES',   name: 'الدراسات العملية' },
    COMMERCE:            { code: 'COMMERCE',            name: 'التجاري' },
  },

  LEGACY_DEPARTMENT_NAMES: {
    'الاجتماعيات': ['الجغرافيا والتاريخ', 'العلوم الفلسفية'],
  },

  SUBJECTS: {
    ARABIC:            { name: 'اللغة العربية',     departmentCode: 'ARABIC' },
    ISLAMIC:           { name: 'التربية الإسلامية', departmentCode: 'ISLAMIC' },
    ENGLISH:           { name: 'اللغة الإنجليزية',  departmentCode: 'ENGLISH' },
    MATH:              { name: 'الرياضيات',         departmentCode: 'MATH' },
    PHYSICS:           { name: 'الفيزياء',          departmentCode: 'PHYSICS_CHEMISTRY' },
    CHEMISTRY:         { name: 'الكيمياء',          departmentCode: 'PHYSICS_CHEMISTRY' },
    BIOLOGY:           { name: 'الأحياء',           departmentCode: 'BIOLOGY_GEOLOGY' },
    GEOLOGY:           { name: 'الجيولوجيا',        departmentCode: 'BIOLOGY_GEOLOGY' },

    GEOGRAPHY:         { name: 'الجغرافيا',         departmentCode: 'GEOGRAPHY_HISTORY' },
    HISTORY:           { name: 'التاريخ',           departmentCode: 'GEOGRAPHY_HISTORY' },
    PHILOSOPHY:        { name: 'الفلسفة',           departmentCode: 'PHILOSOPHY_SCIENCES' },
    PSYCHOLOGY:        { name: 'علم النفس',         departmentCode: 'PHILOSOPHY_SCIENCES' },
    CONSTITUTION:      { name: 'الدستور',           departmentCode: 'PHILOSOPHY_SCIENCES' },
    COMPUTER:          { name: 'الحاسوب',           departmentCode: 'COMPUTER' },
    PE:                { name: 'التربية البدنية',   departmentCode: 'PE' },
    ART:               { name: 'التربية الفنية',    departmentCode: 'ART' },
    MUSIC:             { name: 'التربية الموسيقية', departmentCode: 'MUSIC' },
    FRENCH:            { name: 'اللغة الفرنسية',    departmentCode: 'FRENCH' },
    LIBRARY:           { name: 'المكتبات',          departmentCode: 'LIBRARY' },
    PRACTICAL_STUDIES: { name: 'الدراسات العملية',  departmentCode: 'PRACTICAL_STUDIES' },
    COMMERCE:          { name: 'التجاري',           departmentCode: 'COMMERCE' },

    SOCIAL_STUDIES:          { name: 'الاجتماعيات',     departmentCode: 'GEOGRAPHY_HISTORY' },
    ENVIRONMENTAL_EDUCATION: { name: 'التربية البيئية', departmentCode: 'BIOLOGY_GEOLOGY' },
    STATISTICS:              { name: 'الإحصاء',         departmentCode: 'MATH' },

    FRENCH_ELECTIVE:         { name: 'اللغة الفرنسية (اختيار حرّ)', departmentCode: 'FRENCH' },
  },

  WINGS: [
    'جناح العاشر 1',
    'جناح العاشر 2',
    'جناح الحادي عشر',
    'جناح الثاني عشر',
  ],

  TEACHER_CATEGORIES: {
    HEAD_OF_DEPARTMENT: { order: 1, name: 'رئيس قسم بقيود صلبة' },
    ADMINISTRATIVE:     { order: 2, name: 'معلم بقيود إدارية' },
    SUBJECT_SPECIFIC:   { order: 3, name: 'معلم بقيود تخصصية' },
    REGULAR:            { order: 4, name: 'بلا قيود صلبة' },
  },

  TEACHERS_SHEET: {
    HEADER_ROW: 1,
    DATA_START_ROW: 2,
    MAX_TEACHERS: 150,
    COLUMNS: {
      CIVIL_ID:           { col: 1,  letter: 'A', width: 130, header: 'الرقم المدني' },
      FULL_NAME:          { col: 2,  letter: 'B', width: 220, header: 'الاسم الثلاثي' },
      SUBJECT:            { col: 3,  letter: 'C', width: 160, header: 'المادة' },

      SUBJECT_2:          { col: 4,  letter: 'D', width: 160, header: 'مادة ثانية' },
      DEPARTMENT:         { col: 5,  letter: 'E', width: 180, header: 'القسم' },
      WEEKLY_LOAD:        { col: 6,  letter: 'F', width: 100, header: 'النصاب الأسبوعي' },
      CATEGORY:           { col: 7,  letter: 'G', width: 180, header: 'الفئة' },
      WING:               { col: 8,  letter: 'H', width: 140, header: 'الجناح' },
      IS_WING_SUPERVISOR: { col: 9,  letter: 'I', width: 110, header: 'مشرف جناح؟' },
      EMAIL:              { col: 10, letter: 'J', width: 220, header: 'البريد الإلكتروني' },
      NOTES:              { col: 11, letter: 'K', width: 250, header: 'ملاحظات' },

      NICKNAME:           { col: 12, letter: 'L', width: 160, header: 'اسم الشهرة' },

      USER_ID:            { col: 13, letter: 'M', width: 260, header: 'User ID' },

      INTERNAL_CODE:      { col: 14, letter: 'N', width: 110, header: 'الرمز الداخليّ' },
    },

    WEEKLY_LOAD_WARNING: { MIN: 4, MAX: 28 },

    CIVIL_ID_REGEX: '^\\d{12}$',
    CIVIL_ID_ERROR_MSG: 'الرقم المدني يجب أن يتكون من 12 رقمًا بالضبط',

    EMAIL_REGEX: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$',
    EMAIL_ERROR_MSG: 'صيغة البريد الإلكتروني غير صحيحة',
  },

  SUBJECT_MAP_SHEET: {
    NAME: '_SubjectMap',
    COLUMNS: { SUBJECT_NAME: 1, DEPARTMENT_NAME: 2 },
  },

  WALL_ROW_MAP_SHEET: {
    NAME: '_WallRowMap',
    HEADER_ROW: 1,
    DATA_START_ROW: 2,
    COLUMNS: {
      WALL_ROW: { col: 1, letter: 'A', width: 110, header: 'صفّ الجدار' },
      CIVIL_ID: { col: 2, letter: 'B', width: 140, header: 'الرقم المدني' },
    },
  },

  NICKNAME_MIRROR_SHEET: {
    NAME: '_NicknameMirror',
    HEADER_ROW: 1,
    DATA_START_ROW: 2,
    COLUMNS: {
      CIVIL_ID:          { col: 1, letter: 'A', width: 130, header: 'الرقم المدني' },
      APPLIED_NAME:      { col: 2, letter: 'B', width: 220, header: 'اسم العرض المُطبَّق' },
      SOURCE:            { col: 3, letter: 'C', width: 90,  header: 'المصدر' },
      RECORDED_NICKNAME: { col: 4, letter: 'D', width: 220, header: 'اسم الشهرة المُسجَّل' },
    },

    SOURCE_AUTO:   'آليّ',
    SOURCE_MANUAL: 'يدويّ',

    DIALOG_MAX_ROWS: 20,
  },

  DOC_PROPERTIES: {
    OUTPUTS_STALE_KEY: 'OUTPUTS_STALE_SINCE_DEFERRED_SWAP',

    VIEW_FP_CLASSES:       'VIEW_FP_CLASSES_SCHEDULE',
    VIEW_FP_TEACHER_PAGES: 'VIEW_FP_TEACHER_PAGES',
  },

  SWAP_LOG_SHEET: {
    NAME: 'سجل التبديلات',
    HEADER_ROW: 1,
    DATA_START_ROW: 2,
    HEADER_COLOR: '#546e7a',
    COLUMNS: {
      DATE:       { col: 1,  letter: 'A', width: 130, header: 'التاريخ' },
      OPERATION:  { col: 2,  letter: 'B', width: 75,  header: 'العمليّة' },
      CIVIL_ID_A: { col: 3,  letter: 'C', width: 120, header: 'رقم مدني أ' },
      NAME_A:     { col: 4,  letter: 'D', width: 140, header: 'اسم أ وقتها' },
      CLASS_A:    { col: 5,  letter: 'E', width: 70,  header: 'صفّ أ' },
      SUBJECT_A:  { col: 6,  letter: 'F', width: 120, header: 'مادّة أ' },
      FROM_A:     { col: 7,  letter: 'G', width: 110, header: 'من أ' },
      TO_A:       { col: 8,  letter: 'H', width: 110, header: 'إلى أ' },
      CIVIL_ID_B: { col: 9,  letter: 'I', width: 120, header: 'رقم مدني ب' },
      NAME_B:     { col: 10, letter: 'J', width: 140, header: 'اسم ب وقتها' },
      CLASS_B:    { col: 11, letter: 'K', width: 70,  header: 'صفّ ب' },
      SUBJECT_B:  { col: 12, letter: 'L', width: 120, header: 'مادّة ب' },
      FROM_B:     { col: 13, letter: 'M', width: 110, header: 'من ب' },
      TO_B:       { col: 14, letter: 'N', width: 110, header: 'إلى ب' },
      STATUS:     { col: 15, letter: 'O', width: 110, header: 'الحالة' },
      DETAIL:     { col: 16, letter: 'P', width: 280, header: 'التفصيل' },
    },

    STATUS_PENDING:   'قيد التنفيذ',
    STATUS_APPLIED:   'مطبَّق',
    STATUS_REAPPLIED: 'أُعيد تطبيقه',
    STATUS_ALREADY:   'مطبَّق سلفًا',
    STATUS_FALLEN:    'ساقط',

    OP_SWAP: 'تبديل',
    OP_MOVE: 'نقل',

    DIALOG_MAX_ROWS: 20,
  },

  BREAK_BASELINE_SHEET: {
    NAME: '_BreakBaseline',
    HEADER_ROW: 1,
    DATA_START_ROW: 2,
    COLUMNS: {
      TYPE:    { col: 1, letter: 'A', width: 220, header: 'النوع' },
      KEY:     { col: 2, letter: 'B', width: 320, header: 'المفتاح المعرِّف' },
      WEIGHT:  { col: 3, letter: 'C', width: 70,  header: 'الوزن' },
      STAMP:   { col: 4, letter: 'D', width: 140, header: 'ختم التوليد' },
      PAYLOAD: { col: 5, letter: 'E', width: 420, header: 'الحمولة (JSON)' },
    },
  },

  BREAK_REPORT: {

    SOURCE: {
      GENERATED: 'من التوليد',
      MANUAL:    'تبديل يدويّ',
      UNKNOWN:   'غير معروف',
    },

    SOURCE_MANUAL_BG: '#fff3d6',
    SOURCE_MANUAL_FG: '#8a5a00',

    MATCH_NA_TEXT: 'المقارنة مع _RepairReport غير منطبقة — الجدول تغيّر يدويًّا بعد التوليد',
  },

  CLASSES_SHEET: {
    NAME: 'الصفوف',
    HEADER_ROW: 1,
    DATA_START_ROW: 2,
    MAX_CLASSES: 30,
    HEADER_COLOR: '#43a047',
    COLUMNS: {
      INTERNAL_ID:    { col: 1, letter: 'A', width: 120, header: 'المعرّف الداخلي' },
      DISPLAY_NAME:   { col: 2, letter: 'B', width: 100, header: 'اسم الصفّ' },
      STAGE:          { col: 3, letter: 'C', width: 110, header: 'المرحلة' },
      TRACK:          { col: 4, letter: 'D', width: 100, header: 'المسار' },
      STUDENTS_COUNT: { col: 5, letter: 'E', width: 90,  header: 'عدد الطلّاب' },
      ELECTIVE_1:     { col: 6, letter: 'F', width: 150, header: 'اختيار حرّ 1' },
      ELECTIVE_2:     { col: 7, letter: 'G', width: 150, header: 'اختيار حرّ 2' },
      NOTES:          { col: 8, letter: 'H', width: 250, header: 'ملاحظات' },
    },
  },

  STAGES: [
    { name: 'العاشر',   track: 'مشترك', code: '10'  },
    { name: '11 علمي', track: 'علمي',  code: '11s' },
    { name: '11 أدبي', track: 'أدبي',  code: '11l' },
    { name: '12 علمي', track: 'علمي',  code: '12s' },
    { name: '12 أدبي', track: 'أدبي',  code: '12l' },
  ],

  ELECTIVE_SUBJECTS: [
    'التربية الموسيقية',
    'التربية الفنية',
    'المكتبات',
    'الدراسات العملية',
    'التجاري',
    'التربية البيئية',
    'اللغة الفرنسية (اختيار حرّ)',
  ],

  CLASS_STUDENTS: {
    DEFAULT: 25,
    WARN_BELOW: 15,
    WARN_ABOVE: 25,
  },

  CLASS_MAP_SHEET: {
    NAME: '_ClassMap',
    COLUMNS: {
      STAGE_NAME: 1,
      TRACK_NAME: 2,
    },
  },

  SUBJECTS_SHEET: {
    NAME: 'المواد',
    HEADER_ROW: 1,

    HEADER_ROW_HEIGHT: 170,
    HEADER_TEXT_ROTATION: -90,
    DATA_START_ROW: 2,
    MAX_ROWS: 30,
    HEADER_COLOR: '#7e57c2',
    HEADER_TEXT_COLOR: '#ffffff',
    COLUMNS: {
      CLASS_NAME:        { col: 1,  letter: 'A', width: 80, header: 'اسم الصف' },
      ISLAMIC:           { col: 2,  letter: 'B', width: 50, header: 'التربية الإسلامية' },
      ARABIC:            { col: 3,  letter: 'C', width: 50, header: 'اللغة العربية' },
      ENGLISH:           { col: 4,  letter: 'D', width: 50, header: 'اللغة الإنجليزية' },
      FRENCH:            { col: 5,  letter: 'E', width: 50, header: 'اللغة الفرنسية' },
      MATH:              { col: 6,  letter: 'F', width: 50, header: 'الرياضيات' },
      CHEMISTRY:         { col: 7,  letter: 'G', width: 50, header: 'الكيمياء' },
      PHYSICS:           { col: 8,  letter: 'H', width: 50, header: 'الفيزياء' },
      BIOLOGY:           { col: 9,  letter: 'I', width: 50, header: 'الأحياء' },
      GEOLOGY:           { col: 10, letter: 'J', width: 50, header: 'الجيولوجيا' },
      HISTORY:           { col: 11, letter: 'K', width: 50, header: 'التاريخ' },
      GEOGRAPHY:         { col: 12, letter: 'L', width: 50, header: 'الجغرافيا' },
      SOCIAL_STUDIES:    { col: 13, letter: 'M', width: 50, header: 'الاجتماعيات' },
      PHILOSOPHY:        { col: 14, letter: 'N', width: 50, header: 'الفلسفة' },
      PSYCHOLOGY:        { col: 15, letter: 'O', width: 50, header: 'علم النفس' },
      CONSTITUTION:      { col: 16, letter: 'P', width: 50, header: 'الدستور' },
      COMPUTER:          { col: 17, letter: 'Q', width: 50, header: 'الحاسوب' },
      PE:                { col: 18, letter: 'R', width: 50, header: 'التربية البدنية' },
      MUSIC:             { col: 19, letter: 'S', width: 50, header: 'التربية الموسيقية' },
      ART:               { col: 20, letter: 'T', width: 50, header: 'التربية الفنية' },
      COMMERCE:          { col: 21, letter: 'U', width: 50, header: 'التجاري' },
      LIBRARY:           { col: 22, letter: 'V', width: 50, header: 'المكتبات' },
      PRACTICAL_STUDIES: { col: 23, letter: 'W', width: 50, header: 'الدراسات العملية' },

      ENVIRONMENTAL_EDUCATION: { col: 24, letter: 'X',  width: 50, header: 'التربية البيئية' },
      STATISTICS:        { col: 25, letter: 'Y',  width: 50, header: 'الإحصاء' },

      FRENCH_ELECTIVE:   { col: 26, letter: 'Z',  width: 50, header: 'اللغة الفرنسية (اختيار حرّ)' },
      TOTAL:             { col: 27, letter: 'AA', width: 60, header: 'المجموع' },
    },
    REQUIRED_TOTAL: 35,

  },

  SUBJECT_TO_ALLOWED_DEPARTMENTS: {
    'التربية الإسلامية':  ['التربية الإسلامية'],
    'اللغة العربية':      ['اللغة العربية'],
    'اللغة الإنجليزية':   ['اللغة الإنجليزية'],
    'اللغة الفرنسية':     ['اللغة الفرنسية'],
    'الرياضيات':          ['الرياضيات'],
    'الكيمياء':           ['الفيزياء والكيمياء'],
    'الفيزياء':           ['الفيزياء والكيمياء'],
    'الأحياء':            ['الأحياء والجيولوجيا'],
    'الجيولوجيا':         ['الأحياء والجيولوجيا'],
    'التاريخ':            ['الجغرافيا والتاريخ'],
    'الجغرافيا':          ['الجغرافيا والتاريخ'],
    'الاجتماعيات':        ['الجغرافيا والتاريخ', 'العلوم الفلسفية'],
    'الفلسفة':            ['العلوم الفلسفية'],
    'علم النفس':          ['العلوم الفلسفية'],
    'الدستور':            ['الجغرافيا والتاريخ', 'العلوم الفلسفية'],
    'الحاسوب':            ['الحاسوب'],
    'التربية البدنية':    ['التربية البدنية'],
    'التربية الموسيقية':  ['التربية الموسيقية'],
    'التربية الفنية':     ['التربية الفنية'],
    'التجاري':            ['التجاري'],
    'المكتبات':           ['المكتبات'],
    'الدراسات العملية':   ['الدراسات العملية'],

    'التربية البيئية':    ['الأحياء والجيولوجيا'],
    'الإحصاء':            ['الرياضيات'],

    'اللغة الفرنسية (اختيار حرّ)': ['اللغة الفرنسية'],
  },

  ASSIGNMENT_SHEET: {
    NAME: 'التوزيع',
    HEADER_ROW: 1,
    DATA_START_ROW: 2,
    MAX_ROWS: 30,
    HEADER_COLOR: '#3949ab',
    HEADER_TEXT_COLOR: '#ffffff',

    COL_WIDTH_CLASS_NAME: 80,
    COL_WIDTH_SUBJECT: 100,
    HEADER_ROW_HEIGHT: 170,
    HEADER_TEXT_ROTATION: -90,
  },

  TEACHER_LOAD_SHEET: {
    NAME: 'حمل المعلمين',
    HEADER_COLOR: '#5e35b1',
    HEADER_TEXT_COLOR: '#ffffff',
    NUM_COLS: 6,
    COL_WIDTHS: [170, 150, 120, 120, 90, 150],

    SUMMARY_HEADER_ROW: 1,
    DEPT_SUMMARY_START_ROW: 2,
    DEPT_SUMMARY_END_ROW: 17,

    TEACHER_LIST_HEADER_ROW: 20,
    TEACHER_LIST_DATA_ROW: 21,
  },

  TEACHER_LOAD_DATA_SHEET: {
    NAME: '_TeacherLoadData',
    HEADER_ROW: 1,
    DATA_START_ROW: 2,
    COLUMNS: {
      CIVIL_ID:      { col: 1, letter: 'A', header: 'الرقم المدني' },
      FULL_NAME:     { col: 2, letter: 'B', header: 'الاسم الكامل' },
      SHORT_NAME:    { col: 3, letter: 'C', header: 'الاسم القصير' },
      DEPARTMENT:    { col: 4, letter: 'D', header: 'القسم' },
      REQUIRED_LOAD: { col: 5, letter: 'E', header: 'النصاب المطلوب' },
      ACTUAL_LOAD:   { col: 6, letter: 'F', header: 'النصاب الفعلي' },
      DIFF:          { col: 7, letter: 'G', header: 'الفرق' },
      STATUS:        { col: 8, letter: 'H', header: 'الحالة' },
    },
  },

  SCHEDULE_DATA_SHEET: {
    NAME: '_ScheduleData',
    HEADER_ROW: 1,
    DATA_START_ROW: 2,
    COLUMNS: {
      KIND:         { col: 1,  letter: 'A', header: 'النوع' },
      CLASS_ID:     { col: 2,  letter: 'B', header: 'الصفّ' },
      DAY:          { col: 3,  letter: 'C', header: 'اليوم' },
      PERIOD:       { col: 4,  letter: 'D', header: 'الحصّة' },
      SUBJECT_KEY:  { col: 5,  letter: 'E', header: 'مفتاح المادّة' },
      SUBJECT_NAME: { col: 6,  letter: 'F', header: 'المادّة' },
      CIVIL_ID:     { col: 7,  letter: 'G', header: 'الرقم المدني' },
      SHORT_NAME:   { col: 8,  letter: 'H', header: 'الاسم القصير' },
      DEPARTMENT:   { col: 9,  letter: 'I', header: 'القسم' },
      CATEGORY:     { col: 10, letter: 'J', header: 'الفئة' },
      BREAK_TYPE:   { col: 11, letter: 'K', header: 'نوع الكسر' },
    },

    KIND_LESSON:  'LESSON',
    KIND_MEETING: 'MEETING',

    MANUAL_SWAP_TAG: 'MANUAL_SWAP',

    MEETING_LABELS: {
      DEPT_HEADS: 'اجتماع رؤساء الأقسام',
      DEPT:       'اجتماع القسم',
    },
  },

  LAST_PERIOD_RULES: {

    PRIORITY_DEPARTMENTS_FOR_SECOND: [
      'التربية الفنية',
      'التربية البدنية',
      'التربية الموسيقية',
      'المكتبات',
      'الدراسات العملية',
      'التجاري',
    ],

    BANNED_DEPARTMENTS: [
      'الرياضيات',
    ],

    TAIL_PREFERRED_SUBJECT_KEYS: [
      'MUSIC',
      'ART',
    ],
  },

  FIRST_PERIOD_RULES: {

    MAX_PERCENTAGE_OF_WORKLOAD: 0.12,

    ROUNDING_METHOD: 'round',

    EXEMPT_TEACHERS_WITH_CONSTRAINTS: false,
  },

  LAB_CONSTRAINTS: {
    PHYSICS_MAX_CONCURRENT: 2,
    CHEMISTRY_MAX_CONCURRENT: 2,
    GEOLOGY_MAX_CONCURRENT: 1,
    COMPUTER_MAX_CONCURRENT: 2,

    PE_MAX_CONCURRENT: 2,

    MUSIC_MAX_CONCURRENT: 2,
    ART_MAX_CONCURRENT: 2,
    ENFORCE_AS_HARD: true,
  },

  ADMIN_TEACHER_CONSTRAINTS: {
    AVOID_LAST_PERIOD: true,
    BREAK_ONLY_IF_WORKLOAD_IMPOSSIBLE: true,
  },

  FLEXIBILITY_REWARD_RULES: {

    PRIORITY_BUDGET: 1.0,
  },

  SCHEDULE_BUILDER: {
    MAX_LOCAL_BACKTRACK_ATTEMPTS: 50,

    MEETING_PLACEMENT: {
      IDEAL_DAY_GAP: 2,
      W_HOD_DAY: 50,
      W_DAY_LOAD: 1,
      W_OCCUPANCY: 1,
    },

    W_TRIPLE_FULL: 300,
    W_TRIPLE_LIGHT: 150,
    W_TRIPLE_REPEAT: 300,

    W_HOD_FIRST: 400,

    W_HOD_SIXTH_LOAD: 250,

    W_TAIL_SUBJECT: 250,

    W_GAP_EACH: 8,
    W_GAP_LARGE: 50,
    W_GAP_HUGE: 100,

    W_DEPT_RESERVE: 300,

    W_DEPT_HEAVY_BALANCE: 250,

    BROKEN_DAILY_FLOOR: 'BROKEN_DAILY_FLOOR',

    BROKEN_LAST_OVER_HARD:        'BROKEN_LAST_OVER_HARD',
    BROKEN_SUP_LAST_OVER:         'BROKEN_SUP_LAST_OVER',
    BROKEN_ADMIN_LAST:            'BROKEN_ADMIN_LAST',
    BROKEN_NON_PRIORITY_2ND_LAST: 'BROKEN_NON_PRIORITY_2ND_LAST',

    BONUS_LOW_QUOTA_2ND_LAST: 5,
  },

  BREAK_WEIGHTS: {

    BROKEN_DEPT_HEAD_LAST:        100000,

    BROKEN_CONSEC_HARD:           100000,

    BROKEN_LATE_START_HARD:       100000,

    BROKEN_CLASS_PAIR_HARD:       100000,

    BROKEN_FREE_DAY_HARD:         100000,

    BROKEN_NO_SYNC_HARD:          100000,
    BROKEN_MATH_LAST:             1000,
    BROKEN_LAST_OVER_HARD:        1000,
    BROKEN_LAB:                   800,
    SUPERVISOR_DEFICIT:           500,

    BROKEN_ADMIN_LAST:            1000,
    BROKEN_SUP_LAST_OVER:         400,
    BROKEN_NON_PRIORITY_2ND_LAST: 200,

    BROKEN_DEPT_HEAD_NOT_FIRST:   150,
    BROKEN_DAILY_CAP:             100,

    BROKEN_DAILY_FLOOR:           700,

    BROKEN_DEPT_RESERVE:          300,
  },

  CONSTRAINTS_SHEET: {
    NAME: 'القيود',
    HEADER_ROW: 1,
    DATA_START_ROW: 2,
    HEADER_COLOR: '#c62828',
    HEADER_TEXT_COLOR: '#ffffff',

    ENFORCEMENT_LEVELS: ['صلب', 'مرن موزون'],

    ENFORCEMENT_DISABLED_LEGACY: 'معطَّل',

    FREE_DAYS_ABSOLUTE: 'مطلق',

    PARAM_NAMES: {

      LAST_DESIRED_MAX:            'الحدّ المرغوب للحصص الأخيرة لكلّ معلّم',
      LAST_ALLOWED_MAX:           'الحدّ المسموح للحصص الأخيرة عند الضرورة',
      LAST_HARD_MAX:              'الحدّ الأقصى المطلق للحصص الأخيرة',
      LAST_SUPERVISOR_MAX:        'الحدّ الأقصى للحصص الأخيرة لمشرف الجناح',
      LAST_2ND_LIGHT_THRESHOLD:   'عتبة النصاب الخفيف للسابعة الثانية',
      LAST_2ND_WEIGHT_LIGHT:      'وزن السابعة الثانية — نصاب خفيف',
      LAST_2ND_WEIGHT_HEAVY:      'وزن السابعة الثانية — نصاب ثقيل',
      LAST_PREFER_DIFFERENT:      'تفضيل صفَّين مختلفَين للحصّتَين الأخيرتَين',

      FIRST_MAX_PERCENTAGE:       'النسبة القصوى من النصاب للحصة الأولى',
      FIRST_ROUNDING_METHOD:      'منهج التقريب للحصة الأولى',
      FIRST_HARD_MAX:             'الحدّ الأقصى المطلق للحصة الأولى',
      FIRST_EXEMPT_CONSTRAINED:   'استثناء ذوي القيود من سقف الحصة الأولى',
      W_HOD_FIRST:                'وزن مكافأة الحصّة الأولى لرؤساء الأقسام (نقاط)',

      ADMIN_AVOID_LAST:           'تجنّب الحصة الأخيرة للمعلم الإداري',
      ADMIN_BREAK_IF_IMPOSSIBLE:  'كسر قيد الإداري فقط عند استحالة النصاب',

      FLEX_PRIORITY_BUDGET:       'رصيد أولويّة المرونة لكلّ معلّم',

      ENFORCE_DAILY_COVERAGE:     'إلزام تغطية المادّة كلّ يوم',
      DAILY_COVERAGE_MIN_WEEKLY:  'أدنى نصابٍ أسبوعيّ لإلزام التغطية',
    },

    ROUNDING_VOCAB: ['قياسي', 'لأسفل', 'لأعلى'],
    ROUNDING_METHOD_MAP: {
      'قياسي': 'round',
      'لأسفل': 'floor',
      'لأعلى': 'ceil',
    },

    DEPT_TABLE_HEADERS: ['القسم', 'ممنوع من الأخيرة؟', 'أولويّة لتحمّل الأخيرة الثانية؟'],
    LAB_TABLE_HEADERS: ['المادّة', 'السعة المتزامنة'],

    TARGET_TYPE_VOCAB: ['معلّم', 'مادّة', 'دور'],

    RULE_SECTIONS: [
      { key: 'SUBJECT', targetType: 'مادّة', title: 'القسم الثالث: قيود المادّة الفرديّة',  short: 'الثالث: المادّة' },
      { key: 'ROLE',    targetType: 'دور',   title: 'القسم الرابع: قيود الدور الفرديّة',   short: 'الرابع: الدور' },
      { key: 'TEACHER', targetType: 'معلّم', title: 'القسم الخامس: قيود المعلّم الفرديّة', short: 'الخامس: المعلّم' },
    ],
    LEGACY_RULES_TITLE: 'القسم الثالث: القواعد الفرديّة',
    PARAMS_TITLE: 'القسم الأوّل: بارامترات القيود',
    TABLES_TITLE: 'القسم الثاني: جداول الأقسام والمختبرات',

    BAND: { ROWS: 2, MARK: '▸ ', NAV_LABEL: 'انتقل إلى:',
            NAV_NAMES: ['الأوّل', 'الثاني', 'الثالث', 'الرابع', 'الخامس'] },

    CONSEC_LENGTHS: [
      { label: 'حصّتان ثمّ فجوة',      len: 2 },
      { label: 'ثلاث حصص ثمّ فجوة',    len: 3 },
      { label: 'كلّ الحصص متتابعة',    len: 0 },
    ],

    RULE_SECTION_SPARE_ROWS: 5,

    ROLE_VOCAB: ['رؤساء الأقسام', 'مشرفو الأجنحة', 'إداريّون'],

    PATTERN_VOCAB: ['متتاليتان', 'لا تفضيل'],

    RULES_COLUMNS: {
      TARGET_TYPE:      { col: 1,  letter: 'A', width: 120, header: 'نوع الهدف' },
      TARGET:           { col: 2,  letter: 'B', width: 160, header: 'الهدف' },
      RULE_TYPE:        { col: 3,  letter: 'C', width: 180, header: 'نوع القيد' },
      PATTERN:          { col: 4,  letter: 'D', width: 120, header: 'النمط' },
      VALUE:            { col: 5,  letter: 'E', width: 110, header: 'القيمة' },
      ENFORCEMENT:      { col: 6,  letter: 'F', width: 130, header: 'مستوى الإلزام' },
      WEIGHT:           { col: 7,  letter: 'G', width: 80,  header: 'الوزن' },
      ENABLED:          { col: 8,  letter: 'H', width: 90,  header: 'مفعَّل' },
      NOTE:             { col: 9,  letter: 'I', width: 240, header: 'ملاحظة' },
    },

    RULE_TYPES_VOCAB: [
      _RT_NAMES.DAILY,
      _RT_NAMES.NO_PERIODS,
      _RT_NAMES.LAST_CAP,
      _RT_NAMES.DEPT_MEET_COUNT,
      _RT_NAMES.DEPT_MEET_DAY,
      _RT_NAMES.FREE_DAYS,
      _RT_NAMES.ALLOWED_PERIODS,
      _RT_NAMES.MEETING_EXEMPT,
      _RT_NAMES.PREFER_CONSEC,
      _RT_NAMES.GOVT_EXEMPT,
      _RT_NAMES.DEPT_MEET_PERIOD,
      _RT_NAMES.SEVENTH_LINK,
      _RT_NAMES.LATE_START,
      _RT_NAMES.CLASS_PAIR,
      _RT_NAMES.NO_SYNC,
      _RT_NAMES.CLASS_DOUBLE,
    ],

    RT: _RT_NAMES,

    TARGET_KEYS: { TEACHER: 'معلّم', SUBJECT: 'مادّة', ROLE: 'دور' },

    RULES_UNREAD_COLOR: '#e0e0e0',

    RULE_TYPE_SPECS: {
      [_RT_NAMES.DAILY]:            { targets: ['SUBJECT'],            pattern: true,  value: 'INT_POS',    levels: ['صلب', 'مرن موزون'], levelsNeedConsec: true, weight: true },

      [_RT_NAMES.NO_PERIODS]:       { targets: ['TEACHER', 'ROLE', 'SUBJECT'], pattern: false, value: 'PERIODS_OR_SLOTS', levels: ['صلب', 'مرن موزون'], weight: true, defaultLevel: 'صلب', defaultWeight: 50 },

      [_RT_NAMES.LAST_CAP]:         { targets: ['TEACHER', 'SUBJECT'], pattern: false, value: 'INT_NONNEG', levels: ['صلب', 'مرن موزون'], weight: true, defaultLevel: 'صلب', defaultWeight: 100 },
      [_RT_NAMES.DEPT_MEET_COUNT]:  { targets: ['SUBJECT'],            pattern: false, value: 'INT_NONNEG', levels: [],                   weight: false },
      [_RT_NAMES.DEPT_MEET_DAY]:    { targets: ['SUBJECT'],            pattern: false, value: 'DAY',        levels: ['صلب', 'مرن موزون'], weight: true },

      [_RT_NAMES.FREE_DAYS]:        { targets: ['TEACHER'],            pattern: false, value: 'DAYS',       levels: ['صلب', 'مرن موزون'], weight: true, defaultLevel: 'صلب', defaultWeight: 100 },
      [_RT_NAMES.ALLOWED_PERIODS]:  { targets: ['TEACHER'],            pattern: false, value: 'PERIODS',    levels: ['صلب'],             weight: false },
      [_RT_NAMES.MEETING_EXEMPT]:   { targets: ['TEACHER'],            pattern: false, value: 'NONE',       levels: [],                   weight: false },

      [_RT_NAMES.PREFER_CONSEC]:    { targets: ['TEACHER', 'SUBJECT'], pattern: false, value: 'CONSEC_LEN', levels: ['مرن موزون'],       weight: true, defaultWeight: 10 },
      [_RT_NAMES.GOVT_EXEMPT]:      { targets: ['TEACHER'],            pattern: false, value: 'NONE',       levels: [],                   weight: false },
      [_RT_NAMES.DEPT_MEET_PERIOD]: { targets: ['SUBJECT'],            pattern: false, value: 'PERIOD',     levels: ['صلب', 'مرن موزون'], weight: true },
      [_RT_NAMES.SEVENTH_LINK]:     { targets: ['TEACHER'],            pattern: false, value: 'TEACHER',    levels: ['مرن موزون'],       weight: true },
      [_RT_NAMES.LATE_START]:       { targets: ['TEACHER'],            pattern: false, value: 'NONE',       levels: ['صلب', 'مرن موزون'], weight: true, defaultLevel: 'مرن موزون', defaultWeight: 200 },

      [_RT_NAMES.NO_SYNC]:          { targets: ['TEACHER'],            pattern: 'TEACHER', value: 'PERIODS_OR_SLOTS', levels: ['صلب', 'مرن موزون'], weight: true, defaultLevel: 'صلب' },
      [_RT_NAMES.CLASS_PAIR]:       { targets: ['TEACHER', 'SUBJECT'], pattern: false, value: 'NONE',       levels: ['صلب', 'مرن موزون'], weight: true, defaultLevel: 'مرن موزون', defaultWeight: 100 },

      [_RT_NAMES.CLASS_DOUBLE]:     { targets: ['TEACHER', 'SUBJECT'], pattern: false, value: 'RECESS_COST', levels: ['مرن موزون'],      weight: true, defaultWeight: 30 },
    },

    LEGACY_RULE_TYPES: {
      'لا حصّة أولى':  { to: _RT_NAMES.NO_PERIODS, period: 'FIRST', level: 'مرن موزون' },
      'لا حصّة أخيرة': { to: _RT_NAMES.NO_PERIODS, period: 'LAST', level: 'مرن موزون' },
      'خانات محجوبة':  { to: _RT_NAMES.NO_PERIODS, keepValue: true, level: 'صلب' },
    },

  },

  PREFERENCES_SHEET: {
    NAME: 'التفضيلات',

    HEADER_ROW: 2,
    DATA_START_ROW: 3,
    HEADER_COLOR: '#1565c0',
    TAB_COLOR: '#1565c0',

    COLUMNS: {
      CIVIL_ID:          { col: 1,  letter: 'A', width: 130, header: 'الرقم المدني' },
      TEACHER_NAME:      { col: 2,  letter: 'B', width: 160, header: 'الاسم' },
      TIMING:            { col: 3,  letter: 'C', width: 180, header: 'توقيت الحصص' },
      ANNOYING_PERIOD:   { col: 4,  letter: 'D', width: 160, header: 'الحصة المزعجة' },
      DISTRIBUTION:      { col: 5,  letter: 'E', width: 200, header: 'شكل التوزيع' },
      TOP_PRIORITY:      { col: 6,  letter: 'F', width: 200, header: 'الأولوية القصوى' },
      FLEXIBILITY_COUNT: { col: 7,  letter: 'G', width: 120, header: 'عدد الرغبات' },
      NOTES:             { col: 8,  letter: 'H', width: 200, header: 'ملاحظات' },
      TIMESTAMP:         { col: 9,  letter: 'I', width: 150, header: 'آخر تحديث' },
      MANUAL_LOCK:       { col: 10, letter: 'J', width: 80,  header: 'قفل' },
      DATA_SOURCE:       { col: 11, letter: 'K', width: 100, header: 'المصدر' },
    },

    MAX_ROWS: 160,

    LOCK_MARK: '✓',
    LOCK_VOCAB: ['✓', ''],
    LOCKED_ROW_COLOR: '#fff9c4',

    CIVIL_ID_MIN: 100000000000,
    CIVIL_ID_MAX: 999999999999,

    CHOICES: {
      TIMING: [
        'الحصص الأولى من اليوم',
        'حصص منتصف اليوم',
        'الحصص الأخيرة',
        'مرن، لا أُفضّل توقيتًا معينًا',
      ],
      ANNOYING_PERIOD: [
        'الحصة الأولى',
        'الحصة الأخيرة',
        'الحصة التي تلي الفرصة مباشرة',
        'لا توجد حصة تُزعجني تحديدًا',
      ],
      DISTRIBUTION: [
        'متّصلة (حصص متتالية دون فاصل)',
        'متّصلة مع فرصة بينها (مقبول أن تتخلّلها الفرصة المدرسية)',
        'متفرّقة (موزّعة على اليوم مع فجوات)',
        'مرن، لا أُفضّل نمطًا معينًا',
      ],
      TOP_PRIORITY: [
        'توقيت الحصص (أولى / منتصف / أخيرة)',
        'تجنّب الحصة المُزعجة',
        'شكل توزيع الحصص في اليوم (متصلة / متفرقة)',
      ],
    },

    FLEXIBLE_ANSWERS: {
      TIMING:       'مرن، لا أُفضّل توقيتًا معينًا',
      ANNOYING:     'لا توجد حصة تُزعجني تحديدًا',
      DISTRIBUTION: 'مرن، لا أُفضّل نمطًا معينًا',
    },

    SOURCE: {
      SURVEY:  'استبيان',
      MANUAL:  'يدوي',
      EMPTY:   '',
    },
  },

  TEACHERS_SCHEDULE_SHEET: {
    NAME: 'جدول المعلّمين',

    OFFICIAL: {
      MINISTRY: '',
      AREA:     '',
      SCHOOL:   '',
      TITLE:    'جدول المعلّمين',
    },

    COLORS: {
      DAY_HEADER:         '#37474F',
      DAY_HEADER_TEXT:    '#FFFFFF',
      PERIOD_HEADER:      '#546E7A',
      PERIOD_HEADER_TEXT: '#FFFFFF',
      TEACHER_COL:        '#ECEFF1',
      TEACHER_COL_TEXT:   '#212121',
      ZEBRA:              '#FAFAFA',
      EMPTY_CELL:         '#FFFFFF',
      MEETING:            '#CFD8DC',
      MEETING_TEXT:       '#212121',
      LESSON_CLASS_TEXT:  '#212121',
      LESSON_SUBJECT_TEXT:'#546E7A',
      TITLE_TEXT:         '#212121',
      OFFICIAL_TEXT:      '#37474F',
      GRID_LINE:          '#B0BEC5',
      DAY_SEPARATOR:      '#607D8B',
      LEGEND_TEXT:        '#37474F',
    },

    BREAK_BORDER_COLORS: {
      BROKEN_DAILY_CAP: '#C62828',
      BROKEN_LAB:       '#EF6C00',
      BROKEN_MATH_LAST: '#6A1B9A',
      DEFAULT:          '#9E9E9E',
    },

    BREAK_PRIORITY: ['BROKEN_DAILY_CAP', 'BROKEN_LAB', 'BROKEN_MATH_LAST'],

    TEACHER_COL_WIDTH:  150,
    PERIOD_COL_WIDTH:   72,
    TEACHER_ROW_HEIGHT: 44,
    OFFICIAL_ROW_HEIGHT:24,
    LEGEND_ROW_HEIGHT:  26,
    GRID_HEADER_HEIGHT: 26,

    FONT_TITLE:         18,
    FONT_OFFICIAL:      11,
    FONT_LESSON_CLASS:  9,
    FONT_LESSON_SUBJECT:8,
    FONT_MEETING:       9,
    FONT_TEACHER_NAME:  10,
    FONT_TEACHER_DEPT:  8,

    LOGO: {
      ROW:  1,
      COL:  1,
      ROWS: 3,
      COLS: 1,
    },
  },
};
