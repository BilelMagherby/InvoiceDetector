import { useRef, useState } from 'react';
import { Download, RotateCcw, Save, Trash2, Upload, X } from 'lucide-react';
import { DEFAULT_SETTINGS } from '../constants/auditConstants';
import { exportFullBackup, parseBackupFile } from '../exports/backupExport';
import { useAppStore } from '../store/useAppStore';
import { ConfirmModal } from './ConfirmModal';

function SettingsModalForm({
  settings,
  onClose,
  updateSettings,
  restoreFromBackup,
  clearAllLocalData,
  addToast,
}) {
  const [form, setForm] = useState(() => ({
    ...settings,
    vatRatePct: Math.round(Number(settings.vatRate ?? 0.15) * 100 * 100) / 100,
  }));
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const backupInputRef = useRef(null);

  const handleSave = async (e) => {
    e.preventDefault();
    const rate = Number(form.vatRatePct) / 100;
    await updateSettings({
      companyName: form.companyName || 'المشروع العام',
      companyVat: form.companyVat || '',
      currency: form.currency || 'ر.س',
      vatRate: Number.isFinite(rate) && rate >= 0 ? rate : 0.15,
      roundingTolerance: Number(form.roundingTolerance ?? 0.05),
      vatNumberLength: Number(form.vatNumberLength ?? 15),
      vatNumberRegex: form.vatNumberRegex || '^3\\d{13}3$',
      ocrLanguage: form.ocrLanguage || 'eng+ara',
      language: 'ar',
    });
    onClose();
  };

  const handleReset = async () => {
    await updateSettings({ ...DEFAULT_SETTINGS });
    onClose();
  };

  const handleBackupDownload = async () => {
    await exportFullBackup(settings);
    addToast('تم تنزيل النسخة الاحتياطية بنجاح.', 'success');
  };

  const handleBackupRestore = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseBackupFile(file);
      await restoreFromBackup(parsed);
      onClose();
    } catch (err) {
      addToast(`فشل استرجاع النسخة الاحتياطية: ${err.message}`, 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              إعدادات التدقيق وبيانات المشروع
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              تُستخدم لحساب الضريبة ومطابقة بيانات العميل وترويسة تقرير PDF.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                اسم المشروع / الشركة
              </label>
              <input
                type="text"
                value={form.companyName || ''}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                placeholder="مثال: المشروع العام / حائل"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#133b6c] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                الرقم الضريبي للشركة (اختياري)
              </label>
              <input
                type="text"
                value={form.companyVat || ''}
                onChange={(e) => setForm({ ...form, companyVat: e.target.value })}
                placeholder="مثال: 310123456700003"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono focus:border-[#133b6c] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                نسبة الضريبة الافتراضية (%)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="100"
                value={form.vatRatePct}
                onChange={(e) => setForm({ ...form, vatRatePct: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono focus:border-[#133b6c] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">العملة</label>
              <input
                type="text"
                value={form.currency || 'ر.س'}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#133b6c] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                هامش التسامح في التقريب (±)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.roundingTolerance}
                onChange={(e) => setForm({ ...form, roundingTolerance: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono focus:border-[#133b6c] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                لغة التعرف الضوئي (OCR)
              </label>
              <select
                value={form.ocrLanguage}
                onChange={(e) => setForm({ ...form, ocrLanguage: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#133b6c] focus:outline-none"
              >
                <option value="eng+ara">العربية + الإنجليزية (eng+ara)</option>
                <option value="ara">العربية فقط (ara)</option>
                <option value="eng">الإنجليزية فقط (eng)</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-700">
              النسخ الاحتياطي وإدارة البيانات المحلية (IndexedDB)
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleBackupDownload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" />
                تصدير نسخة احتياطية (JSON)
              </button>
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Upload className="h-3.5 w-3.5" />
                استعادة نسخة احتياطية
              </button>
              <input
                ref={backupInputRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={handleBackupRestore}
              />
              <button
                type="button"
                onClick={() => setClearConfirmOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 mr-auto"
              >
                <Trash2 className="h-3.5 w-3.5" />
                مسح جميع البيانات
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              استعادة الافتراضي
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#133b6c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0f2f57]"
              >
                <Save className="h-3.5 w-3.5" />
                حفظ وإعادة الحساب
              </button>
            </div>
          </div>
        </form>
      </div>

      <ConfirmModal
        open={clearConfirmOpen}
        title="مسح جميع الفواتير المستوردة"
        message="سيؤدي هذا إلى حذف جميع الفواتير والإيصالات والملفات المخزنة محلياً في المتصفح نهائياً."
        confirmLabel="مسح الكل"
        onCancel={() => setClearConfirmOpen(false)}
        onConfirm={async () => {
          await clearAllLocalData();
          setClearConfirmOpen(false);
          onClose();
        }}
      />
    </div>
  );
}

export function SettingsModal({ open, onClose }) {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const restoreFromBackup = useAppStore((s) => s.restoreFromBackup);
  const clearAllLocalData = useAppStore((s) => s.clearAllLocalData);
  const addToast = useAppStore((s) => s.addToast);

  if (!open) return null;
  return (
    <SettingsModalForm
      key={JSON.stringify(settings)}
      settings={settings}
      onClose={onClose}
      updateSettings={updateSettings}
      restoreFromBackup={restoreFromBackup}
      clearAllLocalData={clearAllLocalData}
      addToast={addToast}
    />
  );
}
