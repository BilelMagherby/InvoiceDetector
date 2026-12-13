import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  Eye,
  FileCheck2,
  FileDown,
  FileSpreadsheet,
  FolderCheck,
  FolderOpen,
  Layers,
  Loader2,
  Menu,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  UploadCloud,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {
  ASSET_TAG_CATEGORY_ID,
  buildArchiveFolderPath,
  buildStandardArchiveFileName,
  getArchiveFolderMeta,
  getDocumentRetention,
  OFFICIAL_ARCHIVE_FOLDERS,
  WORKFLOW_STAGES_GUIDE,
} from '../constants/archivePolicy';
import { AssetTagStudio } from '../components/AssetTagStudio';
import { CategoryPdfModal } from '../components/CategoryPdfModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';
import { InvoiceEditModal } from '../components/InvoiceEditModal';
import { SettingsModal } from '../components/SettingsModal';
import { AuditStatusText } from '../components/StatusBadge';
import { AUDIT_STATUSES, DEFAULT_ESTABLISHMENT_VAT } from '../constants/auditConstants';
import { getTeamMemberName } from '../constants/teamConstants';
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
} from '../engine/workspaceData';
import {
  downloadDocumentWithStandardName,
  downloadOriginalDocumentFile,
  exportArchiveIndexExcel,
} from '../exports/indexExport';
import { exportFinancialAuditPdf, exportHumanResourcesPdf } from '../exports/pdfReport';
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
    file.type === 'image/png' ||
    file.type === 'image/webp'
  ) {
    return true;
  }
  return /\.(pdf|jpe?g|png|webp)$/i.test(file.name);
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

const ARCHIVE_CATEGORIES = OFFICIAL_ARCHIVE_FOLDERS;
const CURRENT_YEAR = String(new Date().getFullYear());

const ARCHIVE_MONTHS = [
  ['01', '01 - يناير'],
  ['02', '02 - فبراير'],
  ['03', '03 - مارس'],
  ['04', '04 - أبريل'],
  ['05', '05 - مايو'],
  ['06', '06 - يونيو'],
  ['07', '07 - يوليو'],
  ['08', '08 - أغسطس'],
  ['09', '09 - سبتمبر'],
  ['10', '10 - أكتوبر'],
  ['11', '11 - نوفمبر'],
  ['12', '12 - ديسمبر'],
];

