export const HR_CONTRACTS_STORAGE_KEY = 'hr_contracts_v2';
export const LEGACY_HR_RECORDS_STORAGE_KEY = 'hr_records_v1';

export const HR_CONTRACT_TYPES = {
  EMPLOYMENT: 'employment',
  TRAINING: 'training',
};

export const HR_CONTRACT_TYPE_META = {
  [HR_CONTRACT_TYPES.EMPLOYMENT]: {
    id: HR_CONTRACT_TYPES.EMPLOYMENT,
    label: 'عقد عمل',
    shortLabel: 'عقد عمل',
    subtitle: 'عقد عمل موحد وفق نظام العمل السعودي ومنصة قوى (16 بنداً)',
    badgeClass: 'bg-sky-50 text-[#0f294a] ring-1 ring-sky-200',
  },
  [HR_CONTRACT_TYPES.TRAINING]: {
    id: HR_CONTRACT_TYPES.TRAINING,
    label: 'عقد تدريب',
    shortLabel: 'عقد تدريب',
    subtitle: 'عرض وعقد تدريب وتأهيل مهني شامل المهام والمقابل المالي والتوقيعات',
    badgeClass: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
  },
};

export const EMPLOYMENT_CONTRACT_SECTIONS = [
  {
    id: 'contractInfo',
    number: '1',
    title: 'بيانات العقد',
    defaultOpen: true,
    layout: 'grid',
    fields: [
      { key: 'contractNumber', label: 'رقم العقد', type: 'text', placeholder: 'مثال: EMP-2026-001', required: true },
      {
        key: 'contractType',
        label: 'نوع العقد',
        type: 'select',
        options: ['محدد المدة', 'غير محدد المدة', 'عقد عمل موسمي', 'عقد عمل مؤقت'],
      },
      { key: 'executionDate', label: 'تاريخ إبرام العقد', type: 'date' },
      { key: 'commencementDate', label: 'تاريخ مباشرة العمل', type: 'date' },
      { key: 'startingDate', label: 'تاريخ بداية العقد', type: 'date' },
      { key: 'executionLocation', label: 'مكان إبرام العقد', type: 'text', placeholder: 'مثال: الرياض - المملكة العربية السعودية' },
    ],
  },
  {
    id: 'firstParty',
    number: '2',
    title: 'بيانات الطرف الأول (صاحب العمل)',
    defaultOpen: true,
    layout: 'grid',
    fields: [
      { key: 'establishmentName', label: 'اسم المنشأة (صاحب العمل)', type: 'text', placeholder: 'أدخل اسم المنشأة', required: true },
      { key: 'establishmentType', label: 'نوع المنشأة', type: 'text', placeholder: 'مثال: شركة ذات مسؤولية محدودة / مؤسسة فردية' },
      { key: 'unifiedNationalNo', label: 'الرقم الوطني الموحد (700)', type: 'text', placeholder: '700XXXXXXX', dir: 'ltr' },
      { key: 'firstPartyNationalAddress', label: 'العنوان الوطني', type: 'text', placeholder: 'المدينة، الحي، الشارع، الرمز البريدي' },
      { key: 'establishmentPhone', label: 'رقم هاتف المنشأة', type: 'tel', placeholder: '011XXXXXXX', dir: 'ltr' },
      { key: 'firstPartyMobile', label: 'رقم الجوال', type: 'tel', placeholder: '05XXXXXXXX', dir: 'ltr' },
      { key: 'establishmentEmail', label: 'البريد الإلكتروني الرسمي للمنشأة', type: 'email', placeholder: 'hr@company.sa', dir: 'ltr' },
      { key: 'signatoryRepresentative', label: 'ممثل التوقيع', type: 'text', placeholder: 'الاسم الكامل لممثل المنشأة' },
      { key: 'signatoryIdNo', label: 'رقم الهوية لممثل التوقيع', type: 'text', placeholder: '10XXXXXXXX', dir: 'ltr' },
      { key: 'signatoryCapacity', label: 'الصفة', type: 'text', placeholder: 'مثال: المدير العام / المفوض بالتوقيع' },
      { key: 'capacityDocument', label: 'مستند الصفة', type: 'text', placeholder: 'مثال: السجل التجاري / وكالة شرعية رقم...' },
    ],
  },
  {
    id: 'secondParty',
    number: '3',
    title: 'بيانات الطرف الثاني (الموظف)',
    defaultOpen: true,
    layout: 'grid',
    fields: [
      { key: 'employeeName', label: 'اسم الموظف', type: 'text', placeholder: 'الاسم الرباعي كاملاً', required: true },
      { key: 'nationality', label: 'الجنسية', type: 'text', placeholder: 'مثال: سعودي / مصري / أردني' },
      {
        key: 'idType',
        label: 'نوع الهوية',
        type: 'select',
        options: ['هوية وطنية', 'إقامة', 'جواز سفر', 'هوية مقيم خليجي'],
      },
      { key: 'idNo', label: 'رقم الهوية / الإقامة', type: 'text', placeholder: '10XXXXXXXX / 2XXXXXXXXX', dir: 'ltr', required: true },
      {
        key: 'gender',
        label: 'الجنس',
        type: 'select',
        options: ['ذكر', 'أنثى'],
      },
      {
        key: 'maritalStatus',
        label: 'الحالة الاجتماعية',
        type: 'select',
        options: ['أعزب', 'متزوج', 'مطلق', 'أرمل'],
      },
      { key: 'birthDate', label: 'تاريخ الميلاد', type: 'date' },
      { key: 'secondPartyNationalAddress', label: 'العنوان الوطني', type: 'text', placeholder: 'المدينة، الحي، الرمز البريدي' },
      { key: 'educationLevel', label: 'المؤهل العلمي', type: 'text', placeholder: 'مثال: بكالوريوس / ماجستير / دبلوم' },
      { key: 'speciality', label: 'التخصص', type: 'text', placeholder: 'مثال: هندسة معمارية / محاسبة' },
      { key: 'secondPartyMobile', label: 'رقم الجوال', type: 'tel', placeholder: '05XXXXXXXX', dir: 'ltr' },
      { key: 'secondPartyEmail', label: 'البريد الإلكتروني', type: 'email', placeholder: 'employee@email.com', dir: 'ltr' },
    ],
  },
  {
    id: 'professionAndLocation',
    number: '4',
    title: 'المهنة ومكان العمل',
    defaultOpen: true,
    layout: 'grid',
    fields: [
      { key: 'occupation', label: 'المهنة', type: 'text', placeholder: 'المهنة حسب التصنيف السعودي للمهن' },
      { key: 'jobTitle', label: 'المسمى الوظيفي', type: 'text', placeholder: 'مثال: مهندس تصميم داخلي / محاسب مالي' },
      { key: 'workDomain', label: 'نطاق العمل', type: 'text', placeholder: 'مثال: التصميم والهندسة / الإدارة المالية' },
      { key: 'workLocation', label: 'مقر العمل', type: 'text', placeholder: 'مثال: المقر الرئيسي - الرياض' },
      {
        key: 'workType',
        label: 'نوع العمل',
        type: 'select',
        options: ['دوام كامل', 'دوام جزئي', 'عمل عن بُعد', 'عمل مرن'],
      },
    ],
  },
  {
    id: 'contractPeriod',
    number: '5',
    title: 'مدة العقد',
    defaultOpen: false,
    layout: 'stack',
    fields: [
      {
        key: 'contractDurationTerms',
        label: 'مدة العقد وشروط السريان والتجديد',
        type: 'textarea',
        rows: 3,
        placeholder: 'حدد مدة العقد وشروط التجديد التلقائي أو الإشعار بعدم الرغبة في التجديد',
      },
    ],
  },
  {
    id: 'probationaryPeriod',
    number: '6',
    title: 'فترة التجربة',
    defaultOpen: false,
    layout: 'stack',
    fields: [
      {
        key: 'probationDuration',
        label: 'مدة فترة التجربة والأيام المستبعدة',
        type: 'textarea',
        rows: 3,
      },
      {
        key: 'probationTerminationRules',
        label: 'أحكام إنهاء العقد خلال فترة التجربة',
        type: 'textarea',
        rows: 3,
      },
    ],
  },
  {
    id: 'workHoursAndRest',
    number: '7',
    title: 'ساعات العمل والراحة الأسبوعية',
    defaultOpen: false,
    layout: 'grid',
    fields: [
      { key: 'workingDaysPerWeek', label: 'أيام العمل العادية في الأسبوع', type: 'text', placeholder: 'مثال: 5 أيام أو 6 أيام' },
      { key: 'weeklyWorkingHours', label: 'ساعات العمل الأسبوعية', type: 'text', placeholder: 'مثال: 48 ساعة أسبوعياً (8 ساعات يومياً)' },
      { key: 'weeklyRestDays', label: 'أيام الراحة الأسبوعية', type: 'text', placeholder: 'مثال: يوم الجمعة (أو الجمعة والسبت)' },
    ],
  },
  {
    id: 'annualLeaves',
    number: '8',
    title: 'الإجازات السنوية',
    defaultOpen: false,
    layout: 'stack',
    fields: [
      { key: 'annualLeaveEntitlement', label: 'استحقاق الإجازة السنوية (أيام/سنة)', type: 'text', placeholder: 'مثال: 21 يوماً سنوياً وتزاد إلى 30 يوماً بعد 5 سنوات' },
      { key: 'unusedLeaveCompensation', label: 'التعويض عن الإجازات غير المستخدمة', type: 'textarea', rows: 2 },
      { key: 'leaveSchedulingRules', label: 'قواعد جدولة وتأجيل الإجازات', type: 'textarea', rows: 2 },
    ],
  },
  {
    id: 'wageAndBenefits',
    number: '9',
    title: 'الأجر والمزايا',
    defaultOpen: true,
    layout: 'grid',
    fields: [
      { key: 'basicWage', label: 'الأجر الأساسي (ر.س)', type: 'number', placeholder: '0.00', dir: 'ltr' },
      { key: 'housingAllowance', label: 'بدل السكن (ر.س)', type: 'number', placeholder: '0.00', dir: 'ltr' },
      { key: 'transportationAllowance', label: 'بدل النقل (ر.س)', type: 'number', placeholder: '0.00', dir: 'ltr' },
      { key: 'totalWage', label: 'إجمالي الأجر (ر.س)', type: 'number', placeholder: 'يُحسب تلقائياً', dir: 'ltr' },
      {
        key: 'paymentMethod',
        label: 'طريقة دفع الأجر',
        type: 'select',
        options: ['تحويل بنكي عبر نظام حماية الأجور', 'تحويل بنكي مباشر', 'شيك بنكي'],
      },
      { key: 'wageDueDate', label: 'تاريخ استحقاق الأجر', type: 'text', placeholder: 'مثال: نهاية كل شهر ميلادي (يوم 28)' },
    ],
  },
  {
    id: 'bankAccount',
    number: '10',
    title: 'بيانات الحساب البنكي للطرف الثاني',
    defaultOpen: true,
    layout: 'grid',
    fields: [
      { key: 'bankName', label: 'اسم البنك', type: 'text', placeholder: 'مثال: مصرف الراجحي / البنك الأهلي السعودي' },
      { key: 'iban', label: 'رقم الآيبان (IBAN)', type: 'text', placeholder: 'SA0000000000000000000000', dir: 'ltr' },
    ],
  },
  {
    id: 'firstPartyObligations',
    number: '11',
    title: 'التزامات الطرف الأول',
    defaultOpen: false,
    layout: 'stack',
    fields: [
      { key: 'wagePaymentAndPortal', label: 'دفع الأجر وتوثيق العقود والأجور عبر المنصة', type: 'textarea', rows: 2 },
      { key: 'overtimeRules', label: 'التكليف بالعمل الإضافي وأجره والإجازة التعويضية', type: 'textarea', rows: 2 },
      { key: 'maxOvertimeRules', label: 'الحد الأقصى لساعات العمل الإضافي', type: 'textarea', rows: 2 },
      { key: 'healthCare', label: 'الرعاية الصحية (التأمين الصحي التعاوني)', type: 'textarea', rows: 2 },
      { key: 'gosiContributions', label: 'اشتراكات المؤسسة العامة للتأمينات الاجتماعية', type: 'textarea', rows: 2 },
      { key: 'statutoryLeaves', label: 'الإجازات السنوية والرسمية والمرضية وغيرها', type: 'textarea', rows: 2 },
      { key: 'returnOfDocuments', label: 'إعادة الشهادات والوثائق عند انتهاء العقد', type: 'textarea', rows: 2 },
      { key: 'finalSettlementTimeline', label: 'مهلة تصفية الأجر والمستحقات النهائية', type: 'textarea', rows: 2 },
      { key: 'endOfServiceAward', label: 'مكافأة نهاية الخدمة وحالات الاستثناء', type: 'textarea', rows: 2 },
      { key: 'workTaskExpenses', label: 'تكاليف ومصاريف مهام العمل', type: 'textarea', rows: 2 },
    ],
  },
  {
    id: 'secondPartyObligations',
    number: '12',
    title: 'التزامات الطرف الثاني',
    defaultOpen: false,
    layout: 'stack',
    fields: [
      { key: 'workExecution', label: 'إنجاز العمل وتنفيذ التعليمات', type: 'textarea', rows: 2 },
      { key: 'careOfTools', label: 'العناية بالأدوات والمهام والمواد وإعادة غير المستخدم منها', type: 'textarea', rows: 2 },
      { key: 'conductAndRules', label: 'السلوك والأنظمة واللوائح والأعراف والغرامات', type: 'textarea', rows: 2 },
      { key: 'disasterAssistance', label: 'تقديم العون والمساعدة في حالات الكوارث والأخطار', type: 'textarea', rows: 2 },
      { key: 'medicalExaminations', label: 'الخضوع للفحوصات الطبية', type: 'textarea', rows: 2 },
    ],
  },
  {
    id: 'applicableLawAndDisputes',
    number: '13',
    title: 'النظام الواجب التطبيق وتسوية النزاعات',
    defaultOpen: false,
    layout: 'stack',
    fields: [
      { key: 'applicableLaborLaw', label: 'نظام العمل السعودي وحلوله محل الاتفاقيات السابقة', type: 'textarea', rows: 2 },
      { key: 'governingLaws', label: 'الأنظمة المعمول بها في المملكة العربية السعودية', type: 'textarea', rows: 2 },
      { key: 'enforcementCourtJurisdiction', label: 'اختصاص محكمة التنفيذ فيما يخص سداد الأجر', type: 'textarea', rows: 2 },
      { key: 'amicableAndLaborCourts', label: 'التسوية الودية واختصاص المحاكم العمالية', type: 'textarea', rows: 2 },
    ],
  },
  {
    id: 'generalProvisions',
    number: '14',
    title: 'أحكام عامة',
    defaultOpen: false,
    layout: 'stack',
    fields: [
      { key: 'portalNotices', label: 'الإشعارات عبر المنصة وحجيتها النظامية', type: 'textarea', rows: 2 },
      { key: 'alternativeCommunication', label: 'وسائل التواصل البديلة عند تعذر خدمات المنصة', type: 'textarea', rows: 2 },
      { key: 'termsAcknowledgment', label: 'الإقرار بالاطلاع والموافقة على بنود العقد', type: 'textarea', rows: 2 },
      { key: 'gosiDeductionApproval', label: 'الموافقة على حسم اشتراك التأمينات الاجتماعية من الأجر', type: 'textarea', rows: 2 },
      { key: 'additionalTermsValidity', label: 'شروط صحة البنود الإضافية', type: 'textarea', rows: 2 },
      { key: 'gregorianCalendar', label: 'اعتماد التقويم الميلادي', type: 'textarea', rows: 2 },
      { key: 'arabicLanguagePrevalence', label: 'اعتماد اللغة العربية عند الاختلاف', type: 'textarea', rows: 2 },
      { key: 'amendableClausesPortal', label: 'البنود القابلة للتعديل عبر المنصة', type: 'textarea', rows: 2 },
      { key: 'amendmentDocumentation', label: 'الالتزام بتوثيق التعديلات', type: 'textarea', rows: 2 },
      { key: 'electronicCounterparts', label: 'النسخ الإلكترونية ومشاركة بيانات المنصة', type: 'textarea', rows: 2 },
    ],
  },
  {
    id: 'additionalTerms',
    number: '15',
    title: 'بنود إضافية',
    defaultOpen: false,
    layout: 'stack',
    fields: [
      {
        key: 'noticePeriod',
        label: 'فترة الإشعار',
        type: 'textarea',
        rows: 2,
        placeholder: 'مثال: يلتزم الطرفان بفترة إشعار مدتها 60 يوماً قبل إنهاء العقد أو عدم الرغبة في تجديده.',
      },
    ],
  },
  {
    id: 'appendixDefinitions',
    number: '16',
    title: 'الملحق (التعريفات)',
    defaultOpen: false,
    layout: 'stack',
    fields: [
      { key: 'defPortal', label: 'المنصة (Portal)', type: 'textarea', rows: 2 },
      { key: 'defConclusionDate', label: 'تاريخ إبرام العقد (Date of Contract Conclusion)', type: 'textarea', rows: 2 },
      { key: 'defConclusionPlace', label: 'مكان إبرام العقد (Place of Contract Conclusion)', type: 'textarea', rows: 2 },
      { key: 'defCommencementDate', label: 'تاريخ مباشرة العمل (Date of Commencement of Work)', type: 'textarea', rows: 2 },
      { key: 'defNotice', label: 'الإشعار (Notice)', type: 'textarea', rows: 2 },
      { key: 'defNetWage', label: 'صافي الأجر (Net Wage)', type: 'textarea', rows: 2 },
      { key: 'defPlaceOfWork', label: 'مكان العمل (Place of work)', type: 'textarea', rows: 2 },
      { key: 'defDay', label: 'اليوم (Day)', type: 'textarea', rows: 2 },
    ],
  },
];

