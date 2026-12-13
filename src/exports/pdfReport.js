import { jsPDF } from 'jspdf';
import {
  buildArchiveFolderPath,
  buildStandardArchiveFileName,
  getDocumentRetention,
} from '../constants/archivePolicy';
import { DEFAULT_ESTABLISHMENT_VAT } from '../constants/auditConstants';
import { getArabicStatusLabel, translateDocTypeAr } from '../engine/auditEngine';
import { formatDateDdMmYyyy, formatField, formatNumber } from '../utils/formatters';

function escapeHtml(val = '') {
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function computeArabicPeriod(documents) {
  const dates = documents
    .map((d) => d.date)
    .filter((d) => d && /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  if (dates.length === 0) return 'جميع المستندات المستوردة';
  if (dates[0] === dates[dates.length - 1]) return formatDateDdMmYyyy(dates[0]);
  return `${formatDateDdMmYyyy(dates[0])} – ${formatDateDdMmYyyy(dates[dates.length - 1])}`;
}

function buildArabicPdfHtml({ overview, settings, reportTitle = 'تقرير التدقيق المالي ومراجعة الفواتير', categoryLabel = '' }) {
  const currency = settings.currency || 'ر.س';
  const vatPct = ((settings.vatRate ?? 0.15) * 100).toFixed(0);
  const { uniqueDocs, diagnosticBullets, summaryCards, finalSummary } = overview;
  const period = computeArabicPeriod(uniqueDocs);

  const rowsHtml = uniqueDocs
    .map((doc, idx) => {
      const bg = idx % 2 === 0 ? '#ffffff' : '#f4f6f9';
      const statusLabel = getArabicStatusLabel(doc);
      const retention = getDocumentRetention(doc);
      const stdFileName = buildStandardArchiveFileName(doc, settings);
      const statusColor =
        doc.auditStatus === 'INCOMPLETE'
          ? '#9a3412'
          : doc.auditStatus === 'NEEDS REVIEW'
          ? '#be123c'
          : '#047857';

      return `
        <tr style="background:${bg};">
          <td style="text-align:center;font-weight:600;color:#334155;">${idx + 1}</td>
          <td>
            <div style="font-weight:700;color:#0f172a;direction:ltr;text-align:right;">${escapeHtml(doc.fileName)}</div>
            <div style="font-size:9.5px;color:#0369a1;margin-top:2px;font-family:monospace;direction:ltr;text-align:right;">${escapeHtml(stdFileName)}</div>
            <div style="font-size:10px;color:#64748b;margin-top:2px;">
              ${escapeHtml(translateDocTypeAr(doc.documentType))} ${escapeHtml(doc.invoiceNumber || 'بدون رقم')}
              ${doc.journalEntryNumber ? ` · قيد: ${escapeHtml(doc.journalEntryNumber)}` : ''}
              · حفظ ${retention.years} سنوات (حتى ${retention.untilYear})
            </div>
          </td>
          <td style="white-space:nowrap;font-family:monospace;">
            ${
              doc.date
                ? `<div>${escapeHtml(formatDateDdMmYyyy(doc.date))}</div>${
                    doc.time ? `<div style="font-size:10px;color:#64748b;">${escapeHtml(doc.time)}</div>` : ''
                  }`
                : '<span style="color:#b45309;">غير محدد</span>'
            }
          </td>
          <td>${escapeHtml(formatField(doc.supplierName, 'غير محدد'))}</td>
          <td style="font-family:monospace;white-space:nowrap;">${escapeHtml(formatField(doc.supplierVat, 'غير مذكور'))}</td>
          <td style="font-family:monospace;white-space:nowrap;font-weight:600;color:#133b6c;">${DEFAULT_ESTABLISHMENT_VAT}</td>
          <td style="white-space:nowrap;font-family:monospace;">${
            doc.amountHT !== null && doc.amountHT !== undefined
              ? `${escapeHtml(formatNumber(doc.amountHT))} ${escapeHtml(currency)}`
              : 'غير محدد'
          }</td>
          <td style="white-space:nowrap;font-family:monospace;">${
            doc.vatAmount !== null && doc.vatAmount !== undefined
              ? `${escapeHtml(formatNumber(doc.vatAmount))} ${escapeHtml(currency)}`
              : 'غير محدد'
          }</td>
          <td style="white-space:nowrap;font-family:monospace;font-weight:700;">${
            doc.totalTTC !== null && doc.totalTTC !== undefined
              ? `${escapeHtml(formatNumber(doc.totalTTC))} ${escapeHtml(currency)}`
              : 'غير محدد'
          }</td>
          <td>
            <div style="color:#1e293b;">${escapeHtml(formatField(doc.paymentMethod, 'غير محدد'))}</div>
            <div style="font-size:10px;font-weight:700;color:${statusColor};margin-top:2px;">${escapeHtml(statusLabel)}</div>
          </td>
        </tr>
      `;
    })
    .join('');

  const bulletsHtml =
    diagnosticBullets.length === 0
      ? '<p style="font-size:11px;color:#475569;">لا توجد تناقضات أو ملفات مكررة أو نواقص.</p>'
      : `<ul style="margin:6px 0;padding-right:18px;font-size:11px;line-height:1.75;color:#1e293b;">
          ${diagnosticBullets
            .map(
              (b) =>
                `<li style="margin-bottom:5px;"><strong style="color:#0f172a;">${escapeHtml(
                  b.title
                )}</strong> ${escapeHtml(b.body)}</li>`
            )
            .join('')}
        </ul>`;

  const questionsHtml =
    finalSummary.confirmationQuestions.length > 0
      ? `<p style="margin:6px 0 0;font-size:11px;line-height:1.7;color:#1e293b;">
          <strong style="color:#0f172a;">نقاط للتوضيح:</strong>
          ${escapeHtml(
            finalSummary.confirmationQuestions
              .map((q, idx) => `(${idx + 1}) ${q}`)
              .join(' ')
          )}
        </p>`
      : '';

  return `<!doctype html>
  <html dir="rtl" lang="ar">
    <head>
      <meta charset="utf-8" />
      <style>
        * { box-sizing: border-box; font-family: 'Segoe UI', Tahoma, Arial, sans-serif; }
        body { margin: 0; padding: 28px 34px; background: #ffffff; color: #0f172a; width: 1120px; }
        table.audit-table { width: 100%; border-collapse: collapse; font-size: 11px; }
        table.audit-table th {
          background: #133b6c;
          color: #ffffff;
          padding: 9px 7px;
          text-align: right;
          border: 1px solid #1e4b85;
          font-weight: 700;
        }
        table.audit-table td {
          padding: 7px;
          border: 1px solid #cbd5e1;
          vertical-align: middle;
        }
        table.audit-table tfoot td {
          background: #e8edf5;
          font-weight: 700;
          border-top: 2px solid #94a3b8;
          padding: 8px 7px;
        }
        h2.sec-title {
          font-size: 14px;
          color: #133b6c;
          margin: 18px 0 8px;
          font-weight: 800;
        }
      </style>
    </head>
    <body>
      <!-- Top Header matching reference PDF -->
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2.5px solid #133b6c;padding-bottom:10px;margin-bottom:14px;">
        <div>
          <div style="font-size:21px;font-weight:800;color:#133b6c;">${escapeHtml(reportTitle)}</div>
          <div style="font-size:12px;color:#475569;margin-top:4px;">${escapeHtml(settings.companyName || 'المشروع العام')}${categoryLabel ? ` — القسم: ${escapeHtml(categoryLabel)}` : ''} — الفترة: ${escapeHtml(period)}</div>
        </div>
        <div style="font-size:11px;color:#334155;text-align:left;line-height:1.6;">
          <div>تاريخ التقرير: <strong>${escapeHtml(formatDateDdMmYyyy(new Date().toISOString().slice(0, 10)))}</strong></div>
          <div>عدد الملفات المرفوعة: <strong>${summaryCards.totalImportedDocuments} ملفاً</strong></div>
          <div>العمليات الفعلية المعتمدة: <strong>${summaryCards.uniqueTransactions} عملية (${summaryCards.duplicateDocuments} مكررة مستبعدة)</strong></div>
        </div>
      </div>

      <!-- Section 1 -->
      <h2 class="sec-title">1. جدول مراجعة الوثائق والفواتير (${summaryCards.uniqueTransactions} عملية فعلية)</h2>
      <table class="audit-table">
        <thead>
          <tr>
            <th style="text-align:center;width:32px;">#</th>
            <th>اسم الملف / المرجع</th>
            <th>التاريخ والوقت</th>
            <th>المزود</th>
            <th>الرقم الضريبي</th>
            <th>الرقم الضريبي للمؤسسة</th>
            <th>المبلغ قبل الضريبة (HT)</th>
            <th>الضريبة (${escapeHtml(vatPct)}% VAT)</th>
            <th>المجموع الكلي (TTC)</th>
            <th>طريقة الخلاص والحالة</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="6">المجموع الصافي للمصاريف الفعلية (${summaryCards.uniqueTransactions} عملية فريدة بعد استبعاد التكرار)</td>
            <td style="font-family:monospace;white-space:nowrap;">${escapeHtml(formatNumber(summaryCards.totalAmountBeforeVatHT))} ${escapeHtml(currency)}*</td>
            <td style="font-family:monospace;white-space:nowrap;">${escapeHtml(formatNumber(summaryCards.totalVAT))} ${escapeHtml(currency)}*</td>
            <td style="font-family:monospace;white-space:nowrap;">${escapeHtml(formatNumber(summaryCards.totalExpensesTTC))} ${escapeHtml(currency)}</td>
            <td style="font-size:10.5px;">${summaryCards.taxInvoicesCount} فواتير + ${summaryCards.posReceiptsCount} إيصالات</td>
          </tr>
        </tfoot>
      </table>

      <div style="font-size:10px;color:#64748b;margin-top:6px;">
        * ملاحظة: مبالغ (HT) والضريبة (VAT) في الإجمالي تمثل الفواتير التي تتضمن تفصيل الضريبة فقط (${escapeHtml(formatNumber(finalSummary.taxInvoicesWithVatTTC))} ${escapeHtml(currency)})، نظراً لعدم تفصيل الضريبة في إيصالات نقاط البيع/مدى (${escapeHtml(formatNumber(finalSummary.expensesSupportedOnlyByPosReceipts))} ${escapeHtml(currency)}).
      </div>

      <!-- Section 2 -->
      <h2 class="sec-title">2. قائمة التناقضات والوثائق الناقصة (Discrepancies &amp; Missing Documents)</h2>
      ${bulletsHtml}

      <!-- Section 3 -->
      <h2 class="sec-title">3. ملخص التدقيق (Audit Summary)</h2>
      <div style="border:1px solid #cbd5e1;background:#f8fafc;border-radius:8px;padding:12px 14px;font-size:11px;line-height:1.75;color:#1e293b;">
        <div>
          <strong style="color:#0f172a;">ملخص الأرقام المعتمدة:</strong>
          إجمالي الوثائق المراجعة <strong>${finalSummary.totalImportedFiles} ملفاً (${finalSummary.uniqueTransactions} عملية فريدة + ${finalSummary.duplicateFilesExcluded} مكررة)</strong>.
          إجمالي المصروفات الكلي (TTC) <strong>${escapeHtml(formatNumber(finalSummary.totalNetExpenses))} ${escapeHtml(currency)}</strong>
          (منها <strong>${escapeHtml(formatNumber(finalSummary.expensesSupportedByTaxInvoices))} ${escapeHtml(currency)}</strong> موثقة بفواتير ضريبية تشمل ضريبة مؤكدة <strong>${escapeHtml(formatNumber(finalSummary.totalVerifiedVAT))} ${escapeHtml(currency)}</strong>،
          و<strong>${escapeHtml(formatNumber(finalSummary.expensesSupportedOnlyByPosReceipts))} ${escapeHtml(currency)}</strong> بإيصالات نقاط بيع فقط غير مؤهلة لاسترداد الضريبة).
        </div>
        <div style="margin-top:4px;">
          <strong style="color:#0f172a;">حالة الاكتمال:</strong> ${escapeHtml(finalSummary.completionStatus)}
        </div>
        ${questionsHtml}
      </div>
    </body>
  </html>`;
}

async function renderHtmlToJsPdf(html) {
  const { default: html2canvas } = await import('html2canvas');

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '1120px';
  iframe.style.height = '1800px';
  iframe.style.border = 'none';
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
    iframeDoc.open();
    iframeDoc.write(html);
    iframeDoc.close();

    await new Promise((r) => setTimeout(r, 150));

    const target = iframeDoc.body;
    const canvas = await html2canvas(target, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      windowWidth: 1120,
    });

    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const usableHeight = pageHeight - 10;
    const imgWidth = pageWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    const totalPages = Math.max(1, Math.ceil(imgHeight / usableHeight));
    const imgData = canvas.toDataURL('image/png');

    for (let p = 0; p < totalPages; p += 1) {
      if (p > 0) pdf.addPage();
      const yOffset = -(p * usableHeight);
      pdf.addImage(imgData, 'PNG', 0, yOffset, imgWidth, imgHeight);

      pdf.setFillColor(255, 255, 255);
      pdf.rect(0, pageHeight - 10, pageWidth, 10, 'F');
      pdf.setFontSize(8);
      pdf.setTextColor(100, 116, 139);
      pdf.text(`Page ${p + 1} of ${totalPages}`, 14, pageHeight - 4);
    }

    return pdf;
  } finally {
    document.body.removeChild(iframe);
  }
}

