import {
  AUDIT_STATUSES,
  DEFAULT_ESTABLISHMENT_VAT,
  DEFAULT_SETTINGS,
  DUPLICATE_FLAGS,
} from '../constants/auditConstants';
import { formatDateDdMmYyyy, round2, toNumericOrNull } from '../utils/formatters';
import { getAccountingPeriod } from './workspaceData';

function normalizeStr(v = '') {
  return String(v || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function toHalalas(val) {
  const n = toNumericOrNull(val);
  return n === null ? 0 : Math.round(n * 100);
}

function fromHalalas(halalas) {
  return Math.round(halalas) / 100;
}

export function isTaxEligibleDoc(docType) {
  return (
    docType === 'Tax Invoice' ||
    docType === 'Simplified Tax Invoice' ||
    docType === 'Credit Note' ||
    docType === 'Debit Note'
  );
}

function isValidIsoDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return false;
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function getArabicStatusLabel(doc) {
  const status = doc.auditStatus;
  const occ = doc.duplicateOccurrences || 1;
  const dupSuffix =
    occ === 2 ? 'مكررة مرتين' : occ > 2 ? `مكررة ${occ} مرات` : '';

  if (status === AUDIT_STATUSES.DUPLICATE) {
    return 'مكررة (مستبعدة)';
  }
  if (status === AUDIT_STATUSES.INCOMPLETE) {
    const isPos =
      doc.documentType === 'POS Receipt' ||
      doc.documentType === 'Mada Receipt' ||
      doc.documentType === 'Payment Receipt';
    const base = isPos ? 'ناقصة - إيصال نقاط بيع فقط' : 'ناقصة';
    return dupSuffix ? `${base} (${dupSuffix})` : base;
  }
  if (status === AUDIT_STATUSES.NEEDS_REVIEW) {
    return 'تحتاج مراجعة';
  }
  const notes = [];
  if (dupSuffix) notes.push(dupSuffix);
  if (doc.hasDifferentCustomer) notes.push('عميل مختلف');
  if (doc.yearAnomalyNote || doc.dateDiscrepancy) notes.push('تباين تاريخ');
  const baseCompleteLabel =
    doc.documentType === 'Credit Note'
      ? 'إشعار دائن مكتمل'
      : doc.documentType === 'Debit Note'
      ? 'إشعار مدين مكتمل'
      : 'فاتورة ضريبية مكتملة';
  return notes.length > 0
    ? `${baseCompleteLabel} (${notes.join('، ')})`
    : baseCompleteLabel;
}

export function translateDocTypeAr(docType) {
  switch (docType) {
    case 'Tax Invoice':
      return 'فاتورة ضريبية';
    case 'Simplified Tax Invoice':
      return 'فاتورة مبسطة';
    case 'Credit Note':
      return 'إشعار دائن';
    case 'Debit Note':
      return 'إشعار مدين';
    case 'POS Receipt':
    case 'Mada Receipt':
      return 'إيصال نقاط بيع';
    case 'Payment Receipt':
      return 'إيصال سداد';
    default:
      return 'وثيقة غير مصنفة';
  }
}

export function validateVatNumberFormat(vatNumber, settings = DEFAULT_SETTINGS) {
  const cleaned = String(vatNumber || '').trim();
  if (!cleaned) {
    return { present: false, formatValid: false, message: 'الرقم الضريبي غير مذكور.' };
  }

  const expectedLen = Number(settings.vatNumberLength) || 15;
  const regexStr = settings.vatNumberRegex || `^3\\d{${expectedLen - 2}}3$`;
  let regex;
  try {
    regex = new RegExp(regexStr);
  } catch {
    regex = new RegExp(`^\\d{${expectedLen}}$`);
  }

  if (cleaned.length < expectedLen) {
    return {
      present: true,
      formatValid: false,
      message: `الرقم الضريبي غير مكتمل (${cleaned.length} خانة بدلاً من ${expectedLen}).`,
    };
  }

  if (!regex.test(cleaned)) {
    return {
      present: true,
      formatValid: false,
      message: `صيغة الرقم الضريبي لا تطابق القاعدة المحلية (${regexStr}).`,
    };
  }

  return {
    present: true,
    formatValid: true,
    message: 'صيغة الرقم الضريبي صحيحة محلياً.',
  };
}

/**
 * Evaluates a single document against earlier documents in chronological/import order.
 */
export function auditSingleDocument(doc, earlierDocs = [], settings = DEFAULT_SETTINGS, indexInList = 0) {
  if (doc.archiveOnly) {
    return {
      auditStatus: AUDIT_STATUSES.COMPLETE,
      duplicateFlag: DUPLICATE_FLAGS.NONE,
      duplicateOfId: null,
      duplicateOfRef: '',
      missingFields: [],
      yearAnomalyNote: '',
      customerMismatchNote: '',
      auditNotes: 'محفوظ في الأرشيف المالي (حفظ مباشر بدون حسابات أو تدقيق).',
      auditDetails: {
        expectedVat: null,
        vatDifference: null,
        totalDifference: null,
        effectiveVatRate: null,
        supplierVatCheck: { present: false, formatValid: true, message: '' },
        dateValid: true,
        discrepancies: [],
        warnings: [],
        rowLabel: `#${indexInList + 1} (${doc.fileName})`,
      },
    };
  }

  const vatRate = Number(settings.vatRate ?? 0.15);
  const tolerance = Number(settings.roundingTolerance ?? 0.05);
  const currentYear = new Date().getFullYear();

  const amountHT = toNumericOrNull(doc.amountHT);
  const vatAmount = toNumericOrNull(doc.vatAmount);
  const totalTTC = toNumericOrNull(doc.totalTTC);

  const discrepancies = [];
  const missingFields = [];
  const warnings = [];
  const rowLabel = `#${indexInList + 1} (${doc.fileName})`;

  if (!doc.supplierName || !doc.supplierName.trim()) {
    missingFields.push('اسم المزود');
  }
  if (!doc.supplierVat || !doc.supplierVat.trim()) {
    missingFields.push('الرقم الضريبي');
  }
  if (!doc.invoiceNumber || !doc.invoiceNumber.trim()) {
    missingFields.push('رقم الفاتورة / الإيصال');
  }
  if (!doc.date || !doc.date.trim()) {
    missingFields.push('تاريخ العملية');
  }
  if (amountHT === null || vatAmount === null) {
    missingFields.push('تفصيل الضريبة (HT / VAT)');
  }
  if (totalTTC === null) {
    missingFields.push('المجموع (TTC)');
  }

  const isPosOrPaymentReceipt =
    doc.documentType === 'POS Receipt' ||
    doc.documentType === 'Mada Receipt' ||
    doc.documentType === 'Payment Receipt';

  const supplierVatCheck = validateVatNumberFormat(doc.supplierVat, settings);
  if (supplierVatCheck.present && !supplierVatCheck.formatValid) {
    discrepancies.push(supplierVatCheck.message);
  }
  if (
    doc.supplierVat &&
    doc.customerVat &&
    normalizeStr(doc.supplierVat) === normalizeStr(doc.customerVat)
  ) {
    warnings.push('الرقم الضريبي للمزود مطابق للرقم الضريبي للعميل — يُرجى التحقق.');
  }

  // Date & year checks
  let dateValid = true;
  let yearAnomalyNote = '';
  if (doc.date && doc.date.trim()) {
    if (!isValidIsoDate(doc.date.trim())) {
      dateValid = false;
      discrepancies.push(`تاريخ غير صحيح ("${doc.date}").`);
    } else {
      const year = Number(doc.date.slice(0, 4));
      if (year < currentYear - 1 || year > currentYear + 1) {
        yearAnomalyNote = `سُجل التاريخ بسنة ${formatDateDdMmYyyy(doc.date)} (ملاحظة سنة غير معتادة).`;
        warnings.push(yearAnomalyNote);
      }
    }
  }

  if (doc.printDate && doc.printDate.trim() && doc.date && isValidIsoDate(doc.date.trim())) {
    if (isValidIsoDate(doc.printDate.trim()) && doc.printDate !== doc.date) {
      if (doc.printDate < doc.date) {
        discrepancies.push(
          `تاريخ الطباعة/النظام (${formatDateDdMmYyyy(doc.printDate)}) أقدم من تاريخ العملية (${formatDateDdMmYyyy(doc.date)}).`
        );
      } else {
        warnings.push(
          `اختلاف بين تاريخ العملية (${formatDateDdMmYyyy(doc.date)}) وتاريخ النظام/الطباعة (${formatDateDdMmYyyy(doc.printDate)}).`
        );
      }
    }
  }

  if (doc.dateDiscrepancy && doc.dateDiscrepancy.trim()) {
    warnings.push(doc.dateDiscrepancy.trim());
  }

  // Customer vs Company Details Check
  const compName = normalizeStr(settings.companyName);
  const compVat = normalizeStr(settings.companyVat);
  const custName = normalizeStr(doc.customerName);
  const custVat = normalizeStr(doc.customerVat);
  let customerMismatchNote = '';

  if (compVat && custVat && compVat !== custVat) {
    customerMismatchNote = `الرقم الضريبي للعميل (${doc.customerVat}) يختلف عن الرقم الضريبي للشركة (${settings.companyVat}).`;
    warnings.push(customerMismatchNote);
  } else if (
    compName &&
    compName !== 'المشروع العام' &&
    custName &&
    !custName.includes(compName) &&
    !compName.includes(custName)
  ) {
    customerMismatchNote = `اسم العميل ("${doc.customerName}") يختلف عن اسم الشركة (${settings.companyName}).`;
    warnings.push(customerMismatchNote);
  }

  // Financial verification
  let expectedVat = null;
  let vatDifference = null;
  let totalDifference = null;
  let effectiveVatRate = null;

  if (amountHT !== null) {
    expectedVat = round2(amountHT * vatRate);
  }

  if (amountHT !== null && vatAmount !== null) {
    if (amountHT > 0) {
      effectiveVatRate = round2((vatAmount / amountHT) * 100);
    }
    vatDifference = round2(vatAmount - expectedVat);
    if (vatAmount > 0 && Math.abs(vatDifference) > tolerance) {
      discrepancies.push(
        `فرق في الضريبة: المتوقع ${expectedVat.toFixed(2)} (${(vatRate * 100).toFixed(0)}%) مقابل ${vatAmount.toFixed(2)}.`
      );
    } else if (
      vatAmount === 0 &&
      amountHT > 0 &&
      vatRate > 0 &&
      !isPosOrPaymentReceipt &&
      totalTTC !== null &&
      Math.abs(totalTTC - amountHT) <= tolerance
    ) {
      warnings.push('ضريبة 0% (معفاة أو خاضعة لنسبة الصفر — يُرجى التحقق من المعالجة الضريبية).');
    }
  }

  if (amountHT !== null && vatAmount !== null && totalTTC !== null) {
    const computedTTC = round2(amountHT + vatAmount);
    totalDifference = round2(totalTTC - computedTTC);
    if (Math.abs(totalDifference) > tolerance) {
      discrepancies.push(
        `عدم تطابق الإجمالي: HT (${amountHT.toFixed(2)}) + VAT (${vatAmount.toFixed(2)}) = ${computedTTC.toFixed(2)} بينما TTC هو ${totalTTC.toFixed(2)}.`
      );
    }
  }

  // Automatic Duplicate Detection against earlier docs
  let duplicateFlag = doc.duplicateFlag || DUPLICATE_FLAGS.NONE;
  let duplicateOfId = doc.duplicateOfId || null;
  let duplicateOfRef = doc.duplicateOfRef || '';

  if (duplicateFlag !== DUPLICATE_FLAGS.CLEARED) {
    duplicateFlag = DUPLICATE_FLAGS.NONE;
    duplicateOfId = null;
    duplicateOfRef = '';

    if (doc.fileHash) {
      const hashMatch = earlierDocs.find((p) => p.fileHash && p.fileHash === doc.fileHash);
      if (hashMatch) {
        duplicateFlag = DUPLICATE_FLAGS.SHA256;
        duplicateOfId = hashMatch.id;
        duplicateOfRef = `${hashMatch.fileName}${hashMatch.invoiceNumber ? ` (${hashMatch.invoiceNumber})` : ''}`;
      }
    }

    if (duplicateFlag === DUPLICATE_FLAGS.NONE) {
      const bizMatch = earlierDocs.find((p) => {
        const sameInv =
          doc.invoiceNumber &&
          p.invoiceNumber &&
          normalizeStr(doc.invoiceNumber) === normalizeStr(p.invoiceNumber);
        const sameApproval =
          doc.approvalCode &&
          p.approvalCode &&
          normalizeStr(doc.approvalCode) === normalizeStr(p.approvalCode);
        const sameVat =
          doc.supplierVat &&
          p.supplierVat &&
          normalizeStr(doc.supplierVat) === normalizeStr(p.supplierVat);
        const sameSupplier =
          doc.supplierName &&
          p.supplierName &&
          normalizeStr(doc.supplierName) === normalizeStr(p.supplierName);
        const sameDate = doc.date && p.date && doc.date === p.date;
        const pTotal = toNumericOrNull(p.totalTTC);
        const sameAmount =
          totalTTC !== null && pTotal !== null && Math.abs(totalTTC - pTotal) <= tolerance;

        const hasDistinctInvoiceNum =
          doc.invoiceNumber &&
          p.invoiceNumber &&
          normalizeStr(doc.invoiceNumber) !== normalizeStr(p.invoiceNumber);
        const hasDistinctApproval =
          doc.approvalCode &&
          p.approvalCode &&
          normalizeStr(doc.approvalCode) !== normalizeStr(p.approvalCode);
        const hasDistinctTime =
          doc.time && p.time && normalizeStr(doc.time) !== normalizeStr(p.time);

        if (sameInv && (sameVat || sameSupplier)) return true;
        if (sameApproval && sameDate && (sameAmount || sameSupplier || sameVat)) return true;
        if (
          (sameVat || sameSupplier) &&
          sameDate &&
          sameAmount &&
          !hasDistinctInvoiceNum &&
          !hasDistinctApproval &&
          !hasDistinctTime
        ) {
          return true;
        }
        return false;
      });

      if (bizMatch) {
        duplicateFlag = DUPLICATE_FLAGS.BUSINESS;
        duplicateOfId = bizMatch.id;
        duplicateOfRef = `${bizMatch.fileName}${bizMatch.invoiceNumber ? ` (${bizMatch.invoiceNumber})` : ''}`;
      }
    }
  }

  const isDuplicate =
    duplicateFlag === DUPLICATE_FLAGS.SHA256 ||
    duplicateFlag === DUPLICATE_FLAGS.BUSINESS;

  let auditStatus;
  if (isDuplicate) {
    auditStatus = AUDIT_STATUSES.DUPLICATE;
  } else if (doc.manualVerified && discrepancies.length === 0) {
    auditStatus = AUDIT_STATUSES.COMPLETE;
  } else if (doc.manualOverride && doc.auditStatus) {
    auditStatus = doc.auditStatus;
  } else if (
    discrepancies.length > 0 ||
    !dateValid ||
    doc.needsManualReview ||
    doc.documentType === 'Unknown Document'
  ) {
    auditStatus = AUDIT_STATUSES.NEEDS_REVIEW;
  } else if (missingFields.length > 0 || isPosOrPaymentReceipt) {
    auditStatus = AUDIT_STATUSES.INCOMPLETE;
  } else {
    auditStatus = AUDIT_STATUSES.COMPLETE;
  }

  const allNotes = [
    ...(isDuplicate ? [`مكرر للملف: ${duplicateOfRef}`] : []),
    ...discrepancies,
    ...missingFields.map((f) => `ناقص: ${f}`),
    ...warnings,
  ];

  return {
    auditStatus,
    duplicateFlag,
    duplicateOfId,
    duplicateOfRef,
    missingFields,
    yearAnomalyNote,
    customerMismatchNote,
    auditNotes: allNotes.length > 0 ? allNotes.join(' | ') : 'جميع الفحوصات مكتملة ومتطابقة.',
    auditDetails: {
      expectedVat,
      vatDifference,
      totalDifference,
      effectiveVatRate,
      supplierVatCheck,
      dateValid,
      discrepancies,
      warnings,
      rowLabel,
    },
  };
}

/**
 * Runs audit across all documents in chronological/import order,
 * and computes `duplicateOccurrences` on each original unique document (e.g. "مكررة مرتين").
 */
export function auditAllDocuments(docs = [], settings = DEFAULT_SETTINGS) {
  const ordered = docs.slice().sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  const auditedAscending = [];
  const earlierDocsByScope = new Map();

  for (let i = 0; i < ordered.length; i += 1) {
    const doc = ordered[i];
    if (doc.archiveOnly) {
      auditedAscending.push({
        ...doc,
        ...auditSingleDocument(doc, [], settings, i),
        duplicateOccurrences: 1,
      });
      continue;
    }
    const period = getAccountingPeriod(doc) || 'unassigned';
    const ownerScope = doc.uploadedBy || 'unassigned';
    const scopeKey = `${ownerScope}|${doc.projectId || 'default'}|${period}`;
    const earlierDocs = earlierDocsByScope.get(scopeKey) || [];
    const auditedDoc = {
      ...doc,
      ...auditSingleDocument(doc, earlierDocs, settings, i),
      duplicateOccurrences: 1,
    };
    auditedAscending.push(auditedDoc);
    earlierDocsByScope.set(scopeKey, [...earlierDocs, auditedDoc]);
  }

  // Count how many times each unique document was duplicated
  const dupCountByOriginal = new Map();
  for (const d of auditedAscending) {
    if (d.auditStatus === AUDIT_STATUSES.DUPLICATE && d.duplicateOfId) {
      dupCountByOriginal.set(d.duplicateOfId, (dupCountByOriginal.get(d.duplicateOfId) || 1) + 1);
    }
  }

  // Also detect cross-invoice customer divergence across unique Tax Invoices
  const uniqueTaxCustomersByScope = new Map();
  for (const d of auditedAscending) {
    if (d.archiveOnly || d.auditStatus === AUDIT_STATUSES.DUPLICATE) continue;
    const isTaxDoc = isTaxEligibleDoc(d.documentType);
    if (isTaxDoc && (d.customerName || d.customerVat)) {
      const period = getAccountingPeriod(d) || 'unassigned';
      const ownerScope = d.uploadedBy || 'unassigned';
      const scopeKey = `${ownerScope}|${d.projectId || 'default'}|${period}`;
      const customers = uniqueTaxCustomersByScope.get(scopeKey) || new Map();
      const key = `${normalizeStr(d.customerName)}|${normalizeStr(d.customerVat)}`;
      if (!customers.has(key)) {
        customers.set(key, {
          customerName: d.customerName || 'غير محدد',
          customerVat: d.customerVat || 'غير مذكور',
          docIds: [],
        });
      }
      customers.get(key).docIds.push(d.id);
      uniqueTaxCustomersByScope.set(scopeKey, customers);
    }
  }

  const secondaryCustomerDocIds = new Set();
  for (const customers of uniqueTaxCustomersByScope.values()) {
    const customerGroups = Array.from(customers.values());
    if (customerGroups.length > 1) {
      for (let g = 1; g < customerGroups.length; g += 1) {
        customerGroups[g].docIds.forEach((id) => secondaryCustomerDocIds.add(id));
      }
    }
  }

  const mapById = new Map();
  for (const d of auditedAscending) {
    const occ = dupCountByOriginal.get(d.id) || 1;
    const hasDifferentCustomer = secondaryCustomerDocIds.has(d.id) || Boolean(d.customerMismatchNote);
    mapById.set(d.id, {
      ...d,
      duplicateOccurrences: occ,
      hasDifferentCustomer,
    });
  }

  return docs.map((d) => mapById.get(d.id) || d);
}

/**
 * Computes exact Arabic report overview matching the reference PDF structure:
 * - Section 1: Unique Transactions Table + Footer Totals + Footnote
 * - Section 2: Discrepancies & Missing Documents (Grouped Arabic bullets)
 * - Section 3: Final Audit Summary & Clarification Questions
 */
export function computeFinancialAuditOverview(rawDocs = [], settings = DEFAULT_SETTINGS) {
  const docs = rawDocs.filter((d) => !d.archiveOnly);
  const currency = settings.currency || 'ر.س';
  const totalImportedDocuments = docs.length;
  // Sort unique transactions chronologically (newest to oldest by date + time)
  const uniqueDocs = docs
    .filter((d) => d.auditStatus !== AUDIT_STATUSES.DUPLICATE)
    .slice()
    .sort((a, b) => {
      const aKey = `${a.date || '0000-00-00'} ${a.time || '00:00'}`;
      const bKey = `${b.date || '0000-00-00'} ${b.time || '00:00'}`;
      return bKey.localeCompare(aKey);
    });
  const duplicateDocs = docs.filter((d) => d.auditStatus === AUDIT_STATUSES.DUPLICATE);

  let totalExpensesHalalas = 0;
  let totalAmountBeforeVatHalalas = 0;
  let totalVatHalalas = 0;

  let completeTaxInvoices = 0;
  let incompleteReceipts = 0;
  let needsReviewCount = 0;

  let expensesSupportedByTaxInvoicesHalalas = 0;
  let expensesSupportedOnlyByPosReceiptsHalalas = 0;
  let totalVerifiedVatHalalas = 0;
  let taxInvoicesWithVatTtcHalalas = 0;

  let taxInvoicesCount = 0;
  let posReceiptsCount = 0;
  let creditNotesCount = 0;
  let creditNotesTotalHalalas = 0;

  const posRowNumbers = [];
  const missingVatDocs = [];
  const missingInvNumDocs = [];
  const inconsistentCalcDocs = [];
  const dateIssueDocs = [];
  const missingPaymentDocs = [];
  const bankTransferCheckDocs = [];

  // Map unique index (1..N)
  const uniqueIndexById = new Map();
  uniqueDocs.forEach((d, idx) => uniqueIndexById.set(d.id, idx + 1));

  const customerSummaryList = [];
  const seenCustomerKeys = new Set();

  uniqueDocs.forEach((doc, idx) => {
    const rowNum = idx + 1;
    const ht = toNumericOrNull(doc.amountHT);
    const vat = toNumericOrNull(doc.vatAmount);
    const ttc = toNumericOrNull(doc.totalTTC);

    const isCreditNote = doc.documentType === 'Credit Note';
    const sign = isCreditNote ? -1 : 1;
    const htHalalas = ht !== null ? toHalalas(Math.abs(ht)) * sign : 0;
    const vatHalalas = vat !== null ? toHalalas(Math.abs(vat)) * sign : 0;
    const ttcHalalas = ttc !== null ? toHalalas(Math.abs(ttc)) * sign : 0;

    if (ttc !== null) {
      totalExpensesHalalas += ttcHalalas;
    }

    if (ht !== null && vat !== null) {
      totalAmountBeforeVatHalalas += htHalalas;
      totalVatHalalas += vatHalalas;
      taxInvoicesWithVatTtcHalalas +=
        ttc !== null ? ttcHalalas : (toHalalas(Math.abs(ht)) + toHalalas(Math.abs(vat))) * sign;
    }

    const isTaxDoc = isTaxEligibleDoc(doc.documentType);

    if (isCreditNote) {
      creditNotesCount += 1;
      if (ttc !== null) creditNotesTotalHalalas += toHalalas(Math.abs(ttc));
    }

    if (isTaxDoc) {
      taxInvoicesCount += 1;
      if (ttc !== null) expensesSupportedByTaxInvoicesHalalas += ttcHalalas;
    } else {
      posReceiptsCount += 1;
      posRowNumbers.push(rowNum);
      if (ttc !== null) expensesSupportedOnlyByPosReceiptsHalalas += ttcHalalas;
    }

    if (doc.auditStatus === AUDIT_STATUSES.COMPLETE) {
      completeTaxInvoices += 1;
      if (vat !== null) totalVerifiedVatHalalas += vatHalalas;
    } else if (doc.auditStatus === AUDIT_STATUSES.INCOMPLETE) {
      incompleteReceipts += 1;
    } else if (doc.auditStatus === AUDIT_STATUSES.NEEDS_REVIEW) {
      needsReviewCount += 1;
    }

    if (!doc.supplierVat) missingVatDocs.push({ rowNum, doc });
    if (!doc.invoiceNumber && !doc.approvalCode) missingInvNumDocs.push({ rowNum, doc });
    if (
      doc.auditDetails?.discrepancies?.some(
        (msg) => msg.includes('الضريبة') || msg.includes('الإجمالي')
      )
    ) {
      inconsistentCalcDocs.push({ rowNum, doc });
    }
    if (!doc.auditDetails?.dateValid || doc.yearAnomalyNote || !doc.date) {
      dateIssueDocs.push({ rowNum, doc });
    }
    if (
      (!doc.paymentMethod || doc.paymentMethod === 'غير محدد') &&
      (!doc.paymentStatus || doc.paymentStatus === 'غير محدد')
    ) {
      missingPaymentDocs.push({ rowNum, doc });
    } else if (!doc.paymentMethod || doc.paymentMethod === 'غير محدد') {
      missingPaymentDocs.push({ rowNum, doc });
    }
    if (doc.paymentMethod && doc.paymentMethod.includes('تحويل بنكي')) {
      bankTransferCheckDocs.push({ rowNum, doc });
    }

    if (isTaxDoc && (doc.customerName || doc.customerVat)) {
      const cKey = `${normalizeStr(doc.customerName)}|${normalizeStr(doc.customerVat)}`;
      if (!seenCustomerKeys.has(cKey)) {
        seenCustomerKeys.add(cKey);
        customerSummaryList.push({
          rowNum,
          docName: doc.fileName,
          customerName: doc.customerName || 'غير محدد',
          customerVat: doc.customerVat || 'غير مذكور',
        });
      }
    }
  });

  const totalExpensesTTC = fromHalalas(totalExpensesHalalas);
  const totalAmountBeforeVatHT = fromHalalas(totalAmountBeforeVatHalalas);
  const totalVAT = fromHalalas(totalVatHalalas);
  const expensesSupportedByTaxInvoices = fromHalalas(expensesSupportedByTaxInvoicesHalalas);
  const expensesSupportedOnlyByPosReceipts = fromHalalas(expensesSupportedOnlyByPosReceiptsHalalas);
  const totalVerifiedVAT = fromHalalas(totalVerifiedVatHalalas);
  const taxInvoicesWithVatTTC = fromHalalas(taxInvoicesWithVatTtcHalalas);
  const creditNotesTotalTTC = fromHalalas(creditNotesTotalHalalas);

  // Build Section 2: Arabic Diagnostic Bullets (matching the reference PDF style!)
  const diagnosticBullets = [];

  if (duplicateDocs.length > 0) {
    const dupItemsText = duplicateDocs
      .map(
        (d) =>
          `${d.fileName} (${d.supplierName || 'غير محدد'}${
            d.approvalCode ? ` — رمز موافقة ${d.approvalCode}` : ''
          }: ${
            d.totalTTC !== null && d.totalTTC !== undefined
              ? `${Number(d.totalTTC).toFixed(2)} ${currency}`
              : 'غير محدد'
          })`
      )
      .join('، و');
    diagnosticBullets.push({
      id: 'duplicates',
      title: `استبعاد ${duplicateDocs.length} ملفات مكررة (Duplicates / تكرار رمز الموافقة أو التاريخ):`,
      body: `تم رصد ${duplicateDocs.length} ملفات مطابقة لوثائق سابقة (بصمة الملف أو رقم الفاتورة/رمز الموافقة والتاريخ) واستبعادها من الحساب لتجنب الازدواجية، وهي: ${dupItemsText}.`,
    });
  }

  if (posRowNumbers.length > 0) {
    diagnosticBullets.push({
      id: 'missing-tax-invoices',
      title: `غياب الفواتير الضريبية لـ ${posRowNumbers.length} عمليات (إيصالات نقاط بيع فقط — غير مؤهلة لاسترداد الضريبة):`,
      body: `الملفات رقم (${posRowNumbers.join('، ')}) بإجمالي ${totalOfPosFormatted(
        expensesSupportedOnlyByPosReceipts,
        currency
      )} هي إيصالات نقاط بيع (POS/مدى) تفتقر للرقم الضريبي للمزود (ZATCA 15 خانة) وتفصيل البنود وضريبة القيمة المضافة (%15)، ولا تُعتمد لاسترداد الضريبة دون إرفاق الفاتورة الضريبية الأصلية.`,
    });
  }

  if (customerSummaryList.length > 1) {
    const details = customerSummaryList
      .map(
        (c) =>
          `فاتورة رقم ${c.rowNum} (${c.docName}) صادرة باسم العميل ${c.customerName} (الرقم الضريبي: ${c.customerVat})`
      )
      .join('، بينما ');
    diagnosticBullets.push({
      id: 'customer-divergence',
      title: 'تباين بيانات العميل في الفواتير الضريبية:',
      body: `${details}.`,
    });
  } else if (uniqueDocs.some((d) => d.customerMismatchNote)) {
    const mismatches = uniqueDocs
      .filter((d) => d.customerMismatchNote)
      .map((d) => `فاتورة رقم ${uniqueIndexById.get(d.id)} (${d.fileName}): ${d.customerMismatchNote}`)
      .join(' ');
    diagnosticBullets.push({
      id: 'customer-company-mismatch',
      title: 'تباين بيانات العميل مع بيانات الشركة:',
      body: mismatches,
    });
  }

  if (inconsistentCalcDocs.length > 0) {
    diagnosticBullets.push({
      id: 'calc-mismatch',
      title: `تباين في الحسابات المالية (${inconsistentCalcDocs.length}):`,
      body: inconsistentCalcDocs
        .map(
          ({ rowNum, doc }) =>
            `الملف رقم ${rowNum} (${doc.fileName}): ${doc.auditDetails.discrepancies.join(' ')}`
        )
        .join(' | '),
    });
  }

  if (missingInvNumDocs.length > 0) {
    diagnosticBullets.push({
      id: 'missing-inv-num',
      title: `غياب رقم الفاتورة / الإيصال (${missingInvNumDocs.length}):`,
      body: `الملفات رقم (${missingInvNumDocs.map((x) => x.rowNum).join('، ')}) لا تحتوي على رقم فاتورة أو رقم موافقة واضح.`,
    });
  }

  // Technical & formatting notes (date conflicts, zero-rated VAT, bank transfer proofs, missing payment method)
  const techNotes = [];
  uniqueDocs.forEach((doc, idx) => {
    const rowNum = idx + 1;
    if (doc.dateDiscrepancy) {
      techNotes.push(`في الملف رقم ${rowNum} (${doc.fileName}): ${doc.dateDiscrepancy}`);
    } else if (doc.printDate && doc.date && doc.printDate !== doc.date) {
      techNotes.push(
        `في الملف رقم ${rowNum} (${doc.fileName}): اختلاف بين تاريخ العملية (${formatDateDdMmYyyy(
          doc.date
        )}) وتاريخ النظام/الطباعة (${formatDateDdMmYyyy(doc.printDate)}).`
      );
    }
    const zeroOrVatMatchWarn = (doc.auditDetails?.warnings || []).filter(
      (w) => w.includes('0%') || w.includes('مطابق للرقم الضريبي')
    );
    zeroOrVatMatchWarn.forEach((w) => {
      techNotes.push(`في الملف رقم ${rowNum} (${doc.fileName}): ${w}`);
    });
  });
  if (creditNotesCount > 0) {
    techNotes.push(
      `تم خصم ${creditNotesCount} إشعار دائن بإجمالي (${totalOfPosFormatted(creditNotesTotalTTC, currency)}) من صافي المصروفات والضريبة بدقة محاسبية.`
    );
  }
  for (const { rowNum, doc } of dateIssueDocs) {
    if (doc.yearAnomalyNote) {
      techNotes.push(`في فاتورة ${doc.supplierName || doc.fileName} (رقم ${rowNum}) ${doc.yearAnomalyNote}`);
    } else if (!doc.date) {
      techNotes.push(`الملف رقم ${rowNum} (${doc.fileName}) يفتقر إلى تاريخ العملية.`);
    } else if (!doc.auditDetails?.dateValid) {
      techNotes.push(`الملف رقم ${rowNum} (${doc.fileName}) يحتوي على تاريخ غير صالح (${doc.date}).`);
    }
  }
  for (const { rowNum, doc } of bankTransferCheckDocs) {
    techNotes.push(
      `يُفضل إرفاق إشعار التحويل البنكي لفاتورة ${doc.supplierName || doc.fileName} رقم ${rowNum} (${
        doc.totalTTC !== null ? `${Number(doc.totalTTC).toFixed(2)} ${currency}` : 'غير محدد'
      }).`
    );
  }
  for (const { rowNum, doc } of missingPaymentDocs) {
    techNotes.push(
      `إثبات طريقة الدفع غير محدد للملف رقم ${rowNum} (${doc.supplierName || doc.fileName}${
        doc.totalTTC !== null ? `: ${Number(doc.totalTTC).toFixed(2)} ${currency}` : ''
      }).`
    );
  }

  if (techNotes.length > 0) {
    diagnosticBullets.push({
      id: 'technical-notes',
      title: 'ملاحظات شكلية وتقنية (إثبات الدفع وتطابق التواريخ):',
      body: techNotes.join(' '),
    });
  }

  // Clarification questions (Section 3)
  const confirmationQuestions = [];
  if (!settings.companyName || settings.companyName.trim() === 'المشروع العام') {
    confirmationQuestions.push(
      'اسم المشروع / مركز التكلفة غير محدد بدقة (المشروع العام)؛ يرجى تحديد اسم المشروع المخصص لهذه المصاريف.'
    );
  }
  if (customerSummaryList.length > 1) {
    const names = customerSummaryList.map((c) => c.customerName).join(' و');
    confirmationQuestions.push(
      `هل تُصنف هذه المصاريف ضمن مشروع واحد مشترك أم تُفصل بين ${names}؟`
    );
  }
  if (posRowNumbers.length > 0) {
    confirmationQuestions.push(
      `هل تتوفر الفواتير الضريبية الأصلية للإيصالات الـ ${posRowNumbers.length} الخاصة بنقاط البيع/مدى (بإجمالي ${totalOfPosFormatted(
        expensesSupportedOnlyByPosReceipts,
        currency
      )}) لاعتماد استرداد الضريبة؟`
    );
  }
  if (inconsistentCalcDocs.length > 0) {
    confirmationQuestions.push(
      `يرجى مراجعة وتأكيد الفروقات الحسابية في ${inconsistentCalcDocs.length} فاتورة (${inconsistentCalcDocs
        .map((x) => `#${x.rowNum}`)
        .join('، ')}).`
    );
  }
  if (duplicateDocs.length > 0) {
    confirmationQuestions.push(
      `تم استبعاد ${duplicateDocs.length} ملفات مكررة تلقائياً؛ هل يلزم حذفها نهائياً أم الإبقاء عليها للأرشفة؟`
    );
  }

  const completionStatus =
    uniqueDocs.length === 0
      ? 'في انتظار استيراد الفواتير والإيصالات'
      : incompleteReceipts === 0 && needsReviewCount === 0
      ? 'مكتمل بالكامل — جميع المستندات موثقة بفواتير ضريبية مكتملة ومطابقة للضريبة (15%)'
      : 'مكتمل جزئياً — يتطلب إرفاق الفواتير الضريبية الأصلية لإيصالات نقاط البيع ومعالجة الملاحظات المذكورة';

  return {
    uniqueDocs,
    duplicateDocs,
    diagnosticBullets,
    summaryCards: {
      totalImportedDocuments,
      uniqueTransactions: uniqueDocs.length,
      duplicateDocuments: duplicateDocs.length,
      totalExpensesTTC: round2(totalExpensesTTC) ?? 0,
      totalAmountBeforeVatHT: round2(totalAmountBeforeVatHT) ?? 0,
      totalVAT: round2(totalVAT) ?? 0,
      completeTaxInvoices,
      incompleteReceipts,
      needsReviewCount,
      taxInvoicesCount,
      posReceiptsCount,
      creditNotesCount,
      creditNotesTotalTTC,
    },
    finalSummary: {
      totalImportedFiles: totalImportedDocuments,
      uniqueTransactions: uniqueDocs.length,
      duplicateFilesExcluded: duplicateDocs.length,
      totalNetExpenses: round2(totalExpensesTTC) ?? 0,
      expensesSupportedByTaxInvoices: round2(expensesSupportedByTaxInvoices) ?? 0,
      expensesSupportedOnlyByPosReceipts: round2(expensesSupportedOnlyByPosReceipts) ?? 0,
      taxInvoicesWithVatTTC: round2(taxInvoicesWithVatTTC) ?? 0,
      totalVerifiedVAT: round2(totalVerifiedVAT) ?? 0,
      completeInvoicesCount: completeTaxInvoices,
      incompleteDocumentsCount: incompleteReceipts,
      needsReviewCount,
      completionStatus,
      confirmationQuestions,
    },
  };
}

export function generateAuditMarkdownReport({ overview, settings = DEFAULT_SETTINGS }) {
  const currency = settings.currency || 'ر.س';
  const vatPct = ((settings.vatRate ?? 0.15) * 100).toFixed(0);
  const { uniqueDocs, diagnosticBullets, summaryCards, finalSummary } = overview;

  const lines = [];
  lines.push(`# تقرير التدقيق المالي ومراجعة الفواتير`);
  lines.push(`**المشروع:** ${settings.companyName || 'المشروع العام'}`);
  lines.push('');
  lines.push(`## 1. جدول مراجعة الوثائق والفواتير (${summaryCards.uniqueTransactions} عملية فعلية)`);
  lines.push('');
  lines.push(
    `| # | اسم الملف / المرجع | التاريخ والوقت | المزود | الرقم الضريبي | الرقم الضريبي للمؤسسة | المبلغ قبل الضريبة (HT) | الضريبة (${vatPct}% VAT) | المجموع الكلي (TTC) | طريقة الخلاص والحالة |`
  );
  lines.push('|---|---|---|---|---|---|---|---|---|---|');

  uniqueDocs.forEach((doc, idx) => {
    const refText = `${doc.fileName} (${translateDocTypeAr(doc.documentType)}${
      doc.invoiceNumber ? ` ${doc.invoiceNumber}` : doc.approvalCode ? ` موافقة ${doc.approvalCode}` : ''
    })`;
    const dtText = doc.date
      ? `${formatDateDdMmYyyy(doc.date)}${doc.time ? ` ${doc.time}` : ''}`
      : 'غير محدد';
    const supText = doc.supplierName || 'غير محدد';
    const vatIdText = doc.supplierVat || 'غير مذكور';
    const orgVatText = DEFAULT_ESTABLISHMENT_VAT;
    const htText =
      doc.amountHT !== null && doc.amountHT !== undefined
        ? `${Number(doc.amountHT).toFixed(2)} ${currency}`
        : 'غير محدد';
    const vatText =
      doc.vatAmount !== null && doc.vatAmount !== undefined
        ? `${Number(doc.vatAmount).toFixed(2)} ${currency}`
        : 'غير محدد';
    const ttcText =
      doc.totalTTC !== null && doc.totalTTC !== undefined
        ? `${Number(doc.totalTTC).toFixed(2)} ${currency}`
        : 'غير محدد';
    const payStatus = `${doc.paymentMethod || 'غير محدد'} — ${getArabicStatusLabel(doc)}`;
    lines.push(
      `| ${idx + 1} | ${refText} | ${dtText} | ${supText} | ${vatIdText} | ${orgVatText} | ${htText} | ${vatText} | ${ttcText} | ${payStatus} |`
    );
  });

  lines.push('');
  lines.push('## 2. قائمة التناقضات والوثائق الناقصة (Discrepancies & Missing Documents)');
  lines.push('');
  if (diagnosticBullets.length === 0) {
    lines.push('- لا توجد تناقضات أو وثائق ناقصة.');
  } else {
    diagnosticBullets.forEach((b) => {
      lines.push(`- **${b.title}** ${b.body}`);
    });
  }
  if (finalSummary.confirmationQuestions.length > 0) {
    lines.push('');
    lines.push('**نقاط واستفسارات للتوضيح:**');
    finalSummary.confirmationQuestions.forEach((q, idx) => {
      lines.push(`${idx + 1}. ${q}`);
    });
  }

  lines.push('');
  lines.push('## 3. ملخص التدقيق (Audit Summary)');
  lines.push('');
  lines.push(`- **إجمالي الوثائق المراجعة:** ${finalSummary.totalImportedFiles} ملفاً (${finalSummary.uniqueTransactions} عملية فريدة + ${finalSummary.duplicateFilesExcluded} مكررة مستبعدة)`);
  lines.push(`- **إجمالي المصروفات الكلي (TTC):** ${totalOfPosFormatted(finalSummary.totalNetExpenses, currency)}`);
  lines.push(`- **إجمالي الموثق بفواتير ضريبية:** ${totalOfPosFormatted(finalSummary.expensesSupportedByTaxInvoices, currency)} (الضريبة المؤكدة: ${totalOfPosFormatted(finalSummary.totalVerifiedVAT, currency)})`);
  lines.push(`- **إجمالي غير الموثق (إيصالات نقاط بيع فقط):** ${totalOfPosFormatted(finalSummary.expensesSupportedOnlyByPosReceipts, currency)}`);
  lines.push(`- **حالة الاكتمال:** ${finalSummary.completionStatus}`);

  return lines.join('\n');
}

function totalOfPosFormatted(val, currency) {
  return `${(round2(val) ?? 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}