export const TRAINING_CONTRACT_SECTIONS = [
  {
    id: 'headerOfferDetails',
    number: '0',
    title: 'ترويسة العقد وتفاصيل العرض التدريبي',
    defaultOpen: true,
    layout: 'grid',
    fields: [
      {
        key: 'establishmentNameAndLocation',
        label: 'اسم المنشأة وموقعها',
        type: 'text',
        placeholder: 'مثال: شركة ... - الرياض، المملكة العربية السعودية',
        required: true,
      },
      { key: 'offerDate', label: 'تاريخ العرض / العقد', type: 'date' },
      { key: 'recipientName', label: 'اسم المتدرب / المستلم', type: 'text', placeholder: 'الاسم الكامل للمتدرب', required: true },
      {
        key: 'offerTitle',
        label: 'عنوان العرض (البرنامج التدريبي والمدة)',
        type: 'text',
        placeholder: 'مثال: عرض تدريب في التصميم الداخلي لمدة 3 أشهر',
        required: true,
      },
      { key: 'workLocation', label: 'مقر العمل / التدريب', type: 'text', placeholder: 'مثال: المقر الرئيسي - الرياض' },
    ],
  },
  {
    id: 'trainingJobTitle',
    number: '1',
    title: 'المسمى الوظيفي',
    defaultOpen: true,
    layout: 'stack',
    fields: [
      { key: 'jobTitle', label: 'المسمى الوظيفي / التدريبي', type: 'text', placeholder: 'مثال: متدرب تصميم داخلي / مهندس متدرب' },
      {
        key: 'reportingLineAndCoordination',
        label: 'خط الإشراف المباشر ونطاق التنسيق',
        type: 'textarea',
        rows: 2,
        placeholder: 'مثال: يرفع تقاريره مباشرة إلى مدير قسم التصميم الداخلي وينسق مع فرق الهندسة والمشاريع.',
      },
    ],
  },
  {
    id: 'trainingPeriod',
    number: '2',
    title: 'فترة التدريب',
    defaultOpen: true,
    layout: 'stack',
    fields: [
      { key: 'commencementDate', label: 'تاريخ المباشرة', type: 'date' },
      {
        key: 'durationAndTamheer',
        label: 'مدة العقد والإنهاء التلقائي أو الاستبدال عند التسجيل في برنامج تمهير',
        type: 'textarea',
        rows: 3,
      },
      {
        key: 'conversionConditions',
        label: 'شروط التحويل إلى عقد عمل دائم',
        type: 'textarea',
        rows: 3,
      },
    ],
  },
  {
    id: 'keyResponsibilities',
    number: '3',
    title: 'المهام والمسؤوليات الرئيسية',
    defaultOpen: true,
    layout: 'stack',
    fields: [
      { key: 'respInteriorDesign', label: 'تصميم وتطوير الفراغات الداخلية', type: 'textarea', rows: 2 },
      { key: 'respExecutionDrawings', label: 'إعداد المخططات التنفيذية والتفصيلية', type: 'textarea', rows: 2 },
      { key: 'respMaterialsSelection', label: 'اختيار مواد التشطيب والأثاث', type: 'textarea', rows: 2 },
      { key: 'respEngineeringCoordination', label: 'التنسيق مع التخصصات الهندسية المختلفة', type: 'textarea', rows: 2 },
      { key: 'respProjectFollowUp', label: 'متابعة تنفيذ المشاريع', type: 'textarea', rows: 2 },
      { key: 'respQualityReview', label: 'مراجعة الجودة والالتزام بالتصميم والمواصفات', type: 'textarea', rows: 2 },
      { key: 'respSystemReporting', label: 'إعداد التقارير وتسجيل الأعمال والمهام في نظام الشركة', type: 'textarea', rows: 2 },
    ],
  },
  {
    id: 'financialCompensation',
    number: '4',
    title: 'المقابل المالي',
    defaultOpen: true,
    layout: 'grid',
    fields: [
      { key: 'monthlyBasicSalary', label: 'الراتب الأساسي الشهري / المكافأة الشهرية (ر.س)', type: 'number', placeholder: '0.00', dir: 'ltr' },
      {
        key: 'performanceBonus',
        label: 'مكافأة الأداء (بناءً على التقييم وتحقيق المراحل)',
        type: 'textarea',
        rows: 2,
      },
    ],
  },
  {
    id: 'otherTerms',
    number: '5',
    title: 'شروط أخرى',
    defaultOpen: true,
    layout: 'stack',
    fields: [
      {
        key: 'workingHoursAndDays',
        label: 'ساعات العمل اليومية وأيام العمل الأسبوعية',
        type: 'textarea',
        rows: 2,
        placeholder: 'مثال: 8 ساعات يومياً، 5 أيام عمل في الأسبوع (من الأحد إلى الخميس).',
      },
    ],
  },
  {
    id: 'acceptanceAndSignatures',
    number: '6',
    title: 'القبول والتوقيعات',
    defaultOpen: true,
    layout: 'grid',
    fields: [
      {
        key: 'candidateAcceptanceAndName',
        label: 'إقرار قبول المرشح / المتدرب والاسم',
        type: 'textarea',
        rows: 2,
      },
      { key: 'authorizedSignature', label: 'التوقيع المعتمد (صاحب العمل)', type: 'text', placeholder: 'اسم الجهة / الختم المعتمد' },
      { key: 'signatoryNameAndTitle', label: 'اسم المفوض بالتوقيع والمسمى الوظيفي', type: 'text', placeholder: 'مثال: أ. ... - المدير العام' },
      { key: 'signatureDate', label: 'تاريخ التوقيع', type: 'date' },
    ],
  },
];

