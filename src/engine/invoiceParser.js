import { classifyDocument } from './documentClassifier';
import { round2, toNumericOrNull } from '../utils/formatters';

const ARABIC_DIGITS = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '٬': ',',
  '٫': '.',
};

export function normalizeDigits(input = '') {
  return String(input).replace(/[٠-٩٬٫]/g, (ch) => ARABIC_DIGITS[ch] ?? ch);
}

const REVERSED_ARABIC_CUES =
  /(?:ةروتاف|ةيبيرض|ةطسبم|يلامجإ|يلاملا|ةبيرضلا|عومجملا|خيراتلا|لاصيإ|دوزملا|عفرملا|يبيرضلا|لماش)/;

/**
 * Normalizes Arabic Presentation Forms (NFKC), strips invisible bidi marks & tatweel,
 * normalizes Arabic-Indic numerals, and repairs visual-order reversed Arabic PDF text.
 */
export function normalizeInvoiceText(raw = '') {
  let s = String(raw || '')
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF\u0640]/g, '');
  s = normalizeDigits(s);

  return s
    .split(/\r?\n/)
    .map((line) => {
      if (!REVERSED_ARABIC_CUES.test(line)) return line;
      // Reverse Arabic character runs when PDF stores Arabic in visual left-to-right order
      return line.replace(/[\u0600-\u06FF]+/g, (word) => [...word].reverse().join(''));
    })
    .join('\n');
}

function cleanLine(line = '') {
  return line.replace(/\s+/g, ' ').trim();
}

function parseAmountToken(raw) {
  if (!raw) return null;
  let s = normalizeDigits(raw)
    .replace(/[^\d.,-]/g, '')
    .trim();
  if (!s) return null;
  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes(',') && !s.includes('.')) {
    const parts = s.split(',');
    if (parts[parts.length - 1].length === 2) {
      s = s.replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  }
  return toNumericOrNull(s);
}

/**
 * Extracts monetary candidates from a line while stripping dates, times,
 * percentages (e.g. 15%), masked card numbers (****1025), and 9+ digit IDs.
 */
