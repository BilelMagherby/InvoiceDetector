import { DEFAULT_SETTINGS } from './auditConstants';
import { getAllCompanies } from './teamConstants';

export const OFFICIAL_ARCHIVE_FOLDERS = [
  {
    id: '01_فواتير_المبيعات',
    code: '01',
    shortLabel: 'فواتير المبيعات',
    label: '01_فواتير_المبيعات',
    description: 'الفواتير الضريبية الصادرة للعملاء',
    retentionYears: 6,
    retentionBasis: 'ضريبة القيمة المضافة (6 سنوات)',
  },
  {
    id: '02_فواتير_المشتريات',
    code: '02',
    shortLabel: 'فواتير المشتريات',
    label: '02_فواتير_المشتريات',
    description: 'الفواتير الضريبية الواردة من الموردين',
    retentionYears: 6,
    retentionBasis: 'ضريبة القيمة المضافة (6 سنوات)',
  },
  {
    id: '03_الإشعارات_الدائنة',
    code: '03',
    shortLabel: 'الإشعارات الدائنة',
    label: '03_الإشعارات_الدائنة',
    description: 'إشعارات التخفيض أو المرتجعات',
    retentionYears: 6,
    retentionBasis: 'ضريبة القيمة المضافة (6 سنوات)',
  },
  {
    id: '04_الإشعارات_المدينة',
    code: '04',
    shortLabel: 'الإشعارات المدينة',
    label: '04_الإشعارات_المدينة',
    description: 'الإشعارات المدينة ذات الصلة',
    retentionYears: 6,
    retentionBasis: 'ضريبة القيمة المضافة (6 سنوات)',
  },
  {
    id: '05_المصروفات_والإيصالات',
    code: '05',
    shortLabel: 'المصروفات والإيصالات',
    label: '05_المصروفات_والإيصالات',
    description: 'فواتير المصروفات والإيصالات',
    retentionYears: 6,
    retentionBasis: 'ضريبة القيمة المضافة (6 سنوات)',
  },
  {
    id: '06_الجمارك_والاستيراد_والتصدير',
    code: '06',
    shortLabel: 'الجمارك والاستيراد والتصدير',
    label: '06_الجمارك_والاستيراد_والتصدير',
    description: 'البيانات الجمركية ومستندات الاستيراد والتصدير',
    retentionYears: 6,
    retentionBasis: 'ضريبة القيمة المضافة والجمارك (6 سنوات)',
  },
  {
    id: '07_البنوك_وإثباتات_السداد',
    code: '07',
    shortLabel: 'البنوك وإثباتات السداد',
    label: '07_البنوك_وإثباتات_السداد',
    description: 'الحوالات وكشوف الحساب وإثباتات الدفع',
    retentionYears: 10,
    retentionBasis: 'سجلات الزكاة والدفاتر البنكية (10 سنوات)',
  },
  {
    id: '08_العقود_وأوامر_الشراء',
    code: '08',
    shortLabel: 'العقود وأوامر الشراء',
    label: '08_العقود_وأوامر_الشراء',
    description: 'العقود وأوامر الشراء ومحاضر الاستلام',
    retentionYears: 6,
    retentionBasis: 'ضريبة القيمة المضافة والعقود (6 سنوات)',
  },
  {
    id: '09_إقرارات_ضريبة_القيمة_المضافة',
    code: '09',
    shortLabel: 'إقرارات ضريبة القيمة المضافة',
    label: '09_إقرارات_ضريبة_القيمة_المضافة',
    description: 'الإقرارات والتسويات وأوراق العمل',
    retentionYears: 6,
    retentionBasis: 'ضريبة القيمة المضافة (6 سنوات)',
  },
  {
    id: '10_إقرارات_الزكاة_ومستنداتها',
    code: '10',
    shortLabel: 'إقرارات الزكاة ومستنداتها',
    label: '10_إقرارات_الزكاة_ومستنداتها',
    description: 'الإقرارات واحتساب الزكاة والمستندات المؤيدة',
    retentionYears: 10,
    retentionBasis: 'اللائحة التنفيذية لجباية الزكاة (10 سنوات داخل المملكة)',
  },
  {
    id: '11_الأصول_الثابتة',
    code: '11',
    shortLabel: 'الأصول الثابتة',
    label: '11_الأصول_الثابتة',
    description: 'فواتير الأصول وجداول الإهلاك والاستبعادات',
    retentionYears: 11,
    retentionBasis: 'الأصول الرأسمالية المنقولة (11 سنة) أو غير المنقولة (15 سنة)',
  },
  {
    id: '12_مستندات_مؤيدة_أخرى',
    code: '12',
    shortLabel: 'مستندات مؤيدة أخرى',
    label: '12_مستندات_مؤيدة_أخرى',
    description: 'أي مستندات محاسبية أو ضريبية إضافية',
    retentionYears: 10,
    retentionBasis: 'سجلات محاسبية وزكوية مؤيدة (10 سنوات)',
  },
];

