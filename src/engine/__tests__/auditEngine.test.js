import { describe, expect, it } from 'vitest';
import {
  AUDIT_STATUSES,
  DEFAULT_SETTINGS,
  DUPLICATE_FLAGS,
} from '../../constants/auditConstants';
import {
  auditAllDocuments,
  computeFinancialAuditOverview,
  generateAuditMarkdownReport,
  getArabicStatusLabel,
  validateVatNumberFormat,
} from '../auditEngine';
import { classifyDocument } from '../documentClassifier';
import { normalizeGeminiRecord, resolveMimeType } from '../geminiExtractor';
import { parseInvoiceText } from '../invoiceParser';

describe('Document Classifier', () => {
  it('classifies Tax Invoice properly in English and Arabic', () => {
    expect(
      classifyDocument('TAX INVOICE\nVAT No: 310123456700003\nTotal: 115.00').documentType
    ).toBe('Tax Invoice');
    expect(
      classifyDocument('فاتورة ضريبية\nالرقم الضريبي: 310123456700003\nالإجمالي: 115.00').documentType
    ).toBe('Tax Invoice');
  });

  it('never classifies POS or Mada receipt as a full Tax Invoice', () => {
    expect(
      classifyDocument('MADA RECEIPT\nTerminal ID: 981234\nAuth Code: 445512\nAmount: 100.00').documentType
    ).toBe('Mada Receipt');
    expect(
      classifyDocument('POS RECEIPT\nCashier: Ali\nTill: 02\nTotal: 45.00').documentType
    ).toBe('POS Receipt');
  });
});

describe('Accurate Bottom-Up Extraction & Algebraic Reconciliation', () => {
  it('ignores line-item Amount/VAT/Total rows and extracts the Grand Total summary', () => {
    const text = `
      Al-Noor Trading Co.
      TAX INVOICE
      Invoice No: INV-2026-0042
      Date: 2026-05-14 14:32
      Supplier VAT No: 310123456700003
      Item | Qty | Amount | VAT 15% | Total
      Paper Box | 2 | 20.00 | 3.00 | 23.00
      Printer Ink | 1 | 70.00 | 10.50 | 80.50
      Total Excluding VAT: 90.00
      Total VAT (15%): 13.50
      Total Including VAT: 103.50
      Cash
    `;
    const parsed = parseInvoiceText(text, 'inv-42.pdf', 95, 0.15);
    expect(parsed.amountHT).toBe(90);
    expect(parsed.vatAmount).toBe(13.5);
    expect(parsed.totalTTC).toBe(103.5);
  });

  it('extracts amounts when label and value sit on adjacent lines or RTL format', () => {
    const text = `
      مؤسسة أماكن الإبداع للزجاج
      فاتورة ضريبية
      رقم الفاتورة: 00023
      التاريخ: 30/10/2026 16:58
      الرقم الضريبي: 300815527100003
      الإجمالي غير شامل الضريبة
      5,220.00 ر.س
      ضريبة القيمة المضافة 15%
      783.00 ر.س
      الإجمالي شامل ضريبة القيمة المضافة
      6,003.00 ر.س
      تحويل بنكي الراجحي
    `;
    const parsed = parseInvoiceText(text, 'glass.pdf', 95, 0.15);
    expect(parsed.amountHT).toBe(5220);
    expect(parsed.vatAmount).toBe(783);
    expect(parsed.totalTTC).toBe(6003);
    expect(parsed.paymentMethod).toBe('تحويل بنكي (الراجحي)');
  });

  it('extracts inline summary triplet (HT, VAT, TTC on one row)', () => {
    const text = `
      شركة الدريس للخدمات البترولية
      فاتورة ضريبية مبسطة
      الرقم الضريبي: 300056462300003
      التاريخ: 20/11/2026
      الإجمالي / الضريبة / المجموع   47.58   7.14   54.72
    `;
    const parsed = parseInvoiceText(text, 'aldrees.pdf', 95, 0.15);
    expect(parsed.amountHT).toBe(47.58);
    expect(parsed.vatAmount).toBe(7.14);
    expect(parsed.totalTTC).toBe(54.72);
  });

  it('calculates HT and VAT automatically from TTC on a Tax Invoice when breakdown omitted', () => {
    const text = `
      yeast morning Branch 1
      فاتورة مبسطة 226281
      29/11/2026 09:52
      الرقم الضريبي: 311167839600003
      الإجمالي شامل الضريبة: 43.00 ر.س
      مدى يدوي
    `;
    const parsed = parseInvoiceText(text, 'yeast.pdf', 92, 0.15);
    expect(parsed.totalTTC).toBe(43);
    expect(parsed.amountHT).toBe(37.39);
    expect(parsed.vatAmount).toBe(5.61);
  });

  it('does NOT assume 15% VAT on POS/Mada receipts without VAT details', () => {
    const text = `
      شركة جودة طيبات سلتي
      إيصال نقاط بيع 062499
      28/11/2026 21:08
      مدى ****1025
      شراء: 56.00 ر.س
    `;
    const parsed = parseInvoiceText(text, 'pos.jpg', 90, 0.15);
    expect(parsed.documentType).toBe('Mada Receipt');
    expect(parsed.totalTTC).toBe(56);
    expect(parsed.amountHT).toBeNull();
    expect(parsed.vatAmount).toBeNull();
    expect(parsed.paymentMethod).toBe('مدى (****1025)');
  });
});

