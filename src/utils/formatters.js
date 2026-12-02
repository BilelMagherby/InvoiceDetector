export function round2(value) {
  if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) {
    return null;
  }
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function toNumericOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const cleaned = String(value).replace(/,/g, '').trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? round2(num) : null;
}

export function formatCurrency(value, currency = 'ر.س', emptyLabel = 'غير محدد') {
  if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) {
    return emptyLabel;
  }
  const num = Number(value);
  return `${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

export function formatNumber(value, emptyLabel = 'غير محدد') {
  if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) {
    return emptyLabel;
  }
  return Number(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatField(value, emptyLabel = 'غير مذكور') {
  if (value === null || value === undefined || String(value).trim() === '') {
    return emptyLabel;
  }
  return String(value).trim();
}

export function formatDateDdMmYyyy(isoDate, emptyLabel = 'غير محدد') {
  if (!isoDate) return emptyLabel;
  const m = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function formatDateTimeDisplay(dateStr, timeStr, emptyLabel = 'غير محدد') {
  if (!dateStr && !timeStr) return emptyLabel;
  const formattedDate = formatDateDdMmYyyy(dateStr, '');
  if (formattedDate && timeStr) return `${formattedDate} ${timeStr}`;
  return formattedDate || timeStr;
}

export function generateId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function formatFileSize(bytes) {
  if (!bytes && bytes !== 0) return 'Not Specified';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
