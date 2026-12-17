import { jsPDF } from 'jspdf';
import { formatDateDdMmYyyy, formatNumber } from '../utils/formatters';

function escapeHtml(val = '') {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildPayrollReportHtml({ records = [], companyName = 'المشروع العام', currency = 'ر.س' }) {
  const activeRecords = records.filter((r) => Boolean(r.active));
  const inactiveRecords = records.filter((r) => !r.active);
  const totalAll = records.reduce((sum, r) => sum + (Number(r.value) || 0), 0);
  const totalActive = activeRecords.reduce((sum, r) => sum + (Number(r.value) || 0), 0);

  const rowsHtml = records
    .map((record, index) => {
      const dateDisplay = /^\d{4}-\d{2}-\d{2}$/.test(record.date || '')
        ? formatDateDdMmYyyy(record.date)
        : record.date || '—';
      const valDisplay =
        record.value !== '' && record.value !== null && record.value !== undefined
          ? `${formatNumber(Number(record.value) || 0)} ${currency}`
          : '—';
      const statusBadge = record.active
        ? '<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#ecfdf5;color:#047857;font-weight:700;font-size:11px;">نشط</span>'
        : '<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#f1f5f9;color:#475569;font-weight:700;font-size:11px;">غير نشط</span>';

      return `
        <tr style="background:${index % 2 === 0 ? '#ffffff' : '#f8fafc'};">
          <td style="text-align:center;">${index + 1}</td>
          <td style="font-weight:700;color:#0f172a;">${escapeHtml(record.name)}</td>
          <td>${escapeHtml(record.role || '—')}</td>
          <td style="font-family:monospace;white-space:nowrap;">${escapeHtml(dateDisplay)}</td>
          <td style="font-family:monospace;font-weight:700;white-space:nowrap;">${escapeHtml(valDisplay)}</td>
          <td style="text-align:center;">${statusBadge}</td>
          <td style="font-size:11px;color:#334155;">${escapeHtml(record.attachment?.fileName || '—')}</td>
        </tr>
      `;
    })
    .join('');

  return `<!doctype html>
  <html dir="rtl" lang="ar">
    <head>
      <meta charset="utf-8" />
      <title>كشف الرواتب</title>
      <style>
        * { box-sizing: border-box; font-family: 'Cairo', 'Segoe UI', Tahoma, Arial, sans-serif; }
        body { margin: 0; padding: 28px 34px; background: #ffffff; color: #0f172a; width: 1040px; }
        .header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          border-bottom: 2.5px solid #0f294a;
          padding-bottom: 12px;
          margin-bottom: 16px;
        }
        .kpi-grid {
          display: flex;
          gap: 12px;
          margin-bottom: 16px;
        }
        .kpi-card {
          flex: 1;
          border: 1px solid #cbd5e1;
          border-radius: 10px;
          padding: 10px 14px;
          background: #f8fafc;
        }
        .kpi-label { font-size: 11px; color: #475569; font-weight: 700; }
        .kpi-val { font-size: 16px; color: #0f294a; font-weight: 800; margin-top: 4px; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th { background: #0f294a; color: #ffffff; padding: 10px 8px; text-align: right; border: 1px solid #1e4b85; }
        td { padding: 9px 8px; border: 1px solid #cbd5e1; vertical-align: middle; }
        tfoot td { background: #eff6ff; font-weight: 800; color: #0f294a; }
        @media print {
          body { width: auto; padding: 12mm; }
          th, .kpi-card, tfoot td { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <div style="font-size:22px;font-weight:800;color:#0f294a;">كشف الرواتب والأجور</div>
          <div style="font-size:13px;color:#475569;margin-top:4px;">${escapeHtml(companyName)}</div>
        </div>
        <div style="font-size:11px;color:#334155;text-align:left;line-height:1.8;">
          <div>تاريخ التقرير: <strong>${escapeHtml(formatDateDdMmYyyy(new Date().toISOString().slice(0, 10)))}</strong></div>
          <div>عدد السجلات: <strong>${records.length}</strong> (نشط: ${activeRecords.length} · غير نشط: ${inactiveRecords.length})</div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">إجمالي الرواتب النشطة</div>
          <div class="kpi-val" style="color:#047857;">${escapeHtml(formatNumber(totalActive))} ${escapeHtml(currency)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">إجمالي كافة الرواتب</div>
          <div class="kpi-val">${escapeHtml(formatNumber(totalAll))} ${escapeHtml(currency)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">الموظفون النشطون</div>
          <div class="kpi-val">${activeRecords.length}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">غير النشطين</div>
          <div class="kpi-val">${inactiveRecords.length}</div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th style="width:42px;text-align:center;">#</th>
            <th>الاسم</th>
            <th>الدور الوظيفي</th>
            <th>التاريخ</th>
            <th>القيمة</th>
            <th style="width:110px;text-align:center;">الحالة</th>
            <th>المرفق</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || '<tr><td colspan="7" style="text-align:center;padding:24px;color:#64748b;">لا توجد سجلات رواتب</td></tr>'}
        </tbody>
        ${
          records.length > 0
            ? `<tfoot>
                <tr>
                  <td colspan="4" style="text-align:left;">الإجمالي الكلي</td>
                  <td style="font-family:monospace;">${escapeHtml(formatNumber(totalAll))} ${escapeHtml(currency)}</td>
                  <td colspan="2" style="text-align:center;">نشط: ${escapeHtml(formatNumber(totalActive))} ${escapeHtml(currency)}</td>
                </tr>
              </tfoot>`
            : ''
        }
      </table>
    </body>
  </html>`;
}

export async function exportPayrollPdf({ records = [], companyName = 'المشروع العام', currency = 'ر.س' }) {
  const html = buildPayrollReportHtml({ records, companyName, currency });
  const { default: html2canvas } = await import('html2canvas');

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '1040px';
  iframe.style.height = '1600px';
  iframe.style.border = 'none';
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
    iframeDoc.open();
    iframeDoc.write(html);
    iframeDoc.close();
    await new Promise((r) => setTimeout(r, 160));

    const canvas = await html2canvas(iframeDoc.body, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      windowWidth: 1040,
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
      pdf.addImage(imgData, 'PNG', 0, -(p * usableHeight), imgWidth, imgHeight);
    }

    const safeCompany = String(companyName)
      .replace(/[<>:"/\\|?*]/g, '-')
      .replace(/\s+/g, '-')
      .slice(0, 50);
    pdf.save(`payroll-${safeCompany || 'report'}-${new Date().toISOString().slice(0, 10)}.pdf`);
  } finally {
    document.body.removeChild(iframe);
  }
}

export function printPayrollReport({ records = [], companyName = 'المشروع العام', currency = 'ر.س' }) {
  const html = buildPayrollReportHtml({ records, companyName, currency });
  const printWindow = window.open('', '_blank', 'width=1000,height=800');
  if (!printWindow) {
    throw new Error('يرجى السماح بالنوافذ المنبثقة لطباعة كشف الرواتب.');
  }
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
  }, 250);
}