describe('Exact Reference PDF Financial Audit Totals', () => {
  it('validates VAT number structure locally', () => {
    expect(validateVatNumberFormat('310123', DEFAULT_SETTINGS).formatValid).toBe(false);
    expect(validateVatNumberFormat('310123456700003', DEFAULT_SETTINGS).formatValid).toBe(true);
  });

  it('matches exact totals from the 14 unique + 3 duplicate reference dataset', () => {
    const taxDocs = [
      { id: '1', createdAt: '2026-11-29T09:52:00Z', fileName: 'yeast.pdf', fileHash: 'h1', invoiceNumber: '226281', date: '2026-11-29', supplierName: 'yeast morning Branch 1', supplierVat: '311167839600003', documentType: 'Simplified Tax Invoice', amountHT: 37.39, vatAmount: 5.61, totalTTC: 43.00, paymentMethod: 'مدى يدوي' },
      { id: '2', createdAt: '2026-11-28T21:08:00Z', fileName: 'jawdat.pdf', fileHash: 'h2', invoiceNumber: '062499', date: '2026-11-28', supplierName: 'شركة جودة طيبات سلتي', supplierVat: '', documentType: 'POS Receipt', amountHT: null, vatAmount: null, totalTTC: 56.00, paymentMethod: 'مدى (****1025)' },
      { id: '3', createdAt: '2026-11-28T10:57:00Z', fileName: 'jall.pdf', fileHash: 'h3', invoiceNumber: '29699', date: '2026-11-28', supplierName: 'مكتبات المعرفة', supplierVat: '300998313500003', customerName: 'مؤسسة إبراهيم الربيعان', customerVat: '300939839700003', documentType: 'Tax Invoice', amountHT: 90.00, vatAmount: 13.50, totalTTC: 103.50, paymentMethod: 'نقداً' },
      { id: '4', createdAt: '2026-11-25T09:24:00Z', fileName: 'blunt.pdf', fileHash: 'h4', invoiceNumber: '295320', date: '2026-11-25', supplierName: 'Blunt Roastery', supplierVat: '310217893900003', documentType: 'Simplified Tax Invoice', amountHT: 22.61, vatAmount: 3.39, totalTTC: 26.00, paymentMethod: 'مدى' },
      { id: '5', createdAt: '2026-11-23T15:17:00Z', fileName: 'othaim.pdf', fileHash: 'h5', invoiceNumber: '423-1872-104-7', date: '2026-11-23', supplierName: 'شركة أسواق ع. العثيم', supplierVat: '300057178310003', documentType: 'Simplified Tax Invoice', amountHT: 71.70, vatAmount: 10.76, totalTTC: 82.46, paymentMethod: 'شبكة سعودية (مدى)' },
      { id: '5d', createdAt: '2026-11-23T15:18:00Z', fileName: 'othaim_2.pdf', fileHash: 'h5', invoiceNumber: '423-1872-104-7', date: '2026-11-23', supplierName: 'شركة أسواق ع. العثيم', supplierVat: '300057178310003', documentType: 'Simplified Tax Invoice', amountHT: 71.70, vatAmount: 10.76, totalTTC: 82.46, paymentMethod: 'شبكة سعودية (مدى)' },
      { id: '6', createdAt: '2026-11-21T08:41:00Z', fileName: 'mada.pdf', fileHash: 'h6', invoiceNumber: '090999', date: '2026-11-21', supplierName: 'مؤسسة تموينات هنا', supplierVat: '', documentType: 'POS Receipt', amountHT: null, vatAmount: null, totalTTC: 68.00, paymentMethod: 'مدى (****1025)' },
      { id: '6d', createdAt: '2026-11-21T08:42:00Z', fileName: 'mada_2.pdf', fileHash: 'h6', invoiceNumber: '090999', date: '2026-11-21', supplierName: 'مؤسسة تموينات هنا', supplierVat: '', documentType: 'POS Receipt', amountHT: null, vatAmount: null, totalTTC: 68.00, paymentMethod: 'مدى (****1025)' },
      { id: '7', createdAt: '2026-11-20T16:21:00Z', fileName: 'lijesy.pdf', fileHash: 'h7', invoiceNumber: '0128901202600255319', date: '2026-11-20', supplierName: 'شركة الدريس', supplierVat: '300056462300003', documentType: 'Simplified Tax Invoice', amountHT: 47.58, vatAmount: 7.14, totalTTC: 54.72, paymentMethod: 'غير محدد' },
      { id: '7d', createdAt: '2026-11-20T16:22:00Z', fileName: 'lijesy_2.pdf', fileHash: 'h7', invoiceNumber: '0128901202600255319', date: '2026-11-20', supplierName: 'شركة الدريس', supplierVat: '300056462300003', documentType: 'Simplified Tax Invoice', amountHT: 47.58, vatAmount: 7.14, totalTTC: 54.72, paymentMethod: 'غير محدد' },
      { id: '8', createdAt: '2026-11-17T09:25:00Z', fileName: 'sheill.pdf', fileHash: 'h8', invoiceNumber: '095607', date: '2026-11-17', supplierName: 'مؤسسة روعة الامتياز', supplierVat: '', documentType: 'POS Receipt', amountHT: null, vatAmount: null, totalTTC: 30.00, paymentMethod: 'مدى (****1025)' },
      { id: '9', createdAt: '2026-11-16T09:41:00Z', fileName: 'kill.pdf', fileHash: 'h9', invoiceNumber: '099275', date: '2026-11-16', supplierName: 'الدريس 1289', supplierVat: '', documentType: 'POS Receipt', amountHT: null, vatAmount: null, totalTTC: 51.10, paymentMethod: 'مدى (****1025)' },
      { id: '10', createdAt: '2026-11-16T09:37:00Z', fileName: 'CS20.pdf', fileHash: 'h10', invoiceNumber: '100675', date: '2026-11-16', supplierName: 'مؤسسة عبد الكريم البليهي', supplierVat: '', documentType: 'POS Receipt', amountHT: null, vatAmount: null, totalTTC: 69.00, paymentMethod: 'مدى (****1025)' },
      { id: '11', createdAt: '2026-11-10T18:42:00Z', fileName: 'AMWAJ.pdf', fileHash: 'h11', invoiceNumber: '186760', date: '2026-11-10', supplierName: 'شركة أمواج اللؤلؤة', supplierVat: '', documentType: 'POS Receipt', amountHT: null, vatAmount: null, totalTTC: 25.00, paymentMethod: 'مدى (****1025)' },
      { id: '12', createdAt: '2026-11-05T17:39:00Z', fileName: 'raweat.pdf', fileHash: 'h12', invoiceNumber: '183961', date: '2026-11-05', supplierName: 'مؤسسة روعة الامتياز', supplierVat: '', documentType: 'POS Receipt', amountHT: null, vatAmount: null, totalTTC: 100.00, paymentMethod: 'مدى (****1025)' },
      { id: '13', createdAt: '2026-11-03T19:28:00Z', fileName: 'Jl.pdf', fileHash: 'h13', invoiceNumber: '198273', date: '2026-11-03', supplierName: 'الدريس 1289', supplierVat: '', documentType: 'POS Receipt', amountHT: null, vatAmount: null, totalTTC: 54.01, paymentMethod: 'مدى (****1025)' },
      { id: '14', createdAt: '2026-10-30T16:58:00Z', fileName: 'glass.pdf', fileHash: 'h14', invoiceNumber: '00023', date: '2026-10-30', supplierName: 'مؤسسة أماكن الإبداع للزجاج', supplierVat: '300815527100003', customerName: 'مؤسسة نثيل الخليج', customerVat: '300989839700003', documentType: 'Tax Invoice', amountHT: 5220.00, vatAmount: 783.00, totalTTC: 6003.00, paymentMethod: 'تحويل بنكي (الراجحي)' },
    ];

    const audited = auditAllDocuments(taxDocs, DEFAULT_SETTINGS);
    expect(audited.find((d) => d.id === '5d')?.auditStatus).toBe(AUDIT_STATUSES.DUPLICATE);
    expect(audited.find((d) => d.id === '5d')?.duplicateFlag).toBe(DUPLICATE_FLAGS.SHA256);
    expect(audited.find((d) => d.id === '5')?.duplicateOccurrences).toBe(2);
    expect(audited.find((d) => d.id === '2')?.auditStatus).toBe(AUDIT_STATUSES.INCOMPLETE);
    expect(audited.find((d) => d.id === '14')?.auditStatus).toBe(AUDIT_STATUSES.COMPLETE);
    const overview = computeFinancialAuditOverview(audited, DEFAULT_SETTINGS);

    expect(overview.summaryCards.totalImportedDocuments).toBe(17);
    expect(overview.summaryCards.uniqueTransactions).toBe(14);
    expect(overview.summaryCards.duplicateDocuments).toBe(3);
    expect(overview.summaryCards.totalAmountBeforeVatHT).toBe(5489.28);
    expect(overview.summaryCards.totalVAT).toBe(823.4);
    expect(overview.summaryCards.totalExpensesTTC).toBe(6765.79);
    expect(overview.finalSummary.taxInvoicesWithVatTTC).toBe(6312.68);
    expect(overview.finalSummary.expensesSupportedOnlyByPosReceipts).toBe(453.11);
    expect(overview.summaryCards.taxInvoicesCount).toBe(6);
    expect(overview.summaryCards.posReceiptsCount).toBe(8);
  });
});