export function AuditWorkspacePage() {
  const documents = useAppStore((s) => s.documents);
  const projects = useAppStore((s) => s.projects);
  const companies = useAppStore((s) => s.companies);
  const activeMemberId = useAppStore((s) => s.activeMemberId);
  const settings = useAppStore((s) => s.settings);
  const addDocumentsBatch = useAppStore((s) => s.addDocumentsBatch);
  const setActiveMember = useAppStore((s) => s.setActiveMember);
  const addCompanyProject = useAppStore((s) => s.addCompanyProject);
  const claimDocument = useAppStore((s) => s.claimDocument);
  const claimAllUnassignedDocuments = useAppStore((s) => s.claimAllUnassignedDocuments);
  const updateDocument = useAppStore((s) => s.updateDocument);
  const markDocumentVerified = useAppStore((s) => s.markDocumentVerified);
  const clearDuplicateFlag = useAppStore((s) => s.clearDuplicateFlag);
  const deleteDocument = useAppStore((s) => s.deleteDocument);
  const assignDocumentsToArchive = useAppStore((s) => s.assignDocumentsToArchive);
  const autoClassifyArchiveDocuments = useAppStore((s) => s.autoClassifyArchiveDocuments);
  const clearCurrentMemberDocuments = useAppStore((s) => s.clearCurrentMemberDocuments);
  const addToast = useAppStore((s) => s.addToast);

  const [dragActive, setDragActive] = useState(false);
  const [splitPdfPages, setSplitPdfPages] = useState(false);
  const [processingList, setProcessingList] = useState([]);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('UNIQUE');
  const [sortField, setSortField] = useState('date');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [previewDoc, setPreviewDoc] = useState(null);
  const [editDoc, setEditDoc] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeNav, setActiveNav] = useState('dashboard');
  const [archiveYear, setArchiveYear] = useState(CURRENT_YEAR);
  const [archiveCategory, setArchiveCategory] = useState('all');
  const [archiveMonth, setArchiveMonth] = useState('all');
  const [targetArchiveCategory, setTargetArchiveCategory] = useState('02_فواتير_المشتريات');
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [lastScannedDocIds, setLastScannedDocIds] = useState([]);
  const [pdfModalCategory, setPdfModalCategory] = useState(null);

  const fileInputRef = useRef(null);
  const uploadTargetCategoryRef = useRef('');
  const [addingProject, setAddingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [archiveNavOpen, setArchiveNavOpen] = useState(false);
  const [hrRecords, setHrRecords] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('hr_records_v1') || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [hrForm, setHrForm] = useState({
    residenceNumber: '',
    contractNumber: '',
    nationality: '',
    fullName: '',
    qiwaRegistered: 'نعم',
    saudiSocialInsurance: 'نعم',
    contractType: 'عامل',
  });

  const currency = settings.currency || 'ر.س';
  const vatRatePct = ((settings.vatRate ?? 0.15) * 100).toFixed(0);
  const geminiActive =
    (settings.extractionMode || 'auto') !== 'local' && Boolean(resolveGeminiApiKey(settings));

  const archivePeriodFilter =
    archiveMonth === 'all' ? 'all' : `${archiveYear}-${archiveMonth}`;

  const effectiveSettings = useMemo(
    () => ({
      ...settings,
      companyName: activeMemberId
        ? getTeamMemberName(activeMemberId)
        : settings.companyName,
    }),
    [settings, activeMemberId]
  );

  // Isolate every project/company so switching "الشركة النشطة (للعمل عليها)" switches all files & operations
  const companyDocs = useMemo(
    () =>
      filterWorkspaceDocuments(documents, {
        memberId: activeMemberId || 'unassigned',
      }),
    [documents, activeMemberId]
  );

  const unassignedDocsCount = useMemo(
    () => documents.filter((doc) => !doc.uploadedBy).length,
    [documents]
  );

  const availableArchiveYears = useMemo(() => {
    const yearsFromDocs = companyDocs
      .map((d) => (getAccountingPeriod(d) || d.archivePeriod || '').slice(0, 4))
      .filter((y) => /^\d{4}$/.test(y));
    return Array.from(new Set([CURRENT_YEAR, '2026', '2025', ...yearsFromDocs]))
      .sort()
      .reverse();
  }, [companyDocs]);

  const selectedFolderMeta = useMemo(
    () => ARCHIVE_CATEGORIES.find((category) => category.id === activeNav) || null,
    [activeNav]
  );

  const scopedDocs = useMemo(
    () =>
      filterWorkspaceDocuments(
        companyDocs.filter((d) =>
          selectedFolderMeta ? true : d.archiveCategory !== ASSET_TAG_CATEGORY_ID
        ),
        {
          archiveCategory,
          archiveMonth: archivePeriodFilter,
        }
      ),
    [companyDocs, selectedFolderMeta, archiveCategory, archivePeriodFilter]
  );

  const assetTagDocs = useMemo(
    () => companyDocs.filter((d) => d.archiveCategory === ASSET_TAG_CATEGORY_ID),
    [companyDocs]
  );

  const nonAssetTagDocs = useMemo(
    () => companyDocs.filter((d) => d.archiveCategory !== ASSET_TAG_CATEGORY_ID),
    [companyDocs]
  );

  const overview = useMemo(
    () => computeFinancialAuditOverview(scopedDocs, effectiveSettings),
    [scopedDocs, effectiveSettings]
  );

  const { uniqueDocs, duplicateDocs, diagnosticBullets, summaryCards, finalSummary } = overview;
  const currentMemberDocCount = activeMemberId ? companyDocs.length : 0;

  const handleSelectCompany = (nextMemberId) => {
    setActiveMember(nextMemberId);
    setSelectedDocIds([]);
    setLastScannedDocIds([]);
    setSearch('');
    setViewMode('UNIQUE');
    setPage(1);
  };

  const handleCreateProject = (event) => {
    if (event) event.preventDefault();
    const created = addCompanyProject(newProjectName);
    if (created) {
      setNewProjectName('');
      setAddingProject(false);
      setSelectedDocIds([]);
      setLastScannedDocIds([]);
      setSearch('');
      setViewMode('UNIQUE');
      setPage(1);
    }
  };

  const displayedDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const baseList =
      viewMode === 'UNIQUE'
        ? uniqueDocs
        : viewMode === 'DUPLICATE'
        ? duplicateDocs
        : viewMode === 'ALL'
        ? scopedDocs.filter((d) => !d.archiveOnly)
        : uniqueDocs.filter((d) => d.auditStatus === viewMode);

    return baseList
      .filter((d) => {
        if (!q) return true;
        const hay = [
          d.fileName,
          d.invoiceNumber,
          d.supplierName,
          d.supplierVat,
          d.journalEntryNumber,
          d.poNumber,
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

  const archivedFolderDocs = useMemo(() => {
    if (!selectedFolderMeta) return [];
    const q = search.trim().toLowerCase();
    return scopedDocs
      .filter((d) => {
        if (!q) return true;
        const hay = [d.fileName, d.supplierName, getTeamMemberName(d.uploadedBy)]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .slice()
      .sort((a, b) => (b.createdAt || b.date || '').localeCompare(a.createdAt || a.date || ''));
  }, [selectedFolderMeta, scopedDocs, search]);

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

  const handleSaveDesignedAssetTag = async ({ blob, fileName, tagData }) => {
    if (!activeMemberId) {
      addToast('اختر الشركة التي تعمل عليها أولاً من القائمة الجانبية.', 'warning');
      return;
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    const docDate =
      /^\d{4}-\d{2}-\d{2}$/.test(String(tagData.acquisitionDate || '').trim())
        ? tagData.acquisitionDate.trim()
        : todayIso;
    const saved = await addDocumentsBatch([
      {
        fileBlob: blob,
        docInput: {
          uploadedBy: activeMemberId,
          projectId: projects[0]?.id || 'default',
          fileName,
          fileType: 'image/png',
          fileSize: blob?.size || 0,
          date: docDate,
          accountingPeriod: docDate.slice(0, 7),
          archiveCategory: ASSET_TAG_CATEGORY_ID,
          archiveOnly: true,
          assetTagData: tagData,
          documentType: 'Asset Tag',
          description: tagData.description || tagData.assetCode || '',
          extractionMethod: 'بطاقة أصل مصممة',
          amountHT: null,
          vatAmount: null,
          totalTTC: null,
        },
      },
    ]);
    if (saved.length > 0) {
      addToast(`تم حفظ بطاقة الأصل "${fileName}" في سجل الشركة بنجاح.`, 'success');
    }
  };

  const openUploadPicker = (targetCategory = '') => {
    if (!activeMemberId) {
      addToast('اختر الشركة النشطة من القائمة الجانبية أو مربع الرفع أولاً لبدء رفع الملفات.', 'warning');
      return;
    }
    uploadTargetCategoryRef.current = targetCategory;
    fileInputRef.current?.click();
  };

  const handleImportFiles = async (fileList, explicitCategory = '') => {
    const resolvedCategory =
      explicitCategory ||
      uploadTargetCategoryRef.current ||
      (archiveCategory === 'all' || archiveCategory === 'unclassified' ? '' : archiveCategory);
    uploadTargetCategoryRef.current = '';

    if (!activeMemberId) {
      addToast('اختر الشركة التي تعمل عليها أولاً من القائمة الجانبية.', 'warning');
      return;
    }
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const valid = files.filter(isAcceptedFile);
    const skipped = files.length - valid.length;
    if (skipped > 0) {
      addToast(`تم تخطي ${skipped} ملف غير مدعوم. الصيغ المسموحة: PDF, JPG, PNG, WEBP.`, 'warning');
    }
    if (valid.length === 0) return;

    // The 12 sections inside "الأرشيف المالي" only upload and save files directly without OCR or calculations
    const isArchiveOnlyUpload = Boolean(explicitCategory || (resolvedCategory && selectedFolderMeta));
    if (isArchiveOnlyUpload && resolvedCategory) {
      const todayIso = new Date().toISOString().slice(0, 10);
      const selectedArchivePeriod = archiveMonth === 'all' ? '' : `${archiveYear}-${archiveMonth}`;
      const directEntries = valid.map((file) => {
        const fileDate =
          file.lastModified && Number.isFinite(file.lastModified)
            ? new Date(file.lastModified).toISOString().slice(0, 10)
            : todayIso;
        return {
          fileBlob: file,
          docInput: {
            uploadedBy: activeMemberId,
            projectId: projects[0]?.id || 'default',
            fileName: file.name,
            fileType: file.type || 'application/pdf',
            fileSize: file.size || 0,
            date: fileDate,
            accountingPeriod: selectedArchivePeriod || fileDate.slice(0, 7),
            archiveCategory: resolvedCategory,
            archivePeriod: selectedArchivePeriod,
            archiveOnly: true,
            documentType: 'Archived Document',
            extractionMethod: 'حفظ مباشر في الأرشيف',
            amountHT: null,
            vatAmount: null,
            totalTTC: null,
            supplierName: '',
            supplierVat: '',
            invoiceNumber: '',
          },
        };
      });
      const savedDocs = await addDocumentsBatch(directEntries);
      addToast(`تم رفع وحفظ ${savedDocs.length} ملف في القسم بنجاح.`, 'success');
      return;
    }

    const jobs = valid.map((f, i) => ({
      key: `${Date.now()}_${i}_${f.name}`,
      fileName: f.name,
      stage: 'في الانتظار',
      progress: 0,
    }));
    setProcessingList((prev) => [...prev, ...jobs]);

    const extractedEntries = [];
    let nextIndex = 0;
    const workerCount = Math.min(3, valid.length);

    const runWorker = async () => {
      while (nextIndex < valid.length) {
        const i = nextIndex;
        nextIndex += 1;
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
            extractedEntries.push({
              fileBlob: file,
              docInput: {
                ...item,
                uploadedBy: activeMemberId,
                projectId: projects[0]?.id || 'default',
                accountingPeriod: item.accountingPeriod || getAccountingPeriod(item),
                archiveCategory: resolvedCategory,
                archivePeriod: archiveMonth === 'all' ? '' : `${archiveYear}-${archiveMonth}`,
              },
            });
          }
        } catch (err) {
          addToast(`تعذرت قراءة الملف "${file.name}": ${err?.message || 'ملف تالف'}`, 'error');
        } finally {
          setProcessingList((prev) => prev.filter((j) => j.key !== jobKey));
        }
      }
    };

    await Promise.all(Array.from({ length: workerCount }, runWorker));

    if (extractedEntries.length > 0) {
      const savedDocs = await addDocumentsBatch(extractedEntries);
      const newlyAddedIds = savedDocs.map((d) => d.id);
      setLastScannedDocIds(newlyAddedIds);
      addToast(`تم استيراد ومراجعة ${savedDocs.length} مستند تلقائياً.`, 'success');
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
      settings: effectiveSettings,
    });
    addToast('تم إنشاء وتنزيل تقرير PDF باللغة العربية.', 'success');
  };

  const handleExportExcel = () => {
    if (scopedDocs.length === 0) {
      addToast('يرجى استيراد فاتورة أو إيصال واحد على الأقل قبل تصدير الفهرس.', 'warning');
      return;
    }
    exportArchiveIndexExcel({
      documents: scopedDocs,
      settings: effectiveSettings,
      folderLabel: archiveCategory === 'all' ? '' : archiveCategory,
    });
    addToast('تم تصدير الفهرس الإلكتروني وسجل المتابعة بصيغة Excel.', 'success');
  };

  const handleCopyMarkdown = async () => {
    if (scopedDocs.length === 0) {
      addToast('يرجى استيراد فاتورة أو إيصال واحد على الأقل قبل النسخ.', 'warning');
      return;
    }
    const md = generateAuditMarkdownReport({ overview, settings: effectiveSettings });
    try {
      await navigator.clipboard.writeText(md);
      addToast('تم نسخ تقرير التدقيق بصيغة Markdown إلى الحافظة.', 'success');
    } catch {
      addToast('تعذر النسخ التلقائي للحافظة.', 'warning');
    }
  };

  const periodText = computeArabicPeriod(uniqueDocs);
  const activeCompanyText = activeMemberId
    ? getTeamMemberName(activeMemberId)
    : 'ملفات غير منسوبة لشركة';
  const activeHrRecords = useMemo(
    () => hrRecords.filter((record) => record.companyId === (activeMemberId || '__unassigned')),
    [hrRecords, activeMemberId]
  );

  const updateHrField = (field, value) => {
    setHrForm((current) => ({ ...current, [field]: value }));
  };

  const saveHrRecord = (event) => {
    event.preventDefault();
    if (!hrForm.residenceNumber.trim() || !hrForm.contractNumber.trim() || !hrForm.fullName.trim()) {
      addToast('يرجى إدخال رقم الإقامة ورقم العقد والإسم واللقب.', 'warning');
      return;
    }

    const record = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `hr-${Date.now()}`,
      companyId: activeMemberId || '__unassigned',
      ...Object.fromEntries(
        Object.entries(hrForm).map(([key, value]) => [key, String(value).trim()])
      ),
      createdAt: new Date().toISOString(),
    };
    const nextRecords = [record, ...hrRecords];
    setHrRecords(nextRecords);
    localStorage.setItem('hr_records_v1', JSON.stringify(nextRecords));
    setHrForm({
      residenceNumber: '',
      contractNumber: '',
      nationality: '',
      fullName: '',
      qiwaRegistered: 'نعم',
      saudiSocialInsurance: 'نعم',
      contractType: 'عامل',
    });
    addToast('تمت إضافة بيانات الموظف بنجاح.', 'success');
  };

  const deleteHrRecord = (recordId) => {
    const nextRecords = hrRecords.filter((record) => record.id !== recordId);
    setHrRecords(nextRecords);
    localStorage.setItem('hr_records_v1', JSON.stringify(nextRecords));
    addToast('تم حذف سجل الموارد البشرية.', 'success');
  };

  const downloadHrPdf = async () => {
    if (activeHrRecords.length === 0) {
      addToast('أضف موظفاً واحداً على الأقل قبل تنزيل تقرير PDF.', 'warning');
      return;
    }
    try {
      await exportHumanResourcesPdf({
        records: activeHrRecords,
        companyName: activeCompanyText,
      });
      addToast('تم تنزيل تقرير الموارد البشرية بصيغة PDF.', 'success');
    } catch (error) {
      addToast(`تعذر إنشاء ملف PDF: ${error.message}`, 'error');
    }
  };

  const navigateToSection = (_id, navId = _id) => {
    setActiveNav(navId);
    setSidebarOpen(false);
    setPage(1);
    setSearch('');
    const archiveCategoryItem = ARCHIVE_CATEGORIES.find((category) => category.id === navId);
    if (archiveCategoryItem) {
      setArchiveCategory(archiveCategoryItem.id);
    } else if (
      navId === 'dashboard' ||
      navId === 'documents' ||
      navId === 'discrepancies' ||
      navId === 'asset-tag' ||
      navId === 'human-resources'
    ) {
      setArchiveCategory('all');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const mainNavItems = [
    { id: 'dashboard', label: 'لوحة التدقيق والتقارير', target: 'dashboard-section', icon: BarChart3 },
    { id: 'documents', label: 'سجل المتابعة والفواتير', target: 'invoice-register', icon: Receipt },
    { id: 'discrepancies', label: 'التناقضات والمكررات', target: 'discrepancies-section', icon: AlertTriangle },
    { id: 'asset-tag', label: 'بطاقة الأصول والباركود', target: 'asset-tag-section', icon: Tag },
    { id: 'human-resources', label: 'الموارد البشرية', target: 'human-resources-section', icon: Users },
  ];

  const renderUploadDropzone = (targetFolder = null) => (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragActive(false);
        handleImportFiles(e.dataTransfer.files, targetFolder?.id || '');
      }}
      onClick={() => openUploadPicker(targetFolder?.id || '')}
      className={`group cursor-pointer rounded-2xl border-2 border-dashed px-6 py-6 transition-all ${
        dragActive
          ? 'border-[#0f294a] bg-sky-50/70'
          : 'border-slate-300/90 bg-gradient-to-l from-slate-50/80 via-white to-sky-50/30 hover:border-[#0f294a]/60 hover:bg-sky-50/30'
      }`}
    >
      <div className="flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0f294a] text-white shadow-md shadow-sky-950/15 group-hover:scale-105 transition-transform">
            <UploadCloud className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm sm:text-base font-bold text-slate-900">
                {targetFolder
                  ? `اسحب وأفلت الفواتير أو الملفات (PDF, JPG, PNG, WEBP) أو اضغط للرفع والحفظ في «${targetFolder.shortLabel}»`
                  : 'اسحب وأفلت عدة ملفات للفواتير والإيصالات (PDF, JPG, PNG) أو اضغط للاستيراد'}
              </span>
              {targetFolder && (
                <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[10.5px] font-bold text-[#0f294a]">
                  {targetFolder.label}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {targetFolder
                ? 'حفظ مباشر وسريع للملفات داخل هذا القسم بدون قراءة آلية أو حسابات ضريبية.'
                : 'يمكنك تحديد أو سحب عدة ملفات معاً دفعة واحدة — قراءة مباشرة، تدقيق ضريبي آلي، وتوليد التسمية القياسية تلقائياً.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
          {!activeMemberId && (
            <div className="flex items-center gap-1.5">
              <select
                value={activeMemberId}
                onChange={(e) => handleSelectCompany(e.target.value)}
                aria-label="اختر الشركة للرفع"
                className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 focus:border-[#0f294a] focus:outline-none"
              >
                <option value="">اختر الشركة أولاً...</option>
                {companies.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setAddingProject(true)}
                aria-label="إضافة مشروع جديد"
                title="إضافة مشروع جديد"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#0f294a]/25 bg-[#0f294a] text-white hover:bg-[#173b69] shadow-2xs transition-colors"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          )}
          {!targetFolder && (
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer shadow-2xs hover:bg-slate-50">
              <input
                type="checkbox"
                checked={splitPdfPages}
                onChange={(e) => setSplitPdfPages(e.target.checked)}
                className="rounded border-slate-300 text-[#0f294a]"
              />
              فصل صفحات PDF متعدد الفواتير
            </label>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div dir="rtl" className="min-h-screen bg-[#f3f6fa] text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="إغلاق القائمة الجانبية"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Executive Deep-Navy Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 right-0 z-50 lg:z-30 h-screen w-[276px] shrink-0 bg-[#0b1e36] text-slate-100 flex flex-col border-l border-slate-800/80 shadow-2xl lg:shadow-none transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-[#1e5ba6] text-white font-extrabold text-sm shadow-lg shadow-sky-950/50">
              SIA
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-tight text-white">
                المدقق الذكي
              </div>
              <div className="text-[11px] text-sky-300/80 font-medium">
                ZATCA &amp; Zakat Audit Suite
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="إغلاق القائمة"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Active Company Workspace Selector */}
        <div className="px-4 py-3.5 border-b border-white/10 bg-white/[0.03]">
          <div className="flex items-center justify-between text-[11px] text-sky-200/80 mb-1.5 font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-sky-400" />
              الشركة النشطة (للعمل عليها)
            </span>
            {activeMemberId && (
              <span className="font-mono text-[10px] rounded-full bg-emerald-500/20 text-emerald-300 px-2 py-0.5">
                {currentMemberDocCount} ملف
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <select
              value={activeMemberId}
              onChange={(event) => handleSelectCompany(event.target.value)}
              aria-label="اختر الشركة النشطة"
              className="flex-1 min-w-0 rounded-xl border border-white/15 bg-[#112a4b] px-3 py-2 text-xs font-semibold text-white focus:border-sky-400 focus:outline-none"
            >
              <option value="">— اختر الشركة للعمل عليها —</option>
              {companies.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setAddingProject((prev) => !prev)}
              aria-label="إضافة مشروع جديد"
              title="إضافة مشروع جديد"
              className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/20 text-sky-200 hover:bg-sky-500/35 hover:text-white transition-colors"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          {addingProject && (
            <form onSubmit={handleCreateProject} className="mt-2 flex items-center gap-1.5">
              <input
                type="text"
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setAddingProject(false);
                    setNewProjectName('');
                  }
                }}
                placeholder="اسم المشروع / الشركة الجديدة..."
                autoFocus
                className="flex-1 min-w-0 rounded-lg border border-sky-400/40 bg-[#0b1e36] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-400 focus:border-sky-300 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-sky-500 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-sky-400 transition-colors shrink-0"
              >
                إضافة
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddingProject(false);
                  setNewProjectName('');
                }}
                aria-label="إلغاء إضافة المشروع"
                className="rounded-lg border border-white/15 px-1.5 py-1.5 text-slate-300 hover:bg-white/10 hover:text-white shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </form>
          )}
        </div>

        {/* Scrollable Navigation + 12 Folders */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          <div>
            <div className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              التنقل الرئيسي
            </div>
            <div className="space-y-1">
              {mainNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateToSection(item.target, item.id)}
                    className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-right text-xs font-semibold transition-all ${
                      active
                        ? 'bg-gradient-to-l from-sky-500/25 to-sky-400/10 text-white ring-1 ring-sky-400/30 shadow-xs'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-sky-300' : 'text-slate-400'}`} />
                    <span className="truncate flex-1">{item.label}</span>
                    {item.id === 'asset-tag' && assetTagDocs.length > 0 && (
                      <span className="font-mono text-[10px] rounded-full bg-white/10 text-sky-200 px-1.5 py-0.5 shrink-0">
                        {assetTagDocs.length}
                      </span>
                    )}
                  </button>
                );
              })}

              {/* Collapsible General Section: الأرشيف المالي */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setArchiveNavOpen((prev) => !prev)}
                  aria-expanded={archiveNavOpen}
                  className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-right text-xs font-semibold transition-all ${
                    selectedFolderMeta || archiveNavOpen
                      ? 'bg-gradient-to-l from-sky-500/20 to-sky-400/10 text-white ring-1 ring-sky-400/25'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <FolderOpen
                      className={`h-4 w-4 shrink-0 ${
                        selectedFolderMeta || archiveNavOpen ? 'text-sky-300' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">الأرشيف المالي</span>
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200 ${
                      archiveNavOpen ? 'rotate-180 text-sky-300' : ''
                    }`}
                  />
                </button>

                {archiveNavOpen && (
                  <div className="mt-1 mr-3 pr-2 border-r border-white/10 space-y-0.5">
                    {ARCHIVE_CATEGORIES.map((category) => {
                      const active = activeNav === category.id;
                      const folderCount = companyDocs.filter(
                        (d) => d.archiveCategory === category.id
                      ).length;
                      return (
                        <button
                          key={category.id}
                          type="button"
                          onClick={() => navigateToSection(category.id, category.id)}
                          className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-right text-[11.5px] font-medium transition-all ${
                            active
                              ? 'bg-sky-500/25 text-white ring-1 ring-sky-400/30 font-bold'
                              : 'text-slate-300 hover:bg-white/5 hover:text-white'
                          }`}
                        >
                          <span className="truncate">{category.shortLabel}</span>
                          <span
                            className={`font-mono text-[10px] rounded-full px-1.5 py-0.5 shrink-0 ${
                              active
                                ? 'bg-sky-400/25 text-sky-100'
                                : 'bg-white/5 text-slate-400'
                            }`}
                          >
                            {folderCount}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar Footer */}
        <div className="border-t border-white/10 px-4 py-3 text-[10.5px] text-slate-400 leading-relaxed">
          <div className="flex items-center justify-between font-semibold text-slate-300 mb-0.5">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              تخزين محلي آمن
            </span>
            <span className="font-mono text-[10px] text-slate-500">IndexedDB</span>
          </div>
          اختر الشركة لتنظيم الفواتير والأرشفة والنسخ الاحتياطي.
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Executive Header */}
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
          <div className="mx-auto max-w-[1440px] px-4 sm:px-7 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                aria-label="فتح القائمة الجانبية"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base sm:text-lg font-extrabold text-slate-900">
                    مركز التدقيق المالي والأرشفة الرقمية
                  </h1>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ring-1 ring-inset ${
                      geminiActive
                        ? 'bg-indigo-50 text-indigo-700 ring-indigo-600/20'
                        : 'bg-amber-50 text-amber-800 ring-amber-600/20'
                    }`}
                  >
                    <Sparkles className="h-3 w-3" />
                    {geminiActive
                      ? `Gemini (${settings.geminiModel || 'gemini-3.5-flash-lite'})`
                      : 'المعالج المحلي OCR'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  المنشأة: <strong className="text-slate-700">{effectiveSettings.companyName || 'المشروع العام'}</strong> · ضريبة القيمة المضافة <span className="font-mono">%{vatRatePct}</span> · التوافق مع ZATCA والزكاة
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  openUploadPicker(
                    selectedFolderMeta?.id ||
                      (activeNav === 'asset-tag' ? ASSET_TAG_CATEGORY_ID : '')
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f294a] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#173b69] shadow-sm transition-colors"
              >
                <UploadCloud className="h-4 w-4" />
                استيراد فواتير
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
              >
                <FileSpreadsheet className="h-4 w-4" />
                الفهرس Excel
              </button>

              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <FileDown className="h-4 w-4 text-[#0f294a]" />
                تقرير PDF
              </button>

              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                title="نسخ التقرير بصيغة Markdown"
              >
                <Copy className="h-4 w-4 text-slate-500" />
                نسخ MD
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                title="إعدادات التدقيق ومفتاح Gemini"
              >
                <Settings className="h-4 w-4 text-slate-600" />
                <span className="hidden sm:inline">الإعدادات</span>
              </button>

              {currentMemberDocCount > 0 && (
                <button
                  type="button"
                  onClick={() => setResetConfirmOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
                  title="حذف ملفات الشركة الحالية"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">حذف ملفات الشركة</span>
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] px-4 sm:px-7 py-6 space-y-6" id="dashboard-section">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.jpg,.jpeg,.png,.webp"
            className="hidden"
            onChange={(e) => {
              handleImportFiles(e.target.files);
              e.target.value = '';
            }}
          />

          {/* Live OCR/AI Progress Cards (visible across all views during import) */}
          {processingList.length > 0 && (
            <div className="rounded-2xl border border-sky-200 bg-sky-50/80 p-4 space-y-2.5 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0f294a]">
                <Loader2 className="h-4 w-4 animate-spin" />
                جاري قراءة وتدقيق {processingList.length} ملف...
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {processingList.map((job) => (
                  <div key={job.key} className="rounded-xl bg-white border border-sky-100 p-3 text-xs shadow-2xs">
                    <div className="flex justify-between gap-2 font-bold text-slate-800">
                      <span className="truncate">{job.fileName}</span>
                      <span className="font-mono text-[#0f294a]">{job.progress}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        style={{ width: `${job.progress}%` }}
                        className="h-full bg-[#0f294a] transition-all"
                      />
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">{job.stage}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeNav === 'dashboard' && (
            <>
          {/* Primary Executive KPI Strip */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-900/5 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-slate-500">إجمالي المصروفات المعتمدة (TTC)</span>
                  <div className="mt-2 text-2xl font-extrabold text-slate-900 font-mono tracking-tight">
                    {formatCurrency(summaryCards.totalExpensesTTC, currency)}
                  </div>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-[#0f294a]">
                  <Receipt className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>موثقة بضريبة: <strong className="text-slate-800 font-mono">{formatCurrency(finalSummary.expensesSupportedByTaxInvoices, currency)}</strong></span>
                <span className="text-amber-700 font-mono">{formatCurrency(finalSummary.expensesSupportedOnlyByPosReceipts, currency)} POS</span>
              </div>
            </div>

            <div className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-900/5 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-slate-500">ضريبة القيمة المضافة المؤكدة (%{vatRatePct})</span>
                  <div className="mt-2 text-2xl font-extrabold text-emerald-700 font-mono tracking-tight">
                    {formatCurrency(summaryCards.totalVAT, currency)}
                  </div>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <ShieldCheck className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>قبل الضريبة (HT): <strong className="text-slate-800 font-mono">{formatCurrency(summaryCards.totalAmountBeforeVatHT, currency)}</strong></span>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">قابلة للاسترداد</span>
              </div>
            </div>

            <div className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-900/5 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-slate-500">حالة الامتثال والوثائق</span>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-extrabold text-slate-900 font-mono">
                      {summaryCards.completeTaxInvoices}
                    </span>
                    <span className="text-xs font-semibold text-emerald-700">فاتورة مكتملة</span>
                  </div>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  <FileCheck2 className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
                <span className="text-amber-700 font-semibold">إيصالات ناقصة: <span className="font-mono">{summaryCards.incompleteReceipts}</span></span>
                <span className="text-rose-700 font-semibold">مراجعة: <span className="font-mono">{summaryCards.needsReviewCount}</span></span>
              </div>
            </div>

            <div className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-900/5 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-slate-500">العمليات الفريدة والمكررات</span>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-extrabold text-slate-900 font-mono">
                      {summaryCards.uniqueTransactions}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      من أصل {summaryCards.totalImportedDocuments} ملف
                    </span>
                  </div>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50 text-purple-700">
                  <Layers className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
                <span className="text-purple-700 font-semibold">مكررة مستبعدة: <span className="font-mono">{summaryCards.duplicateDocuments}</span></span>
                <span className="text-slate-500 font-mono">{summaryCards.taxInvoicesCount} فواتير + {summaryCards.posReceiptsCount} إيصالات</span>
              </div>
            </div>
          </section>

          {/* Hero Dropzone + 5-Stage Pipeline Stepper */}
          <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-900/5 space-y-5">
            {renderUploadDropzone(null)}

            {/* 5-Stage Official Archiving Pipeline */}
            <div className="pt-1">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-bold text-slate-700">
                  مسار الأرشفة النظامي (5 مراحل)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {WORKFLOW_STAGES_GUIDE.map((stage) => {
                    const stageMetric =
                    stage.step === 1
                      ? `${nonAssetTagDocs.length} مستلم`
                      : stage.step === 2
                      ? `${nonAssetTagDocs.filter((d) => d.auditStatus === AUDIT_STATUSES.COMPLETE).length} مكتمل`
                      : stage.step === 3
                      ? `${nonAssetTagDocs.length} مسمّى قياسياً`
                      : stage.step === 4
                      ? `${nonAssetTagDocs.filter((d) => Boolean(d.archiveCategory)).length} مصنّف`
                      : `${nonAssetTagDocs.filter((d) => Boolean(d.journalEntryNumber)).length} مقيد`;
                  return (
                    <div
                      key={stage.step}
                      className="relative rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 hover:bg-white hover:shadow-xs transition-all"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0f294a] text-[10px] font-bold text-white">
                          {stage.step}
                        </span>
                        <span className="font-mono text-[10.5px] font-bold text-emerald-700">
                          {stageMetric}
                        </span>
                      </div>
                      <div className="mt-1.5 text-xs font-bold text-slate-900">{stage.title}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500 leading-snug line-clamp-2">
                        {stage.detail}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Legacy Unassigned Files Notice & Active Company Isolation Banner */}
          {activeMemberId && unassignedDocsCount > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="text-amber-950 font-semibold">
                يوجد <strong className="font-mono">{unassignedDocsCount}</strong> ملف سابق غير منسوب لأي شركة. يمكنك ضمّها جميعاً إلى شركة{' '}
                <strong>{activeCompanyText}</strong> أو تركها منفصلة.
              </div>
              <button
                type="button"
                onClick={claimAllUnassignedDocuments}
                className="rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-amber-700 shadow-2xs transition-colors"
              >
                نقل الملفات غير المصنفة إلى {activeCompanyText}
              </button>
            </div>
          )}

          {/* Post-scan Archive Assignment Bar */}
          {nonAssetTagDocs.length > 0 && (activeNav === 'dashboard' || activeNav === 'documents') && (
            <section className="rounded-2xl border border-emerald-200/90 bg-gradient-to-l from-emerald-50 to-white px-5 py-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs font-semibold text-emerald-950">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white shrink-0">
                  <FolderCheck className="h-4 w-4" />
                </div>
                <span>
                  {selectedDocIds.length > 0
                    ? `تم تحديد ${selectedDocIds.length} مستند جاهز للأرشفة:`
                    : lastScannedDocIds.length > 0
                    ? `تم فحص ${lastScannedDocIds.length} مستند جديد — وجّه النتائج إلى مجلد الأرشيف المناسب:`
                    : `تصنيف وأرشفة الفواتير الظاهرة (${displayedDocs.length}):`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={targetArchiveCategory}
                  onChange={(e) => setTargetArchiveCategory(e.target.value)}
                  className="rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#0f294a] focus:outline-none"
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
                      archiveMonth === 'all' ? '' : `${archiveYear}-${archiveMonth}`
                    );
                    setSelectedDocIds([]);
                    setLastScannedDocIds([]);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 shadow-xs transition-colors"
                >
                  <FolderCheck className="h-3.5 w-3.5" />
                  ترحيل إلى المجلد
                </button>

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
                      addToast('لا توجد فواتير لتصنيفها.', 'warning');
                      return;
                    }
                    await autoClassifyArchiveDocuments(targetIds);
                    setSelectedDocIds([]);
                    setLastScannedDocIds([]);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-white px-3.5 py-2 text-xs font-bold text-[#0f294a] hover:bg-sky-50 transition-colors"
                  title="توزيع المشتريات وإيصالات المصروفات وإثباتات السداد والإشعارات تلقائياً"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  توزيع ذكي تلقائي
                </button>
              </div>
            </section>
          )}

          {activeNav === 'dashboard' && (
            <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-900/5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 text-xs">
                <div className="font-extrabold text-sm text-[#0f294a]">
                  الحالة التنفيذية للتدقيق: <span className="font-semibold text-slate-700">{finalSummary.completionStatus}</span>
                </div>
                <p className="text-slate-500">
                  استخدم القائمة الجانبية للتنقل بين لوحة التدقيق، سجل المتابعة والفواتير، والتناقضات والمكررات.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigateToSection('invoice-register', 'documents')}
                  className="rounded-xl bg-[#0f294a] px-4 py-2 text-xs font-bold text-white hover:bg-[#173b69] transition-colors"
                >
                  عرض سجل الفواتير ({summaryCards.uniqueTransactions})
                </button>
                <button
                  type="button"
                  onClick={() => navigateToSection('discrepancies-section', 'discrepancies')}
                  className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100 transition-colors"
                >
                  التناقضات ({diagnosticBullets.length})
                </button>
                <button
                  type="button"
                  onClick={() => navigateToSection('asset-tag-section', 'asset-tag')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-bold text-[#084089] hover:bg-sky-100 transition-colors"
                >
                  <Tag className="h-3.5 w-3.5" />
                  إنشاء بطاقة أصل (PDF / PNG)
                </button>
              </div>
            </section>
          )}
            </>
          )}

          {activeNav === 'asset-tag' && (
            <AssetTagStudio
              activeMemberId={activeMemberId}
              activeCompanyName={activeMemberId ? getTeamMemberName(activeMemberId) : ''}
              savedDocs={assetTagDocs}
              onSaveTagFile={handleSaveDesignedAssetTag}
              onUploadFiles={(files) => handleImportFiles(files, ASSET_TAG_CATEGORY_ID)}
              onPreviewDoc={setPreviewDoc}
              onDeleteDoc={setDeleteTarget}
              onToast={addToast}
            />
          )}

          {activeNav === 'human-resources' && (
            <div id="human-resources-section" className="space-y-5">
              <section className="rounded-2xl bg-white p-5 sm:p-7 shadow-xs ring-1 ring-slate-900/5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0f294a] text-white">
                      <Users className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-extrabold text-[#0f294a]">الموارد البشرية</h2>
                      <p className="mt-1 text-xs text-slate-500">
                        بيانات الموظفين والعقود المسجلة لدى {activeCompanyText}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-[#0f294a] ring-1 ring-sky-200">
                      {activeHrRecords.length} موظف
                    </span>
                    <button
                      type="button"
                      onClick={downloadHrPdf}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition-colors"
                    >
                      <Download className="h-4 w-4" />
                      تنزيل النموذج PDF
                    </button>
                  </div>
                </div>

                <form onSubmit={saveHrRecord} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  <label className="space-y-1.5 sm:col-span-2 xl:col-span-1">
                    <span className="text-xs font-bold text-slate-700">الإسم واللقب</span>
                    <input
                      type="text"
                      value={hrForm.fullName}
                      onChange={(event) => updateHrField('fullName', event.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0f294a] focus:outline-none"
                      placeholder="أدخل الإسم واللقب"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-bold text-slate-700">رقم الإقامة</span>
                    <input
                      type="text"
                      value={hrForm.residenceNumber}
                      onChange={(event) => updateHrField('residenceNumber', event.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0f294a] focus:outline-none"
                      placeholder="أدخل رقم الإقامة"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-bold text-slate-700">رقم العقد</span>
                    <input
                      type="text"
                      value={hrForm.contractNumber}
                      onChange={(event) => updateHrField('contractNumber', event.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0f294a] focus:outline-none"
                      placeholder="أدخل رقم العقد"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-bold text-slate-700">الجنسية</span>
                    <input
                      type="text"
                      value={hrForm.nationality}
                      onChange={(event) => updateHrField('nationality', event.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0f294a] focus:outline-none"
                      placeholder="أدخل الجنسية"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-bold text-slate-700">مسجل في منصة قوى؟</span>
                    <select
                      value={hrForm.qiwaRegistered}
                      onChange={(event) => updateHrField('qiwaRegistered', event.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#0f294a] focus:outline-none"
                    >
                      <option value="نعم">نعم</option>
                      <option value="لا">لا</option>
                    </select>
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-bold text-slate-700">ضمان إجتماعي في السعودية؟</span>
                    <select
                      value={hrForm.saudiSocialInsurance}
                      onChange={(event) => updateHrField('saudiSocialInsurance', event.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#0f294a] focus:outline-none"
                    >
                      <option value="نعم">نعم</option>
                      <option value="لا">لا</option>
                    </select>
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-bold text-slate-700">نوع العقد</span>
                    <select
                      value={hrForm.contractType}
                      onChange={(event) => updateHrField('contractType', event.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#0f294a] focus:outline-none"
                    >
                      <option value="متدرب">متدرب</option>
                      <option value="عامل">عامل</option>
                    </select>
                  </label>
                  <div className="flex items-end sm:col-span-2 xl:col-span-3">
                    <button
                      type="submit"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0f294a] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#173b69] transition-colors sm:w-auto"
                    >
                      <Plus className="h-4 w-4" />
                      إضافة الموظف
                    </button>
                  </div>
                </form>
              </section>

              <section className="overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ring-slate-900/5">
                <div className="border-b border-slate-200 px-5 py-4">
                  <h3 className="text-sm font-extrabold text-slate-900">سجل الموظفين</h3>
                </div>
                {activeHrRecords.length === 0 ? (
                  <div className="px-5 py-10 text-center text-sm text-slate-500">
                    لا توجد بيانات موظفين بعد. أضف أول موظف من النموذج أعلاه.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[900px] text-right text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-4 py-3 font-bold">الإسم واللقب</th>
                          <th className="px-4 py-3 font-bold">رقم الإقامة</th>
                          <th className="px-4 py-3 font-bold">رقم العقد</th>
                          <th className="px-4 py-3 font-bold">الجنسية</th>
                          <th className="px-4 py-3 font-bold">قوى</th>
                          <th className="px-4 py-3 font-bold">الضمان الاجتماعي</th>
                          <th className="px-4 py-3 font-bold">نوع العقد</th>
                          <th className="px-4 py-3 font-bold">إجراء</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeHrRecords.map((record) => (
                          <tr key={record.id} className="hover:bg-slate-50/60">
                            <td className="px-4 py-3 font-bold text-slate-900">{record.fullName}</td>
                            <td className="px-4 py-3 font-mono">{record.residenceNumber}</td>
                            <td className="px-4 py-3 font-mono">{record.contractNumber}</td>
                            <td className="px-4 py-3">{record.nationality || '—'}</td>
                            <td className="px-4 py-3">{record.qiwaRegistered}</td>
                            <td className="px-4 py-3">{record.saudiSocialInsurance}</td>
                            <td className="px-4 py-3">
                              <span className="rounded-full bg-sky-50 px-2 py-1 font-bold text-[#0f294a]">
                                {record.contractType}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => deleteHrRecord(record.id)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                                aria-label={`حذف ${record.fullName}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Dedicated Simple Archive Section View (upload & save only, no tax/audit calculations) */}
          {selectedFolderMeta && (
            <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-900/5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0f294a] font-mono text-sm font-extrabold text-white">
                    {selectedFolderMeta.code}
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                      {selectedFolderMeta.shortLabel}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {selectedFolderMeta.description} · حفظ مباشر للملفات في الأرشيف المالي ({archivedFolderDocs.length} ملف محفوظ)
                    </p>
                    <div className="mt-1.5 font-mono text-[11px] font-bold text-[#0f294a]" dir="ltr">
                      {buildArchiveFolderPath(
                        {
                          archiveCategory: selectedFolderMeta.id,
                          accountingPeriod: `${archiveYear}-${archiveMonth === 'all' ? '00' : archiveMonth}`,
                        },
                        effectiveSettings
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openUploadPicker(selectedFolderMeta.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f294a] px-4 py-2 text-xs font-bold text-white hover:bg-[#173b69] shadow-xs"
                  >
                    <UploadCloud className="h-3.5 w-3.5" />
                    رفع وحفظ ملفات
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfModalCategory(selectedFolderMeta)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-bold text-[#0f294a] hover:bg-sky-100"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    عرض وتنزيل PDF للقسم
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100">
                <label className="text-xs font-semibold text-slate-600">
                  السنة المالية
                  <select
                    value={archiveYear}
                    onChange={(event) => {
                      setArchiveYear(event.target.value);
                      setPage(1);
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs font-semibold"
                  >
                    {availableArchiveYears.map((yr) => (
                      <option key={yr} value={yr}>{yr}</option>
                    ))}
                  </select>
                </label>

                <label className="text-xs font-semibold text-slate-600">
                  الشهر
                  <select
                    value={archiveMonth}
                    onChange={(event) => {
                      setArchiveMonth(event.target.value);
                      setPage(1);
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="all">جميع الأشهر</option>
                    {ARCHIVE_MONTHS.map(([month, label]) => (
                      <option key={month} value={month}>{label} ({archiveYear}-{month})</option>
                    ))}
                  </select>
                </label>

                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2 flex flex-col justify-center">
                  <div className="text-[11px] text-slate-500">الملفات المحفوظة في القسم</div>
                  <div className="mt-0.5 text-sm font-extrabold font-mono text-[#0f294a]">
                    {archivedFolderDocs.length} ملف
                  </div>
                </div>
              </div>

              {/* Direct Multi-File Upload & Save Zone (no OCR or calculations) */}
              {renderUploadDropzone(selectedFolderMeta)}

              {/* Saved Files List for this Section */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    الملفات المحفوظة في «{selectedFolderMeta.shortLabel}» ({archivedFolderDocs.length})
                  </h3>
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute right-3 top-2.5" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="بحث باسم الملف..."
                      className="w-56 rounded-xl border border-slate-200 bg-slate-50 pr-8 pl-3 py-1.5 text-xs focus:bg-white focus:border-[#0f294a] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-right border-collapse">
                    <thead>
                      <tr className="bg-[#0f294a] text-white text-[11px] font-bold">
                        <th className="px-3 py-2.5 border-l border-white/15 text-center w-12">#</th>
                        <th className="px-3 py-2.5 border-l border-white/15">اسم الملف المحفوظ</th>
                        <th className="px-3 py-2.5 border-l border-white/15">الشركة / المشروع</th>
                        <th className="px-3 py-2.5 border-l border-white/15 whitespace-nowrap">تاريخ الحفظ</th>
                        <th className="px-3 py-2.5 text-center whitespace-nowrap">إجراءات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {archivedFolderDocs.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                            لا توجد ملفات محفوظة في هذا القسم بعد. اسحب الملفات أعلاه أو اضغط «رفع وحفظ ملفات» لحفظها مباشرة.
                          </td>
                        </tr>
                      ) : (
                        archivedFolderDocs.map((doc, idx) => (
                          <tr key={doc.id} className="bg-white hover:bg-sky-50/40 transition-colors">
                            <td className="px-3 py-2.5 text-center font-mono text-slate-500 border-l border-slate-100">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-2.5 border-l border-slate-100">
                              <div className="font-bold text-slate-900 truncate max-w-[340px]" dir="ltr">
                                {doc.fileName}
                              </div>
                              <div className="text-[10.5px] text-slate-500 font-mono">
                                {doc.fileSize ? `${Math.max(1, Math.round(doc.fileSize / 1024))} KB` : ''}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 border-l border-slate-100 text-slate-700 font-semibold">
                              {getTeamMemberName(doc.uploadedBy)}
                            </td>
                            <td className="px-3 py-2.5 border-l border-slate-100 font-mono text-slate-600 whitespace-nowrap">
                              {formatDateDdMmYyyy(doc.date || (doc.createdAt || '').slice(0, 10))}
                            </td>
                            <td className="px-3 py-2.5 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-50 border border-slate-200/80 p-0.5">
                                <button
                                  type="button"
                                  onClick={() => setPreviewDoc(doc)}
                                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-white hover:text-[#0f294a] hover:shadow-2xs transition-all"
                                  title="عرض الملف"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  <span>عرض</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await downloadOriginalDocumentFile(doc);
                                    if (ok) {
                                      addToast(`تم تنزيل الملف: ${ok}`, 'success');
                                    } else {
                                      addToast('تعذر العثور على نسخة الملف الأصلية محلياً.', 'warning');
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold text-emerald-700 hover:bg-white hover:shadow-2xs transition-all"
                                  title="تنزيل الملف"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  <span>تنزيل</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(doc)}
                                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 transition-all"
                                  title="حذف الملف"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>حذف</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* INVOICE REGISTER VIEW (for 'documents' audit tab only) */}
          {activeNav === 'documents' && (
          <div className="rounded-2xl bg-white shadow-xs ring-1 ring-slate-900/5 p-5 sm:p-7 space-y-6">
            {/* Sheet Banner */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-[#0f294a]">
                  تقرير التدقيق المالي وسجل متابعة الفواتير
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {effectiveSettings.companyName || 'المشروع العام'} · الشركة: {activeCompanyText} · الفترة: {periodText}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5">
                  الملفات المرفوعة: <strong className="font-mono text-slate-900">{summaryCards.totalImportedDocuments}</strong>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5">
                  المعتمدة الفريدة: <strong className="font-mono text-emerald-700">{summaryCards.uniqueTransactions}</strong>{' '}
                  <span className="text-purple-700">({summaryCards.duplicateDocuments} مكررة)</span>
                </div>
              </div>
            </div>

            {/* Section 1: Table & Filter Tabs */}
            <div id="invoice-register" className="scroll-mt-24 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                  1. جدول مراجعة الوثائق والفواتير ({summaryCards.uniqueTransactions} عملية فعلية)
                </h3>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute right-3 top-2.5" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setPage(1);
                      }}
                      placeholder="بحث بالمزود، الرقم، القيد، PO..."
                      className="w-56 rounded-xl border border-slate-200 bg-slate-50/60 pr-8 pl-3 py-1.5 text-xs focus:border-[#0f294a] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
                    {[
                      { id: 'UNIQUE', label: `الفريدة (${uniqueDocs.length})` },
                      { id: 'COMPLETE', label: `مكتملة (${summaryCards.completeTaxInvoices})` },
                      { id: 'INCOMPLETE', label: `ناقصة (${summaryCards.incompleteReceipts})` },
                      { id: 'NEEDS REVIEW', label: `مراجعة (${summaryCards.needsReviewCount})` },
                      { id: 'DUPLICATE', label: `مكررة (${duplicateDocs.length})` },
                      { id: 'ALL', label: `الكل (${scopedDocs.length})` },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setViewMode(tab.id);
                          setPage(1);
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all ${
                          viewMode === tab.id
                            ? 'bg-white text-[#0f294a] shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200/90">
                <table className="w-full text-right text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#0f294a] text-white text-[11px]">
                      <th className="px-2.5 py-3 text-center w-9 border-l border-white/10">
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
                          className="rounded border-slate-400"
                        />
                      </th>
                      <th className="px-2.5 py-3 text-center w-10 border-l border-white/10">#</th>
                      <th className="px-3.5 py-3 border-l border-white/10">
                        الملف / الاسم القياسي / الأرشفة
                      </th>
                      <th className="px-3 py-3 border-l border-white/10">
                        <button
                          type="button"
                          onClick={() => toggleSort('date')}
                          className="inline-flex items-center gap-1 font-bold"
                        >
                          التاريخ والوقت
                          <SortIcon field="date" sortField={sortField} sortDir={sortDir} />
                        </button>
                      </th>
                      <th className="px-3 py-3 border-l border-white/10">
                        <button
                          type="button"
                          onClick={() => toggleSort('supplierName')}
                          className="inline-flex items-center gap-1 font-bold"
                        >
                          المزود
                          <SortIcon field="supplierName" sortField={sortField} sortDir={sortDir} />
                        </button>
                      </th>
                      <th className="px-3 py-3 border-l border-white/10">الرقم الضريبي</th>
                      <th className="px-3 py-3 border-l border-white/10">الرقم الضريبي للمؤسسة</th>
                      <th className="px-3 py-3 border-l border-white/10">قبل الضريبة (HT)</th>
                      <th className="px-3 py-3 border-l border-white/10">الضريبة ({vatRatePct}%)</th>
                      <th className="px-3 py-3 border-l border-white/10">
                        <button
                          type="button"
                          onClick={() => toggleSort('totalTTC')}
                          className="inline-flex items-center gap-1 font-bold"
                        >
                          المجموع (TTC)
                          <SortIcon field="totalTTC" sortField={sortField} sortDir={sortDir} />
                        </button>
                      </th>
                      <th className="px-3 py-3 border-l border-white/10">
                        <button
                          type="button"
                          onClick={() => toggleSort('auditStatus')}
                          className="inline-flex items-center gap-1 font-bold"
                        >
                          السداد والحالة
                          <SortIcon field="auditStatus" sortField={sortField} sortDir={sortDir} />
                        </button>
                      </th>
                      <th className="px-2.5 py-3 text-center">إجراءات</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {paginatedDocs.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="px-4 py-14 text-center text-slate-400">
                          {scopedDocs.length === 0
                            ? 'لم يتم استيراد أي فواتير بعد. اسحب الفواتير أو الإيصالات أعلاه لبدء التدقيق والأرشفة.'
                            : 'لا توجد مستندات مطابقة للبحث أو التصفية الحالية.'}
                        </td>
                      </tr>
                    ) : (
                      paginatedDocs.map((doc, idx) => {
                        const rowNum = (safePage - 1) * pageSize + idx + 1;
                        const isDup = doc.auditStatus === AUDIT_STATUSES.DUPLICATE;
                        const stdFileName = buildStandardArchiveFileName(doc, effectiveSettings);

                        return (
                          <tr
                            key={doc.id}
                            className={`transition-colors ${
                              isDup
                                ? 'bg-purple-50/50 hover:bg-purple-50/80'
                                : 'bg-white hover:bg-sky-50/40'
                            }`}
                          >
                            <td className="px-2.5 py-3 text-center border-l border-slate-100">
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
                                className="rounded border-slate-300 text-[#0f294a]"
                              />
                            </td>
                            <td className="px-2.5 py-3 text-center font-mono font-bold text-slate-500 border-l border-slate-100">
                              {rowNum}
                            </td>

                            <td className="px-3.5 py-3 border-l border-slate-100">
                              <div className="font-bold text-slate-900 max-w-[220px] truncate" dir="ltr">
                                {doc.fileName}
                              </div>
                              <div
                                className="mt-0.5 max-w-[235px] truncate font-mono text-[10px] text-sky-700"
                                dir="ltr"
                                title={stdFileName}
                              >
                                {stdFileName}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-1">
                                {translateDocTypeAr(doc.documentType)}{' '}
                                <span className="font-mono font-semibold text-slate-700">
                                  {doc.invoiceNumber
                                    ? doc.invoiceNumber
                                    : doc.approvalCode
                                    ? `#${doc.approvalCode}`
                                    : 'بدون رقم'}
                                </span>
                              </div>
                              {doc.description && (
                                <div className="mt-0.5 max-w-[235px] truncate text-[10.5px] text-slate-600" title={doc.description}>
                                  {doc.description}
                                </div>
                              )}
                              <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px]">
                                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600">
                                  {getTeamMemberName(doc.uploadedBy)}
                                </span>
                                <span className="rounded-md bg-sky-50 px-1.5 py-0.5 font-semibold text-sky-800">
                                  {getArchiveFolderMeta(doc.archiveCategory)?.shortLabel || 'غير مصنف'}
                                </span>
                                <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 font-mono font-semibold text-emerald-700">
                                  حفظ {getDocumentRetention(doc).years}س
                                </span>
                                {doc.journalEntryNumber && (
                                  <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 font-mono font-semibold text-indigo-700">
                                    قيد: {doc.journalEntryNumber}
                                  </span>
                                )}
                                {doc.poNumber && (
                                  <span className="rounded-md bg-amber-50 px-1.5 py-0.5 font-mono font-semibold text-amber-800">
                                    PO: {doc.poNumber}
                                  </span>
                                )}
                              </div>
                              {isDup && doc.duplicateOfRef && (
                                <div className="text-[10px] font-bold text-purple-700 mt-1">
                                  مطابق للأصل: {doc.duplicateOfRef}
                                </div>
                              )}
                            </td>

                            <td className="px-3 py-3 border-l border-slate-100 whitespace-nowrap font-mono">
                              {doc.date ? (
                                <div>
                                  <div className="text-slate-800 font-semibold">{formatDateDdMmYyyy(doc.date)}</div>
                                  {doc.time && (
                                    <div className="text-[11px] text-slate-400">{doc.time}</div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-amber-700 font-sans font-semibold">غير محدد</span>
                              )}
                            </td>

                            <td className="px-3 py-3 border-l border-slate-100 max-w-[180px]">
                              <div className="text-slate-800 font-semibold leading-snug">
                                {formatField(doc.supplierName, 'غير محدد')}
                              </div>
                            </td>

                            <td className="px-3 py-3 border-l border-slate-100 font-mono whitespace-nowrap text-[11.5px]">
                              {doc.supplierVat ? (
                                <span className="text-slate-800 font-medium">{doc.supplierVat}</span>
                              ) : (
                                <span className="text-slate-400 font-sans">غير مذكور</span>
                              )}
                            </td>

                            <td className="px-3 py-3 border-l border-slate-100 font-mono whitespace-nowrap text-[11.5px] font-semibold text-[#0f294a]">
                              {DEFAULT_ESTABLISHMENT_VAT}
                            </td>

                            <td className="px-3 py-3 border-l border-slate-100 whitespace-nowrap font-mono">
                              {doc.amountHT !== null && doc.amountHT !== undefined ? (
                                <span className="text-slate-700">
                                  {formatNumber(doc.amountHT)} {currency}
                                </span>
                              ) : (
                                <span className="text-slate-400 font-sans">—</span>
                              )}
                            </td>

                            <td className="px-3 py-3 border-l border-slate-100 whitespace-nowrap font-mono">
                              {doc.vatAmount !== null && doc.vatAmount !== undefined ? (
                                <span className="text-emerald-700 font-semibold">
                                  {formatNumber(doc.vatAmount)} {currency}
                                </span>
                              ) : (
                                <span className="text-slate-400 font-sans">—</span>
                              )}
                            </td>

                            <td className="px-3 py-3 border-l border-slate-100 whitespace-nowrap font-mono font-bold">
                              {doc.totalTTC !== null && doc.totalTTC !== undefined ? (
                                <span className={isDup ? 'line-through text-purple-700' : 'text-slate-900'}>
                                  {formatNumber(doc.totalTTC)} {currency}
                                </span>
                              ) : (
                                <span className="text-rose-700 font-sans">غير محدد</span>
                              )}
                            </td>

                            <td className="px-3 py-3 border-l border-slate-100">
                              <div className="text-slate-700 font-medium mb-1">
                                {formatField(doc.paymentMethod, 'غير محدد')}
                              </div>
                              <AuditStatusText doc={doc} />
                            </td>

                            <td className="px-2.5 py-3 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-0.5 rounded-lg bg-slate-50 border border-slate-200/80 p-0.5">
                                <button
                                  type="button"
                                  onClick={() => setPreviewDoc(doc)}
                                  className="rounded-md p-1.5 text-slate-600 hover:bg-white hover:text-[#0f294a] hover:shadow-2xs transition-all"
                                  title="عرض الملف الأصلي"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const savedName = await downloadDocumentWithStandardName(doc, effectiveSettings);
                                    if (savedName) {
                                      addToast(`تم تنزيل الملف بالاسم القياسي: ${savedName}`, 'success');
                                    } else {
                                      addToast('تعذر العثور على نسخة الملف الأصلية محلياً.', 'warning');
                                    }
                                  }}
                                  className="rounded-md p-1.5 text-slate-600 hover:bg-white hover:text-emerald-700 hover:shadow-2xs transition-all"
                                  title="تنزيل بالتسمية القياسية"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </button>
                                {!doc.uploadedBy && activeMemberId && (
                                  <button
                                    type="button"
                                    onClick={() => claimDocument(doc.id)}
                                    className="rounded-md px-1.5 py-1 text-[10px] font-bold text-sky-700 hover:bg-white"
                                    title="إسناد المستند إلى الشركة الحالية"
                                  >
                                    إسناد لي
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setEditDoc(doc)}
                                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold text-[#0f294a] hover:bg-white hover:shadow-2xs transition-all"
                                  title="تعديل جميع بيانات الفاتورة"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  <span>تعديل</span>
                                </button>
                                {doc.auditStatus !== AUDIT_STATUSES.COMPLETE && !isDup && (
                                  <button
                                    type="button"
                                    onClick={() => markDocumentVerified(doc.id)}
                                    className="rounded-md p-1.5 text-emerald-600 hover:bg-white hover:shadow-2xs transition-all"
                                    title="اعتماد كمكتملة"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(doc)}
                                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 transition-all"
                                  title="حذف الفاتورة"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>حذف</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>

                  {scopedDocs.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-50 font-extrabold text-slate-900 border-t-2 border-slate-200 text-xs">
                        <td colSpan={7} className="px-4 py-3.5 border-l border-slate-200">
                          المجموع الصافي للمصاريف الفعلية ({summaryCards.uniqueTransactions} عملية فريدة بعد استبعاد التكرار)
                        </td>
                        <td className="px-3 py-3.5 border-l border-slate-200 font-mono whitespace-nowrap">
                          {formatNumber(summaryCards.totalAmountBeforeVatHT)} {currency}*
                        </td>
                        <td className="px-3 py-3.5 border-l border-slate-200 font-mono whitespace-nowrap text-emerald-700">
                          {formatNumber(summaryCards.totalVAT)} {currency}*
                        </td>
                        <td className="px-3 py-3.5 border-l border-slate-200 font-mono whitespace-nowrap text-[#0f294a]">
                          {formatNumber(summaryCards.totalExpensesTTC)} {currency}
                        </td>
                        <td colSpan={2} className="px-3 py-3.5 text-[11px] font-semibold text-slate-600">
                          {summaryCards.taxInvoicesCount} فواتير + {summaryCards.posReceiptsCount} إيصالات
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {scopedDocs.length > 0 && (
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  * ملاحظة: مبالغ (HT) والضريبة (VAT) تمثل الفواتير التي تتضمن تفصيل الضريبة فقط ({formatCurrency(finalSummary.taxInvoicesWithVatTTC, currency)})
                  {finalSummary.expensesSupportedOnlyByPosReceipts > 0
                    ? `، نظراً لعدم تفصيل الضريبة في إيصالات نقاط البيع/مدى (${formatCurrency(
                        finalSummary.expensesSupportedOnlyByPosReceipts,
                        currency
                      )}).`
                    : '.'}
                </p>
              )}

              {displayedDocs.length > pageSize && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-600">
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
                      صفحة <strong className="font-mono">{safePage}</strong> من{' '}
                      <strong className="font-mono">{totalPages}</strong>
                    </span>
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="rounded-lg border border-slate-200 px-3 py-1 font-semibold hover:bg-slate-50 disabled:opacity-40"
                    >
                      السابق
                    </button>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="rounded-lg border border-slate-200 px-3 py-1 font-semibold hover:bg-slate-50 disabled:opacity-40"
                    >
                      التالي
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
          )}

          {/* DISCREPANCIES & DUPLICATES SECTION (Only when selected) */}
          {activeNav === 'discrepancies' && (
          <div className="rounded-2xl bg-white shadow-xs ring-1 ring-slate-900/5 p-5 sm:p-7 space-y-6">
              <div id="discrepancies-section" className="scroll-mt-24 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <h2 className="text-lg font-extrabold text-[#0f294a]">
                      قائمة التناقضات والوثائق الناقصة والمكررة (Discrepancies &amp; Duplicates)
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      مراجعة إيصالات نقاط البيع التي تفتقر لفاتورة ضريبية، المبالغ غير المتطابقة، والتكرارات المكتشفة.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="rounded-full bg-amber-50 px-3 py-1 font-bold text-amber-800">
                      ملاحظات: {diagnosticBullets.length}
                    </span>
                    <span className="rounded-full bg-purple-50 px-3 py-1 font-bold text-purple-700">
                      مكررات: {duplicateDocs.length}
                    </span>
                  </div>
                </div>

                {diagnosticBullets.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                    {scopedDocs.length === 0
                      ? 'ستظهر هنا التناقضات والفواتير المكررة والنواقص فور استيراد المستندات.'
                      : 'لا توجد تناقضات أو ملفات مكررة أو نواقص في المستندات المرفوعة.'}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {diagnosticBullets.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-amber-200/80 bg-amber-50/40 px-4 py-3 text-xs text-slate-800 leading-relaxed"
                      >
                        <strong className="text-slate-950 block mb-0.5">{item.title}</strong>
                        <span className="text-slate-600">{item.body}</span>
                      </div>
                    ))}
                  </div>
                )}

                {duplicateDocs.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 space-y-3">
                    <h3 className="text-sm font-extrabold text-purple-900">
                      المستندات المكررة المستبعدة من الإجمالي ({duplicateDocs.length})
                    </h3>
                    <div className="overflow-x-auto rounded-xl border border-purple-200">
                      <table className="w-full text-right text-xs border-collapse">
                        <thead>
                          <tr className="bg-purple-900 text-white text-[11px]">
                            <th className="px-3 py-2.5">اسم الملف</th>
                            <th className="px-3 py-2.5">التاريخ</th>
                            <th className="px-3 py-2.5">المزود</th>
                            <th className="px-3 py-2.5">الإجمالي (TTC)</th>
                            <th className="px-3 py-2.5">المرجع المطابق</th>
                            <th className="px-3 py-2.5 text-center">إجراء</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-purple-100 bg-purple-50/30">
                          {duplicateDocs.map((dup) => (
                              <tr key={dup.id}>
                                <td className="px-3 py-2.5 font-bold text-slate-900" dir="ltr">{dup.fileName}</td>
                                <td className="px-3 py-2.5 font-mono">{dup.date || '—'}</td>
                                <td className="px-3 py-2.5">{dup.supplierName || '—'}</td>
                                <td className="px-3 py-2.5 font-mono font-bold">
                                  {dup.totalTTC !== null && dup.totalTTC !== undefined
                                    ? formatCurrency(dup.totalTTC, currency)
                                    : '—'}
                                </td>
                                <td className="px-3 py-2.5 text-purple-800 font-semibold">{dup.duplicateOfRef || '—'}</td>
                                <td className="px-3 py-2.5 text-center space-x-1 space-x-reverse">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewDoc(dup)}
                                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    معاينة
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => clearDuplicateFlag(dup.id)}
                                    className="rounded-lg border border-purple-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-purple-700 hover:bg-purple-50"
                                  >
                                    استعادة
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(dup)}
                                    className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                                  >
                                    حذف
                                  </button>
                                </td>
                              </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
          </div>
          )}
        </main>
      </div>

      {/* Modals */}
      <DocumentPreviewModal
        doc={previewDoc}
        currency={currency}
        onClose={() => setPreviewDoc(null)}
        onEdit={(doc) => setEditDoc(doc)}
      />

      <InvoiceEditModal
        doc={editDoc}
        projects={projects}
        companies={companies}
        settings={effectiveSettings}
        vatRate={effectiveSettings.vatRate ?? 0.15}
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
            ? companyDocs.filter((d) => {
                if (d.archiveCategory !== pdfModalCategory.id) return false;
                return (
                  archivePeriodFilter === 'all' ||
                  d.archivePeriod === archivePeriodFilter ||
                  getAccountingPeriod(d) === archivePeriodFilter
                );
              })
            : []
        }
        settings={effectiveSettings}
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
        title="حذف ملفات الشركة الحالية"
        message={`هل تريد حذف جميع الملفات المسجلة تحت شركة ${getTeamMemberName(activeMemberId)} (${currentMemberDocCount} ملف)؟ تبقى ملفات بقية الشركات محفوظة.`}
        confirmLabel="نعم، حذف ملفات الشركة"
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
