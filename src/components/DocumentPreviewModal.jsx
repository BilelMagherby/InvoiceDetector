import { useEffect, useState } from 'react';
import { Download, FileText, X, ZoomIn, ZoomOut } from 'lucide-react';
import { dbGetFileBlob } from '../db/indexedDb';
import { translateDocTypeAr } from '../engine/auditEngine';
import { formatCurrency, formatDateTimeDisplay, formatField, formatFileSize } from '../utils/formatters';
import { AuditStatusBadge } from './StatusBadge';

export function DocumentPreviewModal({ doc, currency = 'ر.س', onClose, onEdit }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [mimeType, setMimeType] = useState('');
  const [loadingBlob, setLoadingBlob] = useState(false);
  const [activeTab, setActiveTab] = useState('details');
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    let currentUrl = null;
    let cancelled = false;

    async function loadFile() {
      if (!doc) return;
      setLoadingBlob(true);
      setZoom(1);
      try {
        const record = await dbGetFileBlob(doc.id);
        if (!cancelled && record?.blob) {
          currentUrl = URL.createObjectURL(record.blob);
          setBlobUrl(currentUrl);
          setMimeType(record.mimeType || doc.fileType || '');
        } else if (!cancelled) {
          setBlobUrl(null);
        }
      } finally {
        if (!cancelled) setLoadingBlob(false);
      }
    }

    loadFile();
    return () => {
      cancelled = true;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [doc]);

  if (!doc) return null;

  const isPdf =
    mimeType.includes('pdf') || (doc.fileName || '').toLowerCase().endsWith('.pdf');

  const handleDownload = () => {
    if (!blobUrl) return;
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = doc.fileName || 'document';
    a.click();
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-6 backdrop-blur-xs">
      <div className="flex h-[90vh] w-full max-w-6xl flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 bg-slate-50">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#133b6c]">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold text-slate-900">{doc.fileName}</h3>
              <p className="text-xs text-slate-500">
                {translateDocTypeAr(doc.documentType)} • {formatFileSize(doc.fileSize)} •{' '}
                {doc.extractionMethod || 'معالجة محلية'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <AuditStatusBadge status={doc.auditStatus} manualVerified={doc.manualVerified} />
            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(doc);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                تعديل
              </button>
            )}
            <button
              type="button"
              onClick={handleDownload}
              disabled={!blobUrl}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#133b6c] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0f2f57] disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              تنزيل الملف الأصلي
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          <div className="lg:col-span-7 flex flex-col bg-slate-100 border-b lg:border-b-0 lg:border-l border-slate-200 overflow-hidden">
            {!isPdf && blobUrl && (
              <div className="flex items-center justify-between px-4 py-2 bg-slate-200/70 border-b border-slate-200">
                <span className="text-xs font-medium text-slate-600">معاينة المستند الأصلي</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                    className="rounded p-1 hover:bg-white text-slate-700"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="text-xs font-mono text-slate-700 w-12 text-center">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
                    className="rounded p-1 hover:bg-white text-slate-700"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-auto flex items-center justify-center p-4">
              {loadingBlob ? (
                <div className="text-sm text-slate-500">جاري تحميل المستند من IndexedDB...</div>
              ) : !blobUrl ? (
                <div className="text-center text-sm text-slate-500">الملف الأصلي غير متاح.</div>
              ) : isPdf ? (
                <iframe
                  title={doc.fileName}
                  src={blobUrl}
                  className="h-full w-full min-h-[420px] rounded-lg border border-slate-300 bg-white"
                />
              ) : (
                <img
                  src={blobUrl}
                  alt={doc.fileName}
                  style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                  className="max-h-full max-w-full rounded-lg shadow-md object-contain transition-transform"
                />
              )}
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col overflow-hidden bg-white">
            <div className="flex border-b border-slate-200 px-4">
              {[
                { id: 'details', label: 'البيانات المستخرجة والتدقيق' },
                { id: 'ocr', label: 'النص المستخرج (OCR)' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`border-b-2 px-3 py-3 text-xs font-semibold transition-colors ${
                    activeTab === tab.id
                      ? 'border-[#133b6c] text-[#133b6c]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {activeTab === 'details' ? (
                <>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
                      <div className="text-slate-500">رقم الفاتورة / الإيصال</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {formatField(doc.invoiceNumber, 'غير محدد')}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
                      <div className="text-slate-500">التاريخ والوقت</div>
                      <div className="font-semibold text-slate-900 mt-0.5 font-mono">
                        {formatDateTimeDisplay(doc.date, doc.time, 'غير محدد')}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
                      <div className="text-slate-500">المزود</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {formatField(doc.supplierName, 'غير محدد')}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
                      <div className="text-slate-500">الرقم الضريبي (VAT)</div>
                      <div className="font-mono font-semibold text-slate-900 mt-0.5">
                        {formatField(doc.supplierVat, 'غير مذكور')}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
                      <div className="text-slate-500">طريقة الخلاص</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {formatField(doc.paymentMethod, 'غير محدد')}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
                      <div className="text-slate-500">العميل</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {formatField(doc.customerName, 'غير محدد')}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/70">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div>
                        <div className="text-[11px] text-slate-500">قبل الضريبة (HT)</div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5">
                          {formatCurrency(doc.amountHT, currency, 'غير محدد')}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">الضريبة</div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5">
                          {formatCurrency(doc.vatAmount, currency, 'غير محدد')}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">المجموع (TTC)</div>
                        <div className="text-xs font-bold text-[#133b6c] mt-0.5">
                          {formatCurrency(doc.totalTTC, currency, 'غير محدد')}
                        </div>
                      </div>
                    </div>
                  </div>

                  {doc.duplicateOfRef && (
                    <div className="rounded-lg border border-purple-200 bg-purple-50 p-3 text-xs text-purple-900">
                      <strong>مرجع التكرار:</strong> مطابق للمستند {doc.duplicateOfRef}
                    </div>
                  )}

                  <div>
                    <h4 className="text-xs font-semibold text-slate-700 mb-1">ملاحظات التدقيق</h4>
                    <p className="text-xs text-slate-600 leading-relaxed rounded-lg border border-slate-200 p-3 bg-white">
                      {doc.auditNotes}
                    </p>
                  </div>
                </>
              ) : (
                <pre
                  dir="ltr"
                  className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs font-mono text-slate-700 leading-relaxed max-h-[58vh] overflow-auto"
                >
                  {doc.rawText || 'لم يتم استخراج نص.'}
                </pre>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