export function createDefaultEmploymentData(companyName = '') {
  const today = new Date().toISOString().slice(0, 10);
  return {
    // 1. بيانات العقد
    contractNumber: '',
    contractType: 'محدد المدة',
    executionDate: today,
    commencementDate: today,
    startingDate: today,
    executionLocation: 'المملكة العربية السعودية',
    // 2. بيانات الطرف الأول
    establishmentName: companyName || '',
    establishmentType: 'شركة ذات مسؤولية محدودة',
    unifiedNationalNo: '',
    firstPartyNationalAddress: '',
    establishmentPhone: '',
    firstPartyMobile: '',
    establishmentEmail: '',
    signatoryRepresentative: '',
    signatoryIdNo: '',
    signatoryCapacity: 'المدير العام',
    capacityDocument: 'السجل التجاري',
    // 3. بيانات الطرف الثاني
    employeeName: '',
    nationality: '',
    idType: 'هوية وطنية',
    idNo: '',
    gender: 'ذكر',
    maritalStatus: 'أعزب',
    birthDate: '',
    secondPartyNationalAddress: '',
    educationLevel: '',
    speciality: '',
    secondPartyMobile: '',
    secondPartyEmail: '',
    // 4. المهنة ومكان العمل
    occupation: '',
    jobTitle: '',
    workDomain: '',
    workLocation: '',
    workType: 'دوام كامل',
    // 5. مدة العقد
    contractDurationTerms:
      'مدة هذا العقد سنة ميلادية واحدة تبدأ من تاريخ مباشرة العمل، ويتجدد تلقائياً لمدة مماثلة ما لم يُشعر أحد الطرفين الطرف الآخر بعدم رغبته في التجديد قبل انتهاء المدة المحددة وفقاً لفترة الإشعار المتفق عليها.',
    // 6. فترة التجربة
    probationDuration:
      'يخضع الطرف الثاني لفترة تجربة مدتها (90) يوماً تبدأ من تاريخ مباشرة العمل، ولا يدخل في حسابها إجازة عيدي الفطر والأضحى والإجازة المرضية، ويجوز تمديدها باتفاق مكتوب بما لا يتجاوز (180) يوماً.',
    probationTerminationRules:
      'يحق لكل من الطرفين إنهاء هذا العقد خلال فترة التجربة دون تعويض أو مكافأة نهاية خدمة أو إشعار مسبق وفقاً لأحكام نظام العمل السعودي.',
    // 7. ساعات العمل والراحة الأسبوعية
    workingDaysPerWeek: '5 أيام عمل في الأسبوع',
    weeklyWorkingHours: '40 ساعة أسبوعياً (8 ساعات يومياً)',
    weeklyRestDays: 'يومي الجمعة والسبت بأجر كامل',
    // 8. الإجازات السنوية
    annualLeaveEntitlement: '21 يوماً مدفوعة الأجر عن كل سنة عمل (وتزاد إلى 30 يوماً بعد إمضاء خمس سنوات متصلة)',
    unusedLeaveCompensation:
      'يستحق الطرف الثاني أجراً عن أيام الإجازة المستحقة التي لم يتمتع بها إذا ترك العمل قبل استعمالها، وذلك بنسبة المدة التي قضاها في العمل وفقاً لنظام العمل.',
    leaveSchedulingRules:
      'يحدد الطرف الأول مواعيد الإجازة السنوية وفقاً لمقتضيات العمل مع إشعار الطرف الثاني قبل موعدها بوقت كافٍ، ويجوز تأجيل الإجازة أو جزء منها للسنة التالية بموافقة الطرف الأول وفق النظام.',
    // 9. الأجر والمزايا
    basicWage: '',
    housingAllowance: '',
    transportationAllowance: '',
    totalWage: '',
    paymentMethod: 'تحويل بنكي عبر نظام حماية الأجور',
    wageDueDate: 'نهاية كل شهر ميلادي',
    // 10. الحساب البنكي
    bankName: '',
    iban: '',
    // 11. التزامات الطرف الأول
    wagePaymentAndPortal:
      'يلتزم الطرف الأول بدفع أجر الطرف الثاني المتفق عليه في موعد استحقاقه بالريال السعودي وتوثيق العقد وملفات الأجور عبر المنصة الإلكترونية المعتمدة (قوى / مدد).',
    overtimeRules:
      'عند تكليف الطرف الثاني بعمل إضافي، يلتزم الطرف الأول بدفع أجر إضافي يوازي أجر الساعة مضافاً إليه 50% من أجره الأساسي، أو منحه إجازة تعويضية مدفوعة الأجر بموافقة الطرف الثاني وفق النظام.',
    maxOvertimeRules:
      'يلتزم الطرف الأول بالحد الأقصى لساعات العمل الإضافي المنصوص عليه في نظام العمل السعودي ولائحته التنفيذية وبما لا يجاوز 720 ساعة سنوياً إلا بموافقة العامل.',
    healthCare:
      'يلتزم الطرف الأول بتوفير الرعاية الصحية والتأمين الطبي التعاوني للطرف الثاني ومن يعولهم وفق نظام الضمان الصحي التعاوني واللوائح المعمول بها في المملكة.',
    gosiContributions:
      'يلتزم الطرف الأول بتسجيل الطرف الثاني لدى المؤسسة العامة للتأمينات الاجتماعية وسداد الاشتراكات المقررة نظاماً في مواعيدها.',
    statutoryLeaves:
      'يلتزم الطرف الأول بمنح الطرف الثاني جميع الإجازات السنوية والرسمية والمرضية وإجازات المناسبات المقررة بموجب نظام العمل السعودي.',
    returnOfDocuments:
      'يلتزم الطرف الأول عند انتهاء العقد بإعادة جميع الشهادات والوثائق الأصلية التي أودعها الطرف الثاني لديه ومنحه شهادة خدمة عند الطلب دون مقابل.',
    finalSettlementTimeline:
      'يلتزم الطرف الأول بتصفية أجر الطرف الثاني وجميع مستحقاته النهائية خلال أسبوع واحد على الأكثر من تاريخ انتهاء العلاقة التعاقدية (أو خلال أسبوعين إذا كان الإنهاء من قبل العامل).',
    endOfServiceAward:
      'يلتزم الطرف الأول بدفع مكافأة نهاية الخدمة للطرف الثاني عند انتهاء العقد وفق أحكام المواد (84 و85 و87) من نظام العمل، مع مراعاة حالات الاستثناء الواردة في المادة (80).',
    workTaskExpenses:
      'يتحمل الطرف الأول كافة التكاليف والمصاريف الفعلية اللازمة لأداء مهام العمل والانتدابات المكلف بها الطرف الثاني وفق سياسة المنشأة.',
    // 12. التزامات الطرف الثاني
    workExecution:
      'يلتزم الطرف الثاني بإنجاز العمل الموكول إليه بإتقان وأمانة وفقاً لأصول المهنة وتعليمات الطرف الأول بما لا يخالف العقد والنظام والآداب العامة.',
    careOfTools:
      'يلتزم الطرف الثاني بالعناية التامة بالآلات والأدوات والمهمات والمواد المسلمة إليه والمحافظة عليها وإعادة غير المستخدم منها عند الطلب أو عند انتهاء العقد.',
    conductAndRules:
      'يلتزم الطرف الثاني بحسن السلوك والأخلاق أثناء العمل، والتقيد بالأنظمة واللوائح الداخلية للمنشأة والأعراف المرعية، ويتحمل الغرامات المترتبة على مخالفتها وفق اللائحة المعتمدة.',
    disasterAssistance:
      'يلتزم الطرف الثاني بتقديم كل عون ومساعدة دون أن يشترط لذلك أجراً إضافياً في حالات الكوارث والأخطار التي تهدد سلامة مكان العمل أو الأشخاص العاملين فيه.',
    medicalExaminations:
      'يلتزم الطرف الثاني بالخضوع للفحوصات الطبية التي يرغب الطرف الأول في إجرائها عليه قبل الالتحاق بالعمل أو أثناءه للتحقق من لياقته الصحية وخلوه من الأمراض المهنية أو المعدية.',
    // 13. النظام الواجب التطبيق وتسوية النزاعات
    applicableLaborLaw:
      'يخضع هذا العقد لنظام العمل السعودي ولائحته التنفيذية والقرارات الصادرة تنفيذاً له، ويحل هذا العقد محل كافة الاتفاقيات والعقود السابقة الشفهية أو الكتابية بين الطرفين.',
    governingLaws:
      'تُطبق الأنظمة واللوائح المعمول بها في المملكة العربية السعودية في كل ما لم يرد بشأنه نص صريح في هذا العقد.',
    enforcementCourtJurisdiction:
      'يُعد هذا العقد الموثق عبر المنصة سنداً تنفيذياً فيما يخص سداد الأجر المتفق عليه، وتختص محكمة التنفيذ بالنظر في طلبات التنفيذ المتعلقة به وفق الأنظمة المرعية.',
    amicableAndLaborCourts:
      'في حال نشوء أي نزاع بين الطرفين حول تفسير أو تنفيذ هذا العقد، يُسوى ودياً عبر إدارات التسوية الودية، وفي حال تعذر التسوية تختص المحاكم العمالية بالمملكة العربية السعودية بالفصل فيه.',
    // 14. أحكام عامة
    portalNotices:
      'تُعد الإشعارات والمراسلات المرسلة عبر المنصة الإلكترونية المعتمدة (قوى) منتجة لآثارها النظامية من تاريخ إرسالها.',
    alternativeCommunication:
      'في حال تعذر استخدام خدمات المنصة لأي سبب، تتم المراسلات والإشعارات عبر البريد الإلكتروني الرسمي أو العنوان الوطني أو رقم الجوال الموثق في هذا العقد.',
    termsAcknowledgment:
      'يقر الطرفان باطلاعهما الكامل على جميع بنود هذا العقد وفهمهما لمضمونها وموافقتهما التامة عليها دون إكراه.',
    gosiDeductionApproval:
      'يوافق الطرف الثاني على قيام الطرف الأول بحسم نسبة اشتراك التأمينات الاجتماعية المقررة نظاماً على العامل من أجره الشهري وتوريدها للمؤسسة.',
    additionalTermsValidity:
      'تُعد أي بنود إضافية مرفقة بهذا العقد صحيحة وملزمة ما لم تتعارض مع أحكام نظام العمل السعودي أو تنتقص من الحقوق المقررة للعامل نظاماً.',
    gregorianCalendar:
      'يُعتمد التقويم الميلادي في حساب جميع المدد والمواعيد والأجور الواردة في هذا العقد.',
    arabicLanguagePrevalence:
      'حُرر هذا العقد باللغة العربية، وفي حال ترجمته إلى لغة أخرى تكون اللغة العربية هي المعتمدة والمرجحة عند أي اختلاف في التفسير.',
    amendableClausesPortal:
      'يجوز للطرفين تعديل البنود القابلة للتعديل في هذا العقد عبر المنصة الإلكترونية بموافقة الطرفين.',
    amendmentDocumentation:
      'يلتزم الطرفان بتوثيق أي تعديل يطرأ على بنود العقد الأساسية أو الأجور أو المدة عبر المنصة المعتمدة ليكون نافذاً نظاماً.',
    electronicCounterparts:
      'حُرر هذا العقد إلكترونياً ويُحفظ لدى المنصة نسخة رسمية منه متاحة للطرفين، ويوافق الطرفان على مشاركة بيانات العقد مع الجهات الحكومية ذات العلاقة وفق الأنظمة.',
    // 15. بنود إضافية
    noticePeriod:
      'يلتزم كل من الطرفين بإشعار الطرف الآخر كتابياً قبل (60) يوماً على الأقل في حال عدم الرغبة في تجديد العقد أو الرغبة في إنهائه لسبب مشروع.',
    // 16. الملحق - التعريفات
    defPortal: 'المنصة: المنصة الإلكترونية الرسمية المعتمدة من وزارة الموارد البشرية والتنمية الاجتماعية لتوثيق عقود العمل (منصة قوى).',
    defConclusionDate: 'تاريخ إبرام العقد: التاريخ الذي يتم فيه توقيع واعتماد العقد إلكترونياً أو كتابياً بين الطرفين.',
    defConclusionPlace: 'مكان إبرام العقد: المدينة أو المقر الذي أُبرم فيه العقد داخل المملكة العربية السعودية.',
    defCommencementDate: 'تاريخ مباشرة العمل: التاريخ الفعلي الذي يبدأ فيه الطرف الثاني أداء مهام عمله لدى الطرف الأول.',
    defNotice: 'الإشعار: الإخطار الرسمي الموجه من أحد الطرفين للآخر عبر المنصة أو وسائل التواصل المعتمدة في العقد.',
    defNetWage: 'صافي الأجر: الأجر المستحق للطرف الثاني بعد إضافة البدلات وحسم الاستقطاعات النظامية المقررة.',
    defPlaceOfWork: 'مكان العمل: المقر الرئيسي أو الفرعي أو الموقع المحدد في العقد لأداء مهام العمل.',
    defDay: 'اليوم: اليوم الميلادي الواحد وفق التقويم الميلادي المعتمد.',
  };
}

