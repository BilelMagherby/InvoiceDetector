import { GoogleGenAI, Type } from '@google/genai';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { DOCUMENT_TYPES } from '../constants/auditConstants';
import { round2, toNumericOrNull } from '../utils/formatters';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export function resolveGeminiApiKey(settings = {}) {
  const fromSettings = typeof settings.geminiApiKey === 'string' ? settings.geminiApiKey.trim() : '';
  if (fromSettings) return fromSettings;
  const fromEnv =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_GEMINI_API_KEY === 'string'
      ? import.meta.env.VITE_GEMINI_API_KEY.trim()
      : '';
  return fromEnv;
}

export function resolveMimeType(file) {
  const rawType = (file?.type || '').toLowerCase().trim();
  if (rawType === 'image/jpg') return 'image/jpeg';
  if (rawType === 'image/jpeg' || rawType === 'image/png' || rawType === 'image/webp' || rawType === 'application/pdf') {
    return rawType;
  }
  const name = (file?.name || '').toLowerCase();
  if (name.endsWith('.pdf')) return 'application/pdf';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('تعذرت قراءة الملف لتحويله إلى Base64.'));
    reader.readAsDataURL(file);
  });
}

function cleanPlaceholder(val) {
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  if (
    !s ||
    /^(not specified|none|null|n\/a|unknown|غير محدد|غير مذكور|لا يوجد|-|—)$/i.test(s)
  ) {
    return '';
  }
  return s;
}

function normalizeDateAndTime(rawDate, rawTime) {
  const s = cleanPlaceholder(rawDate);
  let date = '';
  let time = cleanPlaceholder(rawTime);

  if (s) {
    // Handle ISO timestamp e.g. 2026-11-29T09:52:00
    const isoTs = s.match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/);
    if (isoTs) {
      date = isoTs[1];
      if (!time) time = isoTs[2];
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      date = s;
    } else {
      const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
      if (dmy) {
        date = `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
      } else {
        const ymd = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
        if (ymd) {
          date = `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
        } else {
          date = s;
        }
      }
    }
  }

  if (time) {
    const tm = time.match(/(\d{1,2}:\d{2})/);
    if (tm) time = tm[1].padStart(5, '0');
  }

  return { date, time };
}

function resolveModelId(model) {
  if (!model || model === 'gemini-2.5-flash' || model === 'gemini-2.5-pro') {
    return 'gemini-3.5-flash-lite';
  }
  return model;
}

function normalizeDocType(rawType) {
  const s = cleanPlaceholder(rawType);
  if (DOCUMENT_TYPES.includes(s)) return s;
  const lower = s.toLowerCase();
  if (lower.includes('credit') || s.includes('دائن')) return 'Credit Note';
  if (lower.includes('debit') || s.includes('مدين')) return 'Debit Note';
  if (lower.includes('simplified')) return 'Simplified Tax Invoice';
  if (lower.includes('tax') || lower === 'invoice') return 'Tax Invoice';
  if (lower.includes('mada')) return 'Mada Receipt';
  if (lower.includes('pos') || lower.includes('receipt')) return 'POS Receipt';
  if (lower.includes('payment')) return 'Payment Receipt';
  return 'Unknown Document';
}

function normalizePaymentMethodAr(rawMethod) {
  const s = cleanPlaceholder(rawMethod);
  if (!s) return 'غير محدد';
  const lower = s.toLowerCase();
  const maskMatch = s.match(/(?:\*{2,4}|x{2,4})\s*(\d{4})/);
  const mask = maskMatch ? ` (****${maskMatch[1]})` : '';
  if (lower === 'cash') return 'نقداً';
  if (lower.includes('mada') && !/[\u0600-\u06FF]/.test(s)) return `مدى${mask}`;
  if ((lower.includes('bank') || lower.includes('transfer')) && !/[\u0600-\u06FF]/.test(s)) {
    return 'تحويل بنكي';
  }
  if ((lower.includes('credit') || lower.includes('visa') || lower.includes('mastercard')) && !/[\u0600-\u06FF]/.test(s)) {
    return `بطاقة ائتمان${mask}`;
  }
  if ((lower.includes('check') || lower.includes('cheque')) && !/[\u0600-\u06FF]/.test(s)) {
    return 'شيك';
  }
  return s;
}

