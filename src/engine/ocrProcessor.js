import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createWorker } from 'tesseract.js';
import { extractWithGemini, resolveGeminiApiKey } from './geminiExtractor';
import { computeFileSha256 } from './hash';
import { normalizeInvoiceText, parseInvoiceText } from './invoiceParser';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function isGarbledPdfText(text = '') {
  if (!text) return true;
  const trimmed = text.trim();
  if (trimmed.length === 0) return true;

  // Replacement characters or Private Use Area glyphs indicate broken ToUnicode font maps
  const brokenChars = (trimmed.match(/[\uFFFD\uE000-\uF8FF]/g) || []).length;
  if (brokenChars > 3 && brokenChars / trimmed.length > 0.05) {
    return true;
  }

  // Must contain enough real Arabic/Latin/digit characters
  const readable = (trimmed.match(/[A-Za-z0-9\u0600-\u06FF]/g) || []).length;
  return readable < 15;
}

function enhanceCanvasContrast(canvas) {
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return canvas;
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = img.data;
    // Gentle contrast stretch around luminance midpoint so faint thermal receipts read clearly
    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const contrasted = Math.min(255, Math.max(0, (lum - 140) * 1.45 + 140));
      data[i] = contrasted;
      data[i + 1] = contrasted;
      data[i + 2] = contrasted;
    }
    ctx.putImageData(img, 0, 0);
  } catch {
    // ignore canvas security/context errors
  }
  return canvas;
}

async function prepareImageSourceForOcr(file) {
  if (typeof document === 'undefined') return null;
  try {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = url;
      });
      const scale = img.naturalWidth < 1200 ? 1.5 : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return enhanceCanvasContrast(canvas);
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

const tesseractWorkerCache = new Map();
let tesseractQueue = Promise.resolve();

async function getCachedTesseractWorker(lang = 'eng+ara') {
  if (!tesseractWorkerCache.has(lang)) {
    const workerPromise = createWorker(lang, 1).catch((err) => {
      tesseractWorkerCache.delete(lang);
      throw err;
    });
    tesseractWorkerCache.set(lang, workerPromise);
  }
  return tesseractWorkerCache.get(lang);
}

async function runTesseractOnSource(source, lang = 'eng+ara', onProgress) {
  const runJob = async () => {
    if (typeof onProgress === 'function') {
      onProgress('جاري قراءة النص محلياً (OCR)', 35);
    }
    const worker = await getCachedTesseractWorker(lang);
    const result = await worker.recognize(source);
    if (typeof onProgress === 'function') {
      onProgress('جاري قراءة النص محلياً (OCR)', 100);
    }
    return {
      text: result?.data?.text || '',
      confidence: typeof result?.data?.confidence === 'number' ? result.data?.confidence : 0,
    };
  };

  const task = tesseractQueue.then(runJob, runJob);
  tesseractQueue = task.catch(() => {});
  return task;
}

async function extractSinglePdfPageText(page, pageNum, totalPages, settings, onProgress) {
  if (typeof onProgress === 'function') {
    onProgress(`قراءة صفحة ${pageNum} من ${totalPages}`, Math.round((pageNum / totalPages) * 40));
  }
  const textContent = await page.getTextContent();

  const rawItems = textContent.items
    .filter((item) => 'str' in item && item.str && item.str.trim() !== '')
    .map((item) => ({
      str: item.str,
      x: item.transform ? item.transform[4] : 0,
      y: item.transform ? item.transform[5] : 0,
    }))
    .sort((a, b) => {
      if (Math.abs(b.y - a.y) > 6) return b.y - a.y;
      return a.x - b.x;
    });

  const rows = [];
  for (const item of rawItems) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow.y - item.y) <= 6) {
      lastRow.items.push(item);
    } else {
      rows.push({ y: item.y, items: [item] });
    }
  }

  const pageLines = rows.map((row) =>
    row.items
      .slice()
      .sort((a, b) => a.x - b.x)
      .map((it) => it.str)
      .join(' ')
  );
  const nativeText = normalizeInvoiceText(pageLines.join('\n')).trim();

  const minNative = Number(settings.minTextLengthForPdfNative ?? 40);
  if (nativeText.length >= minNative && !isGarbledPdfText(nativeText)) {
    return {
      rawText: nativeText,
      ocrConfidence: 95,
      extractionMethod: 'PDF.js',
    };
  }

  // Fallback to canvas + Tesseract OCR for scanned or broken-encoding PDF page
  const viewport = page.getViewport({ scale: 2.0 });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  enhanceCanvasContrast(canvas);

  const res = await runTesseractOnSource(
    canvas,
    settings.ocrLanguage || 'eng+ara',
    (stage, pct) => {
      if (typeof onProgress === 'function') {
        onProgress(`${stage} (صفحة ${pageNum}/${totalPages})`, 40 + Math.round(pct * 0.55));
      }
    }
  );
  return {
    rawText: normalizeInvoiceText(res.text).trim() || nativeText,
    ocrConfidence: res.confidence,
    extractionMethod: 'PDF.js + Tesseract OCR',
  };
}

/**
 * Processes an uploaded PDF or image via Gemini (when configured) or local PDF.js + Tesseract OCR.
 */