export async function exportFinancialAuditPdf({ overview, settings }) {
  const html = buildArabicPdfHtml({ overview, settings });
  const pdf = await renderHtmlToJsPdf(html);
  pdf.save(`financial-audit-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export async function exportHumanResourcesPdf({ records = [], companyName = 'المشروع العام' }) {
  const rowsHtml = records
    .map((record, index) => `
      <tr style="background:${index % 2 === 0 ? '#ffffff' : '#f8fafc'};">
        <td style="text-align:center;">${index + 1}</td>
        <td style="font-weight:700;">${escapeHtml(record.fullName)}</td>
        <td style="font-family:monospace;">${escapeHtml(record.residenceNumber)}</td>
        <td style="font-family:monospace;">${escapeHtml(record.contractNumber)}</td>
        <td>${escapeHtml(record.nationality || '—')}</td>
        <td style="text-align:center;">${escapeHtml(record.qiwaRegistered)}</td>
        <td style="text-align:center;">${escapeHtml(record.saudiSocialInsurance)}</td>
        <td style="text-align:center;font-weight:700;">${escapeHtml(record.contractType)}</td>
      </tr>
    `)
    .join('');

  const html = `<!doctype html>
  <html dir="rtl" lang="ar">
    <head>
      <meta charset="utf-8" />
      <style>
        * { box-sizing: border-box; font-family: 'Segoe UI', Tahoma, Arial, sans-serif; }
        body { margin: 0; padding: 28px 34px; background: #ffffff; color: #0f172a; width: 1120px; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th { background: #133b6c; color: #ffffff; padding: 10px 8px; text-align: right; border: 1px solid #1e4b85; }
        td { padding: 9px 8px; border: 1px solid #cbd5e1; vertical-align: middle; }
      </style>
    </head>
    <body>
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2.5px solid #133b6c;padding-bottom:12px;margin-bottom:16px;">
        <div>
          <div style="font-size:22px;font-weight:800;color:#133b6c;">تقرير الموارد البشرية</div>
          <div style="font-size:13px;color:#475569;margin-top:5px;">${escapeHtml(companyName)}</div>
        </div>
        <div style="font-size:11px;color:#334155;text-align:left;line-height:1.7;">
          <div>تاريخ التقرير: <strong>${escapeHtml(formatDateDdMmYyyy(new Date().toISOString().slice(0, 10)))}</strong></div>
          <div>عدد الموظفين: <strong>${records.length}</strong></div>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width:42px;text-align:center;">#</th>
            <th>الإسم واللقب</th>
            <th>رقم الإقامة</th>
            <th>رقم العقد</th>
            <th>الجنسية</th>
            <th style="text-align:center;">مسجل في قوى</th>
            <th style="text-align:center;">الضمان الاجتماعي بالسعودية</th>
            <th style="text-align:center;">نوع العقد</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || '<tr><td colspan="8" style="text-align:center;padding:24px;color:#64748b;">لا توجد سجلات موظفين</td></tr>'}
        </tbody>
      </table>
    </body>
  </html>`;

  const pdf = await renderHtmlToJsPdf(html);
  const safeCompanyName = String(companyName)
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-')
    .replace(/\s+/g, '-')
    .slice(0, 50);
  pdf.save(`human-resources-${safeCompanyName || 'report'}-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export async function generateCategoryPdfBlob({ categoryId, categoryLabel, overview, settings }) {
  const sampleDoc = overview?.uniqueDocs?.[0] || { archiveCategory: categoryId };
  const folderPath = buildArchiveFolderPath({ ...sampleDoc, archiveCategory: categoryId }, settings);
  const html = buildArabicPdfHtml({
    overview,
    settings,
    reportTitle: `تقرير أرشيف المجلد: ${categoryLabel}`,
    categoryLabel: `${categoryLabel} (${folderPath})`,
  });
  const pdf = await renderHtmlToJsPdf(html);
  const blob = pdf.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const fileName = `archive-${categoryId}-${new Date().toISOString().slice(0, 10)}.pdf`;
  return { blobUrl, fileName };
}