function normalizePaymentStatusAr(rawStatus) {
  const s = cleanPlaceholder(rawStatus);
  if (!s) return 'غير محدد';
  const lower = s.toLowerCase();
  if (lower === 'paid' || lower === 'settled' || lower === 'approved') return 'مدفوعة';
  if (lower === 'unpaid' || lower === 'due' || lower === 'pending') return 'غير مدفوعة';
  if (lower === 'partial' || lower === 'partially paid') return 'مدفوعة جزئياً';
  return s;
}

function extractResponseText(response) {
  if (response?.text && typeof response.text === 'string' && response.text.trim()) {
    return response.text;
  }
  const parts = response?.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    const joined = parts
      .filter((p) => typeof p?.text === 'string' && !p?.thought)
      .map((p) => p.text)
      .join('');
    if (joined.trim()) return joined;
  }
  return '';
}

function parseGeminiJson(rawText) {
  const stripped = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(stripped || '{}');
}

function renderPdfPageToJpegBase64(page, scale = 1.8) {
  return (async () => {
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    return canvas.toDataURL('image/jpeg', 0.88).split(',')[1];
  })();
}

function withTimeout(promise, ms = 20000) {
  let timerId;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => reject(new Error('503 Gemini request timed out')), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timerId));
}

/**
 * Applies deterministic JavaScript validation & VAT calculation rules
 * on top of Gemini's structured JSON extraction.
 */