export function createDefaultTrainingData(companyName = '') {
  const today = new Date().toISOString().slice(0, 10);
  return {
    // ترويسة العقد وتفاصيل العرض
    establishmentNameAndLocation: companyName ? `${companyName} - المملكة العربية السعودية` : '',
    offerDate: today,
    recipientName: '',
    offerTitle: 'عرض وعقد تدريب وتأهيل مهني لمدة 3 أشهر',
    workLocation: 'المقر الرئيسي للمنشأة',
    // 1. المسمى الوظيفي
    jobTitle: 'متدرب تصميم داخلي',
    reportingLineAndCoordination:
      'يرفع المتدرب تقاريره مباشرة إلى مدير قسم التصميم الداخلي، ويعمل بالتنسيق المستمر مع فرق التصميم والهندسة وإدارة المشاريع.',
    // 2. فترة التدريب
    commencementDate: today,
    durationAndTamheer:
      'تكون مدة هذا العقد التدريبي (3) أشهر تبدأ من تاريخ المباشرة، وينتهي تلقائياً بانتهاء مدته، أو يتم استبداله وتعديله تلقائياً عند تسجيل المتدرب واعتماده في برنامج التدريب على رأس العمل (تمهير) وفق ضوابط صندوق تنمية الموارد البشرية (هدف).',
    conversionConditions:
      'يُنظر في تحويل المتدرب إلى عقد عمل دائم بعد اجتياز فترة التدريب بنجاح، وذلك بناءً على تقييم الأداء الفني والالتزام المهني وتوافر الشاغر الوظيفي وموافقة الإدارة العليا.',
    // 3. المهام والمسؤوليات الرئيسية
    respInteriorDesign:
      'المشاركة في تصميم وتطوير الفراغات الداخلية وإعداد الأفكار التصميمية والرسومات الأولية وثلاثية الأبعاد وفق متطلبات المشاريع.',
    respExecutionDrawings:
      'إعداد وتطوير المخططات التنفيذية والتفصيلية (Shop Drawings) بدقة عالية وبما يتوافق مع المعايير الهندسية المعتمدة.',
    respMaterialsSelection:
      'المساعدة في اختيار مواد التشطيب والأثاث والإضاءة وإعداد لوحات المواد (Mood Boards & Material Boards) وجداول الكميات والمواصفات.',
    respEngineeringCoordination:
      'التنسيق الفني المستمر مع التخصصات الهندسية المختلفة (المعماري، الإنشائي، الكهرباء والميكانيكا MEP) لضمان تكامل المخططات وخلوها من التعارضات.',
    respProjectFollowUp:
      'متابعة سير تنفيذ المشاريع بالمواقع عند الحاجة والتأكد من مطابقة الأعمال المنفذة للمخططات المعتمدة والجدول الزمني.',
    respQualityReview:
      'مراجعة جودة المخرجات التصميمية والتنفيذية والتأكد من الالتزام التام بالتصميم المعتمد والمواصفات الفنية ومعايير الجودة بالشركة.',
    respSystemReporting:
      'إعداد التقارير الدورية وتوثيق وتسجيل جميع الأعمال والمهام اليومية وتقارير التقدم في نظام الشركة الإلكتروني أولاً بأول.',
    // 4. المقابل المالي
    monthlyBasicSalary: '',
    performanceBonus:
      'يستحق المتدرب مكافأة أداء متغيرة تُصرف بناءً على تقييم الأداء الدوري وتحقيق المراحل والأهداف المطلوبة في المشاريع المسندة إليه.',
    // 5. شروط أخرى
    workingHoursAndDays:
      'ساعات العمل الرسمية (8) ساعات يومياً، لمدة (5) أيام عمل في الأسبوع (من الأحد إلى الخميس) مع الالتزام الكامل بلوائح الحضور والانصراف وسرية معلومات الشركة.',
    // القبول والتوقيعات
    candidateAcceptanceAndName:
      'أقر أنا الموقع أدناه باطلاعي التام على كافة شروط وأحكام هذا العرض التدريبي وموافقتي الكاملة عليها والالتزام بتنفيذها.',
    authorizedSignature: companyName || '',
    signatoryNameAndTitle: '',
    signatureDate: today,
  };
}

