import { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Copy,
  Eye,
  FileDown,
  FolderCheck,
  FolderPlus,
  Loader2,
  Menu,
  Pencil,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Trash2,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import { CategoryPdfModal } from '../components/CategoryPdfModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';
import { InvoiceEditModal } from '../components/InvoiceEditModal';
import { SettingsModal } from '../components/SettingsModal';
import { AuditStatusText } from '../components/StatusBadge';
import { AUDIT_STATUSES } from '../constants/auditConstants';
import { getTeamMemberName, TEAM_MEMBERS } from '../constants/teamConstants';
import {
  computeFinancialAuditOverview,
  generateAuditMarkdownReport,
  translateDocTypeAr,
} from '../engine/auditEngine';
import { resolveGeminiApiKey } from '../engine/geminiExtractor';
import { processDocumentFile } from '../engine/ocrProcessor';
import {
  filterWorkspaceDocuments,
  getAccountingPeriod,
  getWorkspaceQualitySummary,
} from '../engine/workspaceData';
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

const ARCHIVE_CATEGORIES = [
  { id: '00_ADMIN', label: '00 - الإدارة', color: 'slate' },
  { id: '01_PURCHASES', label: '01 - المشتريات', color: 'sky' },
  { id: '02_SALES', label: '02 - المبيعات', color: 'emerald' },
  { id: '03_CREDIT_NOTES', label: '03 - إشعارات دائنة', color: 'amber' },
  { id: '04_BANK', label: '04 - البنك', color: 'indigo' },
  { id: '05_CASH_EXPENSES', label: '05 - المصاريف النقدية', color: 'orange' },
  { id: '06_TAX_VAT', label: '06 - الضريبة VAT', color: 'violet' },
  { id: '07_ZAKAT', label: '07 - الزكاة', color: 'teal' },
  { id: '08_FIXED_ASSETS', label: '08 - الأصول الثابتة', color: 'cyan' },
  { id: '09_INVENTORY', label: '09 - المخزون', color: 'lime' },
  { id: '10_PAYROLL', label: '10 - الرواتب', color: 'rose' },
  { id: '11_ACCOUNTING_EXPORTS', label: '11 - صادرات المحاسبة', color: 'blue' },
  { id: '99_EXCEPTIONS', label: '99 - الاستثناءات', color: 'red' },
];

const ARCHIVE_MONTHS = [
  ['2026-01', '01_JAN'],
  ['2026-02', '02_FEB'],
  ['2026-03', '03_MAR'],
  ['2026-04', '04_APR'],
  ['2026-05', '05_MAY'],
  ['2026-06', '06_JUN'],
  ['2026-07', '07_JUL'],
  ['2026-08', '08_AUG'],
  ['2026-09', '09_SEP'],
  ['2026-10', '10_OCT'],
  ['2026-11', '11_NOV'],
  ['2026-12', '12_DEC'],
];

export function AuditWorkspacePage() {
  const documents = useAppStore((s) => s.documents);
  const projects = useAppStore((s) => s.projects);
  const activeMemberId = useAppStore((s) => s.activeMemberId);
  const settings = useAppStore((s) => s.settings);
  const addDocumentWithBlob = useAppStore((s) => s.addDocumentWithBlob);
  const setActiveMember = useAppStore((s) => s.setActiveMember);
  const addProject = useAppStore((s) => s.addProject);
  const claimDocument = useAppStore((s) => s.claimDocument);
  const updateDocument = useAppStore((s) => s.updateDocument);
  const markDocumentVerified = useAppStore((s) => s.markDocumentVerified);
  const clearDuplicateFlag = useAppStore((s) => s.clearDuplicateFlag);
  const deleteDocument = useAppStore((s) => s.deleteDocument);
  const assignDocumentsToArchive = useAppStore((s) => s.assignDocumentsToArchive);
  const clearCurrentMemberDocuments = useAppStore((s) => s.clearCurrentMemberDocuments);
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
  const [memberFilter, setMemberFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('all');
  const [uploadProjectId, setUploadProjectId] = useState('default');
  const [periodFilter, setPeriodFilter] = useState('all');
  const [newProjectName, setNewProjectName] = useState('');

  const [previewDoc, setPreviewDoc] = useState(null);
  const [editDoc, setEditDoc] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeNav, setActiveNav] = useState('dashboard');
  const [archiveCategory, setArchiveCategory] = useState('all');
  const [archiveMonth, setArchiveMonth] = useState('all');
  const [targetArchiveCategory, setTargetArchiveCategory] = useState('01_PURCHASES');
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [lastScannedDocIds, setLastScannedDocIds] = useState([]);
  const [pdfModalCategory, setPdfModalCategory] = useState(null);

  const fileInputRef = useRef(null);

  const currency = settings.currency || 'ر.س';
  const vatRatePct = ((settings.vatRate ?? 0.15) * 100).toFixed(0);
  const geminiActive =
    (settings.extractionMode || 'auto') !== 'local' && Boolean(resolveGeminiApiKey(settings));

  const periods = useMemo(
    () => [...new Set(documents.map(getAccountingPeriod).filter(Boolean))].sort().reverse(),
    [documents]
  );
  const scopedDocs = useMemo(
    () => filterWorkspaceDocuments(documents, {
      memberId: memberFilter,
      projectId: projectFilter,
      period: periodFilter,
      archiveCategory,
      archiveMonth,
    }),
    [documents, memberFilter, projectFilter, periodFilter, archiveCategory, archiveMonth]
  );
  const overview = useMemo(
    () => computeFinancialAuditOverview(scopedDocs, settings),
    [scopedDocs, settings]
  );

  const { uniqueDocs, duplicateDocs, diagnosticBullets, summaryCards, finalSummary } = overview;
  const qualitySummary = useMemo(
    () => getWorkspaceQualitySummary(documents, projects),
    [documents, projects]
  );
  const currentMemberDocCount = documents.filter(
    (doc) => activeMemberId && doc.uploadedBy === activeMemberId
  ).length;

  const displayedDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const baseList =
      viewMode === 'UNIQUE'
        ? uniqueDocs
        : viewMode === 'DUPLICATE'
        ? duplicateDocs
        : viewMode === 'ALL'
        ? scopedDocs
        : uniqueDocs.filter((d) => d.auditStatus === viewMode);

    return baseList
      .filter((d) => {
        if (!q) return true;
        const hay = [
          d.fileName,
          d.invoiceNumber,
          d.supplierName,
          d.supplierVat,
          getTeamMemberName(d.uploadedBy),
          projects.find((project) => project.id === d.projectId)?.name,
        ]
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
        if (sortField === 'date') {
          const aKey = `${a.date || '0000-00-00'} ${a.time || '00:00'}`;
          const bKey = `${b.date || '0000-00-00'} ${b.time || '00:00'}`;
          return aKey.localeCompare(bKey) * dir;
        }
        const as = String(a[sortField] || '');
        const bs = String(b[sortField] || '');
        return as.localeCompare(bs) * dir;
      });
  }, [scopedDocs, projects, uniqueDocs, duplicateDocs, viewMode, search, sortField, sortDir]);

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
    if (!activeMemberId) {
      addToast('اختر العضو الذي يرفع هذه الملفات أولاً.', 'warning');
      return;
    }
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
    const newlyAddedIds = [];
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
          splitPdfPages,
          (warnMsg) => addToast(warnMsg, 'warning')
        );
        for (const item of extractedItems) {
          const savedDoc = await addDocumentWithBlob(
            {
              ...item,
              uploadedBy: activeMemberId,
              projectId: uploadProjectId,
              accountingPeriod: item.accountingPeriod || getAccountingPeriod(item),
              archiveCategory: archiveCategory === 'all' || archiveCategory === 'unclassified'
                ? ''
                : archiveCategory,
              archivePeriod: archiveMonth === 'all' ? '' : archiveMonth,
            },
            file
          );
          if (savedDoc?.id) newlyAddedIds.push(savedDoc.id);
          addedCount += 1;
        }
      } catch (err) {
        addToast(`تعذرت قراءة الملف "${file.name}": ${err?.message || 'ملف تالف'}`, 'error');
      } finally {
        setProcessingList((prev) => prev.filter((j) => j.key !== jobKey));
      }
    }

    if (addedCount > 0) {
      setLastScannedDocIds(newlyAddedIds);
      addToast(`تم استيراد ومراجعة ${addedCount} مستند تلقائياً.`, 'success');
    }
  };

  const handleExportPdf = async () => {
    if (scopedDocs.length === 0) {
      addToast('يرجى استيراد فاتورة أو إيصال واحد على الأقل قبل التصدير.', 'warning');
      return;
    }
    await exportFinancialAuditPdf({
      documents: scopedDocs,
      overview,
      settings,
    });
    addToast('تم إنشاء وتنزيل تقرير PDF باللغة العربية.', 'success');
  };

  const handleCopyMarkdown = async () => {
    if (scopedDocs.length === 0) {
      addToast('يرجى استيراد فاتورة أو إيصال واحد على الأقل قبل النسخ.', 'warning');
      return;
    }
    const md = generateAuditMarkdownReport({ overview, settings });
    try {
      await navigator.clipboard.writeText(md);
      addToast('تم نسخ تقرير التدقيق بصيغة Markdown إلى الحافظة.', 'success');
    } catch {
      addToast('تعذر النسخ التلقائي للحافظة.', 'warning');
    }
  };

  const periodText =
    periodFilter === 'unassigned'
      ? 'بدون فترة محددة'
      : periodFilter !== 'all'
        ? periodFilter
        : computeArabicPeriod(uniqueDocs);
  const projectText =
    projectFilter === 'all'
      ? 'جميع المجموعات'
      : projectFilter === 'unassigned'
        ? 'بلا مجموعة'
        : projects.find((project) => project.id === projectFilter)?.name || 'مجموعة غير معروفة';
  const memberText =
    memberFilter === 'all'
      ? 'جميع الأعضاء'
      : memberFilter === 'unassigned'
        ? 'غير منسوب'
        : getTeamMemberName(memberFilter);

  const handleAddProject = async (event) => {
    event.preventDefault();
    const project = await addProject(newProjectName);
    if (project) {
      setProjectFilter(project.id);
      setUploadProjectId(project.id);
      setNewProjectName('');
    }
  };

  const navigateToSection = (id, navId = id) => {
    setActiveNav(navId);
    setSidebarOpen(false);
    const archiveCategoryItem = ARCHIVE_CATEGORIES.find((category) => category.id === navId);
    if (archiveCategoryItem) {
      setArchiveCategory(archiveCategoryItem.id);
      setPage(1);
      setPdfModalCategory(archiveCategoryItem);
    } else if (navId === 'dashboard' || navId === 'documents') {
      setArchiveCategory('all');
      setPage(1);
    }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const sidebarGroups = [
    {
      label: 'التنقل الرئيسي',
      items: [
        { id: 'dashboard', label: 'لوحة التدقيق', target: 'dashboard-section' },
        { id: 'documents', label: 'سجل المستندات', target: 'invoice-register' },
        { id: 'discrepancies', label: 'التناقضات والمكررات', target: 'discrepancies-section' },
        { id: 'audit-summary', label: 'ملخص التدقيق', target: 'audit-summary-section' },
      ],
    },
    {
      label: 'هيكل أرشيف 2026',
      items: [
        { id: '00_ADMIN', label: '00 - الإدارة', target: 'archive-browser' },
        { id: '01_PURCHASES', label: '01 - المشتريات', target: 'archive-browser' },
        { id: '02_SALES', label: '02 - المبيعات', target: 'archive-browser' },
        { id: '03_CREDIT_NOTES', label: '03 - إشعارات دائنة', target: 'archive-browser' },
        { id: '04_BANK', label: '04 - البنك', target: 'archive-browser' },
        { id: '05_CASH_EXPENSES', label: '05 - المصاريف النقدية', target: 'archive-browser' },
        { id: '06_TAX_VAT', label: '06 - الضريبة VAT', target: 'archive-browser' },
        { id: '07_ZAKAT', label: '07 - الزكاة', target: 'archive-browser' },
        { id: '08_FIXED_ASSETS', label: '08 - الأصول الثابتة', target: 'archive-browser' },
        { id: '09_INVENTORY', label: '09 - المخزون', target: 'archive-browser' },
        { id: '10_PAYROLL', label: '10 - الرواتب', target: 'archive-browser' },
        { id: '11_ACCOUNTING_EXPORTS', label: '11 - صادرات المحاسبة', target: 'archive-browser' },
        { id: '99_EXCEPTIONS', label: '99 - الاستثناءات', target: 'archive-browser' },
      ],
    },
  ];

  return (
    <div dir="rtl" className="min-h-screen bg-slate-100 text-slate-900 pb-12">
      {/* Top Toolbar */}
      <div className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
              aria-label="فتح القائمة الجانبية"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#133b6c] text-white font-bold text-sm">
              SI
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">المدقق الذكي للفواتير</div>
              <div className="text-[11px] text-slate-500">
                {geminiActive
                  ? `استخراج ذكي عبر ${settings.geminiModel || 'gemini-3.5-flash-lite'} + تدقيق حسابي آلي`
                  : 'المعالج المحلي (PDF.js + Tesseract OCR) • أضف مفتاح Gemini من الإعدادات'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                geminiActive
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                  : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {geminiActive ? 'Gemini AI مفعّل' : 'تفعيل Gemini AI'}
            </button>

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
                if (!activeMemberId) {
                  addToast('اختر عضواً من الفريق أولاً.', 'warning');
                  return;
                }
                if (currentMemberDocCount === 0) {
                  addToast('لا توجد ملفات مرفوعة للعضو الحالي.', 'info');
                  return;
                }
                setResetConfirmOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 shadow-xs"
            >
              <RotateCcw className="h-4 w-4" />
              حذف ملفاتي
            </button>

            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Copy className="h-4 w-4 text-slate-600" />
              نسخ Markdown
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

      {sidebarOpen && (
        <button
          type="button"
          aria-label="إغلاق القائمة الجانبية"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/30 lg:hidden"
        />
      )}

      <div className="mx-auto max-w-[1440px] px-3 sm:px-5 pt-4 pb-10 flex items-start gap-4">
        <aside
          className={`fixed lg:sticky top-0 lg:top-[73px] right-0 lg:right-auto z-50 lg:z-20 h-screen lg:h-[calc(100vh-89px)] w-[278px] lg:w-[240px] shrink-0 overflow-y-auto border-l border-slate-200 bg-white shadow-2xl lg:shadow-sm transition-transform duration-200 ${
            sidebarOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
          }`}
        >
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
            <span className="text-sm font-bold text-slate-900">القائمة الجانبية</span>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              aria-label="إغلاق القائمة"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-3 space-y-4">
            {sidebarGroups.map((group) => (
              <div key={group.label}>
                <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = activeNav === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigateToSection(item.target, item.id)}
                        className={`w-full rounded-lg px-3 py-2 text-right text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#133b6c] text-white shadow-sm'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        <main className="min-w-0 flex-1 space-y-5" id="dashboard-section">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-xs font-semibold text-slate-700">
              العضو الحالي (لإسناد الملفات)
              <select
                value={activeMemberId}
                onChange={(event) => setActiveMember(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">اختر العضو</option>
                {TEAM_MEMBERS.map((member) => (
                  <option key={member.id} value={member.id}>{member.name}</option>
                ))}
              </select>
            </label>

            <label className="text-xs font-semibold text-slate-700">
              تصفية حسب العضو
              <select
                value={memberFilter}
                onChange={(event) => { setMemberFilter(event.target.value); setPage(1); }}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="all">جميع الأعضاء</option>
                <option value="unassigned">غير منسوبة</option>
                {TEAM_MEMBERS.map((member) => (
                  <option key={member.id} value={member.id}>{member.name}</option>
                ))}
              </select>
            </label>

            <label className="text-xs font-semibold text-slate-700">
              مساحة المجموعة
              <select
                value={projectFilter}
                onChange={(event) => { setProjectFilter(event.target.value); setPage(1); }}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="all">جميع المجموعات</option>
                <option value="unassigned">بلا مجموعة</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>{project.name}</option>
                ))}
              </select>
            </label>

            <label className="text-xs font-semibold text-slate-700">
              فترة المحاسبة (شهر)
              <select
                value={periodFilter}
                onChange={(event) => { setPeriodFilter(event.target.value); setPage(1); }}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="all">جميع الفترات</option>
                <option value="unassigned">بدون فترة</option>
                {periods.map((period) => <option key={period} value={period}>{period}</option>)}
              </select>
            </label>

            <label className="text-xs font-semibold text-slate-700">
              مجموعة رفع الملفات
              <select
                value={uploadProjectId}
                onChange={(event) => setUploadProjectId(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>{project.name}</option>
                ))}
              </select>
            </label>
          </div>

          <form onSubmit={handleAddProject} className="flex flex-wrap items-center gap-2">
            <FolderPlus className="h-4 w-4 text-[#133b6c]" />
            <input
              value={newProjectName}
              onChange={(event) => setNewProjectName(event.target.value)}
              placeholder="اسم مساحة مجموعة جديدة"
              className="min-w-56 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"
              aria-label="اسم المجموعة الجديدة"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#133b6c] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0f2f57]"
            >
              إنشاء مجموعة
            </button>
            <span className="text-[11px] text-slate-500">
              يتم توزيع الملفات حسب تاريخ الفاتورة، ويمكن تغيير الفترة عند تعديلها.
            </span>
          </form>

          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
            <Users className="ml-1 inline h-3.5 w-3.5 align-text-bottom" />
            الملفات والعضويات محفوظة محلياً في هذا المتصفح. اختيار العضو ينظم الإسناد ويقيّد أزرار التعديل داخل الواجهة، لكنه ليس تسجيل دخول ولا يوفر حماية أمنية أو مزامنة بين الأجهزة.
          </p>
        </section>

        <section className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4">
          <h2 className="text-sm font-bold text-slate-900">مراجعة جودة البيانات الموجودة</h2>
          <p className="mt-1 text-[11px] text-slate-600">
            تُحسب هذه المؤشرات من جميع السجلات المحلية؛ لا تُنسب السجلات القديمة لعضو تلقائياً ولا تُحذف التكرارات.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4 lg:grid-cols-8">
            {[
              ['السجلات', qualitySummary.total],
              ['تكرارات', qualitySummary.duplicates],
              ['بلا عضو', qualitySummary.unassignedMember],
              ['بلا مجموعة', qualitySummary.unassignedGroup],
              ['بلا فترة', qualitySummary.unassignedPeriod],
              ['بلا رقم فاتورة', qualitySummary.missingInvoiceNumber],
              ['بلا تاريخ', qualitySummary.missingDate],
              ['بلا مزود / إجمالي', qualitySummary.missingSupplier + qualitySummary.missingTotal],
            ].map(([label, count]) => (
              <div key={label} className="rounded-lg border border-white bg-white px-3 py-2">
                <div className="text-slate-500">{label}</div>
                <div className="mt-0.5 font-bold text-slate-900">{count}</div>
              </div>
            ))}
          </div>
        </section>

        <section
          id="archive-browser"
          className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">أرشيف الفواتير والمستندات 2026</h2>
              <p className="mt-1 text-[11px] text-slate-500">
                اختر القسم والشهر، ثم ارفع المستندات وسندرجها في هذا القسم محلياً.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={archiveCategory === 'all'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#133b6c] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0f2f57] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              رفع إلى القسم المحدد
            </button>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="text-xs font-semibold text-slate-700">
              قسم الأرشيف
              <select
                value={archiveCategory}
                onChange={(event) => {
                  setArchiveCategory(event.target.value);
                  setPage(1);
                }}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="all">جميع أقسام الأرشيف</option>
                <option value="unclassified">غير مصنف</option>
                {ARCHIVE_CATEGORIES.map((category) => (
                  <option key={category.id} value={category.id}>{category.label}</option>
                ))}
              </select>
            </label>

            <label className="text-xs font-semibold text-slate-700">
              شهر 2026
              <select
                value={archiveMonth}
                onChange={(event) => {
                  setArchiveMonth(event.target.value);
                  setPage(1);
                }}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="all">جميع الأشهر</option>
                {ARCHIVE_MONTHS.map(([month, folder]) => (
                  <option key={month} value={month}>{folder} / {month}</option>
                ))}
              </select>
            </label>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <div className="text-slate-500">الموقع المنطقي للمستندات</div>
              <div className="mt-1 break-all font-mono text-[11px] font-semibold text-slate-800" dir="ltr">
                Saudi_Invoice_Archive_2026/
                {archiveCategory === 'all'
                  ? 'SELECT_CATEGORY'
                  : `${archiveCategory}/2026/${
                      archiveMonth === 'all'
                        ? 'SELECT_MONTH'
                        : ARCHIVE_MONTHS.find(([month]) => month === archiveMonth)?.[1] || 'SELECT_MONTH'
                    }`}
              </div>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {ARCHIVE_CATEGORIES.map((category) => {
              const count = documents.filter((doc) => {
                if (doc.archiveCategory !== category.id) return false;
                return archiveMonth === 'all' ||
                  doc.archivePeriod === archiveMonth ||
                  getAccountingPeriod(doc) === archiveMonth;
              }).length;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => {
                    setArchiveCategory(category.id);
                    setActiveNav(category.id);
                    setPage(1);
                    setPdfModalCategory(category);
                  }}
                  className={`rounded-lg border px-3 py-2 text-right text-[11px] font-semibold transition-colors ${
                    archiveCategory === category.id
                      ? 'border-[#133b6c] bg-sky-50 text-[#133b6c]'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:bg-sky-50'
                  }`}
                >
                  <span className="block">{category.label}</span>
                  <span className="mt-1 block font-mono text-slate-400">
                    {count} مستند • عرض PDF
                  </span>
                </button>
              );
            })}
          </div>
        </section>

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

        {/* Post-scan Archive Assignment Bar */}
        {documents.length > 0 && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-emerald-950">
              <FolderCheck className="h-4 w-4 text-emerald-700 shrink-0" />
              <span>
                {selectedDocIds.length > 0
                  ? `تم تحديد ${selectedDocIds.length} فاتورة لإضافتها إلى الأرشيف:`
                  : lastScannedDocIds.length > 0
                  ? `تم فحص ${lastScannedDocIds.length} فاتورة جديدة — أضف نتائج الفحص إلى أحد أقسام الأرشيف:`
                  : `أضف الفواتير الظاهرة (${displayedDocs.length}) إلى أحد أقسام الأرشيف:`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={targetArchiveCategory}
                onChange={(e) => setTargetArchiveCategory(e.target.value)}
                className="rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-[#133b6c] focus:outline-none"
              >
                {ARCHIVE_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={async () => {
                  const targetIds =
                    selectedDocIds.length > 0
                      ? selectedDocIds
                      : lastScannedDocIds.length > 0
                      ? lastScannedDocIds
                      : displayedDocs.map((d) => d.id);
                  if (targetIds.length === 0) {
                    addToast('لا توجد فواتير لإضافتها.', 'warning');
                    return;
                  }
                  const catObj = ARCHIVE_CATEGORIES.find((c) => c.id === targetArchiveCategory);
                  await assignDocumentsToArchive(
                    targetIds,
                    targetArchiveCategory,
                    catObj?.label || targetArchiveCategory,
                    archiveMonth === 'all' ? '' : archiveMonth
                  );
                  setSelectedDocIds([]);
                  setLastScannedDocIds([]);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 shadow-xs"
              >
                <FolderCheck className="h-3.5 w-3.5" />
                إضافة نتائج الفحص إلى القسم
              </button>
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
                {settings.companyName || 'المشروع العام'} — المجموعة: {projectText} — العضو: {memberText} — الفترة: {periodText}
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
          <div id="invoice-register" className="scroll-mt-24 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#133b6c]">
                1. جدول مراجعة الوثائق والفواتير ({summaryCards.uniqueTransactions} عملية فعلية)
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
                  { id: 'ALL', label: `الكل (${scopedDocs.length})` },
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

                {currentMemberDocCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setResetConfirmOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    حذف ملفاتي
                  </button>
                )}
              </div>
            </div>

            {/* Exact 9-Column Table + Actions */}
            <div className="overflow-x-auto border border-slate-300 rounded-lg">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-[#133b6c] text-white text-[11px]">
                    <th className="px-2 py-3 font-semibold border-l border-slate-500/40 text-center w-9">
                      <input
                        type="checkbox"
                        aria-label="تحديد الكل"
                        checked={
                          paginatedDocs.length > 0 &&
                          paginatedDocs.every((d) => selectedDocIds.includes(d.id))
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedDocIds((prev) =>
                              Array.from(new Set([...prev, ...paginatedDocs.map((d) => d.id)]))
                            );
                          } else {
                            const pageIds = new Set(paginatedDocs.map((d) => d.id));
                            setSelectedDocIds((prev) => prev.filter((id) => !pageIds.has(id)));
                          }
                        }}
                        className="rounded border-slate-300"
                      />
                    </th>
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
                        المزود
                        <SortIcon field="supplierName" sortField={sortField} sortDir={sortDir} />
                      </button>
                    </th>
                    <th className="px-3 py-3 font-semibold border-l border-slate-500/40">
                      الرقم الضريبي
                    </th>
                    <th className="px-3 py-3 font-semibold border-l border-slate-500/40">
                      المبلغ قبل الضريبة (HT)
                    </th>
                    <th className="px-3 py-3 font-semibold border-l border-slate-500/40">
                      الضريبة ({vatRatePct}% VAT)
                    </th>
                    <th className="px-3 py-3 font-semibold border-l border-slate-500/40">
                      <button
                        type="button"
                        onClick={() => toggleSort('totalTTC')}
                        className="inline-flex items-center gap-1"
                      >
                        المجموع الكلي (TTC)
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
                      <td colSpan={11} className="px-4 py-12 text-center text-slate-400">
                        {scopedDocs.length === 0
                          ? 'لم يتم رفع أي فواتير بعد. اسحب الفواتير أو الإيصالات أعلاه لبدء التدقيق المالي التلقائي.'
                          : 'لا توجد مستندات مطابقة للبحث أو التصفية.'}
                      </td>
                    </tr>
                  ) : (
                    paginatedDocs.map((doc, idx) => {
                      const rowNum = (safePage - 1) * pageSize + idx + 1;
                      const isDup = doc.auditStatus === AUDIT_STATUSES.DUPLICATE;
                      const canManage = Boolean(activeMemberId && doc.uploadedBy === activeMemberId);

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
                          <td className="px-2 py-2.5 text-center border-l border-slate-200">
                            <input
                              type="checkbox"
                              aria-label={`تحديد ${doc.fileName}`}
                              checked={selectedDocIds.includes(doc.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedDocIds((prev) => [...prev, doc.id]);
                                } else {
                                  setSelectedDocIds((prev) => prev.filter((id) => id !== doc.id));
                                }
                              }}
                              className="rounded border-slate-300 text-[#133b6c]"
                            />
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-semibold text-slate-700 border-l border-slate-200">
                            {rowNum}
                          </td>

                          <td className="px-3 py-2.5 border-l border-slate-200">
                            <div className="font-bold text-slate-900 max-w-[190px] truncate" dir="ltr">
                              {doc.fileName}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {translateDocTypeAr(doc.documentType)}{' '}
                              {doc.invoiceNumber
                                ? doc.invoiceNumber
                                : doc.approvalCode
                                ? `موافقة ${doc.approvalCode}`
                                : 'بدون رقم'}
                            </div>
                            <div className="mt-1 text-[10px] text-slate-500">
                              {getTeamMemberName(doc.uploadedBy)} ·{' '}
                              {projects.find((project) => project.id === doc.projectId)?.name || 'بلا مجموعة'} ·{' '}
                              {getAccountingPeriod(doc) || 'بلا فترة'}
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
                              {!doc.uploadedBy && activeMemberId && (
                                <button
                                  type="button"
                                  onClick={() => claimDocument(doc.id)}
                                  className="rounded px-1.5 py-1 text-[10px] font-semibold text-sky-700 hover:bg-sky-50"
                                  title="إسناد المستند القديم إلى العضو الحالي"
                                >
                                  إسناد لي
                                </button>
                              )}
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => setEditDoc(doc)}
                                  className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                                  title="تعديل"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {canManage && doc.auditStatus !== AUDIT_STATUSES.COMPLETE && !isDup && (
                                <button
                                  type="button"
                                  onClick={() => markDocumentVerified(doc.id)}
                                  className="rounded p-1 text-emerald-600 hover:bg-emerald-50"
                                  title="اعتماد كمكتملة"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(doc)}
                                  className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                                  title="حذف"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>

                {/* Table Footer Totals Row (exact match to reference PDF) */}
                {scopedDocs.length > 0 && (
                  <tfoot>
                    <tr className="bg-[#e8edf5] font-bold text-slate-900 border-t-2 border-slate-300 text-xs">
                      <td colSpan={6} className="px-3 py-3 border-l border-slate-300">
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
            {scopedDocs.length > 0 && (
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

          {/* Section 2: قائمة التناقضات والوثائق الناقصة */}
          <div id="discrepancies-section" className="scroll-mt-24 space-y-2.5 pt-2">
            <h2 className="text-base font-bold text-[#133b6c]">
              2. قائمة التناقضات والوثائق الناقصة (Discrepancies & Missing Documents)
            </h2>

            {diagnosticBullets.length === 0 ? (
              <p className="text-xs text-slate-500">
                {scopedDocs.length === 0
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

          {/* Section 3: ملخص التدقيق */}
          <div id="audit-summary-section" className="scroll-mt-24 space-y-2.5 pt-2">
            <h2 className="text-base font-bold text-[#133b6c]">
              3. ملخص التدقيق (Audit Summary)
            </h2>

            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5 text-xs text-slate-800 leading-relaxed">
              <p>
                <strong className="text-slate-950">ملخص الأرقام المعتمدة:</strong> إجمالي الوثائق
                المراجعة{' '}
                <strong>
                  {finalSummary.totalImportedFiles} ملفاً ({finalSummary.uniqueTransactions} عملية
                  فريدة + {finalSummary.duplicateFilesExcluded} مكررة)
                </strong>
                . إجمالي المصروفات الكلي (TTC){' '}
                <strong>{formatCurrency(finalSummary.totalNetExpenses, currency)}</strong> (منها{' '}
                <strong>
                  {formatCurrency(finalSummary.expensesSupportedByTaxInvoices, currency)}
                </strong>{' '}
                موثقة بفواتير ضريبية تشمل ضريبة مؤكدة{' '}
                <strong>{formatCurrency(finalSummary.totalVerifiedVAT, currency)}</strong>، و
                <strong>
                  {formatCurrency(finalSummary.expensesSupportedOnlyByPosReceipts, currency)}
                </strong>{' '}
                بإيصالات نقاط بيع فقط غير مؤهلة لاسترداد الضريبة). حالة المستندات:{' '}
                <strong>
                  {finalSummary.completeInvoicesCount} مكتملة، {finalSummary.incompleteDocumentsCount}{' '}
                  ناقصة، {finalSummary.needsReviewCount} تحتاج مراجعة
                </strong>
                .
              </p>

              <p>
                <strong className="text-slate-950">حالة الاكتمال:</strong>{' '}
                {finalSummary.completionStatus}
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
        </main>
      </div>

      <DocumentPreviewModal
        doc={previewDoc}
        currency={currency}
        onClose={() => setPreviewDoc(null)}
        onEdit={
          activeMemberId && previewDoc?.uploadedBy === activeMemberId
            ? (doc) => setEditDoc(doc)
            : undefined
        }
      />

      <InvoiceEditModal
        doc={editDoc}
        projects={projects}
        vatRate={settings.vatRate ?? 0.15}
        onClose={() => setEditDoc(null)}
        onSave={updateDocument}
        onMarkVerified={markDocumentVerified}
        onClearDuplicate={clearDuplicateFlag}
      />

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <CategoryPdfModal
        category={pdfModalCategory}
        docs={
          pdfModalCategory
            ? documents.filter((d) => {
                if (d.archiveCategory !== pdfModalCategory.id) return false;
                return (
                  archiveMonth === 'all' ||
                  d.archivePeriod === archiveMonth ||
                  getAccountingPeriod(d) === archiveMonth
                );
              })
            : []
        }
        settings={settings}
        onClose={() => setPdfModalCategory(null)}
      />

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
        title="حذف ملفات العضو الحالي"
        message={`هل تريد حذف جميع الملفات المرفوعة بواسطة ${getTeamMemberName(activeMemberId)} (${currentMemberDocCount} ملف)؟ تبقى ملفات بقية الأعضاء محفوظة.`}
        confirmLabel="نعم، حذف ملفاتي"
        onCancel={() => setResetConfirmOpen(false)}
        onConfirm={async () => {
          await clearCurrentMemberDocuments();
          setSearch('');
          setViewMode('UNIQUE');
          setPage(1);
          setResetConfirmOpen(false);
        }}
      />
    </div>
  );
}