export const LEGACY_ARCHIVE_ID_MAP = {
  '00_ADMIN': '12_مستندات_مؤيدة_أخرى',
  '01_PURCHASES': '02_فواتير_المشتريات',
  '02_SALES': '01_فواتير_المبيعات',
  '03_CREDIT_NOTES': '03_الإشعارات_الدائنة',
  '04_BANK': '07_البنوك_وإثباتات_السداد',
  '05_CASH_EXPENSES': '05_المصروفات_والإيصالات',
  '06_TAX_VAT': '09_إقرارات_ضريبة_القيمة_المضافة',
  '07_ZAKAT': '10_إقرارات_الزكاة_ومستنداتها',
  '08_FIXED_ASSETS': '11_الأصول_الثابتة',
  '09_INVENTORY': '12_مستندات_مؤيدة_أخرى',
  '10_PAYROLL': '12_مستندات_مؤيدة_أخرى',
  '11_ACCOUNTING_EXPORTS': '12_مستندات_مؤيدة_أخرى',
  '99_EXCEPTIONS': '12_مستندات_مؤيدة_أخرى',
};

export const ASSET_TAG_CATEGORY_ID = 'asset-tags';

const VALID_FOLDER_IDS = new Set(OFFICIAL_ARCHIVE_FOLDERS.map((f) => f.id));

export function normalizeArchiveCategoryId(categoryId = '') {
  if (!categoryId) return '';
  if (categoryId === ASSET_TAG_CATEGORY_ID) return ASSET_TAG_CATEGORY_ID;
  if (VALID_FOLDER_IDS.has(categoryId)) return categoryId;
  return LEGACY_ARCHIVE_ID_MAP[categoryId] || '';
}

export function getArchiveFolderMeta(categoryId = '') {
  const normalized = normalizeArchiveCategoryId(categoryId);
  return OFFICIAL_ARCHIVE_FOLDERS.find((f) => f.id === normalized) || null;
}

export function suggestArchiveCategory(doc = {}) {
  const normalizedExisting = normalizeArchiveCategoryId(doc.archiveCategory);
  if (normalizedExisting) return normalizedExisting;

  if (doc.documentType === 'Credit Note') return '03_الإشعارات_الدائنة';
  if (doc.documentType === 'Debit Note') return '04_الإشعارات_المدينة';
  if (doc.documentType === 'Payment Receipt') return '07_البنوك_وإثباتات_السداد';
  if (doc.documentType === 'POS Receipt' || doc.documentType === 'Mada Receipt') {
    return '05_المصروفات_والإيصالات';
  }
  if (doc.documentType === 'Tax Invoice' || doc.documentType === 'Simplified Tax Invoice') {
    return '02_فواتير_المشتريات';
  }
  return '12_مستندات_مؤيدة_أخرى';
}