export function getContractSections(type) {
  return type === HR_CONTRACT_TYPES.TRAINING
    ? TRAINING_CONTRACT_SECTIONS
    : EMPLOYMENT_CONTRACT_SECTIONS;
}

export function createDefaultContractData(type, companyName = '') {
  return type === HR_CONTRACT_TYPES.TRAINING
    ? createDefaultTrainingData(companyName)
    : createDefaultEmploymentData(companyName);
}

export function computeEmploymentTotalWage(data = {}) {
  const basic = parseFloat(data.basicWage) || 0;
  const housing = parseFloat(data.housingAllowance) || 0;
  const transport = parseFloat(data.transportationAllowance) || 0;
  const sum = basic + housing + transport;
  return sum > 0 ? String(Number(sum.toFixed(2))) : '';
}

export function getContractDisplaySummary(contract) {
  const data = contract?.data || {};
  if (contract?.contractKind === HR_CONTRACT_TYPES.TRAINING) {
    return {
      personName: data.recipientName || 'متدرب بدون اسم',
      referenceNo: contract.referenceNo || data.offerDate || '—',
      jobTitle: data.jobTitle || data.offerTitle || '—',
      location: data.workLocation || data.establishmentNameAndLocation || '—',
      startDate: data.commencementDate || data.offerDate || '—',
      compensation: data.monthlyBasicSalary ? `${Number(data.monthlyBasicSalary).toLocaleString('en-US')} ر.س` : '—',
      idNo: '—',
      nationality: '—',
    };
  }
  return {
    personName: data.employeeName || 'موظف بدون اسم',
    referenceNo: data.contractNumber || '—',
    jobTitle: data.jobTitle || data.occupation || '—',
    location: data.workLocation || data.executionLocation || '—',
    startDate: data.commencementDate || data.startingDate || data.executionDate || '—',
    compensation: data.totalWage
      ? `${Number(data.totalWage).toLocaleString('en-US')} ر.س`
      : data.basicWage
      ? `${Number(data.basicWage).toLocaleString('en-US')} ر.س`
      : '—',
    idNo: data.idNo || '—',
    nationality: data.nationality || '—',
  };
}

