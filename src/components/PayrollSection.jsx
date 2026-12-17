import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
  Upload,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { dbDeleteFileBlob, dbGetFileBlob, dbPutFileBlob } from '../db/indexedDb';
import { exportPayrollPdf, printPayrollReport } from '../exports/payrollPdf';
import { formatDateDdMmYyyy, formatNumber } from '../utils/formatters';

export const PAYROLL_STORAGE_KEY = 'payroll_records_v1';

const ACCEPTED_FILE_TYPES = '.pdf,.jpg,.jpeg,.png,.webp,.xlsx,.xls,.csv,.doc,.docx';

function loadPayrollRecords() {
  try {
    const raw = localStorage.getItem(PAYROLL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePayrollRecords(records) {
  try {
    localStorage.setItem(PAYROLL_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage quota errors
  }
}

function formatFileSize(bytes = 0) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function createEmptyForm() {
  return {
    name: '',
    role: '',
    date: new Date().toISOString().slice(0, 10),
    value: '',
    active: true,
    existingAttachment: null,
  };
}

export function PayrollSection({
  activeMemberId,
  activeCompanyText,
  currency = 'ر.س',
  language = 'ar',
  addToast,
}) {
  const isEn = language === 'en';
  const tr = (ar, en) => (isEn ? en : ar);
  const companyId = activeMemberId || '__unassigned';

  const [records, setRecords] = useState(() => loadPayrollRecords());
  const [form, setForm] = useState(() => createEmptyForm());
  const [pendingFile, setPendingFile] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'
  const [busyPdf, setBusyPdf] = useState(false);
  const [deleteCandidate, setDeleteCandidate] = useState(null);
  const [previewFile, setPreviewFile] = useState(null); // { url, fileName, fileType }

  const formFileInputRef = useRef(null);
  const rowFileInputRef = useRef(null);
  const rowUploadTargetIdRef = useRef(null);

  useEffect(() => {
    return () => {
      if (previewFile?.url) {
        URL.revokeObjectURL(previewFile.url);
      }
    };
  }, [previewFile]);

  const companyRecords = useMemo(
    () => records.filter((r) => r.companyId === companyId),
    [records, companyId]
  );

  const stats = useMemo(() => {
    const activeItems = companyRecords.filter((r) => Boolean(r.active));
    const inactiveItems = companyRecords.filter((r) => !r.active);
    const activeTotal = activeItems.reduce((sum, r) => sum + (Number(r.value) || 0), 0);
    const grandTotal = companyRecords.reduce((sum, r) => sum + (Number(r.value) || 0), 0);
    return {
      totalCount: companyRecords.length,
      activeCount: activeItems.length,
      inactiveCount: inactiveItems.length,
      activeTotal,
      grandTotal,
    };
  }, [companyRecords]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companyRecords.filter((r) => {
      if (statusFilter === 'active' && !r.active) return false;
      if (statusFilter === 'inactive' && r.active) return false;
      if (!q) return true;
      const hay = `${r.name || ''} ${r.role || ''} ${r.date || ''} ${r.value ?? ''} ${r.attachment?.fileName || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [companyRecords, search, statusFilter]);

  const filteredTotal = useMemo(
    () => filteredRecords.reduce((sum, r) => sum + (Number(r.value) || 0), 0),
    [filteredRecords]
  );

  const updateField = (field, val) => {
    setForm((prev) => ({ ...prev, [field]: val }));
  };

  const storeFileInDb = async (file) => {
    const blobId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? `payroll-file-${crypto.randomUUID()}`
        : `payroll-file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    await dbPutFileBlob({
      id: blobId,
      name: file.name,
      type: file.type || 'application/octet-stream',
      size: file.size,
      blob: file,
    });

    return {
      blobId,
      fileName: file.name,
      fileType: file.type || 'application/octet-stream',
      fileSize: file.size,
      uploadedAt: new Date().toISOString(),
    };
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const trimmedName = form.name.trim();
    const trimmedRole = form.role.trim();
    const numericVal = parseFloat(form.value);

    if (!trimmedName) {
      addToast(tr('يرجى إدخال الاسم.', 'Please enter a name.'), 'warning');
      return;
    }
    if (!trimmedRole) {
      addToast(tr('يرجى إدخال الدور الوظيفي.', 'Please enter a role.'), 'warning');
      return;
    }
    if (!form.date) {
      addToast(tr('يرجى تحديد التاريخ.', 'Please select a date.'), 'warning');
      return;
    }
    if (Number.isNaN(numericVal) || numericVal < 0) {
      addToast(tr('يرجى إدخال قيمة صحيحة للراتب.', 'Please enter a valid value.'), 'warning');
      return;
    }

    let attachmentMeta = form.existingAttachment || null;
    if (pendingFile) {
      try {
        if (form.existingAttachment?.blobId) {
          await dbDeleteFileBlob(form.existingAttachment.blobId).catch(() => {});
        }
        attachmentMeta = await storeFileInDb(pendingFile);
      } catch (err) {
        addToast(`تعذر حفظ الملف المرفق: ${err.message}`, 'error');
        return;
      }
    }

    const now = new Date().toISOString();
    let nextRecords;

    if (editingId) {
      nextRecords = records.map((r) =>
        r.id === editingId
          ? {
              ...r,
              name: trimmedName,
              role: trimmedRole,
              date: form.date,
              value: numericVal,
              active: Boolean(form.active),
              attachment: attachmentMeta,
              updatedAt: now,
            }
          : r
      );
      addToast('تم تحديث سجل الراتب بنجاح.', 'success');
    } else {
      const newRecord = {
        id:
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `pay-${Date.now()}`,
        companyId,
        name: trimmedName,
        role: trimmedRole,
        date: form.date,
        value: numericVal,
        active: Boolean(form.active),
        attachment: attachmentMeta,
        createdAt: now,
        updatedAt: now,
      };
      nextRecords = [newRecord, ...records];
      addToast('تمت إضافة سجل الراتب بنجاح.', 'success');
    }

    setRecords(nextRecords);
    savePayrollRecords(nextRecords);
    setEditingId(null);
    setForm(createEmptyForm());
    setPendingFile(null);
    if (formFileInputRef.current) formFileInputRef.current.value = '';
  };

  const handleEdit = (record) => {
    setEditingId(record.id);
    setForm({
      name: record.name || '',
      role: record.role || '',
      date: record.date || new Date().toISOString().slice(0, 10),
      value: record.value !== undefined && record.value !== null ? String(record.value) : '',
      active: Boolean(record.active),
      existingAttachment: record.attachment || null,
    });
    setPendingFile(null);
    if (formFileInputRef.current) formFileInputRef.current.value = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setForm(createEmptyForm());
    setPendingFile(null);
    if (formFileInputRef.current) formFileInputRef.current.value = '';
  };

  const handleToggleActive = (recordId) => {
    const nextRecords = records.map((r) =>
      r.id === recordId
        ? { ...r, active: !r.active, updatedAt: new Date().toISOString() }
        : r
    );
    setRecords(nextRecords);
    savePayrollRecords(nextRecords);
    addToast('تم تحديث حالة النشاط بنجاح.', 'info');
  };

  const triggerRowUpload = (recordId) => {
    rowUploadTargetIdRef.current = recordId;
    if (rowFileInputRef.current) {
      rowFileInputRef.current.value = '';
      rowFileInputRef.current.click();
    }
  };

  const handleRowFileSelected = async (event) => {
    const file = event.target.files?.[0];
    const targetId = rowUploadTargetIdRef.current;
    if (!file || !targetId) return;

    try {
      const existingRec = records.find((r) => r.id === targetId);
      if (existingRec?.attachment?.blobId) {
        await dbDeleteFileBlob(existingRec.attachment.blobId).catch(() => {});
      }
      const attachmentMeta = await storeFileInDb(file);
      const nextRecords = records.map((r) =>
        r.id === targetId
          ? { ...r, attachment: attachmentMeta, updatedAt: new Date().toISOString() }
          : r
      );
      setRecords(nextRecords);
      savePayrollRecords(nextRecords);
      addToast(`تم رفع الملف «${file.name}» وإرفاقه بالسجل بنجاح.`, 'success');
    } catch (err) {
      addToast(`تعذر رفع الملف: ${err.message}`, 'error');
    } finally {
      rowUploadTargetIdRef.current = null;
      if (rowFileInputRef.current) rowFileInputRef.current.value = '';
    }
  };

  const handlePreviewAttachment = async (attachment) => {
    if (!attachment?.blobId) return;
    try {
      const stored = await dbGetFileBlob(attachment.blobId);
      if (!stored?.blob) {
        addToast('تعذر العثور على الملف المرفق في التخزين المحلي.', 'warning');
        return;
      }
      const url = URL.createObjectURL(stored.blob);
      const fileType = stored.type || attachment.fileType || '';
      const isPreviewable = fileType.startsWith('image/') || fileType === 'application/pdf';

      if (!isPreviewable) {
        // Direct download for non-previewable office files (Excel/Word)
        const link = document.createElement('a');
        link.href = url;
        link.download = attachment.fileName || 'payroll-attachment';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        addToast('تم تنزيل الملف المرفق.', 'success');
        return;
      }

      if (previewFile?.url) URL.revokeObjectURL(previewFile.url);
      setPreviewFile({
        url,
        fileName: attachment.fileName || stored.name || 'مرفق',
        fileType,
      });
    } catch (err) {
      addToast(`تعذر فتح المرفق: ${err.message}`, 'error');
    }
  };

  const handleDownloadAttachment = async (attachment) => {
    if (!attachment?.blobId) return;
    try {
      const stored = await dbGetFileBlob(attachment.blobId);
      if (!stored?.blob) {
        addToast('تعذر العثور على الملف المرفق في التخزين المحلي.', 'warning');
        return;
      }
      const url = URL.createObjectURL(stored.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.fileName || stored.name || 'payroll-attachment';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      addToast(`تعذر تنزيل المرفق: ${err.message}`, 'error');
    }
  };

  const handleDelete = async (recordId) => {
    const target = records.find((r) => r.id === recordId);
    if (target?.attachment?.blobId) {
      await dbDeleteFileBlob(target.attachment.blobId).catch(() => {});
    }
    const nextRecords = records.filter((r) => r.id !== recordId);
    setRecords(nextRecords);
    savePayrollRecords(nextRecords);
    setDeleteCandidate(null);
    if (editingId === recordId) {
      setEditingId(null);
      setForm(createEmptyForm());
      setPendingFile(null);
    }
    addToast('تم حذف السجل من كشف الرواتب.', 'success');
  };

  const handleExportPdf = async () => {
    if (filteredRecords.length === 0) {
      addToast('لا توجد سجلات رواتب لتصديرها بصيغة PDF.', 'warning');
      return;
    }
    setBusyPdf(true);
    try {
      await exportPayrollPdf({
        records: filteredRecords,
        companyName: activeCompanyText,
        currency,
      });
      addToast('تم تنزيل كشف الرواتب بصيغة PDF بنجاح.', 'success');
    } catch (error) {
      addToast(`تعذر إنشاء ملف PDF: ${error.message}`, 'error');
    } finally {
      setBusyPdf(false);
    }
  };

  const handlePrint = () => {
    if (filteredRecords.length === 0) {
      addToast('لا توجد سجلات رواتب للطباعة.', 'warning');
      return;
    }
    try {
      printPayrollReport({
        records: filteredRecords,
        companyName: activeCompanyText,
        currency,
      });
    } catch (error) {
      addToast(error.message, 'warning');
    }
  };

  return (
    <div id="payroll-section" className="space-y-5" dir={isEn ? 'ltr' : 'rtl'}>
      {/* Hidden input for quick inline row file uploads */}
      <input
        ref={rowFileInputRef}
        type="file"
        accept={ACCEPTED_FILE_TYPES}
        onChange={handleRowFileSelected}
        className="hidden"
      />

      {/* Header & KPI Cards */}
      <section className="rounded-2xl bg-white p-5 sm:p-6 shadow-xs ring-1 ring-slate-900/5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0f294a] text-white shadow-xs">
              <Wallet className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#0f294a]">
                {tr('كشف الرواتب', 'Payroll')}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {tr(
                  `إدارة رواتب ومستحقات الموظفين والمرفقات وحالة نشاطهم لدى ${activeCompanyText}`,
                  `Manage employee salaries, attachments, and active status for ${activeCompanyText}`
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={busyPdf}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 transition-colors"
            >
              {busyPdf ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {tr('تنزيل كشف الرواتب PDF', 'Export Payroll PDF')}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Printer className="h-4 w-4" />
              {tr('طباعة', 'Print')}
            </button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="text-xs font-bold text-slate-500">
              {tr('إجمالي الرواتب النشطة', 'Active Payroll Total')}
            </div>
            <div className="mt-1.5 font-mono text-xl font-extrabold text-emerald-700">
              {formatNumber(stats.activeTotal)}{' '}
              <span className="text-xs font-sans">{currency}</span>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="text-xs font-bold text-slate-500">
              {tr('إجمالي كافة الرواتب', 'Total Payroll Value')}
            </div>
            <div className="mt-1.5 font-mono text-xl font-extrabold text-[#0f294a]">
              {formatNumber(stats.grandTotal)}{' '}
              <span className="text-xs font-sans">{currency}</span>
            </div>
          </div>
          <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/50 p-4">
            <div className="text-xs font-bold text-emerald-800">
              {tr('الموظفون النشطون', 'Active Employees')}
            </div>
            <div className="mt-1.5 font-mono text-xl font-extrabold text-emerald-700">
              {stats.activeCount}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="text-xs font-bold text-slate-500">
              {tr('غير النشطين', 'Inactive Employees')}
            </div>
            <div className="mt-1.5 font-mono text-xl font-extrabold text-slate-700">
              {stats.inactiveCount}
            </div>
          </div>
        </div>
      </section>

      {/* Add / Edit Payroll Entry Form */}
      <section className="rounded-2xl bg-white p-5 sm:p-6 shadow-xs ring-1 ring-slate-900/5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-sm font-extrabold text-[#0f294a]">
            {editingId
              ? tr('تعديل بيانات الراتب', 'Edit Payroll Record')
              : tr('إضافة سجل جديد إلى كشف الرواتب', 'Add New Payroll Record')}
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={handleCancelEdit}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" />
              {tr('إلغاء التعديل', 'Cancel Edit')}
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <label className="space-y-1.5">
            <span className="text-xs font-bold text-slate-700">
              {tr('الاسم', 'Name')} <span className="text-rose-500">*</span>
            </span>
            <input
              type="text"
              value={form.name}
              onChange={(e) => updateField('name', e.target.value)}
              placeholder={tr('اسم الموظف الكامل', 'Full employee name')}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0f294a] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-bold text-slate-700">
              {tr('الدور الوظيفي', 'Role')} <span className="text-rose-500">*</span>
            </span>
            <input
              type="text"
              value={form.role}
              onChange={(e) => updateField('role', e.target.value)}
              placeholder={tr('مثال: مهندس / محاسب / مصمم', 'e.g. Engineer / Accountant')}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0f294a] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-bold text-slate-700">
              {tr('التاريخ', 'Date')} <span className="text-rose-500">*</span>
            </span>
            <input
              type="date"
              value={form.date}
              onChange={(e) => updateField('date', e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0f294a] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-bold text-slate-700">
              {tr('القيمة', 'Value')} ({currency}) <span className="text-rose-500">*</span>
            </span>
            <input
              type="number"
              step="any"
              min="0"
              dir="ltr"
              value={form.value}
              onChange={(e) => updateField('value', e.target.value)}
              placeholder="0.00"
              className={`w-full rounded-xl border border-slate-200 px-3.5 py-2.5 ${isEn ? 'text-left' : 'text-right'} font-mono text-sm focus:border-[#0f294a] focus:outline-none`}
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-bold text-slate-700">
              {tr('الحالة النشطة', 'Active Status')}
            </span>
            <select
              value={form.active ? 'active' : 'inactive'}
              onChange={(e) => updateField('active', e.target.value === 'active')}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#0f294a] focus:outline-none"
            >
              <option value="active">{tr('نشط', 'Active')}</option>
              <option value="inactive">{tr('غير نشط', 'Inactive')}</option>
            </select>
          </label>

          {/* File Upload Field */}
          <div className="space-y-1.5 sm:col-span-2 xl:col-span-5">
            <span className="text-xs font-bold text-slate-700">
              {tr(
                'إرفاق ملف (إيصال تحويل بنكي / قسيمة راتب / PDF أو صورة أو Excel) — اختياري',
                'Attach File (Bank Transfer / Payslip / PDF, Image, or Excel) — Optional'
              )}
            </span>
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-3">
              <input
                ref={formFileInputRef}
                type="file"
                accept={ACCEPTED_FILE_TYPES}
                onChange={(e) => setPendingFile(e.target.files?.[0] || null)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => formFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#0f294a]/20 bg-white px-3.5 py-2 text-xs font-bold text-[#0f294a] hover:bg-sky-50 transition-colors"
              >
                <Upload className="h-4 w-4" />
                {pendingFile || form.existingAttachment
                  ? tr('تغيير الملف', 'Change File')
                  : tr('اختر ملفاً للرفع', 'Upload File')}
              </button>

              {pendingFile ? (
                <div className="flex items-center gap-2 rounded-lg bg-sky-50 px-3 py-1.5 text-xs text-[#0f294a] ring-1 ring-sky-200">
                  <Paperclip className="h-3.5 w-3.5 shrink-0" />
                  <span className="font-bold max-w-[260px] truncate">{pendingFile.name}</span>
                  <span className="font-mono text-[10px] text-slate-500">
                    ({formatFileSize(pendingFile.size)})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingFile(null);
                      if (formFileInputRef.current) formFileInputRef.current.value = '';
                    }}
                    className="text-rose-600 hover:text-rose-800"
                    title={tr('إزالة الملف', 'Remove file')}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : form.existingAttachment ? (
                <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800 ring-1 ring-emerald-200">
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span className="font-bold max-w-[260px] truncate">
                    {form.existingAttachment.fileName}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateField('existingAttachment', null)}
                    className="text-rose-600 hover:text-rose-800"
                    title={tr('إزالة المرفق', 'Remove attachment')}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <span className="text-xs text-slate-500">
                  {tr(
                    'لم يتم اختيار ملف بعد (يدعم PDF، الصور، Excel، Word)',
                    'No file selected (supports PDF, images, Excel, Word)'
                  )}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:col-span-2 xl:col-span-5">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-[#0f294a] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#173b69] transition-colors"
            >
              {editingId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {editingId
                ? tr('حفظ التعديلات', 'Save Changes')
                : tr('إضافة إلى كشف الرواتب', 'Add to Payroll')}
            </button>
          </div>
        </form>
      </section>

      {/* Payroll Table */}
      <section className="overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ring-slate-900/5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: tr(`الكل (${stats.totalCount})`, `All (${stats.totalCount})`) },
              { id: 'active', label: tr(`نشط (${stats.activeCount})`, `Active (${stats.activeCount})`) },
              { id: 'inactive', label: tr(`غير نشط (${stats.inactiveCount})`, `Inactive (${stats.inactiveCount})`) },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setStatusFilter(item.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                  statusFilter === item.id
                    ? 'bg-[#0f294a] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              className={`pointer-events-none absolute ${isEn ? 'left-3' : 'right-3'} top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400`}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr(
                'بحث بالاسم، الدور الوظيفي، التاريخ، المرفق...',
                'Search by name, role, date, attachment...'
              )}
              className={`w-full rounded-xl border border-slate-200 py-2 ${isEn ? 'pl-9 pr-3' : 'pr-9 pl-3'} text-xs focus:border-[#0f294a] focus:outline-none`}
            />
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            {companyRecords.length === 0
              ? tr(
                  'لا توجد سجلات في كشف الرواتب بعد. أضف أول سجل من النموذج أعلاه.',
                  'No payroll records yet. Add your first record using the form above.'
                )
              : tr(
                  'لا توجد سجلات مطابقة للبحث أو التصفية الحالية.',
                  'No records match the current search or filter.'
                )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className={`w-full min-w-[920px] ${isEn ? 'text-left' : 'text-right'} text-xs`}>
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="w-12 px-4 py-3 text-center font-bold">#</th>
                  <th className="px-4 py-3 font-bold">{tr('الاسم', 'Name')}</th>
                  <th className="px-4 py-3 font-bold">{tr('الدور الوظيفي', 'Role')}</th>
                  <th className="px-4 py-3 font-bold">{tr('التاريخ', 'Date')}</th>
                  <th className="px-4 py-3 font-bold">{tr('القيمة', 'Value')}</th>
                  <th className="px-4 py-3 text-center font-bold">{tr('الحالة النشطة', 'Active Status')}</th>
                  <th className="px-4 py-3 font-bold">{tr('المرفق', 'Attachment')}</th>
                  <th className="px-4 py-3 text-center font-bold">{tr('الإجراءات', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.map((record, index) => (
                  <tr key={record.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-center font-mono text-slate-500">
                      {index + 1}
                    </td>
                    <td className="px-4 py-3 font-extrabold text-slate-900">{record.name}</td>
                    <td className="px-4 py-3 text-slate-700">{record.role}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">
                      {/^\d{4}-\d{2}-\d{2}$/.test(record.date || '')
                        ? formatDateDdMmYyyy(record.date)
                        : record.date || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-[#0f294a]">
                      {formatNumber(Number(record.value) || 0)} {currency}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(record.id)}
                        title={tr('اضغط لتغيير حالة النشاط', 'Click to toggle active status')}
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                          record.active
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-200'
                        }`}
                      >
                        {record.active ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {tr('نشط', 'Active')}
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3.5 w-3.5" />
                            {tr('غير نشط', 'Inactive')}
                          </>
                        )}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      {record.attachment ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePreviewAttachment(record.attachment)}
                            title={`${tr('معاينة', 'Preview')} ${record.attachment.fileName}`}
                            className="inline-flex max-w-[160px] items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-800 ring-1 ring-sky-200 hover:bg-sky-100"
                          >
                            <Eye className="h-3 w-3 shrink-0" />
                            <span className="truncate">{record.attachment.fileName}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadAttachment(record.attachment)}
                            title={tr('تنزيل الملف', 'Download file')}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                          >
                            <Download className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerRowUpload(record.id)}
                            title={tr('تبديل الملف', 'Replace file')}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                          >
                            <Upload className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => triggerRowUpload(record.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:border-[#0f294a] hover:bg-sky-50 hover:text-[#0f294a] transition-colors"
                        >
                          <Upload className="h-3 w-3" />
                          {tr('رفع ملف', 'Upload File')}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEdit(record)}
                          title={tr('تعديل', 'Edit')}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteCandidate(record)}
                          title={tr('حذف', 'Delete')}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-sky-50/70 font-extrabold text-[#0f294a]">
                <tr>
                  <td colSpan={4} className={`px-4 py-3 ${isEn ? 'text-right' : 'text-left'}`}>
                    {tr(`الإجمالي (${filteredRecords.length} سجل)`, `Total (${filteredRecords.length} records)`)}
                  </td>
                  <td className="px-4 py-3 font-mono">
                    {formatNumber(filteredTotal)} {currency}
                  </td>
                  <td colSpan={3} className="px-4 py-3 text-center text-[11px] text-emerald-700">
                    {tr('إجمالي النشط:', 'Active Total:')} {formatNumber(stats.activeTotal)} {currency}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* File Preview Modal */}
      {previewFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-6 backdrop-blur-xs"
          onClick={() => setPreviewFile(null)}
        >
          <div
            className="flex h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-4 w-4 text-[#0f294a] shrink-0" />
                <h3 className="text-sm font-extrabold text-[#0f294a] truncate">
                  {previewFile.fileName}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewFile.url}
                  download={previewFile.fileName}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  تنزيل
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  aria-label="إغلاق المعاينة"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 p-4 overflow-auto flex items-center justify-center">
              {previewFile.fileType.startsWith('image/') ? (
                <img
                  src={previewFile.url}
                  alt={previewFile.fileName}
                  className="max-h-full max-w-full rounded-xl object-contain shadow-md"
                />
              ) : (
                <iframe
                  title={previewFile.fileName}
                  src={previewFile.url}
                  className="h-full w-full rounded-xl bg-white border border-slate-200"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteCandidate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onClick={() => setDeleteCandidate(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-extrabold text-slate-900">تأكيد الحذف</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              هل أنت متأكد من حذف سجل الراتب الخاص بـ <strong>{deleteCandidate.name}</strong>؟
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteCandidate(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => handleDelete(deleteCandidate.id)}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                حذف السجل
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
