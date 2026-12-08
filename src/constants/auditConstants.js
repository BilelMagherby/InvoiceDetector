export const DOCUMENT_TYPES = [
  'Tax Invoice',
  'Simplified Tax Invoice',
  'Credit Note',
  'Debit Note',
  'POS Receipt',
  'Mada Receipt',
  'Payment Receipt',
  'Unknown Document',
];

export const ZATCA_STATUSES = [
  'بانتظار التحقق',
  'متوافقة (المرحلة الأولى - حفظ إلكتروني)',
  'معتمدة (المرحلة الثانية - ربط وتكامل ZATCA)',
  'مستند ممسوح ضوئياً (يلزم حفظ الأصل الإلكتروني)',
  'لا ينطبق (إيصال / مستند غير ضريبي)',
];

export const RETENTION_OPTIONS = [
  { years: 6, label: '6 سنوات — ضريبة القيمة المضافة (القاعدة العامة)' },
  { years: 10, label: '10 سنوات — مستندات الزكاة والقوائم المالية داخل المملكة' },
  { years: 11, label: '11 سنة — الأصول الرأسمالية المنقولة' },
  { years: 15, label: '15 سنة — الأصول الرأسمالية غير المنقولة (العقارات)' },
];

export const AUDIT_STATUSES = {
  COMPLETE: 'COMPLETE',
  INCOMPLETE: 'INCOMPLETE',
  DUPLICATE: 'DUPLICATE',
  NEEDS_REVIEW: 'NEEDS REVIEW',
};

export const AUDIT_STATUS_LIST = [
  AUDIT_STATUSES.COMPLETE,
  AUDIT_STATUSES.INCOMPLETE,
  AUDIT_STATUSES.NEEDS_REVIEW,
  AUDIT_STATUSES.DUPLICATE,
];

export const DUPLICATE_FLAGS = {
  NONE: 'None',
  SHA256: 'Duplicate (SHA-256 Hash)',
  BUSINESS: 'Duplicate (Invoice/Supplier/Amount)',
  CLEARED: 'Cleared (Not Duplicate)',
};

export const PAYMENT_METHODS = [
  'غير محدد',
  'مدى',
  'نقداً',
  'تحويل بنكي',
  'بطاقة ائتمان',
  'شيك',
];

export const PAYMENT_STATUSES = ['مدفوعة', 'غير مدفوعة', 'مدفوعة جزئياً', 'غير محدد'];

export const PROJECT_STATUSES = ['Active', 'On Hold', 'Completed', 'Archived'];

export const GEMINI_MODELS = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (سريع وموصى به)' },
  { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash' },
  { id: 'gemini-3.5-pro', label: 'Gemini 3.5 Pro (للفواتير المعقدة)' },
];

export const EXTRACTION_MODES = [
  { id: 'auto', label: 'تلقائي (Gemini عند توفر المفتاح، وإلا المحلي)' },
  { id: 'gemini', label: 'Gemini AI فقط' },
  { id: 'local', label: 'المعالج المحلي فقط (PDF.js + Tesseract)' },
];

export const DEFAULT_ESTABLISHMENT_VAT = '300989839700003';

export const DEFAULT_SETTINGS = {
  companyName: 'المشروع العام',
  companyVat: DEFAULT_ESTABLISHMENT_VAT,
  currency: 'ر.س',
  vatRate: 0.15,
  roundingTolerance: 0.05,
  vatNumberLength: 15,
  vatNumberRegex: '^3\\d{13}3$',
  ocrLanguage: 'eng+ara',
  language: 'ar',
  minTextLengthForPdfNative: 40,
  extractionMode: 'auto',
  geminiApiKey: '',
  geminiModel: 'gemini-3.5-flash-lite',
};

export const SETTINGS_STORAGE_KEY = 'smart_invoice_auditor_settings_v2';
