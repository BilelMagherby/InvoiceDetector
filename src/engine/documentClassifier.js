/**
 * Rule-based local document classifier supporting English and Arabic cues.
 * Never automatically promotes POS/Mada receipts to full Tax Invoices.
 */
export function classifyDocument(rawText = '', fileName = '') {
  const text = `${rawText || ''}\n${fileName || ''}`.toLowerCase();
  const original = `${rawText || ''}\n${fileName || ''}`;

  if (!rawText || rawText.trim().length < 12) {
    return {
      documentType: 'Unknown Document',
      confidence: 'low',
      reason: 'Insufficient extracted text to classify document reliably.',
    };
  }

  // 0. Credit Note & Debit Note (ZATCA Section 6 corrections / returns)
  const hasCreditNote =
    /\bcredit\s*note\b/i.test(text) ||
    /إشعار\s*دائن/.test(original) ||
    /اشعار\s*دائن/.test(original);

  if (hasCreditNote) {
    return {
      documentType: 'Credit Note',
      confidence: 'high',
      reason: 'Matched Credit Note (إشعار دائن) heading.',
    };
  }

  const hasDebitNote =
    /\bdebit\s*note\b/i.test(text) ||
    /إشعار\s*مدين/.test(original) ||
    /اشعار\s*مدين/.test(original);

  if (hasDebitNote) {
    return {
      documentType: 'Debit Note',
      confidence: 'high',
      reason: 'Matched Debit Note (إشعار مدين) heading.',
    };
  }

  // 1. Simplified Tax Invoice (check BEFORE Mada so "فاتورة مبسطة" paid by "مدى" stays Simplified Tax Invoice)
  const hasSimplifiedTax =
    /simplified\s+tax\s+invoice/i.test(text) ||
    /simplified\s+invoice/i.test(text) ||
    /فاتورة\s*ضريبية\s*مبسطة/.test(original) ||
    /فاتورة\s*مبسطة/.test(original);

  if (hasSimplifiedTax) {
    return {
      documentType: 'Simplified Tax Invoice',
      confidence: 'high',
      reason: 'Matched Simplified Tax Invoice heading.',
    };
  }

  // 2. Full Tax Invoice
  const hasExplicitTaxInvoice =
    /\btax\s+invoice\b/i.test(text) ||
    /فاتورة\s*ضريبية/.test(original);

  if (hasExplicitTaxInvoice) {
    return {
      documentType: 'Tax Invoice',
      confidence: 'high',
      reason: 'Matched explicit Tax Invoice heading.',
    };
  }

  // 3. Mada Receipt (card network / POS terminal cues without Tax Invoice heading)
  const hasMada =
    /\bmada\b/i.test(text) ||
    /مدى/.test(original) ||
    (/\bspan\b/i.test(text) && /(rrn|auth|terminal|tid|aid)/i.test(text));

  const hasTaxInvoice =
    /(\binvoice\b|فاتورة)/.test(original) &&
    /(vat\s*(no|number|#|id)|الرقم\s*الضريبي|رقم\s*التسجيل\s*الضريبي)/i.test(original);

  const hasPosIndicators =
    /\b(pos|point of sale|terminal id|tid|mid|merchant id|auth code|approval code|rrn|card no|visa|mastercard|cashier|till)\b/i.test(text) ||
    /(نقاط\s*البيع|رمز\s*الموافقة|رقم\s*المرجع|رقم\s*التاجر|ايصال|إيصال)/.test(original);

  if (hasMada) {
    return {
      documentType: 'Mada Receipt',
      confidence: 'high',
      reason: 'Matched Mada / SPAN card terminal receipt indicators.',
    };
  }

  if (hasTaxInvoice && !hasPosIndicators) {
    return {
      documentType: 'Tax Invoice',
      confidence: 'high',
      reason: 'Matched invoice + VAT registration cues.',
    };
  }

  // 4. Payment Receipt
  const hasPaymentReceipt =
    /\b(payment\s+receipt|official\s+receipt|remittance|transfer\s+receipt|payment\s+voucher)\b/i.test(text) ||
    /(سند\s*قبض|إيصال\s*سداد|إيصال\s*دفع|حوالة\s*بنكية|إشعار\s*تحويل)/.test(original);

  if (hasPaymentReceipt) {
    return {
      documentType: 'Payment Receipt',
      confidence: 'high',
      reason: 'Matched payment/transfer receipt keywords.',
    };
  }

  // 5. POS Receipt
  if (hasPosIndicators || /\breceipt\b/i.test(text) || /إيصال|ايصال/.test(original)) {
    return {
      documentType: 'POS Receipt',
      confidence: 'medium',
      reason: 'Matched POS / retail receipt indicators (not treated as a full Tax Invoice).',
    };
  }

  // 6. Generic Invoice word without tax markers -> Simplified or Unknown?
  if (/\binvoice\b/i.test(text) || /فاتورة/.test(original)) {
    return {
      documentType: 'Simplified Tax Invoice',
      confidence: 'low',
      reason: 'Generic invoice keyword found without full tax invoice markers.',
    };
  }

  return {
    documentType: 'Unknown Document',
    confidence: 'low',
    reason: 'No known invoice or receipt classification pattern matched.',
  };
}