export function loadStoredHrContracts() {
  try {
    const rawV2 = localStorage.getItem(HR_CONTRACTS_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (Array.isArray(parsed)) return parsed;
    }

    // Migrate legacy hr_records_v1 automatically if present
    const rawLegacy = localStorage.getItem(LEGACY_HR_RECORDS_STORAGE_KEY);
    if (rawLegacy) {
      const legacyRecords = JSON.parse(rawLegacy);
      if (Array.isArray(legacyRecords) && legacyRecords.length > 0) {
        const migrated = legacyRecords.map((rec) => {
          const isTraining = rec.contractType === 'متدرب';
          const kind = isTraining ? HR_CONTRACT_TYPES.TRAINING : HR_CONTRACT_TYPES.EMPLOYMENT;
          const baseData = createDefaultContractData(kind);
          if (isTraining) {
            baseData.recipientName = rec.fullName || '';
            baseData.offerTitle = `عقد تدريب - ${rec.fullName || ''}`.trim();
          } else {
            baseData.employeeName = rec.fullName || '';
            baseData.idNo = rec.residenceNumber || '';
            baseData.contractNumber = rec.contractNumber || '';
            baseData.nationality = rec.nationality || '';
          }
          return {
            id: rec.id || `hr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            companyId: rec.companyId || '__unassigned',
            contractKind: kind,
            data: baseData,
            createdAt: rec.createdAt || new Date().toISOString(),
            updatedAt: rec.createdAt || new Date().toISOString(),
          };
        });
        localStorage.setItem(HR_CONTRACTS_STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
    }
    return [];
  } catch {
    return [];
  }
}

export function saveStoredHrContracts(contracts) {
  try {
    localStorage.setItem(HR_CONTRACTS_STORAGE_KEY, JSON.stringify(contracts));
  } catch {
    // ignore storage quota errors
  }
}
