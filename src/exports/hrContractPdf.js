import { jsPDF } from 'jspdf';
import {
  EMPLOYMENT_CONTRACT_SECTIONS,
  getContractDisplaySummary,
  HR_CONTRACT_TYPE_META,
  HR_CONTRACT_TYPES,
  TRAINING_CONTRACT_SECTIONS,
} from '../constants/hrContracts';
import { formatDateDdMmYyyy } from '../utils/formatters';

function escapeHtml(val = '') {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatFieldValue(field, rawValue) {
  const value = String(rawValue ?? '').trim();
  if (!value) return '<span style="color:#94a3b8;">—</span>';
  if (field.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return escapeHtml(formatDateDdMmYyyy(value));
  }
  if (field.type === 'number' && !Number.isNaN(Number(value))) {
    return `${escapeHtml(Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 }))} ر.س`;
  }
  return escapeHtml(value).replace(/\n/g, '<br/>');
}

function renderGridSectionHtml(section, data) {
  const rows = [];
  for (let i = 0; i < section.fields.length; i += 2) {
    const f1 = section.fields[i];
    const f2 = section.fields[i + 1];
    rows.push(`
      <tr>
        <td style="width:20%;background:#f8fafc;font-weight:700;color:#1e293b;">${escapeHtml(f1.label)}</td>
        <td style="width:30%;${f1.dir === 'ltr' ? 'direction:ltr;text-align:right;font-family:monospace;' : ''}">${formatFieldValue(f1, data[f1.key])}</td>
        ${
          f2
            ? `<td style="width:20%;background:#f8fafc;font-weight:700;color:#1e293b;">${escapeHtml(f2.label)}</td>
               <td style="width:30%;${f2.dir === 'ltr' ? 'direction:ltr;text-align:right;font-family:monospace;' : ''}">${formatFieldValue(f2, data[f2.key])}</td>`
            : `<td style="width:20%;background:#f8fafc;"></td><td style="width:30%;"></td>`
        }
      </tr>
    `);
  }

  return `
    <div class="section-block">
      <div class="section-title">
        ${section.number && section.number !== '0' ? `<span class="sec-num">${escapeHtml(section.number)}</span>` : ''}
        <span>${escapeHtml(section.title)}</span>
      </div>
      <table class="info-table">
        <tbody>${rows.join('')}</tbody>
      </table>
    </div>
  `;
}

function renderStackSectionHtml(section, data) {
  const items = section.fields
    .map(
      (field, idx) => `
      <div class="clause-item">
        <div class="clause-label">${section.fields.length > 1 ? `${idx + 1}. ` : ''}${escapeHtml(field.label)}</div>
        <div class="clause-body">${formatFieldValue(field, data[field.key])}</div>
      </div>
    `
    )
    .join('');

  return `
    <div class="section-block">
      <div class="section-title">
        ${section.number && section.number !== '0' ? `<span class="sec-num">${escapeHtml(section.number)}</span>` : ''}
        <span>${escapeHtml(section.title)}</span>
      </div>
      <div class="clause-list">${items}</div>
    </div>
  `;
}

export function buildHrContractHtml(contract, companyName = '') {
  const isTraining = contract.contractKind === HR_CONTRACT_TYPES.TRAINING;
  const sections = isTraining ? TRAINING_CONTRACT_SECTIONS : EMPLOYMENT_CONTRACT_SECTIONS;
  const data = contract.data || {};
  const title = isTraining ? 'عقد تدريب وتأهيل مهني' : 'عقد عمل موحد';
  const subtitle = isTraining
    ? data.offerTitle || 'عرض وعقد تدريب'
    : `وفق نظام العمل السعودي · رقم العقد: ${data.contractNumber || '—'}`;
  const headerOrg = isTraining
    ? data.establishmentNameAndLocation || companyName || 'المنشأة'
    : data.establishmentName || companyName || 'المنشأة';
  const docDate = isTraining ? data.offerDate : data.executionDate;

  const sectionsHtml = sections
    .map((section) =>
      section.layout === 'grid'
        ? renderGridSectionHtml(section, data)
        : renderStackSectionHtml(section, data)
    )
    .join('');

  const signatureBlockHtml = isTraining
    ? ''
    : `
      <div class="signature-grid">
        <div class="sig-box">
          <div class="sig-title">الطرف الأول (صاحب العمل)</div>
          <div class="sig-row"><strong>المنشأة:</strong> ${escapeHtml(data.establishmentName || companyName || '—')}</div>
          <div class="sig-row"><strong>ممثل التوقيع:</strong> ${escapeHtml(data.signatoryRepresentative || '—')}</div>
          <div class="sig-row"><strong>الصفة:</strong> ${escapeHtml(data.signatoryCapacity || '—')}</div>
          <div class="sig-line">التوقيع والختم: ________________________</div>
        </div>
        <div class="sig-box">
          <div class="sig-title">الطرف الثاني (الموظف)</div>
          <div class="sig-row"><strong>الاسم:</strong> ${escapeHtml(data.employeeName || '—')}</div>
          <div class="sig-row"><strong>رقم الهوية / الإقامة:</strong> <span style="font-family:monospace;">${escapeHtml(data.idNo || '—')}</span></div>
          <div class="sig-row"><strong>المسمى الوظيفي:</strong> ${escapeHtml(data.jobTitle || '—')}</div>
          <div class="sig-line">التوقيع: ________________________</div>
        </div>
      </div>
    `;

  return `<!doctype html>
  <html dir="rtl" lang="ar">
    <head>
      <meta charset="utf-8" />
      <title>${escapeHtml(title)}</title>
      <style>
        * { box-sizing: border-box; font-family: 'Cairo', 'Segoe UI', Tahoma, Arial, sans-serif; }
        body {
          margin: 0;
          padding: 28px 34px;
          background: #ffffff;
          color: #0f172a;
          width: 794px;
          font-size: 11.5px;
          line-height: 1.65;
        }
        .doc-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          border-bottom: 3px solid #0f294a;
          padding-bottom: 14px;
          margin-bottom: 18px;
        }
        .doc-title {
          font-size: 21px;
          font-weight: 800;
          color: #0f294a;
          margin: 0;
        }
        .doc-subtitle {
          font-size: 12px;
          color: #475569;
          margin-top: 4px;
        }
        .doc-meta {
          text-align: left;
          font-size: 11px;
          color: #334155;
          line-height: 1.7;
        }
        .section-block {
          margin-bottom: 14px;
          page-break-inside: avoid;
        }
        .section-title {
          display: flex;
          align-items: center;
          gap: 8px;
          background: #0f294a;
          color: #ffffff;
          padding: 7px 12px;
          border-radius: 6px 6px 0 0;
          font-size: 12.5px;
          font-weight: 700;
        }
        .sec-num {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 22px;
          height: 22px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.18);
          font-size: 11px;
          font-weight: 800;
        }
        .info-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 11px;
          border: 1px solid #cbd5e1;
        }
        .info-table td {
          padding: 7px 9px;
          border: 1px solid #cbd5e1;
          vertical-align: top;
        }
        .clause-list {
          border: 1px solid #cbd5e1;
          border-top: none;
          padding: 10px 12px;
          background: #ffffff;
        }
        .clause-item {
          padding: 6px 0;
          border-bottom: 1px dashed #e2e8f0;
        }
        .clause-item:last-child {
          border-bottom: none;
          padding-bottom: 0;
        }
        .clause-label {
          font-weight: 700;
          color: #0f294a;
          margin-bottom: 2px;
          font-size: 11.5px;
        }
        .clause-body {
          color: #1e293b;
          font-size: 11px;
          text-align: justify;
        }
        .signature-grid {
          display: flex;
          gap: 16px;
          margin-top: 22px;
          page-break-inside: avoid;
        }
        .sig-box {
          flex: 1;
          border: 1.5px solid #cbd5e1;
          border-radius: 8px;
          padding: 12px 14px;
          background: #f8fafc;
        }
        .sig-title {
          font-size: 12.5px;
          font-weight: 800;
          color: #0f294a;
          border-bottom: 1px solid #cbd5e1;
          padding-bottom: 6px;
          margin-bottom: 8px;
        }
        .sig-row {
          font-size: 11px;
          margin-bottom: 4px;
          color: #334155;
        }
        .sig-line {
          margin-top: 22px;
          font-size: 11px;
          font-weight: 700;
          color: #0f294a;
        }
        @media print {
          body { width: auto; padding: 14mm; }
          .section-title { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .info-table td { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      </style>
    </head>
    <body>
      <div class="doc-header">
        <div>
          <h1 class="doc-title">${escapeHtml(title)}</h1>
          <div class="doc-subtitle">${escapeHtml(subtitle)}</div>
        </div>
        <div class="doc-meta">
          <div><strong>${escapeHtml(headerOrg)}</strong></div>
          <div>التاريخ: <strong>${escapeHtml(docDate ? formatDateDdMmYyyy(docDate) : formatDateDdMmYyyy(new Date().toISOString().slice(0, 10)))}</strong></div>
        </div>
      </div>

      ${sectionsHtml}
      ${signatureBlockHtml}
    </body>
  </html>`;
}

async function renderPortraitHtmlToJsPdf(html, widthPx = 794) {
  const { default: html2canvas } = await import('html2canvas');

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = `${widthPx}px`;
  iframe.style.height = '1800px';
  iframe.style.border = 'none';
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
    iframeDoc.open();
    iframeDoc.write(html);
    iframeDoc.close();

    await new Promise((r) => setTimeout(r, 180));

    const target = iframeDoc.body;
    const canvas = await html2canvas(target, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      windowWidth: widthPx,
    });

    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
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

export async function exportHrContractPdf(contract, companyName = '') {
  const html = buildHrContractHtml(contract, companyName);
  const pdf = await renderPortraitHtmlToJsPdf(html, 794);
  const summary = getContractDisplaySummary(contract);
  const prefix = contract.contractKind === HR_CONTRACT_TYPES.TRAINING ? 'training-contract' : 'employment-contract';
  const safeName = String(summary.personName || 'contract')
    .replace(/[<>:"/\\|?*]/g, '-')
    .replace(/\s+/g, '-')
    .slice(0, 45);
  pdf.save(`${prefix}-${safeName}-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function printHrContract(contract, companyName = '') {
  const html = buildHrContractHtml(contract, companyName);
  const printWindow = window.open('', '_blank', 'width=900,height=900');
  if (!printWindow) {
    throw new Error('يرجى السماح بالنوافذ المنبثقة لطباعة العقد.');
  }
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
  }, 250);
}

export async function exportHrRegistryPdf({ contracts = [], companyName = 'المشروع العام' }) {
  const rowsHtml = contracts
    .map((contract, index) => {
      const summary = getContractDisplaySummary(contract);
      const meta = HR_CONTRACT_TYPE_META[contract.contractKind] || HR_CONTRACT_TYPE_META.employment;
      return `
        <tr style="background:${index % 2 === 0 ? '#ffffff' : '#f8fafc'};">
          <td style="text-align:center;">${index + 1}</td>
          <td style="font-weight:700;">${escapeHtml(meta.label)}</td>
          <td style="font-weight:700;">${escapeHtml(summary.personName)}</td>
          <td style="font-family:monospace;">${escapeHtml(summary.referenceNo)}</td>
          <td style="font-family:monospace;">${escapeHtml(summary.idNo)}</td>
          <td>${escapeHtml(summary.jobTitle)}</td>
          <td>${escapeHtml(summary.location)}</td>
          <td style="white-space:nowrap;">${escapeHtml(
            /^\d{4}-\d{2}-\d{2}$/.test(summary.startDate)
              ? formatDateDdMmYyyy(summary.startDate)
              : summary.startDate
          )}</td>
          <td style="white-space:nowrap;font-weight:700;">${escapeHtml(summary.compensation)}</td>
        </tr>
      `;
    })
    .join('');

  const employmentCount = contracts.filter((c) => c.contractKind === HR_CONTRACT_TYPES.EMPLOYMENT).length;
  const trainingCount = contracts.filter((c) => c.contractKind === HR_CONTRACT_TYPES.TRAINING).length;

  const html = `<!doctype html>
  <html dir="rtl" lang="ar">
    <head>
      <meta charset="utf-8" />
      <style>
        * { box-sizing: border-box; font-family: 'Cairo', 'Segoe UI', Tahoma, Arial, sans-serif; }
        body { margin: 0; padding: 28px 34px; background: #ffffff; color: #0f172a; width: 1120px; }
        table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
        th { background: #0f294a; color: #ffffff; padding: 10px 8px; text-align: right; border: 1px solid #1e4b85; }
        td { padding: 9px 8px; border: 1px solid #cbd5e1; vertical-align: middle; }
      </style>
    </head>
    <body>
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2.5px solid #0f294a;padding-bottom:12px;margin-bottom:16px;">
        <div>
          <div style="font-size:22px;font-weight:800;color:#0f294a;">سجل عقود الموارد البشرية</div>
          <div style="font-size:13px;color:#475569;margin-top:5px;">${escapeHtml(companyName)}</div>
        </div>
        <div style="font-size:11px;color:#334155;text-align:left;line-height:1.8;">
          <div>تاريخ التقرير: <strong>${escapeHtml(formatDateDdMmYyyy(new Date().toISOString().slice(0, 10)))}</strong></div>
          <div>إجمالي العقود: <strong>${contracts.length}</strong> (عقود عمل: ${employmentCount} · عقود تدريب: ${trainingCount})</div>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width:38px;text-align:center;">#</th>
            <th>نوع العقد</th>
            <th>الاسم</th>
            <th>رقم العقد / المرجع</th>
            <th>رقم الهوية / الإقامة</th>
            <th>المسمى الوظيفي</th>
            <th>مقر العمل</th>
            <th>تاريخ المباشرة</th>
            <th>الأجر / المكافأة</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || '<tr><td colspan="9" style="text-align:center;padding:24px;color:#64748b;">لا توجد عقود مسجلة</td></tr>'}
        </tbody>
      </table>
    </body>
  </html>`;

  const { default: html2canvas } = await import('html2canvas');
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '1120px';
  iframe.style.height = '1600px';
  iframe.style.border = 'none';
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
    iframeDoc.open();
    iframeDoc.write(html);
    iframeDoc.close();
    await new Promise((r) => setTimeout(r, 150));

    const canvas = await html2canvas(iframeDoc.body, {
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
      pdf.addImage(imgData, 'PNG', 0, -(p * usableHeight), imgWidth, imgHeight);
    }

    const safeCompany = String(companyName)
      .replace(/[<>:"/\\|?*]/g, '-')
      .replace(/\s+/g, '-')
      .slice(0, 50);
    pdf.save(`hr-contracts-registry-${safeCompany || 'report'}-${new Date().toISOString().slice(0, 10)}.pdf`);
  } finally {
    document.body.removeChild(iframe);
  }
}
