import { useEffect, useState } from 'react';
import { Download, FileText, Loader2, X } from 'lucide-react';
import { computeFinancialAuditOverview } from '../engine/auditEngine';
import { generateCategoryPdfBlob } from '../exports/pdfReport';

export function CategoryPdfModal({ category, docs, settings, onClose }) {
  const [pdfUrl, setPdfUrl] = useState(null);
  const [fileName, setFileName] = useState('category-report.pdf');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let activeUrl = null;
    let cancelled = false;

    async function buildPdf() {
      if (!category) return;
      if (!docs || docs.length === 0) {
        setPdfUrl(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      setError('');
      try {
        const categoryOverview = computeFinancialAuditOverview(docs, settings);
        const result = await generateCategoryPdfBlob({
          categoryId: category.id,
          categoryLabel: category.label,
          overview: categoryOverview,
          settings,
        });
        if (cancelled) {
          URL.revokeObjectURL(result.blobUrl);
          return;
        }
        activeUrl = result.blobUrl;
        setPdfUrl(result.blobUrl);
        setFileName(result.fileName);
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || 'تعذر إنشاء ملف PDF لهذا القسم.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    buildPdf();
    return () => {
      cancelled = true;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [category, docs, settings]);

  if (!category) return null;

  const handleDownload = () => {
    if (!pdfUrl) return;
    const a = document.createElement('a');
    a.href = pdfUrl;
    a.download = fileName;
    a.click();
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-6 backdrop-blur-xs">
      <div className="flex h-[88vh] w-full max-w-5xl flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#133b6c] text-white">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                تقرير PDF للقسم: {category.label}
              </h3>
              <p className="text-xs text-slate-500">
                يحتوي على التواريخ وأسماء الفواتير والمزودين والمبالغ ({docs.length} مستند)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              disabled={!pdfUrl || loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#133b6c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0f2f57] disabled:opacity-40"
            >
              <Download className="h-4 w-4" />
              تنزيل PDF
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

        <div className="flex-1 bg-slate-100 p-4 flex items-center justify-center overflow-hidden">
          {loading ? (
            <div className="flex items-center gap-2 text-sm font-semibold text-[#133b6c]">
              <Loader2 className="h-5 w-5 animate-spin" />
              جاري تجهيز تقرير PDF لقسم {category.label}...
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-xs font-semibold text-rose-700">
              {error}
            </div>
          ) : docs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center max-w-md space-y-2">
              <FileText className="mx-auto h-10 w-10 text-slate-300" />
              <h4 className="text-sm font-bold text-slate-900">
                لا توجد فواتير مضافة في قسم "{category.label}" بعد
              </h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                بعد رفع وفحص الفواتير، اختر هذا القسم من زر «إضافة نتائج الفحص إلى قسم الأرشيف»
                لإدراج النتائج هنا وعرض ملف PDF الخاص بها.
              </p>
            </div>
          ) : pdfUrl ? (
            <iframe
              title={`PDF ${category.label}`}
              src={pdfUrl}
              className="h-full w-full rounded-xl border border-slate-300 bg-white shadow-sm"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