export function getDocumentRetention(doc = {}) {
  const explicitYears = Number(doc.retentionYears);
  if (Number.isFinite(explicitYears) && explicitYears >= 6) {
    const issueYear = /^\d{4}/.test(doc.date || '') ? Number(doc.date.slice(0, 4)) : new Date().getFullYear();
    const labelMap = {
      15: 'أصول رأسمالية غير منقولة (15 سنة)',
      11: 'أصول رأسمالية منقولة (11 سنة)',
      10: 'مستندات الزكاة والميزانيات (10 سنوات)',
      6: 'سجلات ضريبة القيمة المضافة (6 سنوات)',
    };
    return {
      years: explicitYears,
      untilYear: issueYear + explicitYears,
      basis: labelMap[explicitYears] || `حفظ نظامي (${explicitYears} سنوات)`,
    };
  }

  const folder = getArchiveFolderMeta(doc.archiveCategory);
  const years = folder?.retentionYears || 6;
  const basis = folder?.retentionBasis || 'ضريبة القيمة المضافة (6 سنوات)';
  const issueYear = /^\d{4}/.test(doc.date || '') ? Number(doc.date.slice(0, 4)) : new Date().getFullYear();
  return {
    years,
    untilYear: issueYear + years,
    basis,
  };
}

function sanitizeSegment(value = '', fallback = 'غير-محدد') {
  const cleaned = String(value || '')
    .trim()
    .replace(/[\\/:*?"<>|()[\]{}#@!$%^&+=,;~`'"]+/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || fallback;
}

function getDocTypeFilenameSlug(doc = {}) {
  const cat = normalizeArchiveCategoryId(doc.archiveCategory);
  if (doc.documentType === 'Credit Note' || cat === '03_الإشعارات_الدائنة') return 'إشعار-دائن';
  if (doc.documentType === 'Debit Note' || cat === '04_الإشعارات_المدينة') return 'إشعار-مدين';
  if (cat === '01_فواتير_المبيعات') return 'فاتورة-بيع';
  if (doc.documentType === 'Payment Receipt' || cat === '07_البنوك_وإثباتات_السداد') return 'إثبات-سداد';
  if (doc.documentType === 'POS Receipt' || doc.documentType === 'Mada Receipt' || cat === '05_المصروفات_والإيصالات') {
    return 'إيصال-مصروف';
  }
  if (cat === '06_الجمارك_والاستيراد_والتصدير') return 'بيان-جمركي';
  if (cat === '08_العقود_وأوامر_الشراء') return 'عقد-أمر-شراء';
  if (cat === '09_إقرارات_ضريبة_القيمة_المضافة') return 'إقرار-ضريبة';
  if (cat === '10_إقرارات_الزكاة_ومستنداتها') return 'مستند-زكاة';
  if (cat === '11_الأصول_الثابتة') return 'فاتورة-أصل';
  return 'فاتورة-شراء';
}

function normalizeCurrencyCode(currency = 'SAR') {
  const raw = String(currency || '').trim();
  if (!raw || raw === 'ر.س' || /sar|ريال/i.test(raw)) return 'SAR';
  return sanitizeSegment(raw.toUpperCase(), 'SAR');
}

/**
 * Generates standardized file name matching Section 4 of the guide:
 * YYYY-MM-DD_DocType-InvNo_PartyName_Amount-Currency.pdf
 */
export function buildStandardArchiveFileName(doc = {}, settings = DEFAULT_SETTINGS) {
  const datePart = /^\d{4}-\d{2}-\d{2}$/.test(doc.date || '')
    ? doc.date
    : /^\d{4}-\d{2}$/.test(doc.archivePeriod || '')
    ? `${doc.archivePeriod}-01`
    : '0000-00-00';

  const typeSlug = getDocTypeFilenameSlug(doc);
  const invSlug = sanitizeSegment(doc.invoiceNumber || doc.approvalCode || '', 'بدون-رقم');
  const cat = normalizeArchiveCategoryId(doc.archiveCategory);
  const rawParty = cat === '01_فواتير_المبيعات'
    ? (doc.customerName || doc.supplierName)
    : (doc.supplierName || doc.customerName);
  const partySlug = sanitizeSegment(rawParty, 'غير-محدد').slice(0, 36);

  const amountVal = Number(doc.totalTTC);
  const amountSlug = Number.isFinite(amountVal)
    ? (Number.isInteger(amountVal) ? String(amountVal) : amountVal.toFixed(2))
    : '0';
  const currencyCode = normalizeCurrencyCode(settings.currency);

  return `${datePart}_${typeSlug}-${invSlug}_${partySlug}_${amountSlug}-${currencyCode}.pdf`;
}

/**
 * Builds canonical archive path matching Section 3:
 * <CompanyName>/<FiscalYear>/<Month>/<CategoryFolder>
 */
export function buildArchiveFolderPath(doc = {}, settings = DEFAULT_SETTINGS) {
  const companyFromDoc = getAllCompanies().find((c) => c.id === doc.uploadedBy)?.name;
  const companySlug = sanitizeSegment(
    companyFromDoc || settings.companyName || DEFAULT_SETTINGS.companyName,
    'الشركة'
  );
  const dateOrPeriod =
    (/^\d{4}-\d{2}-\d{2}$/.test(doc.date || '') && doc.date) ||
    (/^\d{4}-\d{2}$/.test(doc.accountingPeriod || '') && doc.accountingPeriod) ||
    (/^\d{4}-\d{2}$/.test(doc.archivePeriod || '') && doc.archivePeriod) ||
    '';

  const year = dateOrPeriod ? dateOrPeriod.slice(0, 4) : String(new Date().getFullYear());
  const month = dateOrPeriod ? dateOrPeriod.slice(5, 7) : '00';
  const categoryId = normalizeArchiveCategoryId(doc.archiveCategory) || 'غير-مصنف';

  return `${companySlug}/${year}/${month}/${categoryId}`;
}

export const POLICY_RESPONSIBILITIES = [
  {
    role: 'الحسابات الدائنة',
    duties: 'التحقق من فواتير الموردين ومطابقة أوامر الشراء ومحاضر الاستلام ومنع التكرار وتسجيل القيود المحاسبية.',
  },
  {
    role: 'الحسابات المدينة والمبيعات',
    duties: 'ضمان إصدار فواتير المبيعات والإشعارات الدائنة والمدينة من خلال النظام الإلكتروني المعتمد وأرشفتها.',
  },
  {
    role: 'الفريق الضريبي',
    duties: 'مراجعة المعالجة الضريبية (15% / صفري / معفى)، التسويات، إقرارات ضريبة القيمة المضافة والجداول المؤيدة للزكاة.',
  },
  {
    role: 'تقنية المعلومات / مسؤول النظام',
    duties: 'إدارة الصلاحيات، حفظ النسخ الاحتياطية في موقع مستقل، توافر السجلات داخل المملكة واختبار استعادة الأرشيف دورياً.',
  },
  {
    role: 'مدير المالية',
    duties: 'اعتماد الإجراء، مراجعة الحالات الاستثنائية وتباينات الفحص، ومتابعة الالتزام النظامي الكامل.',
  },
];

export const WORKFLOW_STAGES_GUIDE = [
  {
    step: 1,
    title: 'استلام الفاتورة',
    detail: 'استلام الفاتورة الإلكترونية الأصلية أو إصدار فاتورة العميل (PDF / صورة / XML).',
  },
  {
    step: 2,
    title: 'التحقق والمطابقة',
    detail: 'فحص اسم المورد، الرقم الضريبي (15 رقم)، التاريخ، الضريبة 15%، منع التكرار ومطابقة أمر الشراء.',
  },
  {
    step: 3,
    title: 'تسمية الملف القياسية',
    detail: 'التسمية الموحدة: YYYY-MM-DD_نوع-المستند-رقم_الطرف_المبلغ-SAR.pdf.',
  },
  {
    step: 4,
    title: 'تصنيف المجلد والأرشفة',
    detail: 'التصنيف في مسار الشركة / السنة / الشهر / القسم المحاسبي من الـ 12 مجلداً.',
  },
  {
    step: 5,
    title: 'القيد والحفظ النظامي',
    detail: 'توثيق رقم القيد، تحديد مدة الحفظ (6/10/11/15 سنة)، وتصدير الفهرس والنسخة الاحتياطية.',
  },
];
