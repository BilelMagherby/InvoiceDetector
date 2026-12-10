import { useMemo, useState } from 'react';
import { Download, FileDown, Image as ImageIcon, RotateCcw, Tag } from 'lucide-react';
import { exportAssetTagPdf, exportAssetTagPng } from '../exports/assetTagExport';
import { encodeCode128B } from '../utils/code128';

const EMPTY_TAG_FORM = {
  assetCode: '',
  description: '',
  department: '',
  acquisitionDate: '',
  companyTitle: '',
  badgeTitleEn: 'Fixed Asset',
  badgeTitleAr: 'ممتلكات ثابتة',
};

export function AssetTagStudio({ activeCompanyName = '', onToast }) {
  const [form, setForm] = useState(EMPTY_TAG_FORM);
  const [exportingType, setExportingType] = useState('');

  const barcode = useMemo(() => encodeCode128B(form.assetCode), [form.assetCode]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleReset = () => {
    setForm(EMPTY_TAG_FORM);
    onToast?.('تم تفريغ جميع حقول البطاقة بنجاح.', 'info');
  };

  const handleDownloadPng = async () => {
    setExportingType('png');
    try {
      const fileName = await exportAssetTagPng(form);
      onToast?.(`تم تنزيل بطاقة الأصل بصيغة PNG: ${fileName}`, 'success');
    } catch (err) {
      onToast?.(`تعذر تصدير الصورة PNG: ${err?.message || 'خطأ غير متوقع'}`, 'error');
    } finally {
      setExportingType('');
    }
  };

  const handleDownloadPdf = async () => {
    setExportingType('pdf');
    try {
      const fileName = await exportAssetTagPdf(form);
      onToast?.(`تم تنزيل بطاقة الأصل بصيغة PDF: ${fileName}`, 'success');
    } catch (err) {
      onToast?.(`تعذر تصدير ملف PDF: ${err?.message || 'خطأ غير متوقع'}`, 'error');
    } finally {
      setExportingType('');
    }
  };

  return (
    <section id="asset-tag-section" className="space-y-5">
      {/* Header & Export Toolbar */}
      <div className="rounded-2xl bg-white p-5 sm:p-6 shadow-xs ring-1 ring-slate-900/5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#084089] text-white shadow-sm">
            <Tag className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              مصمم بطاقة الأصول الثابتة والباركود
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              تبدأ البطاقة فارغة لتعبئتها يدوياً وتوليد الباركود مباشرة، ثم تنزيلها جاهزة بصيغة PNG أو PDF.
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
            disabled={exportingType === 'png'}
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-bold text-[#084089] hover:bg-sky-100 disabled:opacity-50 transition-colors"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            {exportingType === 'png' ? 'جاري التحميل...' : 'تحميل PNG'}
          </button>
          <button
            type="button"
            disabled={exportingType === 'pdf'}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#084089] px-4 py-2 text-xs font-bold text-white hover:bg-[#06326c] shadow-xs disabled:opacity-50 transition-colors"
          >
            <FileDown className="h-3.5 w-3.5" />
            {exportingType === 'pdf' ? 'جاري التحميل...' : 'تحميل PDF'}
          </button>
        </div>
      </div>

      {/* Live Sticker Card Preview (Exact Sticker Layout, LTR inside sticker) */}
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
              {/* Description */}
              <div className="px-2.5 py-2 border-b-[1.6px] border-[#084089] flex flex-col justify-between">
                <div className="text-[15px] font-bold text-[#084089] leading-tight">
                  Description / التسمية
                </div>
                <div className="text-[16.5px] font-bold text-slate-950 leading-snug truncate">
                  {form.description.trim()}
                </div>
              </div>

              {/* Department */}
              <div className="px-2.5 py-2 border-b-[1.6px] border-[#084089] flex flex-col justify-between">
                <div className="text-[15px] font-bold text-[#084089] leading-tight">
                  Department / القسم
                </div>
                <div className="text-[16.5px] font-bold text-slate-950 leading-snug truncate">
                  {form.department.trim()}
                </div>
              </div>

              {/* Acquisition Date */}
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
            disabled={exportingType === 'png'}
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-bold text-[#084089] hover:bg-sky-100 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            تنزيل كصورة PNG
          </button>
          <button
            type="button"
            disabled={exportingType === 'pdf'}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#084089] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#06326c] shadow-xs disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5" />
            تنزيل كملف PDF
          </button>
        </div>
      </div>
    </section>
  );
}