export function normalizeGeminiRecord(
  rawRecord,
  { fileName, fileType, fileSize, fileHash, model = 'gemini-3.5-flash-lite' },
  vatRate = 0.15,
  multiPageIndex = null
) {
  const documentType = normalizeDocType(rawRecord?.documentType);
  const invoiceNumber = cleanPlaceholder(rawRecord?.invoiceNumber);
  const approvalCode = cleanPlaceholder(rawRecord?.approvalCode);
  const { date, time } = normalizeDateAndTime(rawRecord?.date, rawRecord?.time);
  const { date: printDate } = normalizeDateAndTime(rawRecord?.printDate, '');
  const supplierName = cleanPlaceholder(rawRecord?.supplierName);
  const supplierVat = cleanPlaceholder(rawRecord?.supplierVat).replace(/[\s-]+/g, '');
  const customerName = cleanPlaceholder(rawRecord?.customerName);
  const customerVat = cleanPlaceholder(rawRecord?.customerVat).replace(/[\s-]+/g, '');
  const paymentMethod = normalizePaymentMethodAr(rawRecord?.paymentMethod);
  const paymentStatus = normalizePaymentStatusAr(rawRecord?.paymentStatus);

  let amountHT = toNumericOrNull(rawRecord?.amountHT);
  let vatAmount = toNumericOrNull(rawRecord?.vatAmount);
  let totalTTC = toNumericOrNull(rawRecord?.totalTTC);

  const isTaxDoc =
    documentType === 'Tax Invoice' ||
    documentType === 'Simplified Tax Invoice' ||
    documentType === 'Credit Note' ||
    documentType === 'Debit Note';
  const isReceiptOnly =
    documentType === 'POS Receipt' ||
    documentType === 'Mada Receipt' ||
    documentType === 'Payment Receipt';

  // Store positive magnitudes for adjustment documents so calculation signs stay deterministic
  if (documentType === 'Credit Note' || documentType === 'Debit Note') {
    if (amountHT !== null && amountHT < 0) amountHT = Math.abs(amountHT);
    if (vatAmount !== null && vatAmount < 0) vatAmount = Math.abs(vatAmount);
    if (totalTTC !== null && totalTTC < 0) totalTTC = Math.abs(totalTTC);
  }

  let calculationNote = '';

  if (isReceiptOnly && (vatAmount === null || vatAmount === 0) && amountHT === null) {
    amountHT = null;
    vatAmount = null;
  } else {
    // Sanity guards against inverted or corrupted HT / VAT / TTC values from OCR/AI
    if (amountHT !== null && vatAmount !== null && amountHT > 0 && vatAmount > amountHT) {
      vatAmount = null;
    }
    if (amountHT !== null && totalTTC !== null && amountHT > totalTTC + 0.05) {
      if (vatAmount !== null && Math.abs(vatAmount - round2(amountHT * vatRate)) <= 0.25) {
        totalTTC = round2(amountHT + vatAmount);
      } else if (vatAmount !== null && Math.abs(vatAmount - round2(totalTTC * vatRate)) <= 0.25) {
        const swapped = totalTTC;
        totalTTC = amountHT;
        amountHT = swapped;
        calculationNote = 'Corrected swapped HT and TTC fields automatically.';
      } else {
        amountHT = null;
      }
    }

    if (amountHT !== null && totalTTC !== null && vatAmount === null && !isReceiptOnly) {
      const derivedVat = round2(totalTTC - amountHT);
      if (derivedVat >= 0) {
        vatAmount = derivedVat;
        calculationNote = 'Calculated VAT = TTC - HT.';
      }
    } else if (vatAmount !== null && totalTTC !== null && amountHT === null && !isReceiptOnly) {
      const derivedHt = round2(totalTTC - vatAmount);
      if (derivedHt >= 0) {
        amountHT = derivedHt;
        calculationNote = 'Calculated HT = TTC - VAT.';
      }
    } else if (amountHT !== null && vatAmount !== null && totalTTC === null) {
      totalTTC = round2(amountHT + vatAmount);
      calculationNote = 'Calculated TTC = HT + VAT.';
    } else if (totalTTC !== null && amountHT === null && vatAmount === null && isTaxDoc) {
      amountHT = round2(totalTTC / (1 + vatRate));
      vatAmount = round2(totalTTC - amountHT);
      calculationNote = `Calculated HT and VAT (${(vatRate * 100).toFixed(0)}%) from TTC.`;
    }
  }

  const finalFileName =
    multiPageIndex !== null ? `${fileName} (ص${multiPageIndex + 1})` : fileName;
  const finalHash =
    multiPageIndex !== null ? `${fileHash}_p${multiPageIndex + 1}` : fileHash;
  const poNumber = cleanPlaceholder(rawRecord?.poNumber);
  const zatcaUuid = cleanPlaceholder(rawRecord?.zatcaUuid);
  const description = cleanPlaceholder(rawRecord?.description);
  const hasZatcaQr = Boolean(rawRecord?.hasZatcaQr);
  const extractedCurrency = cleanPlaceholder(rawRecord?.currency);
  const zatcaStatus = isReceiptOnly
    ? 'لا ينطبق (إيصال / مستند غير ضريبي)'
    : zatcaUuid
    ? 'معتمدة (المرحلة الثانية - ربط وتكامل ZATCA)'
    : hasZatcaQr || supplierVat
    ? 'متوافقة (المرحلة الأولى - حفظ إلكتروني)'
    : 'مستند ممسوح ضوئياً (يلزم حفظ الأصل الإلكتروني)';

  return {
    fileHash: finalHash,
    fileName: finalFileName,
    fileType,
    fileSize,
    pageCount: 1,
    rawText: cleanPlaceholder(rawRecord?.rawTranscript) || '',
    ocrConfidence: 98,
    extractionMethod: `Gemini (${model})`,
    invoiceNumber,
    approvalCode,
    date,
    time,
    printDate,
    dateDiscrepancy: cleanPlaceholder(rawRecord?.dateDiscrepancy),
    hasItemization: Boolean(rawRecord?.hasItemization),
    description,
    poNumber,
    zatcaUuid,
    hasZatcaQr,
    zatcaStatus,
    extractedCurrency,
    supplierName,
    supplierVat,
    documentType,
    customerName,
    customerVat,
    amountHT,
    vatAmount,
    totalTTC,
    paymentMethod,
    paymentStatus,
    calculationNote,
    needsManualReview: !supplierName && totalTTC === null,
  };
}

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    documents: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          documentType: {
            type: Type.STRING,
            enum: [
              'Tax Invoice',
              'Simplified Tax Invoice',
              'Credit Note',
              'Debit Note',
              'POS Receipt',
              'Mada Receipt',
              'Payment Receipt',
              'Unknown Document',
            ],
            description:
              'Complete tax invoice (Tax Invoice / Simplified Tax Invoice / Credit Note / Debit Note) ONLY if it has Supplier VAT ID and VAT breakdown; otherwise POS Receipt / Mada Receipt / Payment Receipt.',
          },
          invoiceNumber: { type: Type.STRING },
          approvalCode: { type: Type.STRING, description: 'POS/Mada approval or auth code if present' },
          date: { type: Type.STRING, description: 'Transaction date in YYYY-MM-DD format if visible, else empty string' },
          time: { type: Type.STRING, description: 'Transaction time in HH:MM 24h format if visible, else empty string' },
          printDate: { type: Type.STRING, description: 'System/footer/print date in YYYY-MM-DD if different or separate from transaction date' },
          dateDiscrepancy: { type: Type.STRING, description: 'Note in Arabic if transaction date conflicts with footer/system/print date, else empty string' },
          hasItemization: { type: Type.BOOLEAN, description: 'True if line items are itemized on the document' },
          supplierName: { type: Type.STRING, description: 'Supplier name including branch/location if visible' },
          supplierVat: { type: Type.STRING, description: '15-digit ZATCA VAT ID (starting with 3 and ending with 3) ONLY if printed; NEVER invent or guess' },
          customerName: { type: Type.STRING },
          customerVat: { type: Type.STRING },
          poNumber: { type: Type.STRING, description: 'Purchase Order / PO reference number if printed, else empty string' },
          zatcaUuid: { type: Type.STRING, description: 'ZATCA e-invoice UUID or IRN reference if printed, else empty string' },
          hasZatcaQr: { type: Type.BOOLEAN, description: 'True if a QR code / ZATCA QR stamp is visible on the invoice' },
          description: { type: Type.STRING, description: 'Concise Arabic summary of the goods or services listed on the invoice' },
          currency: { type: Type.STRING, description: 'Currency code printed on invoice e.g. SAR, USD, EUR, AED' },
          amountHT: { type: Type.NUMBER, nullable: true },
          vatAmount: { type: Type.NUMBER, nullable: true },
          totalTTC: { type: Type.NUMBER, nullable: true },
          paymentMethod: {
            type: Type.STRING,
            description:
              'In Arabic, e.g. مدى (****1025), مدى يدوي, شبكة سعودية (مدى), نقداً, تحويل بنكي (الراجحي), بطاقة ائتمان, شيك, or غير محدد',
          },
          paymentStatus: {
            type: Type.STRING,
            description: 'In Arabic: مدفوعة, غير مدفوعة, مدفوعة جزئياً, or غير محدد',
          },
          rawTranscript: {
            type: Type.STRING,
            description: 'Concise 1-2 line header/total text summary (max 120 chars)',
          },
        },
        required: ['documentType', 'supplierName', 'paymentMethod', 'paymentStatus'],
      },
    },
  },
  required: ['documents'],
};

const FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash'];

function isTransientGeminiError(err) {
  const msg = String(err?.message || err || '');
  return (
    msg.includes('503') ||
    msg.includes('429') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('high demand')
  );
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const SENIOR_AUDITOR_SYSTEM_INSTRUCTION = `You are a strict Senior Financial Auditor specialized in Saudi ZATCA e-invoicing (Phase 1 & Phase 2) and retail POS/Mada receipts.
Your job is to inspect raw PDF/image documents directly (Arabic and/or English) with zero hallucination and extract verifiable accounting evidence into strict JSON:
- NEVER invent, guess, or fabricate missing VAT numbers, invoice numbers, approval codes, dates, or amounts. Return "" for missing strings and null for missing numbers.
- Verify ZATCA 15-digit VAT registration numbers (typically starting with 3 and ending with 3).
- Strictly distinguish between:
  1. Complete Tax Invoice ("Tax Invoice" or "Simplified Tax Invoice"): Contains Supplier VAT ID, itemized breakdown (or explicit taxable base), and 15% VAT calculation.
  2. Incomplete / POS Receipt Only ("Mada Receipt", "POS Receipt", "Payment Receipt"): Bank/Mada/POS terminal slip lacking a Supplier VAT ID, itemization, and VAT breakdown. NEVER extrapolate or fabricate 15% VAT on POS/Mada receipts that lack VAT details; return amountHT: null and vatAmount: null.
- Check transaction date/time against any footer/system/print date and report conflicts in dateDiscrepancy.
- Include Supplier branch/location in supplierName when visible, and card last 4 digits (e.g., مدى (****1025)) or bank/IBAN details in paymentMethod.`;

async function callGeminiSinglePayload(ai, primaryModel, mimeType, base64Data, prompt) {
  return callGeminiPartsPayload(
    ai,
    primaryModel,
    [{ inlineData: { mimeType, data: base64Data } }, { text: prompt }]
  );
}

async function callGeminiPartsPayload(ai, primaryModel, parts) {
  const modelsToTry = [
    primaryModel,
    ...FALLBACK_MODELS.filter((m) => m !== primaryModel),
  ];

  let lastError = null;
  for (let i = 0; i < modelsToTry.length; i += 1) {
    const model = modelsToTry[i];
    try {
      const config = {
        systemInstruction: SENIOR_AUDITOR_SYSTEM_INSTRUCTION,
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
      };
      // Disable hidden thinking overhead on Flash/Pro reasoning models (flash-lite rejects thinkingConfig)
      if (!model.includes('lite')) {
        config.thinkingConfig = { thinkingBudget: 0 };
      }

      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts,
            },
          ],
          config,
        }),
        20000
      );

      const rawText = extractResponseText(response);
      if (!rawText) {
        throw new Error('لم يرسل Gemini أي نص في الاستجابة.');
      }

      let parsedJson;
      try {
        parsedJson = parseGeminiJson(rawText);
      } catch {
        throw new Error('تعذر تحليل استجابة Gemini بصيغة JSON.');
      }

      const items = Array.isArray(parsedJson?.documents)
        ? parsedJson.documents
        : [parsedJson];
      return { items: items.filter(Boolean), usedModel: model };
    } catch (err) {
      lastError = err;
      if (isTransientGeminiError(err) && i < modelsToTry.length - 1) {
        await sleep(250);
        continue;
      }
      if (!isTransientGeminiError(err)) {
        throw err;
      }
    }
  }

  throw lastError || new Error('تعذر الاتصال بنموذج Gemini.');
}