describe('Accounting workspace duplicate scope', () => {
  it('does not compare invoices across groups or accounting periods', () => {
    const records = [
      {
        id: 'group-one',
        createdAt: '2026-01-01T10:00:00Z',
        projectId: 'group-one',
        accountingPeriod: '2026-01',
        fileName: 'invoice-a.pdf',
        fileHash: 'same-content',
      },
      {
        id: 'other-period',
        createdAt: '2026-01-01T10:01:00Z',
        projectId: 'group-one',
        accountingPeriod: '2026-02',
        fileName: 'invoice-b.pdf',
        fileHash: 'same-content',
      },
      {
        id: 'other-group',
        createdAt: '2026-01-01T10:02:00Z',
        projectId: 'group-two',
        accountingPeriod: '2026-01',
        fileName: 'invoice-c.pdf',
        fileHash: 'same-content',
      },
      {
        id: 'same-scope',
        createdAt: '2026-01-01T10:03:00Z',
        projectId: 'group-one',
        accountingPeriod: '2026-01',
        fileName: 'invoice-d.pdf',
        fileHash: 'same-content',
      },
    ];

    const audited = auditAllDocuments(records, DEFAULT_SETTINGS);

    expect(audited.find((doc) => doc.id === 'other-period')?.auditStatus)
      .not.toBe(AUDIT_STATUSES.DUPLICATE);
    expect(audited.find((doc) => doc.id === 'other-group')?.auditStatus)
      .not.toBe(AUDIT_STATUSES.DUPLICATE);
    expect(audited.find((doc) => doc.id === 'same-scope')?.auditStatus)
      .toBe(AUDIT_STATUSES.DUPLICATE);
  });
});

