import { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Eye,
  FileDown,
  Loader2,
  Pencil,
  RotateCcw,
  Search,
  Settings,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';
import { InvoiceEditModal } from '../components/InvoiceEditModal';
import { SettingsModal } from '../components/SettingsModal';
import { AuditStatusText } from '../components/StatusBadge';
import { AUDIT_STATUSES } from '../constants/auditConstants';
import {
  computeFinancialAuditOverview,
  translateDocTypeAr,
} from '../engine/auditEngine';
import { processDocumentFile } from '../engine/ocrProcessor';
import { exportFinancialAuditPdf } from '../exports/pdfReport';
import { useAppStore } from '../store/useAppStore';
import {
  formatCurrency,
  formatDateDdMmYyyy,
  formatField,
  formatNumber,
} from '../utils/formatters';

function isAcceptedFile(file) {
  if (
    file.type === 'application/pdf' ||
    file.type === 'image/jpeg' ||
    file.type === 'image/jpg' ||
    file.type === 'image/png'
  ) {
    return true;
  }
  return /\.(pdf|jpe?g|png)$/i.test(file.name);
}

function computeArabicPeriod(documents) {
  const dates = documents
    .map((d) => d.date)
    .filter((d) => d && /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  if (dates.length === 0) return 'جميع المستندات المستوردة';
  if (dates[0] === dates[dates.length - 1]) return formatDateDdMmYyyy(dates[0]);
  return `${formatDateDdMmYyyy(dates[0])} – ${formatDateDdMmYyyy(dates[dates.length - 1])}`;
}

function SortIcon({ field, sortField, sortDir }) {
  if (sortField !== field) return <ArrowUpDown className="h-3 w-3 opacity-50" />;
  return sortDir === 'asc' ? (
    <ArrowUp className="h-3 w-3 text-sky-200" />
  ) : (
    <ArrowDown className="h-3 w-3 text-sky-200" />
  );
}

export function AuditWorkspacePage() {
  const documents = useAppStore((s) => s.documents);
  const settings = useAppStore((s) => s.settings);
  const addDocumentWithBlob = useAppStore((s) => s.addDocumentWithBlob);
  const updateDocument = useAppStore((s) => s.updateDocument);
  const markDocumentVerified = useAppStore((s) => s.markDocumentVerified);
  const clearDuplicateFlag = useAppStore((s) => s.clearDuplicateFlag);
  const deleteDocument = useAppStore((s) => s.deleteDocument);
  const clearAllLocalData = useAppStore((s) => s.clearAllLocalData);
  const addToast = useAppStore((s) => s.addToast);

  const [dragActive, setDragActive] = useState(false);
  const [splitPdfPages, setSplitPdfPages] = useState(false);
  const [processingList, setProcessingList] = useState([]);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('UNIQUE'); // 'UNIQUE' | 'COMPLETE' | 'INCOMPLETE' | 'NEEDS REVIEW' | 'DUPLICATE' | 'ALL'
  const [sortField, setSortField] = useState('date');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [previewDoc, setPreviewDoc] = useState(null);
  const [editDoc, setEditDoc] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const fileInputRef = useRef(null);

  const currency = settings.currency || 'ر.س';
  const vatRatePct = ((settings.vatRate ?? 0.15) * 100).toFixed(0);

  const overview = useMemo(
    () => computeFinancialAuditOverview(documents, settings),
    [documents, settings]
  );

  const { uniqueDocs, duplicateDocs, diagnosticBullets, summaryCards, finalSummary } = overview;

  const displayedDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const baseList =
      viewMode === 'UNIQUE'
        ? uniqueDocs
        : viewMode === 'DUPLICATE'
        ? duplicateDocs
        : viewMode === 'ALL'
        ? documents
        : uniqueDocs.filter((d) => d.auditStatus === viewMode);

    return baseList
      .filter((d) => {
        if (!q) return true;
        const hay = [d.fileName, d.invoiceNumber, d.supplierName, d.supplierVat]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .slice()
      .sort((a, b) => {
        const dir = sortDir === 'asc' ? 1 : -1;
        if (sortField === 'totalTTC') {
          return ((Number(a.totalTTC) || 0) - (Number(b.totalTTC) || 0)) * dir;
        }
        const as = String(a[sortField] || '');
        const bs = String(b[sortField] || '');
        return as.localeCompare(bs) * dir;
      });
  }, [documents, uniqueDocs, duplicateDocs, viewMode, search, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(displayedDocs.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedDocs = displayedDocs.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (field) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const handleImportFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const valid = files.filter(isAcceptedFile);
    const skipped = files.length - valid.length;
    if (skipped > 0) {
      addToast(`تم تخطي ${skipped} ملف غير مدعوم. الصيغ المسموحة: PDF, JPG, PNG.`, 'warning');
    }
    if (valid.length === 0) return;

    const jobs = valid.map((f, i) => ({
      key: `${Date.now()}_${i}_${f.name}`,
      fileName: f.name,
      stage: 'في الانتظار',
      progress: 0,
    }));
    setProcessingList((prev) => [...prev, ...jobs]);

    let addedCount = 0;
    for (let i = 0; i < valid.length; i += 1) {
      const file = valid[i];
      const jobKey = jobs[i].key;
      try {
        const extractedItems = await processDocumentFile(
          file,
          settings,
          (stage, progress) => {
            setProcessingList((prev) =>
              prev.map((j) => (j.key === jobKey ? { ...j, stage, progress } : j))
            );
          },
          splitPdfPages
        );
        for (const item of extractedItems) {
          await addDocumentWithBlob(item, file);
          addedCount += 1;
        }
      } catch (err) {
        addToast(`تعذرت قراءة الملف "${file.name}": ${err?.message || 'ملف تالف'}`, 'error');
      } finally {
        setProcessingList((prev) => prev.filter((j) => j.key !== jobKey));
      }
    }

    if (addedCount > 0) {
      addToast(`تم استيراد ومراجعة ${addedCount} مستند تلقائياً.`, 'success');
    }
  };

  const handleExportPdf = async () => {
    if (documents.length === 0) {
      addToast('يرجى استيراد فاتورة أو إيصال واحد على الأقل قبل التصدير.', 'warning');
      return;
    }
    await exportFinancialAuditPdf({
      documents,
      overview,
      settings,
    });
    addToast('تم إنشاء وتنزيل تقرير PDF باللغة العربية.', 'success');
  };

  const periodText = computeArabicPeriod(uniqueDocs);

  return (
    <div dir="rtl" className="min-h-screen bg-slate-100 text-slate-900 pb-12">
      {/* Top Toolbar */}
      <div className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#133b6c] text-white font-bold text-sm">
              SI
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">المدقق الذكي للفواتير</div>
              <div className="text-[11px] text-slate-500">
                معالجة محلية 100% (PDF.js + Tesseract OCR) • بدون ذكاء اصطناعي أو خوادم خارجية
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <UploadCloud className="h-4 w-4 text-[#133b6c]" />
              استيراد فواتير
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Settings className="h-4 w-4 text-slate-600" />
              الإعدادات (%{vatRatePct})
            </button>

            <button
              type="button"
              onClick={() => {
                if (documents.length === 0) {
                  addToast('لا توجد ملفات مرفوعة حالياً.', 'info');
                  return;
                }
                setResetConfirmOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 shadow-xs"
            >
              <RotateCcw className="h-4 w-4" />
              Reset / حذف الكل
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#133b6c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0f2f57] shadow-xs"
            >
              <FileDown className="h-4 w-4" />
              تصدير تقرير PDF
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 pt-5 space-y-5">
        {/* Upload Dropzone Bar */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleImportFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`cursor-pointer rounded-2xl border-2 border-dashed px-6 py-5 transition-all ${
            dragActive
              ? 'border-[#133b6c] bg-sky-50'
              : 'border-slate-300 bg-white hover:border-[#133b6c]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.jpg,.jpeg,.png"
            className="hidden"
            onChange={(e) => {
              handleImportFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#133b6c]">
                <UploadCloud className="h-6 w-6" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  اسحب وأفلت ملفات الفواتير والإيصالات (PDF, JPG, PNG) أو اضغط للاختيار
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  يتم قراءة المستندات وحساب الضريبة وكشف التكرار تلقائياً وإدراج النتائج فوراً في
                  التقرير أدناه.
                </div>
              </div>
            </div>

            <label
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer shrink-0"
            >
              <input
                type="checkbox"
                checked={splitPdfPages}
                onChange={(e) => setSplitPdfPages(e.target.checked)}
                className="rounded border-slate-300 text-[#133b6c]"
              />
              فصل صفحات ملف PDF متعدد الفواتير (كل صفحة فاتورة مستقلة)
            </label>
          </div>
        </div>

        {/* Live Progress */}
        {processingList.length > 0 && (
          <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#133b6c]">
              <Loader2 className="h-4 w-4 animate-spin" />
              جاري معالجة {processingList.length} ملف محلياً...
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {processingList.map((job) => (
                <div key={job.key} className="rounded-xl bg-white border border-sky-100 p-2.5 text-xs">
                  <div className="flex justify-between gap-2 font-semibold text-slate-800">
                    <span className="truncate">{job.fileName}</span>
                    <span className="font-mono text-[#133b6c]">{job.progress}%</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      style={{ width: `${job.progress}%` }}
                      className="h-full bg-[#133b6c] transition-all"
                    />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">{job.stage}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 8 Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {[
            { label: 'إجمالي الملفات', val: summaryCards.totalImportedDocuments },
            { label: 'العمليات الفريدة', val: summaryCards.uniqueTransactions },
            { label: 'المكررة المستبعدة', val: summaryCards.duplicateDocuments, cls: 'text-purple-700' },
            { label: 'إجمالي المصاريف (TTC)', val: formatCurrency(summaryCards.totalExpensesTTC, currency) },
            { label: 'قبل الضريبة (HT)', val: formatCurrency(summaryCards.totalAmountBeforeVatHT, currency) },
            { label: `الضريبة (%${vatRatePct})`, val: formatCurrency(summaryCards.totalVAT, currency) },
            { label: 'فواتير مكتملة', val: summaryCards.completeTaxInvoices, cls: 'text-emerald-700' },
            { label: 'إيصالات ناقصة', val: summaryCards.incompleteReceipts, cls: 'text-amber-700' },
          ].map((c) => (
            <div
              key={c.label}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-2xs"
            >
              <div className="text-[11px] text-slate-500 truncate">{c.label}</div>
              <div className={`text-sm font-bold mt-1 font-mono ${c.cls || 'text-slate-900'}`}>
                {c.val}
              </div>
            </div>
          ))}
        </div>

        {/* ===================================================================== */}
        {/* MAIN REPORT SHEET (Matches the Reference PDF Layout & Styling) */}
        {/* ===================================================================== */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5 sm:p-7 space-y-6">
          {/* Report Header (Exact match to PDF top banner) */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#133b6c] pb-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#133b6c]">
                تقرير التدقيق المالي ومراجعة الفواتير
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                {settings.companyName || 'المشروع العام'} — الفترة: {periodText}
              </p>
            </div>

            <div className="text-xs text-slate-700 space-y-1 text-left">
              <div>
                عدد الملفات المرفوعة:{' '}
                <strong className="text-slate-900">{summaryCards.totalImportedDocuments} ملفاً</strong>
              </div>
              <div>
                العمليات الفعلية المعتمدة:{' '}
                <strong className="text-slate-900">
                  {summaryCards.uniqueTransactions} عملية ({summaryCards.duplicateDocuments} مكررة
                  مستبعدة)
                </strong>
              </div>
            </div>
          </div>

          {/* Section 1 Heading & Filter Controls */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#133b6c]">
                1. السجل الموحد للفواتير والوصولات الفريدة ({summaryCards.uniqueTransactions} عملية
                فعلية)
              </h2>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="بحث بالمزود أو رقم الفاتورة..."
                    className="w-52 rounded-lg border border-slate-200 pr-8 pl-2.5 py-1.5 text-xs focus:border-[#133b6c] focus:outline-none"
                  />
                </div>

                {[
                  { id: 'UNIQUE', label: `العمليات الفريدة (${uniqueDocs.length})` },
                  { id: 'COMPLETE', label: `المكتملة (${summaryCards.completeTaxInvoices})` },
                  { id: 'INCOMPLETE', label: `الناقصة (${summaryCards.incompleteReceipts})` },
                  { id: 'NEEDS REVIEW', label: `تحتاج مراجعة (${summaryCards.needsReviewCount})` },
                  { id: 'DUPLICATE', label: `المكررة المستبعدة (${duplicateDocs.length})` },
                  { id: 'ALL', label: `الكل (${documents.length})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setViewMode(tab.id);
                      setPage(1);
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      viewMode === tab.id
                        ? 'bg-[#133b6c] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}

                {documents.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setResetConfirmOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Reset / حذف الكل
                  </button>
                )}
              </div>
            </div>

            {/* Exact 9-Column Table + Actions */}
            <div className="overflow-x-auto border border-slate-300 rounded-lg">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-[#133b6c] text-white text-[11px]">
                    <th className="px-2.5 py-3 font-semibold border-l border-slate-500/40 text-center w-10">
                      #
                    </th>
                    <th className="px-3 py-3 font-semibold border-l border-slate-500/40">
                      اسم الملف / المرجع
                    </th>
                    <th className="px-3 py-3 font-semibold border-l border-slate-500/40">
                      <button
                        type="button"
                        onClick={() => toggleSort('date')}
                        className="inline-flex items-center gap-1"
                      >
                        التاريخ والوقت
                        <SortIcon field="date" sortField={sortField} sortDir={sortDir} />
                      </button>
                    </th>
                    <th className="px-3 py-3 font-semibold border-l border-slate-500/40">
                      <button
                        type="button"
                        onClick={() => toggleSort('supplierName')}
                        className="inline-flex items-center gap-1"
                      >
                        المزود (Supplier)
                        <SortIcon field="supplierName" sortField={sortField} sortDir={sortDir} />
                      </button>
                    </th>
                    <th className="px-3 py-3 font-semibold border-l border-slate-500/40">
                      الرقم الضريبي (VAT)
                    </th>
                    <th className="px-3 py-3 font-semibold border-l border-slate-500/40">
                      قبل الضريبة (HT)
                    </th>
                    <th className="px-3 py-3 font-semibold border-l border-slate-500/40">
                      الضريبة (%{vatRatePct})
                    </th>
                    <th className="px-3 py-3 font-semibold border-l border-slate-500/40">
                      <button
                        type="button"
                        onClick={() => toggleSort('totalTTC')}
                        className="inline-flex items-center gap-1"
                      >
                        المجموع (TTC)
                        <SortIcon field="totalTTC" sortField={sortField} sortDir={sortDir} />
                      </button>
                    </th>
                    <th className="px-3 py-3 font-semibold border-l border-slate-500/40">
                      <button
                        type="button"
                        onClick={() => toggleSort('auditStatus')}
                        className="inline-flex items-center gap-1"
                      >
                        طريقة الخلاص والحالة
                        <SortIcon field="auditStatus" sortField={sortField} sortDir={sortDir} />
                      </button>
                    </th>
                    <th className="px-2.5 py-3 font-semibold text-center">إجراءات</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200">
                  {paginatedDocs.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                        {documents.length === 0
                          ? 'لم يتم رفع أي فواتير بعد. اسحب الفواتير أو الإيصالات أعلاه لبدء التدقيق المالي التلقائي.'
                          : 'لا توجد مستندات مطابقة للبحث أو التصفية.'}
                      </td>
                    </tr>
                  ) : (
                    paginatedDocs.map((doc, idx) => {
                      const rowNum = (safePage - 1) * pageSize + idx + 1;
                      const isDup = doc.auditStatus === AUDIT_STATUSES.DUPLICATE;

                      return (
                        <tr
                          key={doc.id}
                          className={
                            isDup
                              ? 'bg-purple-50/70 hover:bg-purple-50'
                              : idx % 2 === 0
                              ? 'bg-white hover:bg-slate-50'
                              : 'bg-slate-50/60 hover:bg-slate-100/70'
                          }
                        >
                          <td className="px-2.5 py-2.5 text-center font-semibold text-slate-700 border-l border-slate-200">
                            {rowNum}
                          </td>

                          <td className="px-3 py-2.5 border-l border-slate-200">
                            <div className="font-bold text-slate-900 max-w-[190px] truncate" dir="ltr">
                              {doc.fileName}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {translateDocTypeAr(doc.documentType)}{' '}
                              {doc.invoiceNumber ? doc.invoiceNumber : 'بدون رقم'}
                            </div>
                            {isDup && doc.duplicateOfRef && (
                              <div className="text-[10px] font-semibold text-purple-700 mt-0.5">
                                مطابق للأصل: {doc.duplicateOfRef}
                              </div>
                            )}
                          </td>

                          <td className="px-3 py-2.5 border-l border-slate-200 whitespace-nowrap font-mono">
                            {doc.date ? (
                              <div>
                                <div className="text-slate-800">{formatDateDdMmYyyy(doc.date)}</div>
                                {doc.time && (
                                  <div className="text-[11px] text-slate-500">{doc.time}</div>
                                )}
                              </div>
                            ) : (
                              <span className="text-amber-700">غير محدد</span>
                            )}
                          </td>

                          <td className="px-3 py-2.5 border-l border-slate-200 max-w-[190px]">
                            <div className="text-slate-800 font-medium">
                              {formatField(doc.supplierName, 'غير محدد')}
                            </div>
                          </td>

                          <td className="px-3 py-2.5 border-l border-slate-200 font-mono whitespace-nowrap">
                            {doc.supplierVat ? (
                              <span className="text-slate-800">{doc.supplierVat}</span>
                            ) : (
                              <span className="text-slate-500 font-sans">غير مذكور</span>
                            )}
                          </td>

                          <td className="px-3 py-2.5 border-l border-slate-200 whitespace-nowrap font-mono">
                            {doc.amountHT !== null && doc.amountHT !== undefined ? (
                              <span className="text-slate-800">
                                {formatNumber(doc.amountHT)} {currency}
                              </span>
                            ) : (
                              <span className="text-slate-500 font-sans">غير محدد</span>
                            )}
                          </td>

                          <td className="px-3 py-2.5 border-l border-slate-200 whitespace-nowrap font-mono">
                            {doc.vatAmount !== null && doc.vatAmount !== undefined ? (
                              <span className="text-slate-800">
                                {formatNumber(doc.vatAmount)} {currency}
                              </span>
                            ) : (
                              <span className="text-slate-500 font-sans">غير محدد</span>
                            )}
                          </td>

                          <td className="px-3 py-2.5 border-l border-slate-200 whitespace-nowrap font-mono font-bold">
                            {doc.totalTTC !== null && doc.totalTTC !== undefined ? (
                              <span className={isDup ? 'line-through text-purple-700' : 'text-slate-900'}>
                                {formatNumber(doc.totalTTC)} {currency}
                              </span>
                            ) : (
                              <span className="text-rose-700 font-sans">غير محدد</span>
                            )}
                          </td>

                          <td className="px-3 py-2.5 border-l border-slate-200">
                            <div className="text-slate-800">
                              {formatField(doc.paymentMethod, 'غير محدد')}
                            </div>
                            <div className="mt-0.5">
                              <AuditStatusText doc={doc} />
                            </div>
                          </td>

                          <td className="px-2 py-2.5 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setPreviewDoc(doc)}
                                className="rounded p-1 text-slate-500 hover:bg-sky-50 hover:text-[#133b6c]"
                                title="عرض الملف الأصلي"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditDoc(doc)}
                                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                                title="تعديل"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              {doc.auditStatus !== AUDIT_STATUSES.COMPLETE && !isDup && (
                                <button
                                  type="button"
                                  onClick={() => markDocumentVerified(doc.id)}
                                  className="rounded p-1 text-emerald-600 hover:bg-emerald-50"
                                  title="اعتماد كمكتملة"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(doc)}
                                className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                                title="حذف"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>

                {/* Table Footer Totals Row (exact match to reference PDF) */}
                {documents.length > 0 && (
                  <tfoot>
                    <tr className="bg-[#e8edf5] font-bold text-slate-900 border-t-2 border-slate-300 text-xs">
                      <td colSpan={5} className="px-3 py-3 border-l border-slate-300">
                        المجموع الصافي للمصاريف الفعلية ({summaryCards.uniqueTransactions} عملية
                        فريدة بعد استبعاد التكرار)
                      </td>
                      <td className="px-3 py-3 border-l border-slate-300 font-mono whitespace-nowrap">
                        {formatNumber(summaryCards.totalAmountBeforeVatHT)} {currency}*
                      </td>
                      <td className="px-3 py-3 border-l border-slate-300 font-mono whitespace-nowrap">
                        {formatNumber(summaryCards.totalVAT)} {currency}*
                      </td>
                      <td className="px-3 py-3 border-l border-slate-300 font-mono whitespace-nowrap">
                        {formatNumber(summaryCards.totalExpensesTTC)} {currency}
                      </td>
                      <td colSpan={2} className="px-3 py-3 text-[11px] font-semibold">
                        {summaryCards.taxInvoicesCount} فواتير + {summaryCards.posReceiptsCount}{' '}
                        إيصالات
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {/* Footnote matching PDF */}
            {documents.length > 0 && (
              <p className="text-[11px] text-slate-500 leading-relaxed">
                * ملاحظة: مبالغ (HT) والضريبة (VAT) في الإجمالي تمثل الفواتير التي تتضمن تفصيل
                الضريبة فقط ({formatCurrency(finalSummary.taxInvoicesWithVatTTC, currency)})
                {finalSummary.expensesSupportedOnlyByPosReceipts > 0
                  ? `، نظراً لعدم تفصيل الضريبة في إيصالات نقاط البيع/مدى (${formatCurrency(
                      finalSummary.expensesSupportedOnlyByPosReceipts,
                      currency
                    )}).`
                  : '.'}
              </p>
            )}

            {/* Pagination */}
            {displayedDocs.length > pageSize && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <span>عرض في الصفحة:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="rounded-lg border border-slate-200 px-2 py-1 text-xs bg-white"
                  >
                    {[10, 20, 30, 50].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <span>
                    صفحة {safePage} من {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
                  >
                    السابق
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
                  >
                    التالي
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Section 2: قائمة التناقضات والملفات المكررة والوثائق الناقصة */}
          <div className="space-y-2.5 pt-2">
            <h2 className="text-base font-bold text-[#133b6c]">
              2. قائمة التناقضات والملفات المكررة والوثائق الناقصة (Discrepancies & Missing Documents)
            </h2>

            {diagnosticBullets.length === 0 ? (
              <p className="text-xs text-slate-500">
                {documents.length === 0
                  ? 'ستظهر هنا قائمة التناقضات والفواتير المكررة والنواقص فور استيراد المستندات.'
                  : 'لا توجد تناقضات أو ملفات مكررة أو نواقص في المستندات المرفوعة.'}
              </p>
            ) : (
              <ul className="list-disc pr-5 space-y-2 text-xs text-slate-800 leading-relaxed">
                {diagnosticBullets.map((item) => (
                  <li key={item.id}>
                    <strong className="text-slate-950">{item.title}</strong> {item.body}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Section 3: ملخص التدقيق والاستفسارات المطلوبة */}
          <div className="space-y-2.5 pt-2">
            <h2 className="text-base font-bold text-[#133b6c]">
              3. ملخص التدقيق والاستفسارات المطلوبة (Audit Summary)
            </h2>

            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5 text-xs text-slate-800 leading-relaxed">
              <p>
                <strong className="text-slate-950">ملخص الأرقام المعتمدة:</strong> إجمالي الوثائق
                المراجعة{' '}
                <strong>
                  {finalSummary.totalImportedFiles} ملفاً ({finalSummary.uniqueTransactions} عملية
                  فريدة + {finalSummary.duplicateFilesExcluded} مكررة)
                </strong>
                . المجموع الصافي للمصاريف{' '}
                <strong>{formatCurrency(finalSummary.totalNetExpenses, currency)}</strong> (منها{' '}
                <strong>
                  {formatCurrency(finalSummary.expensesSupportedByTaxInvoices, currency)}
                </strong>{' '}
                موثقة بفواتير ضريبية تشمل ضريبة{' '}
                <strong>{formatCurrency(finalSummary.totalVerifiedVAT, currency)}</strong>، و
                <strong>
                  {formatCurrency(finalSummary.expensesSupportedOnlyByPosReceipts, currency)}
                </strong>{' '}
                بإيصالات نقاط بيع/مدى بدون فواتير ضريبية). حالة المستندات:{' '}
                <strong>
                  {finalSummary.completeInvoicesCount} مكتملة، {finalSummary.incompleteDocumentsCount}{' '}
                  ناقصة، {finalSummary.needsReviewCount} تحتاج مراجعة
                </strong>
                .
              </p>

              {finalSummary.confirmationQuestions.length > 0 && (
                <p>
                  <strong className="text-slate-950">نقاط للتوضيح:</strong>{' '}
                  {finalSummary.confirmationQuestions
                    .map((q, idx) => `(${idx + 1}) ${q}`)
                    .join(' ')}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      <DocumentPreviewModal
        doc={previewDoc}
        currency={currency}
        onClose={() => setPreviewDoc(null)}
        onEdit={(doc) => setEditDoc(doc)}
      />

      <InvoiceEditModal
        doc={editDoc}
        vatRate={settings.vatRate ?? 0.15}
        onClose={() => setEditDoc(null)}
        onSave={updateDocument}
        onMarkVerified={markDocumentVerified}
        onClearDuplicate={clearDuplicateFlag}
      />

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="حذف المستند"
        message={`هل تريد حذف "${deleteTarget?.fileName}" نهائياً وإعادة حساب المجاميع؟`}
        confirmLabel="حذف"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          await deleteDocument(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />

      <ConfirmModal
        open={resetConfirmOpen}
        title="إعادة تعيين وحذف جميع الملفات"
        message={`هل أنت متأكد من حذف جميع الملفات المرفوعة (${documents.length} ملف) وتصفير التقرير بالكامل؟`}
        confirmLabel="نعم، حذف الكل"
        onCancel={() => setResetConfirmOpen(false)}
        onConfirm={async () => {
          await clearAllLocalData();
          setSearch('');
          setViewMode('UNIQUE');
          setPage(1);
          setResetConfirmOpen(false);
        }}
      />
    </div>
  );
}