function buildExtractorPrompt(multiPageHint) {
  return `Audit this document as a strict Senior Saudi ZATCA Financial Auditor and extract every field into JSON with 100% numeric precision.

Extraction Checklist:
1. Classification: Classify strictly as Tax Invoice, Simplified Tax Invoice, Credit Note (إشعار دائن), Debit Note (إشعار مدين), Mada Receipt, POS Receipt, Payment Receipt, or Unknown Document.
2. Reference: Extract exact invoiceNumber AND approvalCode (POS/Mada auth/approval code if present). Never treat terminal ID (TID/MID) or VAT ID as invoice number.
3. Date & Time: Convert Arabic-Indic or English numerals to standard YYYY-MM-DD and HH:MM (24h). Extract printDate if a separate footer/system date appears, and report conflicts in dateDiscrepancy (in Arabic).
4. Supplier: Extract full supplierName including branch or city/district if shown, and exact 15-digit ZATCA supplierVat (starting/ending with 3) ONLY if printed (do NOT pick CR/سجل تجاري numbers).
5. Reference & Content Details: Extract poNumber (Purchase Order / أمر الشراء), zatcaUuid (UUID/IRN), hasZatcaQr (true if a ZATCA QR stamp is present), currency, and a brief Arabic description of goods/services purchased.
6. Amounts: Convert all numbers to Western decimals (0-9). Extract grand-total summary amountHT (before VAT), vatAmount (VAT), and totalTTC (gross total inclusive of VAT), ignoring line-item unit prices, quantities, or loyalty balances. Verify amountHT + vatAmount = totalTTC when all 3 exist. If it is a POS/Mada slip without VAT breakdown or Supplier VAT ID, return amountHT: null and vatAmount: null.
7. Payment: In Arabic, include Mada card last 4 digits ("مدى (****1025)"), Apple Pay, Cash ("نقداً"), Bank Transfer/IBAN ("تحويل بنكي (الراجحي)"), or "غير محدد".
8. ${multiPageHint}`;
}

