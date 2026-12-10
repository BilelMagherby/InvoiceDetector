import { useMemo, useRef, useState } from 'react';
import {
  Download,
  Eye,
  FileDown,
  Image as ImageIcon,
  Pencil,
  RotateCcw,
  Save,
  Search,
  Tag,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { getTeamMemberName } from '../constants/teamConstants';
import {
  exportAssetTagPdf,
  exportAssetTagPng,
  renderAssetTagPngBlob,
} from '../exports/assetTagExport';
import { downloadOriginalDocumentFile } from '../exports/indexExport';
import { encodeCode128B } from '../utils/code128';
import { formatDateDdMmYyyy } from '../utils/formatters';

const EMPTY_TAG_FORM = {
  assetCode: '',
  description: '',
  department: '',
  acquisitionDate: '',
  companyTitle: '',
  badgeTitleEn: 'Fixed Asset',
  badgeTitleAr: 'ممتلكات ثابتة',
};

export function AssetTagStudio({
  activeMemberId = '',
  activeCompanyName = '',
  savedDocs = [],
  onSaveTagFile,
  onUploadFiles,
  onPreviewDoc,
  onDeleteDoc,
  onToast,
}) {
  const [form, setForm] = useState(EMPTY_TAG_FORM);
  const [busyAction, setBusyAction] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [search, setSearch] = useState('');
  const uploadInputRef = useRef(null);

  const barcode = useMemo(() => encodeCode128B(form.assetCode), [form.assetCode]);

  const filteredSavedDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return savedDocs
      .filter((doc) => {
        if (!q) return true;
        const tag = doc.assetTagData || {};
        const hay = [
          doc.fileName,
          doc.description,
          tag.assetCode,
          tag.description,
          tag.department,
          tag.companyTitle,
          getTeamMemberName(doc.uploadedBy),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .slice()
      .sort((a, b) => (b.createdAt || b.date || '').localeCompare(a.createdAt || a.date || ''));
  }, [savedDocs, search]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleReset = () => {
    setForm(EMPTY_TAG_FORM);
    onToast?.('تم تفريغ جميع حقول البطاقة بنجاح.', 'info');
  };

  const handleSaveCard = async () => {
    if (!activeMemberId) {
      onToast?.('اختر الشركة النشطة من القائمة الجانبية أولاً قبل حفظ البطاقة.', 'warning');
      return;
    }
    setBusyAction('save');
    try {
      const { blob, fileName } = await renderAssetTagPngBlob(form);
      await onSaveTagFile?.({
        blob,
        fileName,
        tagData: { ...form },
      });
    } catch (err) {
      onToast?.(`تعذر حفظ البطاقة: ${err?.message || 'خطأ غير متوقع'}`, 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleDownloadPng = async () => {
    setBusyAction('png');
    try {
      const fileName = await exportAssetTagPng(form);
      onToast?.(`تم تنزيل بطاقة الأصل بصيغة PNG: ${fileName}`, 'success');
    } catch (err) {
      onToast?.(`تعذر تصدير الصورة PNG: ${err?.message || 'خطأ غير متوقع'}`, 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleDownloadPdf = async () => {
    setBusyAction('pdf');
    try {
      const fileName = await exportAssetTagPdf(form);
      onToast?.(`تم تنزيل بطاقة الأصل بصيغة PDF: ${fileName}`, 'success');
    } catch (err) {
      onToast?.(`تعذر تصدير ملف PDF: ${err?.message || 'خطأ غير متوقع'}`, 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleDirectUploadClick = () => {
    if (!activeMemberId) {
      onToast?.('اختر الشركة النشطة من القائمة الجانبية أولاً قبل رفع الملفات.', 'warning');
      return;
    }
    uploadInputRef.current?.click();
  };

  const handleDirectFiles = async (fileList) => {
    if (!fileList || fileList.length === 0) return;
    if (!activeMemberId) {
      onToast?.('اختر الشركة النشطة من القائمة الجانبية أولاً قبل رفع الملفات.', 'warning');
      return;
    }
    await onUploadFiles?.(fileList);
  };

  return (
    <section id="asset-tag-section" className="space-y-5">
      <input
        ref={uploadInputRef}
        type="file"
        multiple
        accept=".pdf,.jpg,.jpeg,.png,.webp"
        className="hidden"
        onChange={(e) => {
          handleDirectFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Header & Export Toolbar */}
      <div className="rounded-2xl bg-white p-5 sm:p-6 shadow-xs ring-1 ring-slate-900/5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#084089] text-white shadow-sm">
            <Tag className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              بطاقة الأصول الثابتة والباركود
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              صمّم البطاقة أو ارفع ملفات وصور الأصول مباشرة لحفظها في سجل الشركة وتنزيلها كملف PNG أو PDF.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            تفريغ الحقول
          </button>
          <button
            type="button"
            disabled={busyAction === 'save'}
            onClick={handleSaveCard}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 shadow-xs disabled:opacity-50 transition-colors"
          >
            <Save className="h-3.5 w-3.5" />
            {busyAction === 'save' ? 'جاري الحفظ...' : 'حفظ البطاقة'}
          </button>
          <button
            type="button"
            disabled={busyAction === 'png'}
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-bold text-[#084089] hover:bg-sky-100 disabled:opacity-50 transition-colors"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            {busyAction === 'png' ? 'جاري التحميل...' : 'تحميل PNG'}
          </button>
          <button
            type="button"
            disabled={busyAction === 'pdf'}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#084089] px-4 py-2 text-xs font-bold text-white hover:bg-[#06326c] shadow-xs disabled:opacity-50 transition-colors"
          >
            <FileDown className="h-3.5 w-3.5" />
            {busyAction === 'pdf' ? 'جاري التحميل...' : 'تحميل PDF'}
          </button>
        </div>
      </div>

      {/* Live Sticker Card Preview */}
      <div className="rounded-2xl bg-white p-5 sm:p-7 shadow-xs ring-1 ring-slate-900/5 space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="font-bold text-slate-700">المعاينة المباشرة للملصق</span>
          <span>يتم تحديث النص والباركود تلقائياً أثناء الكتابة</span>
        </div>

        <div className="overflow-x-auto pb-1">
          <div
            dir="ltr"
            className="mx-auto w-[900px] h-[240px] rounded-[24px] border border-slate-300 bg-white px-6 py-5 grid grid-cols-[334px_330px_1fr] gap-5 items-stretch select-none shadow-xs"
          >
            {/* Left Column: Asset Code + Code128 Barcode */}
            <div className="flex flex-col justify-between h-full">
              <div className="h-[52px] rounded-[15px] bg-[#084089] text-white flex items-center justify-center text-[17px] font-bold">
                Asset Code / رمز المعدة
              </div>

              <div className="h-[34px] flex items-center justify-center text-[24px] font-extrabold text-slate-950 tracking-tight truncate">
                {form.assetCode.trim() ? (
                  form.assetCode.trim()
                ) : (
                  <span className="text-xs font-normal text-slate-300">—</span>
                )}
              </div>

              <div className="h-[90px] w-full flex items-center justify-center">
                {barcode.totalModules > 0 ? (
                  <svg
                    viewBox={`0 0 ${barcode.totalModules} 90`}
                    preserveAspectRatio="none"
                    className="w-full h-[88px]"
                    role="img"
                    aria-label={`Barcode ${barcode.text}`}
                  >
                    {barcode.bars.map((bar, idx) => (
                      <rect
                        key={`${bar.x}-${idx}`}
                        x={bar.x}
                        y={0}
                        width={bar.width}
                        height={90}
                        fill="#000000"
                      />
                    ))}
                  </svg>
                ) : (
                  <div className="w-full h-[84px] rounded-lg border border-dashed border-slate-200 flex items-center justify-center text-[11px] text-slate-300">
                    Barcode / يظهر الباركود هنا
                  </div>
                )}
              </div>
            </div>

            {/* Center Column: Description / Department / Acquisition Date */}
            <div className="h-[198px] border-[1.6px] border-[#084089] bg-white grid grid-rows-3">
              <div className="px-2.5 py-2 border-b-[1.6px] border-[#084089] flex flex-col justify-between">
                <div className="text-[15px] font-bold text-[#084089] leading-tight">
                  Description / التسمية
                </div>
                <div className="text-[16.5px] font-bold text-slate-950 leading-snug truncate">
                  {form.description.trim()}
                </div>
              </div>

              <div className="px-2.5 py-2 border-b-[1.6px] border-[#084089] flex flex-col justify-between">
                <div className="text-[15px] font-bold text-[#084089] leading-tight">
                  Department / القسم
                </div>
                <div className="text-[16.5px] font-bold text-slate-950 leading-snug truncate">
                  {form.department.trim()}
                </div>
              </div>

              <div className="px-2.5 py-2 flex flex-col justify-between">
                <div className="text-[15px] font-bold text-[#084089] leading-tight">
                  Acquisition Date / تاريخ الاقتناء
                </div>
                {form.acquisitionDate.trim() ? (
                  <div className="text-[16.5px] font-bold text-slate-950 leading-snug truncate">
                    {form.acquisitionDate.trim()}
                  </div>
                ) : (
                  <div className="border-b border-dotted border-slate-500 mb-1.5" />
                )}
              </div>
            </div>

            {/* Right Column: Company Label + Fixed Asset Pill */}
            <div className="flex flex-col justify-between items-center h-[198px] pt-8">
              <div className="w-full text-center text-[24px] font-extrabold text-[#084089] leading-tight truncate min-h-[34px]">
                {form.companyTitle.trim()}
              </div>

              <div className="w-[150px] h-[64px] rounded-[14px] bg-[#084089] text-white flex flex-col items-center justify-center leading-snug px-2">
                <span className="text-[15.5px] font-bold truncate max-w-full">
                  {form.badgeTitleEn.trim() || 'Fixed Asset'}
                </span>
                <span className="text-[15.5px] font-bold truncate max-w-full">
                  {form.badgeTitleAr.trim() || 'ممتلكات ثابتة'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Editable Blank Inputs Form */}
      <div className="rounded-2xl bg-white p-5 sm:p-6 shadow-xs ring-1 ring-slate-900/5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-900">تعبئة بيانات بطاقة الأصل</h3>
          {activeCompanyName && (
            <button
              type="button"
              onClick={() => updateField('companyTitle', activeCompanyName)}
              className="text-xs font-bold text-[#084089] hover:underline"
            >
              استخدام اسم الشركة النشطة ({activeCompanyName})
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <label className="block text-xs font-bold text-slate-700">
            رمز المعدة (Asset Code)
            <input
              type="text"
              dir="ltr"
              value={form.assetCode}
              onChange={(e) => updateField('assetCode', e.target.value)}
              placeholder="NT-CLI-AC-001"
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#084089] focus:outline-none"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            التسمية (Description)
            <input
              type="text"
              value={form.description}
              onChange={(e) => updateField('description', e.target.value)}
              placeholder="مثال: Split A/C / مكيف جداري"
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#084089] focus:outline-none"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            القسم (Department)
            <input
              type="text"
              value={form.department}
              onChange={(e) => updateField('department', e.target.value)}
              placeholder="مثال: Administration / الإدارة"
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#084089] focus:outline-none"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            تاريخ الاقتناء (Acquisition Date)
            <input
              type="text"
              value={form.acquisitionDate}
              onChange={(e) => updateField('acquisitionDate', e.target.value)}
              placeholder="مثال: 2026-12-10 (أو اتركه فارغاً للخط المنقّط)"
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#084089] focus:outline-none"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            اسم الشركة / الجهة (يمين البطاقة)
            <input
              type="text"
              value={form.companyTitle}
              onChange={(e) => updateField('companyTitle', e.target.value)}
              placeholder="مثال: Natheelco"
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#084089] focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs font-bold text-slate-700">
              شارة (EN)
              <input
                type="text"
                dir="ltr"
                value={form.badgeTitleEn}
                onChange={(e) => updateField('badgeTitleEn', e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm font-semibold text-slate-900 focus:bg-white focus:border-[#084089] focus:outline-none"
              />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              شارة (AR)
              <input
                type="text"
                value={form.badgeTitleAr}
                onChange={(e) => updateField('badgeTitleAr', e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm font-semibold text-slate-900 focus:bg-white focus:border-[#084089] focus:outline-none"
              />
            </label>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100">
          <button
            type="button"
            disabled={busyAction === 'save'}
            onClick={handleSaveCard}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 shadow-xs disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            حفظ في سجل البطاقات
          </button>
          <button
            type="button"
            disabled={busyAction === 'png'}
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-bold text-[#084089] hover:bg-sky-100 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            تنزيل كصورة PNG
          </button>
          <button
            type="button"
            disabled={busyAction === 'pdf'}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#084089] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#06326c] shadow-xs disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5" />
            تنزيل كملف PDF
          </button>
        </div>
      </div>

      {/* Upload & Save Existing Asset Tags / Files + Saved List */}
      <div className="rounded-2xl bg-white p-5 sm:p-6 shadow-xs ring-1 ring-slate-900/5 space-y-5">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleDirectFiles(e.dataTransfer.files);
          }}
          onClick={handleDirectUploadClick}
          className={`group cursor-pointer rounded-2xl border-2 border-dashed px-6 py-5 transition-all ${
            dragActive
              ? 'border-[#084089] bg-sky-50/70'
              : 'border-slate-300/90 bg-slate-50/60 hover:border-[#084089]/60 hover:bg-sky-50/30'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#084089] text-white shadow-sm group-hover:scale-105 transition-transform">
                <UploadCloud className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  رفع وحفظ ملفات أو بطاقات أصول جاهزة (PDF, JPG, PNG, WEBP)
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  اسحب الملفات هنا أو اضغط للرفع والحفظ مباشرة داخل قسم بطاقة الأصول للشركة النشطة.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleDirectUploadClick();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#084089] px-4 py-2 text-xs font-bold text-white hover:bg-[#06326c]"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              اختيار ملفات للرفع
            </button>
          </div>
        </div>

        {/* Saved Cards & Files List */}
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-slate-900">
              البطاقات والملفات المحفوظة ({filteredSavedDocs.length})
            </h3>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث برمز المعدة أو اسم الملف..."
                className="w-60 rounded-xl border border-slate-200 bg-slate-50 pr-8 pl-3 py-1.5 text-xs focus:bg-white focus:border-[#084089] focus:outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-[#084089] text-white text-[11px] font-bold">
                  <th className="px-3 py-2.5 border-l border-white/15 text-center w-12">#</th>
                  <th className="px-3 py-2.5 border-l border-white/15">اسم الملف / البطاقة</th>
                  <th className="px-3 py-2.5 border-l border-white/15">التفاصيل / القسم</th>
                  <th className="px-3 py-2.5 border-l border-white/15">الشركة / المشروع</th>
                  <th className="px-3 py-2.5 border-l border-white/15 whitespace-nowrap">تاريخ الحفظ</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredSavedDocs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                      لا توجد بطاقات أو ملفات محفوظة بعد. اضغط «حفظ البطاقة» أو ارفع ملفات من الأعلى لحفظها هنا.
                    </td>
                  </tr>
                ) : (
                  filteredSavedDocs.map((doc, idx) => {
                    const tag = doc.assetTagData || null;
                    return (
                      <tr key={doc.id} className="bg-white hover:bg-sky-50/40 transition-colors">
                        <td className="px-3 py-2.5 text-center font-mono text-slate-500 border-l border-slate-100">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5 border-l border-slate-100">
                          <div className="font-bold text-slate-900 truncate max-w-[260px]" dir="ltr">
                            {doc.fileName}
                          </div>
                          {tag?.assetCode && (
                            <div className="text-[11px] font-mono font-bold text-[#084089] mt-0.5">
                              {tag.assetCode}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 border-l border-slate-100 text-slate-600">
                          {tag ? (
                            <div>
                              <div className="font-semibold text-slate-800 truncate max-w-[220px]">
                                {tag.description || 'بطاقة أصل ثابت'}
                              </div>
                              {tag.department && (
                                <div className="text-[10.5px] text-slate-500">{tag.department}</div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-500">
                              ملف مرفوع ({doc.fileSize ? `${Math.max(1, Math.round(doc.fileSize / 1024))} KB` : ''})
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 border-l border-slate-100 text-slate-700 font-semibold">
                          {getTeamMemberName(doc.uploadedBy)}
                        </td>
                        <td className="px-3 py-2.5 border-l border-slate-100 font-mono text-slate-600 whitespace-nowrap">
                          {formatDateDdMmYyyy(doc.date || (doc.createdAt || '').slice(0, 10))}
                        </td>
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-50 border border-slate-200/80 p-0.5">
                            {tag && (
                              <button
                                type="button"
                                onClick={() => {
                                  setForm({ ...EMPTY_TAG_FORM, ...tag });
                                  onToast?.('تم تحميل بيانات البطاقة للتعديل أو التصدير.', 'info');
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold text-[#084089] hover:bg-white hover:shadow-2xs transition-all"
                                title="تحميل البيانات للتعديل"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                <span>تعديل</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onPreviewDoc?.(doc)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-white hover:text-[#084089] hover:shadow-2xs transition-all"
                              title="عرض"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>عرض</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await downloadOriginalDocumentFile(doc);
                                if (ok) {
                                  onToast?.(`تم تنزيل الملف: ${ok}`, 'success');
                                } else {
                                  onToast?.('تعذر العثور على نسخة الملف الأصلية محلياً.', 'warning');
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold text-emerald-700 hover:bg-white hover:shadow-2xs transition-all"
                              title="تنزيل"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>تنزيل</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteDoc?.(doc)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 transition-all"
                              title="حذف"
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
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