function extractMoneyTokens(line) {
  const sanitized = line
    .replace(/\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/g, ' ')
    .replace(/\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?\b/gi, ' ')
    .replace(/\b\d+(?:\.\d+)?\s*%/g, ' ')
    .replace(/%\s*\d+(?:\.\d+)?\b/g, ' ')
    .replace(/\b(?:tid|mid|stan|batch|trace|rrn|aid|terminal|merchant)\s*[:#-]?\s*[A-Z0-9-]+\b/gi, ' ')
    .replace(/(?:\*{2,}|x{2,})\s*\d{4}\b/gi, ' ')
    .replace(/\b\d{9,}\b/g, ' ');

  const rawMatches = sanitized.match(
    /[-+]?\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|[-+]?\d+(?:[.,]\d{1,2})?/g
  );
  if (!rawMatches) return [];

  const tokens = [];
  for (const raw of rawMatches) {
    const val = parseAmountToken(raw);
    if (val !== null && val >= 0) {
      tokens.push({
        raw,
        val,
        hasDecimal: /[.,]\d{1,2}$/.test(raw),
      });
    }
  }
  return tokens;
}

function isPureAmountLine(line) {
  const stripped = line
    .replace(/\b(?:SAR|SR|USD|EUR|AED)\b/gi, '')
    .replace(/ر\.س|ريال/g, '')
    .replace(/[:：-]/g, '')
    .trim();
  const tokens = extractMoneyTokens(stripped);
  return tokens.length === 1 && stripped.length <= 24;
}

/**
 * Scans lines bottom-up across ranked tiers of label regexes.
 * Higher-priority tiers always win over generic fallback labels.
 */
function extractRankedAmount(lines, tiers, excludePatterns = [], minLineIndex = 0) {
  for (const tierPatterns of tiers) {
    for (let i = lines.length - 1; i >= minLineIndex; i -= 1) {
      const line = lines[i];
      const matchesLabel = tierPatterns.some((p) => p.test(line));
      if (!matchesLabel) continue;
      if (excludePatterns.some((p) => p.test(line))) continue;

      let tokens = extractMoneyTokens(line);

      // If no money token on label line, check immediate adjacent value lines (common in RTL/table PDFs)
      if (tokens.length === 0) {
        if (i + 1 < lines.length && isPureAmountLine(lines[i + 1])) {
          tokens = extractMoneyTokens(lines[i + 1]);
        } else if (i - 1 >= 0 && isPureAmountLine(lines[i - 1])) {
          tokens = extractMoneyTokens(lines[i - 1]);
        }
      }

      if (tokens.length === 0) continue;

      // Prefer decimal amounts over bare integers (e.g. avoid "1" in "VAT 1")
      const decimalTokens = tokens.filter((t) => t.hasDecimal);
      const chosenPool = decimalTokens.length > 0 ? decimalTokens : tokens;
      return chosenPool[chosenPool.length - 1].val;
    }
  }
  return null;
}

/**
 * Detects an inline summary triplet (HT, VAT, TTC) printed on the same line,
 * e.g. "Total  90.00  13.50  103.50" or "103.50  13.50  90.00  الإجمالي".
 */
function detectInlineSummaryTriplet(lines, vatRate = 0.15) {
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i];
    if (!/(total|subtotal|vat|إجمالي|الإجمالي|المجموع|الضريبة|صافي)/i.test(line)) {
      continue;
    }
    const tokens = extractMoneyTokens(line).filter((t) => t.val > 0);
    if (tokens.length < 3) continue;

    // Sort ascending so largest is TTC candidate
    const nums = tokens.map((t) => t.val);
    for (let a = 0; a < nums.length; a += 1) {
      for (let b = 0; b < nums.length; b += 1) {
        if (a === b) continue;
        for (let c = 0; c < nums.length; c += 1) {
          if (c === a || c === b) continue;
          const ht = nums[a];
          const vat = nums[b];
          const ttc = nums[c];
          if (
            ht > vat &&
            Math.abs(ht + vat - ttc) <= 0.1 &&
            Math.abs(vat - round2(ht * vatRate)) <= Math.max(0.25, ht * 0.01)
          ) {
            return { amountHT: ht, vatAmount: vat, totalTTC: ttc };
          }
        }
      }
    }
  }
  return null;
}