describe('Gemini Record Normalization & Deterministic VAT Rules', () => {
  it('computes HT and VAT deterministically on Tax Invoice with TTC only and normalizes placeholders', () => {
    const rec = normalizeGeminiRecord(
      {
        documentType: 'Simplified Tax Invoice',
        invoiceNumber: '226281',
        date: '29/11/2026',
        time: '09:52',
        supplierName: 'yeast morning Branch 1',
        supplierVat: '311167839600003',
        customerName: 'Not Specified',
        customerVat: 'غير مذكور',
        amountHT: null,
        vatAmount: null,
        totalTTC: 43,
        paymentMethod: 'مدى يدوي',
        paymentStatus: 'مدفوعة',
      },
      { fileName: 'yeast.pdf', fileType: 'application/pdf', fileSize: 1200, fileHash: 'abc' },
      0.15
    );
    expect(rec.date).toBe('2026-11-29');
    expect(rec.customerName).toBe('');
    expect(rec.customerVat).toBe('');
    expect(rec.amountHT).toBe(37.39);
    expect(rec.vatAmount).toBe(5.61);
    expect(rec.totalTTC).toBe(43);
    expect(rec.extractionMethod).toContain('Gemini');
  });

  it('keeps HT and VAT null on Mada/POS receipts without VAT breakdown and suffixes multi-page docs', () => {
    const rec = normalizeGeminiRecord(
      {
        documentType: 'Mada Receipt',
        invoiceNumber: '062499',
        date: '2026-11-28',
        supplierName: 'شركة جودة طيبات سلتي',
        supplierVat: '',
        amountHT: null,
        vatAmount: 0,
        totalTTC: 56,
        paymentMethod: 'مدى (****1025)',
        paymentStatus: 'مدفوعة',
      },
      { fileName: 'bundle.pdf', fileType: 'application/pdf', fileSize: 5000, fileHash: 'hash99' },
      0.15,
      1
    );
    expect(rec.fileName).toBe('bundle.pdf (ص2)');
    expect(rec.fileHash).toBe('hash99_p2');
    expect(rec.amountHT).toBeNull();
    expect(rec.vatAmount).toBeNull();
    expect(rec.totalTTC).toBe(56);
  });

  it('normalizes ISO timestamps, string amounts with currency, and non-standard MIME types', () => {
    expect(resolveMimeType({ name: 'photo.jpg', type: 'image/jpg' })).toBe('image/jpeg');
    expect(resolveMimeType({ name: 'scan.pdf', type: '' })).toBe('application/pdf');

    const rec = normalizeGeminiRecord(
      {
        documentType: 'Tax Invoice',
        invoiceNumber: 'INV-900',
        date: '2026-11-29T14:25:00',
        time: '',
        supplierName: 'مؤسسة الخليج',
        supplierVat: '310 123 456 700 003',
        amountHT: '100.00 ر.س',
        vatAmount: '15.00 SAR',
        totalTTC: '115.00',
        paymentMethod: 'نقداً',
        paymentStatus: 'مدفوعة',
      },
      { fileName: 'inv.jpg', fileType: 'image/jpeg', fileSize: 1000, fileHash: 'h1' },
      0.15
    );
    expect(rec.date).toBe('2026-11-29');
    expect(rec.time).toBe('14:25');
    expect(rec.supplierVat).toBe('310123456700003');
    expect(rec.amountHT).toBe(100);
    expect(rec.vatAmount).toBe(15);
    expect(rec.totalTTC).toBe(115);
  });
});

