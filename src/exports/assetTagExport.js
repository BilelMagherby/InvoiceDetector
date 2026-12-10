import { jsPDF } from 'jspdf';
import { encodeCode128B } from '../utils/code128';

export const ASSET_TAG_LOGICAL_WIDTH = 900;
export const ASSET_TAG_LOGICAL_HEIGHT = 240;
export const ASSET_TAG_PRIMARY_BLUE = '#084089';

function drawRoundedRectPath(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function fitTextFontSize(ctx, text, initialSize, maxWidth, fontWeight = '700', family = 'Cairo, "Segoe UI", Tahoma, Arial, sans-serif') {
  let size = initialSize;
  while (size > 11) {
    ctx.font = `${fontWeight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) {
      return size;
    }
    size -= 1;
  }
  return size;
}

/**
 * Renders the Fixed Asset Barcode Tag matching the official sticker layout
 * onto an HTML5 canvas at the specified DPI scale factor.
 */
export function drawAssetTagCanvas(canvas, tagData = {}, scale = 3) {
  const width = ASSET_TAG_LOGICAL_WIDTH;
  const height = ASSET_TAG_LOGICAL_HEIGHT;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);

  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.direction = 'ltr';
  ctx.clearRect(0, 0, width, height);

  const fontFamily = 'Cairo, "Segoe UI", Tahoma, Arial, sans-serif';
  const monoFont = '"Cairo", "Segoe UI", Arial, sans-serif';

  // Outer card background & rounded border
  drawRoundedRectPath(ctx, 2, 2, width - 4, height - 4, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = '#cbd5e1';
  ctx.stroke();

  // ---------------- Left Column: Asset Code + Barcode ----------------
  const leftX = 24;
  const leftW = 334;

  // Blue pill header
  drawRoundedRectPath(ctx, leftX, 20, leftW, 52, 15);
  ctx.fillStyle = ASSET_TAG_PRIMARY_BLUE;
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 17px ${fontFamily}`;
  ctx.fillText('Asset Code / رمز المعدة', leftX + leftW / 2, 47);

  // Asset code large text
  const assetCode = String(tagData.assetCode || '').trim();
  if (assetCode) {
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const codeFontSize = fitTextFontSize(ctx, assetCode, 25, leftW - 12, '800', monoFont);
    ctx.font = `800 ${codeFontSize}px ${monoFont}`;
    ctx.fillText(assetCode, leftX + leftW / 2, 102);

    // Real Code 128B barcode bars
    const encoded = encodeCode128B(assetCode);
    if (encoded.totalModules > 0) {
      const barcodeTop = 124;
      const barcodeHeight = 90;
      const moduleWidth = leftW / encoded.totalModules;
      ctx.fillStyle = '#000000';
      for (const bar of encoded.bars) {
        ctx.fillRect(
          leftX + bar.x * moduleWidth,
          barcodeTop,
          Math.max(moduleWidth * bar.width, 0.8),
          barcodeHeight
        );
      }
    }
  }

  // ---------------- Center Column: Description / Department / Acquisition Date ----------------
  const centerX = 382;
  const centerW = 330;
  const tableTop = 20;
  const rowH = 66;
  const tableH = rowH * 3;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(centerX, tableTop, centerW, tableH);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = ASSET_TAG_PRIMARY_BLUE;
  ctx.strokeRect(centerX, tableTop, centerW, tableH);

  // Horizontal row dividers
  ctx.beginPath();
  ctx.moveTo(centerX, tableTop + rowH);
  ctx.lineTo(centerX + centerW, tableTop + rowH);
  ctx.moveTo(centerX, tableTop + rowH * 2);
  ctx.lineTo(centerX + centerW, tableTop + rowH * 2);
  ctx.stroke();

  const cellPadX = 10;
  const maxCellTextW = centerW - cellPadX * 2;

  // Row 1: Description
  ctx.fillStyle = ASSET_TAG_PRIMARY_BLUE;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 15.5px ${fontFamily}`;
  ctx.fillText('Description / التسمية', centerX + cellPadX, tableTop + 9);

  const description = String(tagData.description || '').trim();
  if (description) {
    ctx.fillStyle = '#0f172a';
    const descSize = fitTextFontSize(ctx, description, 17, maxCellTextW, '700', fontFamily);
    ctx.font = `700 ${descSize}px ${fontFamily}`;
    ctx.fillText(description, centerX + cellPadX, tableTop + 34);
  }

  // Row 2: Department
  const row2Y = tableTop + rowH;
  ctx.fillStyle = ASSET_TAG_PRIMARY_BLUE;
  ctx.font = `700 15.5px ${fontFamily}`;
  ctx.fillText('Department / القسم', centerX + cellPadX, row2Y + 9);

  const department = String(tagData.department || '').trim();
  if (department) {
    ctx.fillStyle = '#0f172a';
    const deptSize = fitTextFontSize(ctx, department, 17, maxCellTextW, '700', fontFamily);
    ctx.font = `700 ${deptSize}px ${fontFamily}`;
    ctx.fillText(department, centerX + cellPadX, row2Y + 34);
  }

  // Row 3: Acquisition Date (or dotted line when left blank)
  const row3Y = tableTop + rowH * 2;
  ctx.fillStyle = ASSET_TAG_PRIMARY_BLUE;
  ctx.font = `700 15.5px ${fontFamily}`;
  ctx.fillText('Acquisition Date / تاريخ الاقتناء', centerX + cellPadX, row3Y + 9);

  const acqDate = String(tagData.acquisitionDate || '').trim();
  if (acqDate) {
    ctx.fillStyle = '#0f172a';
    const dateSize = fitTextFontSize(ctx, acqDate, 17, maxCellTextW, '700', fontFamily);
    ctx.font = `700 ${dateSize}px ${fontFamily}`;
    ctx.fillText(acqDate, centerX + cellPadX, row3Y + 34);
  } else {
    ctx.save();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(centerX + cellPadX, row3Y + 50);
    ctx.lineTo(centerX + centerW - cellPadX, row3Y + 50);
    ctx.stroke();
    ctx.restore();
  }

  // ---------------- Right Column: Company Title + Fixed Asset Pill ----------------
  const rightCenterX = 800;
  const rightMaxW = 158;

  const companyTitle = String(tagData.companyTitle || '').trim();
  if (companyTitle) {
    ctx.fillStyle = ASSET_TAG_PRIMARY_BLUE;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const companySize = fitTextFontSize(ctx, companyTitle, 25, rightMaxW, '800', fontFamily);
    ctx.font = `800 ${companySize}px ${fontFamily}`;
    ctx.fillText(companyTitle, rightCenterX, 102);
  }

  // Bottom-right Fixed Asset badge pill
  const pillW = 150;
  const pillH = 64;
  const pillX = rightCenterX - pillW / 2;
  const pillY = 150;
  drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 14);
  ctx.fillStyle = ASSET_TAG_PRIMARY_BLUE;
  ctx.fill();

  const badgeEn = String(tagData.badgeTitleEn || 'Fixed Asset').trim() || 'Fixed Asset';
  const badgeAr = String(tagData.badgeTitleAr || 'ممتلكات ثابتة').trim() || 'ممتلكات ثابتة';

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const enSize = fitTextFontSize(ctx, badgeEn, 16, pillW - 14, '700', fontFamily);
  ctx.font = `700 ${enSize}px ${fontFamily}`;
  ctx.fillText(badgeEn, rightCenterX, pillY + 21);

  const arSize = fitTextFontSize(ctx, badgeAr, 16, pillW - 14, '700', fontFamily);
  ctx.font = `700 ${arSize}px ${fontFamily}`;
  ctx.fillText(badgeAr, rightCenterX, pillY + 45);
}

function buildSafeBaseFileName(tagData = {}) {
  const code = String(tagData.assetCode || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-');
  return code ? `asset-tag-${code}` : `asset-tag-${new Date().toISOString().slice(0, 10)}`;
}

async function renderExportCanvas(tagData) {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }
  const canvas = document.createElement('canvas');
  drawAssetTagCanvas(canvas, tagData, 3);
  return canvas;
}

export async function renderAssetTagPngBlob(tagData = {}) {
  const canvas = await renderExportCanvas(tagData);
  const fileName = `${buildSafeBaseFileName(tagData)}.png`;
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((outBlob) => {
      if (outBlob) resolve(outBlob);
      else reject(new Error('تعذر تحويل البطاقة إلى صورة.'));
    }, 'image/png');
  });
  return { blob, fileName };
}

export async function exportAssetTagPng(tagData = {}) {
  const canvas = await renderExportCanvas(tagData);
  const dataUrl = canvas.toDataURL('image/png');
  const fileName = `${buildSafeBaseFileName(tagData)}.png`;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  a.click();
  return fileName;
}

export async function exportAssetTagPdf(tagData = {}) {
  const canvas = await renderExportCanvas(tagData);
  const imgData = canvas.toDataURL('image/png');
  const widthMm = 238;
  const heightMm = Number(((ASSET_TAG_LOGICAL_HEIGHT / ASSET_TAG_LOGICAL_WIDTH) * widthMm).toFixed(2));
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [widthMm, heightMm],
  });
  pdf.addImage(imgData, 'PNG', 0, 0, widthMm, heightMm);
  const fileName = `${buildSafeBaseFileName(tagData)}.pdf`;
  pdf.save(fileName);
  return fileName;
}
