import * as XLSX from 'xlsx';
import {
  buildArchiveFolderPath,
  buildStandardArchiveFileName,
  getArchiveFolderMeta,
  getDocumentRetention,
  OFFICIAL_ARCHIVE_FOLDERS,
} from '../constants/archivePolicy';
import { DEFAULT_ESTABLISHMENT_VAT, DEFAULT_SETTINGS } from '../constants/auditConstants';
import { getTeamMemberName } from '../constants/teamConstants';
import { dbGetFileBlob } from '../db/indexedDb';
import { getArabicStatusLabel, translateDocTypeAr } from '../engine/auditEngine';
import { getAccountingPeriod } from '../engine/workspaceData';

/**
 * Exports the Electronic Index & Invoice Tracking Ledger matching Sections 9 & 10
 * of the Digital Invoice Classification, Naming, and Archiving Guide.
 */
export function exportArchiveIndexExcel({ documents = [], settings = DEFAULT_SETTINGS, folderLabel = '' }) {
  const currency = settings.currency || 'ر.س';
  const vatPct = ((settings.vatRate ?? 0.15) * 100).toFixed(0);

  const ledgerRows = documents.map((doc, index) => {
    const folder = getArchiveFolderMeta(doc.archiveCategory);
    const retention = getDocumentRetention(doc);
    const stdName = buildStandardArchiveFileName(doc, settings);
    const archivePath = `${buildArchiveFolderPath(doc, settings)}/${stdName}`;

    return {
      '#': index + 1,
      'تاريخ الفاتورة': doc.date || 'غير محدد',
      'الفترة المحاسبية والضريبية': getAccountingPeriod(doc) || 'غير محدد',
      'نوع المستند': translateDocTypeAr(doc.documentType),
      'رقم الفاتورة / الإيصال': doc.invoiceNumber || doc.approvalCode || 'بدون رقم',
      'المورد / العميل':
        doc.archiveCategory === '01_فواتير_المبيعات'
          ? doc.customerName || doc.supplierName || 'غير محدد'
          : doc.supplierName || doc.customerName || 'غير محدد',
      'الرقم الضريبي (VAT)': doc.supplierVat || doc.customerVat || 'غير مذكور',
      'الرقم الضريبي للمؤسسة': DEFAULT_ESTABLISHMENT_VAT,
      'وصف السلعة / الخدمة': doc.description || '',
      'المبلغ قبل الضريبة (HT)': doc.amountHT ?? '',
      'نسبة الضريبة %': doc.vatAmount !== null && doc.vatAmount !== undefined ? `${vatPct}%` : 'غير مفصلة',
      'قيمة الضريبة (VAT)': doc.vatAmount ?? '',
      [`الإجمالي شامل الضريبة (TTC) (${currency})`]: doc.totalTTC ?? '',
      'العملة': currency,
      'طريقة الدفع': doc.paymentMethod || 'غير محدد',
      'حالة السداد': doc.paymentStatus || 'غير محدد',
      'تاريخ السداد': doc.paymentDate || '',
      'رقم القيد / السند المحاسبي': doc.journalEntryNumber || 'غير مسجل',
      'رقم أمر الشراء / محضر الاستلام': doc.poNumber
        ? `${doc.poNumber}${doc.poMatched ? ' (مطابق للاستلام)' : ''}`
        : '',
      'حالة الفاتورة في ZATCA': doc.zatcaStatus || 'بانتظار التحقق',
      'المعرف المرجعي (UUID / Hash)': doc.zatcaUuid || doc.fileHash?.slice(0, 16) || '',
      'حفظ الملف الإلكتروني الأصلي': doc.originalElectronicStored === false ? 'لا' : 'نعم',
      'قسم الأرشيف': folder ? folder.label : 'غير مصنف',
      'اسم الملف الأصلي': doc.fileName,
      'اسم الملف القياسي (المعتمد)': stdName,
      'مسار الأرشيف الإلكتروني': archivePath,
      'مدة الحفظ النظامية (سنوات)': retention.years,
      'الأساس النظامي للحفظ': retention.basis,
      'يحفظ حتى نهاية عام': retention.untilYear,
      'حالة التدقيق': getArabicStatusLabel(doc),
      'اسم المراجع': doc.reviewedBy || getTeamMemberName(doc.uploadedBy),
      'تاريخ المراجعة': doc.reviewedAt || doc.updatedAt?.slice(0, 10) || '',
    };
  });

  const summaryRows = OFFICIAL_ARCHIVE_FOLDERS.map((folder) => {
    const folderDocs = documents.filter(
      (d) => d.archiveCategory === folder.id && d.auditStatus !== 'DUPLICATE'
    );
    const totalTTC = folderDocs.reduce((sum, d) => sum + (Number(d.totalTTC) || 0), 0);
    const totalVAT = folderDocs.reduce((sum, d) => sum + (Number(d.vatAmount) || 0), 0);
    return {
      'رقم المجلد': folder.code,
      'اسم المجلد المقترح': folder.label,
      'الوصف': folder.description,
      'عدد المستندات المعتمدة': folderDocs.length,
      [`إجمالي المبالغ (TTC) (${currency})`]: Number(totalTTC.toFixed(2)),
      [`إجمالي الضريبة (VAT) (${currency})`]: Number(totalVAT.toFixed(2)),
      'مدة الحفظ الافتراضية (سنوات)': folder.retentionYears,
      'المرجع النظامي': folder.retentionBasis,
    };
  });

  const workbook = XLSX.utils.book_new();
  workbook.Workbook = { Views: [{ RTL: true }] };

  const wsLedger = XLSX.utils.json_to_sheet(ledgerRows);
  wsLedger['!cols'] = [
    { wch: 5 },
    { wch: 13 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
    { wch: 28 },
    { wch: 18 },
    { wch: 16 },
    { wch: 12 },
    { wch: 15 },
    { wch: 18 },
    { wch: 8 },
    { wch: 18 },
    { wch: 14 },
    { wch: 13 },
    { wch: 18 },
    { wch: 20 },
    { wch: 30 },
    { wch: 20 },
    { wch: 14 },
    { wch: 26 },
    { wch: 28 },
    { wch: 44 },
    { wch: 54 },
    { wch: 14 },
    { wch: 32 },
    { wch: 14 },
    { wch: 24 },
    { wch: 18 },
    { wch: 13 },
  ];

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 10 },
    { wch: 30 },
    { wch: 42 },
    { wch: 16 },
    { wch: 20 },
    { wch: 20 },
    { wch: 16 },
    { wch: 36 },
  ];

  XLSX.utils.book_append_sheet(workbook, wsLedger, 'الفهرس وسجل المتابعة');
  XLSX.utils.book_append_sheet(workbook, wsSummary, 'ملخص المجلدات والاحتفاظ');

  const suffix = folderLabel ? `-${folderLabel}` : '';
  XLSX.writeFile(
    workbook,
    `electronic-invoice-index${suffix}-${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

function triggerBlobDownload(blob, targetName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = targetName;
  a.click();
  URL.revokeObjectURL(url);
  return targetName;
}

/**
 * Downloads a stored file blob renamed automatically according to the Section 4 naming rule.
 */
export async function downloadDocumentWithStandardName(doc, settings = DEFAULT_SETTINGS) {
  const blobRecord = await dbGetFileBlob(doc.id);
  if (!blobRecord?.blob) {
    return false;
  }
  const standardBaseName = buildStandardArchiveFileName(doc, settings);
  const originalExtMatch = String(doc.fileName || '').match(/\.(pdf|jpe?g|png|webp)$/i);
  const ext = originalExtMatch ? originalExtMatch[0].toLowerCase() : '.pdf';
  const targetName = standardBaseName.replace(/\.pdf$/i, ext);
  return triggerBlobDownload(blobRecord.blob, targetName);
}

/**
 * Downloads a stored file blob using its original uploaded filename without any renaming/calculation.
 */
export async function downloadOriginalDocumentFile(doc) {
  const blobRecord = await dbGetFileBlob(doc.id);
  if (!blobRecord?.blob) {
    return false;
  }
  return triggerBlobDownload(blobRecord.blob, doc.fileName || 'archived-document.pdf');
}