function normalizeDateCandidate(raw) {
  if (!raw) return '';
  const s = normalizeDigits(raw).trim();

  // YYYY-MM-DD or YYYY/MM/DD
  let m = s.match(/\b(20\d{2}|19\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  m = s.match(/\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2}|19\d{2})\b/);
  if (m) {
    const first = Number(m[1]);
    const second = Number(m[2]);
    const year = Number(m[3]);
    let day = first;
    let month = second;
    if (second > 12 && first <= 12) {
      month = first;
      day = second;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const months = {
    jan: 1, january: 1,
    feb: 2, february: 2,
    mar: 3, march: 3,
    apr: 4, april: 4,
    may: 5,
    jun: 6, june: 6,
    jul: 7, july: 7,
    aug: 8, august: 8,
    sep: 9, sept: 9, september: 9,
    oct: 10, october: 10,
    nov: 11, november: 11,
    dec: 12, december: 12,
  };
  m = s.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(20\d{2})\b/);
  if (m && months[m[2].toLowerCase()]) {
    const day = Number(m[1]);
    const month = months[m[2].toLowerCase()];
    const year = Number(m[3]);
    if (day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  m = s.match(/\b([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(20\d{2})\b/);
  if (m && months[m[1].toLowerCase()]) {
    const month = months[m[1].toLowerCase()];
    const day = Number(m[2]);
    const year = Number(m[3]);
    if (day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return '';
}

function extractFirstRegex(text, patterns) {
  for (const regex of patterns) {
    const m = text.match(regex);
    if (m && m[1]) {
      const val = cleanLine(m[1]);
      if (val) return val;
    }
  }
  return '';
}

function detectPaymentMethod(text) {
  const lower = text.toLowerCase();
  const cardLast4Match = text.match(/(?:\*{2,4}|x{2,4})\s*(\d{4})\b/i);
  const cardMask = cardLast4Match ? ` (****${cardLast4Match[1]})` : '';

  if (/\b(apple\s*pay)\b|أبل\s*باي/i.test(text)) return `Apple Pay (مدى)${cardMask}`;
  if (/\b(stc\s*pay)\b/i.test(text)) return `STC Pay${cardMask}`;
  if (/\bmada\b|مدى|\bspan\b|شبكة\s*سعودية/i.test(text)) {
    if (/يدوي|manual/i.test(text)) return `مدى يدوي${cardMask}`;
    if (/شبكة\s*سعودية/i.test(text)) return `شبكة سعودية (مدى)${cardMask}`;
    return `مدى${cardMask}`;
  }
  if (/\b(tamara|tabby)\b|تمارا|تابي/i.test(text)) {
    return /tamara|تمارا/i.test(text) ? 'تمارا (تقسيط)' : 'تابي (تقسيط)';
  }
  if (/\b(visa|mastercard|amex|credit\s*card)\b|بطاقة\s*ائتمان|فيزا|ماستركارد/i.test(text)) {
    return `بطاقة ائتمان${cardMask}`;
  }
  if (/\b(bank\s*transfer|wire|iban|swift)\b|حوالة|تحويل\s*بنكي|مصرف\s*الراجحي|البنك\s*الأهلي/i.test(text)) {
    if (/rajhi|الراجحي/i.test(text)) return 'تحويل بنكي (الراجحي)';
    if (/ahli|snb|الأهلي/i.test(text)) return 'تحويل بنكي (الأهلي)';
    if (/inma|الإنماء/i.test(text)) return 'تحويل بنكي (الإنماء)';
    return 'تحويل بنكي';
  }
  if (/\b(cheque|check)\b|شيك/i.test(text)) return 'شيك';
  if (/\bcash\b|نقدا|نقداً|كاش/i.test(lower)) return 'نقداً';
  return 'غير محدد';
}

function detectPaymentStatus(text, paymentMethod, documentType) {
  if (
    /\b(paid|approved|settled|payment\s*received)\b|تم\s*الدفع|مدفوع|مدفوعة|مقبول|عملية\s*مقبولة/i.test(
      text
    )
  ) {
    return 'مدفوعة';
  }
  if (/\b(unpaid|due|pending|credit\s*terms)\b|آجل|غير\s*مدفوع|مستحق/i.test(text)) {
    return 'غير مدفوعة';
  }
  if (/\b(partial)\b|جزئي/i.test(text)) {
    return 'مدفوعة جزئياً';
  }
  if (
    paymentMethod !== 'غير محدد' &&
    (documentType === 'Mada Receipt' ||
      documentType === 'POS Receipt' ||
      documentType === 'Payment Receipt')
  ) {
    return 'مدفوعة';
  }
  return 'غير محدد';
}

function extractSupplierName(lines) {
  const skipHeadingRegex =
    /^(tax\s*invoice|simplified\s*tax\s*invoice|invoice|receipt|pos\s*receipt|mada|payment\s*receipt|welcome|thank\s*you|c\.?r\.?|p\.?o\.?\s*box|tel|phone|mobile|fax|http|www\.|فاتورة|فاتورة\s*ضريبية|إيصال|سند|أهلا|مرحبا|شكراً|س\.?ت|ص\.?ب|هاتف|جوال|page\s*\d+|date|vat|trn|tin)/i;

  for (const line of lines) {
    const m = line.match(
      /(?:supplier|vendor|merchant|seller|from|company|المورد|البائع|اسم\s*المورد|اسم\s*التاجر|اسم\s*الشركة|المزود)\s*[:：-]?\s*(.+)$/i
    );
    if (m && m[1]) {
      const candidate = cleanLine(m[1]).replace(/^(name|is)\s*[:：]?\s*/i, '');
      if (candidate.length >= 2 && !/^\d+$/.test(candidate)) {
        return candidate;
      }
    }
  }

  // Prefer lines containing explicit business entity words in top 12 lines
  for (let i = 0; i < Math.min(lines.length, 12); i += 1) {
    const line = lines[i];
    if (
      /(?:شركة|مؤسسة|مكتبة|مكتبات|مطعم|مقهى|محطة|تموينات|صيدلية|متجر|co\.|corp|llc|est\.|ltd|branch|roastery|trading|services)/i.test(
        line
      ) &&
      !skipHeadingRegex.test(line)
    ) {
      return line;
    }
  }

  for (let i = 0; i < Math.min(lines.length, 10); i += 1) {
    const line = lines[i];
    if (
      line.length >= 3 &&
      line.length <= 80 &&
      !skipHeadingRegex.test(line) &&
      !/^\d[\d\s\-/:.]+$/.test(line) &&
      !/@/.test(line)
    ) {
      return line;
    }
  }
  return '';
}

function extractCustomerInfo(lines, normalizedText) {
  let customerName = extractFirstRegex(normalizedText, [
    /(?:customer\s*name|client\s*name|buyer\s*name|bill\s*to|billed\s*to|sold\s*to|customer|client|buyer|اسم\s*العميل|العميل|المشتري)\s*[:：-]\s*([^\n\r]+)/i,
  ]);

  if (customerName && /^(vat|tax|no|number|#|id|address)/i.test(customerName)) {
    customerName = '';
  }

  let customerVat = extractFirstRegex(normalizedText, [
    /(?:customer\s*vat|client\s*vat|buyer\s*vat|customer\s*tax\s*(?:no|number|id)|الرقم\s*الضريبي\s*للعميل|ضريبي\s*العميل)\s*(?:no\.?|number|#|:|：)?\s*[:：#-]?\s*([A-Z0-9]{8,20})/i,
  ]);

  if (!customerVat) {
    for (let i = 0; i < lines.length; i += 1) {
      if (/(?:customer|client|buyer|bill\s*to|العميل|المشتري)/i.test(lines[i])) {
        const block = lines.slice(i, i + 4).join(' ');
        const m = block.match(
          /(?:vat|tax\s*id|trn|الضريبي)\s*(?:no\.?|number|#|:|：)?\s*[:：#-]?\s*(\d{10,18})/i
        );
        if (m && m[1]) {
          customerVat = m[1];
          break;
        }
      }
    }
  }

  return { customerName, customerVat };
}

function extractSupplierVat(normalizedText, customerVat) {
  const explicit = extractFirstRegex(normalizedText, [
    /(?:supplier\s*vat|seller\s*vat|vendor\s*vat|merchant\s*vat|الرقم\s*الضريبي\s*للمورد)\s*(?:no\.?|number|#|:|：)?\s*[:：#-]?\s*([A-Z0-9\s-]{8,24})/i,
  ]);
  if (explicit) {
    const compact = explicit.replace(/[\s-]+/g, '');
    if (/\d{9,}/.test(compact)) return compact;
  }

  const genericRegex =
    /(?:vat\s*(?:reg(?:istration)?\.?\s*)?(?:no\.?|number|#|id)?|tax\s*(?:reg(?:istration)?\.?\s*)?(?:no\.?|number|id)|trn|tin|ض\.ق\.م|الرقم\s*الضريبي|رقم\s*التسجيل\s*الضريبي|الرقم\s*الموحد)\s*[:：#-]?\s*([\d\s-]{9,22})/gi;
  let match;
  while ((match = genericRegex.exec(normalizedText)) !== null) {
    const compact = (match[1] || '').replace(/[\s-]+/g, '');
    if (compact.length >= 9 && compact !== customerVat) {
      return compact;
    }
  }

  const zatcaMatch = normalizedText.match(/\b(3\d{13}3)\b/g);
  if (zatcaMatch) {
    const candidate = zatcaMatch.find((v) => v !== customerVat);
    if (candidate) return candidate;
  }

  return '';
}

function detectExplicitVatRateMentioned(text) {
  return /\b15\s*%|15%|ضريبة\s*15%|شامل\s*الضريبة|شامل\s*ضريبة|incl\.?\s*vat|including\s*vat/i.test(
    text
  );
}

function detectExplicitZeroVatMentioned(text) {
  return /\b0\s*%|\bzero[-\s]*rated\b|\bexempt\b|نسبة\s*الصفر|خاضع\s*لنسبة\s*الصفر|معفى|معفاة|ضريبة\s*0%/i.test(
    text
  );
}

function extractDescriptionSummary(lines, { invoiceNumber = '', poNumber = '', supplierName = '', zatcaUuid = '' } = {}) {
  const skipRegex =
    /(total|subtotal|vat|tax|invoice|receipt|date|time|branch|supplier|customer|client|mada|visa|cash|bank|terminal|auth|tid|mid|batch|trace|rrn|uuid|irn|p\.?o\.?\s*(?:no|#|number)?|purchase\s*order|page|welcome|thank|http|www|س\.?ت|هاتف|جوال|ص\.?ب|فاتورة|إيصال|إشعار|الرقم\s*الضريبي|إجمالي|المجموع|ضريبة|المورد|العميل|التاريخ|رقم\s*الفاتورة|أمر\s*شراء|الرصيد|الباقي)/i;

  const ignoredValues = new Set(
    [invoiceNumber, poNumber, supplierName, zatcaUuid]
      .map((v) => String(v || '').trim().toLowerCase())
      .filter(Boolean)
  );

  const candidates = [];
  for (const line of lines) {
    if (line.length < 4 || line.length > 90) continue;
    if (ignoredValues.has(line.toLowerCase())) continue;
    if (skipRegex.test(line)) continue;
    if (/^[\d\s.,/:-]+$/.test(line)) continue;
    // Strip trailing tabular numbers from itemized row to keep the clean item description
    const labelPart = line
      .replace(/\s+\d+(?:[.,]\d{1,2})?(?:\s+\d+(?:[.,]\d{1,2})?){1,4}\s*$/, '')
      .trim();
    if (labelPart.length >= 3 && !/^\d+$/.test(labelPart)) {
      candidates.push(labelPart);
    }
    if (candidates.length >= 3) break;
  }
  return candidates.join('، ').slice(0, 140);
}

/**
 * Parses extracted raw text using ranked bottom-up extraction and algebraic reconciliation.
 */
export function parseInvoiceText(
  rawText = '',
  fileName = '',
  ocrConfidence = null,
  vatRate = 0.15
) {
  const normalized = normalizeInvoiceText(rawText || '');
  const lines = normalized
    .split(/\r?\n/)
    .map(cleanLine)
    .filter(Boolean);

  const classification = classifyDocument(normalized, fileName);

  let invoiceNumber = extractFirstRegex(normalized, [
    /(?:invoice\s*(?:no\.?|number|#)|inv\s*(?:no\.?|#)|bill\s*(?:no\.?|#)|credit\s*note\s*(?:no\.?|#)|debit\s*note\s*(?:no\.?|#)|reference\s*(?:no\.?|#)|ref\s*(?:no\.?|#)|receipt\s*(?:no\.?|#)|rrn|رقم\s*الفاتورة|رقم\s*الإشعار|رقم\s*المرجع|رقم\s*الإيصال)\s*[:：#-]?\s*([A-Z0-9][A-Z0-9\-_/]{1,32})/i,
  ]);
  if (!invoiceNumber) {
    for (let i = 0; i < lines.length - 1; i += 1) {
      if (/(?:invoice\s*(?:no|number|#)|رقم\s*الفاتورة|رقم\s*الإشعار|رقم\s*الإيصال)\s*[:：#-]?\s*$/i.test(lines[i])) {
        const nextTok = lines[i + 1].match(/^([A-Z0-9][A-Z0-9\-_/]{1,32})$/i);
        if (nextTok && !/^\d{15}$/.test(nextTok[1])) {
          invoiceNumber = nextTok[1];
          break;
        }
      }
    }
  }

  const poNumber = extractFirstRegex(normalized, [
    /(?:p\.?o\.?\s*(?:no\.?|number|#)|purchase\s*order\s*(?:no\.?|#)?|أمر\s*(?:ال)?شراء\s*(?:رقم|#)?)\s*[:：#-]?\s*([A-Z0-9][A-Z0-9\-_/]{1,28})/i,
  ]);

  const zatcaUuid = extractFirstRegex(normalized, [
    /(?:uuid|irn|المعرف\s*الفريد|معرف\s*الفاتورة)\s*[:：#-]?\s*([A-F0-9]{8}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{12}|[A-Z0-9-]{16,40})/i,
  ]);

  const approvalCode = extractFirstRegex(normalized, [
    /(?:approval\s*(?:code|no\.?|number|#)?|auth\s*(?:code|no\.?|#)?|authorization\s*(?:code|#)?|رمز\s*الموافقة|رقم\s*الموافقة|كود\s*التفويض)\s*[:：#-]?\s*([A-Z0-9-]{3,20})/i,
  ]);

  const printDateRaw = extractFirstRegex(normalized, [
    /(?:print\s*date|printed\s*(?:on|date)|تاريخ\s*الطباعة)\s*[:：-]?\s*([^\n\r]{6,25})/i,
  ]);
  const printDate = normalizeDateCandidate(printDateRaw);

  const dateRaw = extractFirstRegex(normalized, [
    /(?:invoice\s*date|issue\s*date|transaction\s*date|trans\s*date|date\s*of\s*issue|تاريخ\s*الفاتورة|تاريخ\s*الإصدار|تاريخ\s*العملية|التاريخ|date)\s*[:：-]?\s*([^\n\r]{6,30})/i,
  ]);
  let date = normalizeDateCandidate(dateRaw);
  if (!date) {
    for (const line of lines) {
      if (/print\s*date|printed|تاريخ\s*الطباعة/i.test(line)) continue;
      const d = normalizeDateCandidate(line);
      if (d) {
        date = d;
        break;
      }
    }
  }

  const timeMatch = normalized.match(
    /\b([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?(?:\s*(AM|PM|ص|م|صباحاً|مساءً|صباحا|مساء))?(?=\s|$|[^\w\u0600-\u06FF])/i
  );
  let time = '';
  if (timeMatch) {
    let hh = Number(timeMatch[1]);
    const mm = timeMatch[2];
    const ss = timeMatch[3];
    const meridiem = (timeMatch[4] || '').toUpperCase();
    const isPm = meridiem === 'PM' || meridiem === 'م' || meridiem.startsWith('مساء');
    const isAm = meridiem === 'AM' || meridiem === 'ص' || meridiem.startsWith('صباح');
    if (isPm && hh < 12) hh += 12;
    if (isAm && hh === 12) hh = 0;
    time = ss
      ? `${String(hh).padStart(2, '0')}:${mm}:${ss}`
      : `${String(hh).padStart(2, '0')}:${mm}`;
  }

  const { customerName, customerVat } = extractCustomerInfo(lines, normalized);
  const supplierVat = extractSupplierVat(normalized, customerVat);
  const supplierName = extractSupplierName(lines);

  // First try detecting an inline summary triplet (HT, VAT, TTC on same line)
  const triplet = detectInlineSummaryTriplet(lines, vatRate);

  let amountHT =
    triplet?.amountHT ??
    extractRankedAmount(
      lines,
      [
        [
          /\b(subtotal|sub-total|sub\s*total|total\s*excl\.?\s*vat|total\s*excluding\s*vat|amount\s*excl\.?\s*vat|amount\s*before\s*vat|total\s*before\s*tax|taxable\s*amount|total\s*taxable)\b/i,
          /((?:ال)?إجمالي\s*قبل\s*الضريبة|(?:ال)?إجمالي\s*غير\s*شامل\s*الضريبة|(?:ال)?مجموع\s*غير\s*شامل\s*الضريبة|المبلغ\s*قبل\s*الضريبة|المبلغ\s*الخاضع\s*للضريبة|المجموع\s*الفرعي|صافي\s*قبل\s*الضريبة)/,
        ],
        [
          /\b(net\s*amount|net\s*total|ht)\b/i,
          /(صافي\s*المبلغ|صافي\s*الفاتورة|بدون\s*ضريبة)/,
        ],
      ],
      [/^(?!.*غير\s*شامل).*شامل/i, /^(?!.*excluding).*\bincl/i]
    );

  let vatAmount =
    triplet?.vatAmount ??
    extractRankedAmount(
      lines,
      [
        [
          /\b(total\s*vat|vat\s*amount|vat\s*\(?\s*15\s*%?\s*\)?|15%\s*vat|value\s*added\s*tax|tax\s*amount)\b/i,
          /(إجمالي\s*ضريبة\s*القيمة\s*المضافة|مجموع\s*ضريبة\s*القيمة\s*المضافة|ضريبة\s*القيمة\s*المضافة|مبلغ\s*الضريبة|قيمة\s*الضريبة|الضريبة\s*15%)/,
        ],
        [/\b(vat|tva)\b/i, /(الضريبة)/],
      ],
      [
        /(excl|incl|before|number|no\.?|id|reg|customer\s*vat|client\s*vat|buyer\s*vat|supplier\s*vat|seller\s*vat|الرقم\s*الضريبي|رقم\s*التسجيل|شامل|قبل|غير\s*شامل)/i,
      ]
    );

  let totalTTC =
    triplet?.totalTTC ??
    extractRankedAmount(
      lines,
      [
        [
          /\b(grand\s*total|total\s*incl\.?\s*vat|total\s*including\s*vat|total\s*with\s*vat|total\s*amount\s*due|net\s*payable|total\s*ttc)\b/i,
          /((?:ال)?إجمالي\s*شامل\s*ضريبة\s*القيمة\s*المضافة|(?:ال)?إجمالي\s*شامل\s*الضريبة|(?:ال)?مجموع\s*شامل\s*الضريبة|إجمالي\s*الفاتورة\s*شامل\s*الضريبة|صافي\s*المبلغ\s*المستحق|المجموع\s*الكلي)/,
        ],
        [
          /\b(total\s*due|amount\s*due|invoice\s*total|total\s*amount|total\s*paid|purchase|sale)\b/i,
          /(إجمالي\s*الفاتورة|إجمالي\s*المبلغ|المبلغ\s*المستحق|المبلغ\s*المدفوع|مبلغ\s*العملية|قيمة\s*العملية|مبلغ\s*الشراء|إجمالي\s*الشراء|قيمة\s*المشتريات|شراء|المجموع|(?:ال)?إجمالي)/,
        ],
        [
          /\b(amount|total)\b/i,
          /(المبلغ|المدفوع)/,
        ],
      ],
      [/(sub\s*total|subtotal|excl|before|vat\s*amount|total\s*vat|taxable|qty|quantity|قبل\s*الضريبة|غير\s*شامل|الفرعي|ضريبة\s*القيمة|الكمية)/i]
    );

  const paymentMethod = detectPaymentMethod(normalized);
  const paymentStatus = detectPaymentStatus(normalized, paymentMethod, classification.documentType);

  let calculationNote = '';
  const isTaxDoc =
    classification.documentType === 'Tax Invoice' ||
    classification.documentType === 'Simplified Tax Invoice' ||
    classification.documentType === 'Credit Note' ||
    classification.documentType === 'Debit Note';
  const isReceiptOnly =
    classification.documentType === 'POS Receipt' ||
    classification.documentType === 'Mada Receipt' ||
    classification.documentType === 'Payment Receipt';

  // Sanity guard: VAT cannot exceed HT on standard VAT invoices
  if (amountHT !== null && vatAmount !== null && vatAmount > amountHT) {
    vatAmount = null;
  }
  // Sanity guard: HT cannot exceed TTC when VAT >= 0
  if (amountHT !== null && totalTTC !== null && amountHT > totalTTC + 0.05) {
    // If amountHT accidentally grabbed TTC and TTC grabbed a smaller value, discard smaller TTC
    if (vatAmount !== null && Math.abs(vatAmount - round2(amountHT * vatRate)) <= 0.2) {
      totalTTC = round2(amountHT + vatAmount);
    } else {
      amountHT = null;
    }
  }

  // Algebraic reconciliation & automatic calculation rules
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
    !isReceiptOnly &&
    detectExplicitZeroVatMentioned(normalized)
  ) {
    amountHT = totalTTC;
    vatAmount = 0;
    calculationNote = 'Zero-rated / exempt VAT (0%) detected; HT = TTC.';
  } else if (
    totalTTC !== null &&
    amountHT === null &&
    vatAmount === null &&
    !isReceiptOnly &&
    (isTaxDoc || (Boolean(supplierVat) && detectExplicitVatRateMentioned(normalized)))
  ) {
    amountHT = round2(totalTTC / (1 + vatRate));
    vatAmount = round2(totalTTC - amountHT);
    calculationNote = `Calculated HT and VAT (${(vatRate * 100).toFixed(0)}%) from TTC.`;
  }

  const description = extractDescriptionSummary(lines.slice(1), {
    invoiceNumber,
    poNumber,
    supplierName,
    zatcaUuid,
  });
  const zatcaStatus = isReceiptOnly
    ? 'لا ينطبق (إيصال / مستند غير ضريبي)'
    : zatcaUuid
    ? 'معتمدة (المرحلة الثانية - ربط وتكامل ZATCA)'
    : supplierVat
    ? 'متوافقة (المرحلة الأولى - حفظ إلكتروني)'
    : 'مستند ممسوح ضوئياً (يلزم حفظ الأصل الإلكتروني)';

  const warnings = [];
  const textLen = normalized.trim().length;
  const extractedFieldCount = [
    invoiceNumber,
    date,
    supplierName,
    supplierVat,
    amountHT,
    vatAmount,
    totalTTC,
  ].filter((v) => v !== '' && v !== null && v !== undefined).length;

  if (textLen < 25) warnings.push('Very little readable text extracted from document.');
  if (ocrConfidence !== null && ocrConfidence < 50) {
    warnings.push(`Low OCR confidence (${Math.round(ocrConfidence)}%).`);
  }
  if (classification.documentType === 'Unknown Document') {
    warnings.push('Document type could not be classified.');
  }
  if (extractedFieldCount < 2) {
    warnings.push('Too few accounting fields extracted automatically.');
  }

  const needsManualReview =
    textLen < 25 ||
    (ocrConfidence !== null && ocrConfidence < 45) ||
    extractedFieldCount < 2;

  return {
    invoiceNumber,
    approvalCode,
    poNumber,
    zatcaUuid,
    zatcaStatus,
    description,
    date,
    time,
    printDate,
    supplierName,
    supplierVat,
    documentType: classification.documentType,
    classificationReason: classification.reason,
    customerName,
    customerVat,
    amountHT,
    vatAmount,
    totalTTC,
    paymentMethod,
    paymentStatus,
    calculationNote,
    needsManualReview,
    extractionWarnings: warnings,
  };
}
