import { GoogleGenAI, Type } from '@google/genai';
import { DOCUMENT_TYPES } from '../constants/auditConstants';
import { round2, toNumericOrNull } from '../utils/formatters';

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

function normalizeIsoDate(raw) {
  const s = cleanPlaceholder(raw);
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const ymd = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  }
  return s;
}

function normalizeDocType(rawType) {
  const s = cleanPlaceholder(rawType);
  if (DOCUMENT_TYPES.includes(s)) return s;
  const lower = s.toLowerCase();
  if (lower.includes('simplified')) return 'Simplified Tax Invoice';
  if (lower.includes('tax')) return 'Tax Invoice';
  if (lower.includes('mada')) return 'Mada Receipt';
  if (lower.includes('pos')) return 'POS Receipt';
  if (lower.includes('payment')) return 'Payment Receipt';
  return 'Unknown Document';
}

/**
 * Applies deterministic JavaScript validation & VAT calculation rules
 * on top of Gemini's structured JSON extraction.
 */
export function normalizeGeminiRecord(
  rawRecord,
  { fileName, fileType, fileSize, fileHash, model = 'gemini-2.5-flash' },
  vatRate = 0.15,
  multiPageIndex = null
) {
  const documentType = normalizeDocType(rawRecord?.documentType);
  const invoiceNumber = cleanPlaceholder(rawRecord?.invoiceNumber);
  const approvalCode = cleanPlaceholder(rawRecord?.approvalCode);
  const date = normalizeIsoDate(rawRecord?.date);
  const time = cleanPlaceholder(rawRecord?.time);
  const printDate = normalizeIsoDate(rawRecord?.printDate);
  const supplierName = cleanPlaceholder(rawRecord?.supplierName);
  const supplierVat = cleanPlaceholder(rawRecord?.supplierVat).replace(/\s+/g, '');
  const customerName = cleanPlaceholder(rawRecord?.customerName);
  const customerVat = cleanPlaceholder(rawRecord?.customerVat).replace(/\s+/g, '');
  const paymentMethod = cleanPlaceholder(rawRecord?.paymentMethod) || 'غير محدد';
  const paymentStatus = cleanPlaceholder(rawRecord?.paymentStatus) || 'غير محدد';

  let amountHT = toNumericOrNull(rawRecord?.amountHT);
  let vatAmount = toNumericOrNull(rawRecord?.vatAmount);
  let totalTTC = toNumericOrNull(rawRecord?.totalTTC);

  const isTaxDoc =
    documentType === 'Tax Invoice' || documentType === 'Simplified Tax Invoice';
  const isReceiptOnly =
    documentType === 'POS Receipt' ||
    documentType === 'Mada Receipt' ||
    documentType === 'Payment Receipt';

  let calculationNote = '';

  // Never assume 15% VAT on POS/Mada/Payment receipts without explicit VAT details
  if (isReceiptOnly && (vatAmount === null || vatAmount === 0) && amountHT === null) {
    amountHT = null;
    vatAmount = null;
  } else {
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
    } else if (
      totalTTC !== null &&
      amountHT === null &&
      vatAmount === null &&
      isTaxDoc
    ) {
      amountHT = round2(totalTTC / (1 + vatRate));
      vatAmount = round2(totalTTC - amountHT);
      calculationNote = `Calculated HT and VAT (${(vatRate * 100).toFixed(0)}%) from TTC.`;
    }
  }

  const finalFileName =
    multiPageIndex !== null ? `${fileName} (ص${multiPageIndex + 1})` : fileName;
  const finalHash =
    multiPageIndex !== null ? `${fileHash}_p${multiPageIndex + 1}` : fileHash;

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
            description:
              'Exactly one of: Tax Invoice, Simplified Tax Invoice, POS Receipt, Mada Receipt, Payment Receipt, Unknown Document',
          },
          invoiceNumber: { type: Type.STRING },
          approvalCode: { type: Type.STRING },
          date: { type: Type.STRING, description: 'YYYY-MM-DD format if visible, else empty string' },
          time: { type: Type.STRING, description: 'HH:MM 24h format if visible, else empty string' },
          printDate: { type: Type.STRING, description: 'YYYY-MM-DD if separate print date is printed' },
          supplierName: { type: Type.STRING },
          supplierVat: { type: Type.STRING, description: 'Supplier VAT/Tax ID digits only if visible' },
          customerName: { type: Type.STRING },
          customerVat: { type: Type.STRING },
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
            description: 'Brief key text lines read from the document for audit reference',
          },
        },
        required: ['documentType', 'supplierName', 'paymentMethod', 'paymentStatus'],
      },
    },
  },
  required: ['documents'],
};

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

  const model = settings.geminiModel || 'gemini-2.5-flash';
  const vatRate = Number(settings.vatRate ?? 0.15);

  if (typeof onProgress === 'function') onProgress('تجهيز الملف لـ Gemini AI', 20);
  const base64Data = await fileToBase64(file);
  const mimeType =
    file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

  const ai = new GoogleGenAI({ apiKey });

  if (typeof onProgress === 'function') onProgress(`تحليل المستند عبر ${model}`, 55);

  const prompt = `You are a strict financial & Saudi ZATCA invoice/receipt data extractor.
Read the attached PDF or image (Arabic and/or English) and extract the exact accounting fields into JSON.

Rules:
1. NEVER invent or guess missing values. If a field is not present, return "" (for strings) or null (for numbers).
2. Classify carefully:
   - "Tax Invoice": formal B2B فاتورة ضريبية.
   - "Simplified Tax Invoice": فاتورة ضريبية مبسطة / فاتورة مبسطة (even if paid via Mada/POS).
   - "Mada Receipt": bank/POS card slip (إيصال نقاط بيع / مدى) WITHOUT tax invoice heading or VAT breakdown.
   - "POS Receipt": retail/cashier POS receipt without VAT breakdown.
   - "Payment Receipt": bank transfer / payment voucher (سند قبض / إيصال سداد).
3. Financial numbers:
   - Extract exact subtotal before VAT (amountHT), VAT amount (vatAmount), and total including VAT (totalTTC) as numbers.
   - For POS/Mada/Payment receipts that do NOT show a VAT breakdown or supplier VAT number, MUST return amountHT: null and vatAmount: null (do NOT calculate 15% from totalTTC).
4. Payment method in Arabic: include card last 4 digits if shown (e.g. "مدى (****1025)") or bank name if shown (e.g. "تحويل بنكي (الراجحي)"), or "نقداً", or "غير محدد".
5. Multi-page PDFs: ${
    splitPdfPages
      ? 'This PDF may contain multiple separate invoices/receipts across pages; extract each distinct invoice/receipt as its own object in the "documents" array.'
      : 'If the PDF is a single invoice/receipt (even across multiple pages), return a single object in "documents". If it clearly bundles separate unrelated invoices on different pages, extract each separately.'
  }`;

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        inlineData: {
          mimeType,
          data: base64Data,
        },
      },
      { text: prompt },
    ],
    config: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
    },
  });

  if (typeof onProgress === 'function') onProgress('تدقيق الحسابات وتنسيق النتائج', 90);

  const rawJsonText = response?.text || '{}';
  let parsedJson;
  try {
    parsedJson = JSON.parse(rawJsonText);
  } catch {
    throw new Error('تعذر تحليل استجابة Gemini بصيغة JSON.');
  }

  const items = Array.isArray(parsedJson?.documents) ? parsedJson.documents : [parsedJson];
  const validItems = items.filter(Boolean);
  if (validItems.length === 0) {
    throw new Error('لم يُرجع Gemini أي مستندات من الملف.');
  }

  const baseMeta = {
    fileName: file.name,
    fileType: mimeType,
    fileSize: file.size,
    fileHash,
    model,
  };

  if (typeof onProgress === 'function') onProgress('اكتملت المعالجة عبر Gemini', 100);

  return validItems.map((rec, idx) =>
    normalizeGeminiRecord(
      rec,
      baseMeta,
      vatRate,
      validItems.length > 1 ? idx : null
    )
  );
}