export async function processDocumentFile(
  file,
  settings,
  onProgress,
  splitPdfPages = false,
  onWarning = null
) {
  if (typeof onProgress === 'function') onProgress('حساب البصمة الرقمية SHA-256', 5);
  const fileHash = await computeFileSha256(file);
  const vatRate = Number(settings.vatRate ?? 0.15);

  const mode = settings.extractionMode || 'auto';
  const apiKey = resolveGeminiApiKey(settings);

  if (mode === 'gemini' && !apiKey) {
    throw new Error('وضع Gemini مفعّل، يرجى إدخال مفتاح Gemini API من الإعدادات.');
  }

  if (mode === 'gemini' || (mode === 'auto' && apiKey)) {
    try {
      return await extractWithGemini(file, fileHash, settings, onProgress, splitPdfPages);
    } catch (err) {
      if (mode === 'gemini') {
        throw err;
      }
      const errMsg = err?.message || 'خطأ غير معروف في Gemini';
      if (typeof onWarning === 'function') {
        onWarning(`تعذر استخدام Gemini (${errMsg}) — تم التحويل للمعالج المحلي.`);
      }
      if (typeof onProgress === 'function') {
        onProgress('تعذر Gemini — جاري التحويل للمعالج المحلي', 12);
      }
    }
  }

  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (isPdf) {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
      const pageCount = pdf.numPages;

      if (splitPdfPages && pageCount > 1) {
        const results = [];
        for (let p = 1; p <= pageCount; p += 1) {
          const page = await pdf.getPage(p);
          const pageRes = await extractSinglePdfPageText(
            page,
            p,
            pageCount,
            settings,
            onProgress
          );
          const pageFileName = `${file.name} (ص${p})`;
          const parsed = parseInvoiceText(
            pageRes.rawText,
            pageFileName,
            pageRes.ocrConfidence,
            vatRate
          );
          results.push({
            fileHash: `${fileHash}_p${p}`,
            fileName: pageFileName,
            fileType: 'application/pdf',
            fileSize: file.size,
            pageCount: 1,
            rawText: pageRes.rawText,
            ocrConfidence: pageRes.ocrConfidence,
            extractionMethod: pageRes.extractionMethod,
            ...parsed,
          });
        }
        return results;
      }

      let combinedText = '';
      let totalConf = 0;
      let method = 'PDF.js';
      const maxPages = Math.min(pageCount, 12);
      for (let p = 1; p <= maxPages; p += 1) {
        const page = await pdf.getPage(p);
        const pageRes = await extractSinglePdfPageText(
          page,
          p,
          maxPages,
          settings,
          onProgress
        );
        combinedText += pageRes.rawText + '\n';
        totalConf += pageRes.ocrConfidence;
        if (pageRes.extractionMethod.includes('OCR')) method = pageRes.extractionMethod;
      }

      const avgConf = maxPages > 0 ? Math.round(totalConf / maxPages) : 0;
      const parsed = parseInvoiceText(combinedText.trim(), file.name, avgConf, vatRate);
      if (typeof onProgress === 'function') onProgress('اكتملت المعالجة', 100);
      return [
        {
          fileHash,
          fileName: file.name,
          fileType: file.type || 'application/pdf',
          fileSize: file.size,
          pageCount,
          rawText: combinedText.trim(),
          ocrConfidence: avgConf,
          extractionMethod: method,
          ...parsed,
        },
      ];
    } catch (err) {
      const parsed = parseInvoiceText('', file.name, 0, vatRate);
      return [
        {
          fileHash,
          fileName: file.name,
          fileType: file.type || 'application/pdf',
          fileSize: file.size,
          pageCount: 1,
          rawText: '',
          ocrConfidence: 0,
          extractionMethod: 'تعذرت قراءة PDF',
          ocrError: err?.message || 'PDF extraction error',
          ...parsed,
          needsManualReview: true,
        },
      ];
    }
  }

  let rawText = '';
  let ocrConfidence = 0;
  let ocrError = null;
  const preparedCanvas = await prepareImageSourceForOcr(file);
  const url = preparedCanvas ? null : URL.createObjectURL(file);
  try {
    const res = await runTesseractOnSource(
      preparedCanvas || url,
      settings.ocrLanguage || 'eng+ara',
      (stage, pct) => {
        if (typeof onProgress === 'function') {
          onProgress(stage, 15 + Math.round(pct * 0.75));
        }
      }
    );
    rawText = normalizeInvoiceText(res.text);
    ocrConfidence = res.confidence;
  } catch (err) {
    ocrError = err?.message || 'Image OCR failed';
  } finally {
    if (url) URL.revokeObjectURL(url);
  }

  const parsed = parseInvoiceText(rawText, file.name, ocrConfidence, vatRate);
  if (ocrError) parsed.needsManualReview = true;
  if (typeof onProgress === 'function') onProgress('اكتملت المعالجة', 100);

  return [
    {
      fileHash,
      fileName: file.name,
      fileType: file.type || 'image/jpeg',
      fileSize: file.size,
      pageCount: 1,
      rawText,
      ocrConfidence,
      extractionMethod: 'Tesseract OCR',
      ocrError,
      ...parsed,
    },
  ];
}