export async function testGeminiConnection(apiKey, model = 'gemini-3.5-flash-lite') {
  const key = String(apiKey || '').trim();
  if (!key) throw new Error('يرجى إدخال مفتاح Gemini API أولاً.');
  const ai = new GoogleGenAI({ apiKey: key });
  const primary = resolveModelId(model);
  const candidates = [primary, ...FALLBACK_MODELS.filter((m) => m !== primary)];
  let lastErr = null;
  for (const m of candidates) {
    try {
      const response = await ai.models.generateContent({
        model: m,
        contents: 'Reply with OK',
      });
      const text = extractResponseText(response);
      if (text) return true;
    } catch (err) {
      lastErr = err;
      if (!isTransientGeminiError(err)) throw err;
    }
  }
  throw lastErr || new Error('لم يتم استلام رد من Gemini.');
}

async function extractPdfViaRenderedPages(
  ai,
  file,
  fileHash,
  model,
  vatRate,
  onProgress,
  splitPages = true
) {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
  const pageCount = pdf.numPages;
  const maxPages = Math.min(pageCount, 12);
  const results = [];

  if (!splitPages) {
    const combinedMax = Math.min(pageCount, 8);
    const parts = [];
    for (let p = 1; p <= combinedMax; p += 1) {
      const page = await pdf.getPage(p);
      const pageBase64 = await renderPdfPageToJpegBase64(page, 1.8);
      parts.push({ inlineData: { mimeType: 'image/jpeg', data: pageBase64 } });
    }
    parts.push({
      text: buildExtractorPrompt(
        'These page images belong to the uploaded PDF. Combine pages that belong to the same invoice into one record; if separate unrelated invoices appear on different pages, extract each separately.'
      ),
    });
    const { items, usedModel } = await callGeminiPartsPayload(ai, model, parts);
    return items.map((rec, idx) =>
      normalizeGeminiRecord(
        rec,
        { fileName: file.name, fileType: 'application/pdf', fileSize: file.size, fileHash, model: `${usedModel}-Vision` },
        vatRate,
        items.length > 1 ? idx : null
      )
    );
  }

  for (let p = 1; p <= maxPages; p += 1) {
    if (typeof onProgress === 'function') {
      onProgress(
        `تحليل بصري لصفحة ${p} من ${maxPages} عبر ${model}`,
        Math.round(((p - 0.5) / maxPages) * 90)
      );
    }
    const page = await pdf.getPage(p);
    const pageBase64 = await renderPdfPageToJpegBase64(page, 1.8);
    const { items, usedModel } = await callGeminiSinglePayload(
      ai,
      model,
      'image/jpeg',
      pageBase64,
      buildExtractorPrompt('Extract the invoice/receipt shown on this single page.')
    );

    items.forEach((rec) => {
      results.push(
        normalizeGeminiRecord(
          rec,
          {
            fileName: file.name,
            fileType: 'application/pdf',
            fileSize: file.size,
            fileHash,
            model: usedModel,
          },
          vatRate,
          pageCount > 1 ? results.length : null
        )
      );
    });
  }
  return results;
}