describe('Arabic Presentation Forms, Bidi Marks & Reversed PDF Text Repair', () => {
  it('parses Arabic Presentation Forms, tatweel, bidi marks, and visual-reversed Arabic', () => {
    const garbledLikePdf =
      '\u200Fﺷﺮﻛﺔ ﻧﻮﺭ\n' +
      'ةروتاف ةيبيرض ةطسبم\n' +
      'رقم الـــفـــاتـــورة: INV-77\n' +
      'خيراتلا: 2026-11-15\n' +
      'الرقم الضريبي: 310123456700003\n' +
      'يلامجإ لماش ةبيرضلا: 115.00 ر.س';
    const parsed = parseInvoiceText(garbledLikePdf, 'test.pdf', 95, 0.15);
    expect(parsed.documentType).toBe('Simplified Tax Invoice');
    expect(parsed.invoiceNumber).toBe('INV-77');
    expect(parsed.date).toBe('2026-11-15');
    expect(parsed.supplierVat).toBe('310123456700003');
    expect(parsed.totalTTC).toBe(115);
    expect(parsed.amountHT).toBe(100);
    expect(parsed.vatAmount).toBe(15);
  });
});

describe('Senior Saudi ZATCA Auditor Rules, Approval Duplicates & 3-Section Markdown', () => {
  it('detects duplicate approval codes on the same date, sorts newest-to-oldest, and renders 3-section Markdown', () => {
    const docs = [
      {
        id: 'old-pos',
        createdAt: '2026-11-10T10:00:00Z',
        fileName: 'pos1.pdf',
        fileHash: 'h_pos1',
        approvalCode: '445512',
        date: '2026-11-10',
        time: '09:00',
        supplierName: 'Coffee Shop',
        supplierVat: '',
        documentType: 'Mada Receipt',
        amountHT: null,
        vatAmount: null,
        totalTTC: 50,
        paymentMethod: 'مدى (****1025)',
        paymentStatus: 'مدفوعة',
      },
      {
        id: 'dup-pos',
        createdAt: '2026-11-10T10:05:00Z',
        fileName: 'pos1_rescan.pdf',
        fileHash: 'h_pos1_different_scan',
        approvalCode: '445512',
        date: '2026-11-10',
        time: '09:00',
        supplierName: 'Coffee Shop',
        supplierVat: '',
        documentType: 'Mada Receipt',
        amountHT: null,
        vatAmount: null,
        totalTTC: 50,
        paymentMethod: 'مدى (****1025)',
        paymentStatus: 'مدفوعة',
      },
      {
        id: 'new-tax',
        createdAt: '2026-11-29T12:00:00Z',
        fileName: 'tax_new.pdf',
        fileHash: 'h_tax_new',
        invoiceNumber: 'INV-500',
        date: '2026-11-29',
        time: '14:30',
        dateDiscrepancy: 'اختلاف بين تاريخ الفاتورة 2026-11-29 وتاريخ الطباعة 2026-12-01',
        supplierName: 'شركة النور',
        supplierVat: '310123456700003',
        documentType: 'Tax Invoice',
        amountHT: 100,
        vatAmount: 15,
        totalTTC: 115,
        paymentMethod: 'نقداً',
        paymentStatus: 'مدفوعة',
      },
    ];

    const audited = auditAllDocuments(docs, DEFAULT_SETTINGS);
    expect(audited[1].auditStatus).toBe(AUDIT_STATUSES.DUPLICATE);
    expect(getArabicStatusLabel(audited[0])).toContain('ناقصة - إيصال نقاط بيع فقط');
    expect(getArabicStatusLabel(audited[2])).toContain('فاتورة ضريبية مكتملة');

    const overview = computeFinancialAuditOverview(audited, DEFAULT_SETTINGS);
    // Chronological newest-to-oldest
    expect(overview.uniqueDocs[0].id).toBe('new-tax');
    expect(overview.uniqueDocs[1].id).toBe('old-pos');
    expect(overview.finalSummary.completionStatus).toContain('مكتمل جزئياً');

    const md = generateAuditMarkdownReport({ overview, settings: DEFAULT_SETTINGS });
    expect(md).toContain('## 1. جدول مراجعة الوثائق والفواتير');
    expect(md).toContain('## 2. قائمة التناقضات والوثائق الناقصة');
    expect(md).toContain('## 3. ملخص التدقيق');
    expect(md).toContain('حالة الاكتمال');
  });
});
