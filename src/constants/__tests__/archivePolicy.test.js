import { describe, expect, it } from 'vitest';
import {
  buildArchiveFolderPath,
  buildStandardArchiveFileName,
  getDocumentRetention,
  normalizeArchiveCategoryId,
  OFFICIAL_ARCHIVE_FOLDERS,
  suggestArchiveCategory,
} from '../archivePolicy';
import { DEFAULT_SETTINGS } from '../auditConstants';
import { classifyDocument } from '../../engine/documentClassifier';

describe('Digital Invoice Classification, Naming, and Archiving Policy', () => {
  it('defines the 12 official archive folders in sequential order', () => {
    expect(OFFICIAL_ARCHIVE_FOLDERS).toHaveLength(12);
    expect(OFFICIAL_ARCHIVE_FOLDERS[0].id).toBe('01_فواتير_المبيعات');
    expect(OFFICIAL_ARCHIVE_FOLDERS[1].id).toBe('02_فواتير_المشتريات');
    expect(OFFICIAL_ARCHIVE_FOLDERS[10].id).toBe('11_الأصول_الثابتة');
    expect(OFFICIAL_ARCHIVE_FOLDERS[11].id).toBe('12_مستندات_مؤيدة_أخرى');
  });

  it('migrates legacy archive category IDs cleanly to the 12 official folders', () => {
    expect(normalizeArchiveCategoryId('01_PURCHASES')).toBe('02_فواتير_المشتريات');
    expect(normalizeArchiveCategoryId('02_SALES')).toBe('01_فواتير_المبيعات');
    expect(normalizeArchiveCategoryId('03_CREDIT_NOTES')).toBe('03_الإشعارات_الدائنة');
    expect(normalizeArchiveCategoryId('04_BANK')).toBe('07_البنوك_وإثباتات_السداد');
    expect(normalizeArchiveCategoryId('05_CASH_EXPENSES')).toBe('05_المصروفات_والإيصالات');
    expect(normalizeArchiveCategoryId('07_ZAKAT')).toBe('10_إقرارات_الزكاة_ومستنداتها');
    expect(normalizeArchiveCategoryId('08_FIXED_ASSETS')).toBe('11_الأصول_الثابتة');
  });

  it('builds standardized file names matching Section 4 of the guide', () => {
    expect(
      buildStandardArchiveFileName(
        {
          date: '2026-12-05',
          archiveCategory: '02_فواتير_المشتريات',
          documentType: 'Tax Invoice',
          invoiceNumber: '125',
          supplierName: 'شركة ABC',
          totalTTC: 1500,
        },
        DEFAULT_SETTINGS
      )
    ).toBe('2026-12-05_فاتورة-شراء-125_شركة-ABC_1500-SAR.pdf');

    expect(
      buildStandardArchiveFileName(
        {
          date: '2026-12-05',
          archiveCategory: '01_فواتير_المبيعات',
          documentType: 'Tax Invoice',
          invoiceNumber: '025',
          customerName: 'عميل XYZ',
          totalTTC: 800,
        },
        DEFAULT_SETTINGS
      )
    ).toBe('2026-12-05_فاتورة-بيع-025_عميل-XYZ_800-SAR.pdf');

    expect(
      buildStandardArchiveFileName(
        {
          date: '2026-12-06',
          documentType: 'Credit Note',
          invoiceNumber: '012',
          supplierName: 'شركة ABC',
          totalTTC: 200,
        },
        DEFAULT_SETTINGS
      )
    ).toBe('2026-12-06_إشعار-دائن-012_شركة-ABC_200-SAR.pdf');
  });

  it('builds Company / Fiscal Year / Month / Folder hierarchy path matching Section 3', () => {
    const path = buildArchiveFolderPath(
      {
        date: '2026-12-05',
        archiveCategory: '02_فواتير_المشتريات',
      },
      { ...DEFAULT_SETTINGS, companyName: 'شركة النور' }
    );
    expect(path).toBe('شركة-النور/2026/12/02_فواتير_المشتريات');
  });

  it('computes Saudi statutory retention years for VAT (6y), Zakat (10y), and Fixed Assets (11y/15y)', () => {
    expect(
      getDocumentRetention({ date: '2026-12-05', archiveCategory: '02_فواتير_المشتريات' })
    ).toMatchObject({ years: 6, untilYear: 2032 });

    expect(
      getDocumentRetention({ date: '2026-12-05', archiveCategory: '10_إقرارات_الزكاة_ومستنداتها' })
    ).toMatchObject({ years: 10, untilYear: 2036 });

    expect(
      getDocumentRetention({ date: '2026-12-05', archiveCategory: '11_الأصول_الثابتة' })
    ).toMatchObject({ years: 11, untilYear: 2037 });

    expect(
      getDocumentRetention({ date: '2026-12-05', archiveCategory: '11_الأصول_الثابتة', retentionYears: 15 })
    ).toMatchObject({ years: 15, untilYear: 2041 });
  });

  it('classifies Credit Notes and Debit Notes and suggests matching archive folders', () => {
    const credit = classifyDocument('إشعار دائن\nرقم: 012\nالمبلغ: 200 ر.س', 'cn.pdf');
    const debit = classifyDocument('Debit Note #004\nAmount: 100 SAR', 'dn.pdf');

    expect(credit.documentType).toBe('Credit Note');
    expect(debit.documentType).toBe('Debit Note');
    expect(suggestArchiveCategory({ documentType: 'Credit Note' })).toBe('03_الإشعارات_الدائنة');
    expect(suggestArchiveCategory({ documentType: 'Debit Note' })).toBe('04_الإشعارات_المدينة');
    expect(suggestArchiveCategory({ documentType: 'Mada Receipt' })).toBe('05_المصروفات_والإيصالات');
    expect(suggestArchiveCategory({ documentType: 'Payment Receipt' })).toBe('07_البنوك_وإثباتات_السداد');
  });
});