export async function extractWithGemini(
  file,
  fileHash,
  settings,
  onProgress,
  splitPdfPages = false
) {
  const apiKey = resolveGeminiApiKey(settings);
  if (!apiKey) {
    throw new Error('مفتاح Gemini API غير مضبوط.');
  }

  const model = resolveModelId(settings.geminiModel);
  const vatRate = Number(settings.vatRate ?? 0.15);
  const mimeType = resolveMimeType(file);
  const ai = new GoogleGenAI({ apiKey });

  // When splitting multi-page PDFs, render each page to JPEG and send individually so no page is missed
  if (splitPdfPages && mimeType === 'application/pdf') {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
    if (pdf.numPages > 1) {
      const results = await extractPdfViaRenderedPages(
        ai,
        file,
        fileHash,
        model,
        vatRate,
        onProgress,
        true
      );
      if (typeof onProgress === 'function') onProgress('اكتملت المعالجة عبر Gemini', 100);
      return results;
    }
  }

  if (typeof onProgress === 'function') onProgress('تجهيز الملف لـ Gemini AI', 20);
  const base64Data = await fileToBase64(file);

  let validItems = [];
  let usedModel = model;
  let rawPdfFailed = false;

  if (typeof onProgress === 'function') onProgress(`تحليل المستند عبر ${model}`, 55);
  try {
    const res = await callGeminiSinglePayload(
      ai,
      model,
      mimeType,
      base64Data,
      buildExtractorPrompt(
        'If the PDF is a single invoice/receipt (even across multiple pages), return a single object in "documents". If it clearly bundles separate unrelated invoices on different pages, extract each separately.'
      )
    );
    validItems = res.items;
    usedModel = res.usedModel;
  } catch (err) {
    if (mimeType === 'application/pdf') {
      rawPdfFailed = true;
    } else {
      throw err;
    }
  }

  const baseMeta = {
    fileName: file.name,
    fileType: mimeType,
    fileSize: file.size,
    fileHash,
    model: usedModel,
  };

  let normalized = validItems.map((rec, idx) =>
    normalizeGeminiRecord(rec, baseMeta, vatRate, validItems.length > 1 ? idx : null)
  );

  // Automatic Visual Fallback for malformed/font-broken/scanned PDFs that raw PDF payload couldn't read
  if (
    mimeType === 'application/pdf' &&
    (rawPdfFailed || normalized.length === 0 || normalized.every((r) => r.needsManualReview))
  ) {
    if (typeof onProgress === 'function') {
      onProgress('التحويل التلقائي للتحليل البصري عالي الدقة (PDF -> Image)', 68);
    }
    const visualResults = await extractPdfViaRenderedPages(
      ai,
      file,
      fileHash,
      model,
      vatRate,
      onProgress,
      false
    );
    if (visualResults.length > 0 && visualResults.some((r) => !r.needsManualReview || r.totalTTC !== null)) {
      normalized = visualResults;
    }
  }

  if (normalized.length === 0) {
    throw new Error('لم يُرجع Gemini أي مستندات من الملف.');
  }

  if (typeof onProgress === 'function') onProgress('اكتملت المعالجة عبر Gemini', 100);
  return normalized;
}
