import { useRef, useState } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_SETTINGS,
  EXTRACTION_MODES,
  GEMINI_MODELS,
} from '../constants/auditConstants';
import { resolveGeminiApiKey, testGeminiConnection } from '../engine/geminiExtractor';
import { exportFullBackup, parseBackupFile } from '../exports/backupExport';
import { useAppStore } from '../store/useAppStore';
import { ConfirmModal } from './ConfirmModal';

function SettingsModalForm({
  settings,
  onClose,
  updateSettings,
  restoreFromBackup,
  clearCurrentMemberDocuments,
  addToast,
}) {
  const [form, setForm] = useState(() => ({
    ...settings,
    vatRatePct: Math.round(Number(settings.vatRate ?? 0.15) * 100 * 100) / 100,
  }));
  const [showKey, setShowKey] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const backupInputRef = useRef(null);

  const hasEnvKey = Boolean(import.meta.env?.VITE_GEMINI_API_KEY?.trim());
  const effectiveKeyActive = Boolean(resolveGeminiApiKey(form));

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
      extractionMode: form.extractionMode || 'auto',
      geminiApiKey: (form.geminiApiKey || '').trim(),
      geminiModel: form.geminiModel || 'gemini-3.5-flash-lite',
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
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              إعدادات التدقيق وربط Gemini AI
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              إعدادات الضريبة، بيانات المشروع، ومفتاح Gemini API لاستخراج الفواتير بدقة عالية.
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
          {/* Gemini AI Extraction Config */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-950">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                إعدادات استخراج الفواتير عبر Gemini AI
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  effectiveKeyActive
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {effectiveKeyActive ? 'المفتاح مفعّل' : 'بدون مفتاح (وضع محلي)'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  وضع الاستخراج
                </label>
                <select
                  value={form.extractionMode || 'auto'}
                  onChange={(e) => setForm({ ...form, extractionMode: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#133b6c] focus:outline-none"
                >
                  {EXTRACTION_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  نموذج Gemini
                </label>
                <select
                  value={form.geminiModel || 'gemini-3.5-flash-lite'}
                  onChange={(e) => setForm({ ...form, geminiModel: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#133b6c] focus:outline-none"
                >
                  {GEMINI_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                مفتاح Gemini API Key {hasEnvKey && '(أو يقرأ تلقائياً من .env)'}
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex items-center flex-1 min-w-[200px]">
                  <input
                    type={showKey ? 'text' : 'password'}
                    dir="ltr"
                    value={form.geminiApiKey || ''}
                    onChange={(e) => {
                      setForm({ ...form, geminiApiKey: e.target.value });
                      setTestResult(null);
                    }}
                    placeholder={hasEnvKey ? 'تم ضبط مفتاح في VITE_GEMINI_API_KEY' : 'AIzaSy...'}
                    className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 py-2 text-xs font-mono focus:border-[#133b6c] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    className="absolute left-2.5 text-slate-400 hover:text-slate-700 p-1"
                    title={showKey ? 'إخفاء المفتاح' : 'إظهار المفتاح'}
                  >
                    {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                <button
                  type="button"
                  disabled={testingKey}
                  onClick={async () => {
                    const keyToTest = resolveGeminiApiKey(form);
                    setTestingKey(true);
                    setTestResult(null);
                    try {
                      await testGeminiConnection(keyToTest, form.geminiModel || 'gemini-3.5-flash-lite');
                      setTestResult({ ok: true, msg: 'تم الاتصال بـ Gemini بنجاح!' });
                    } catch (err) {
                      setTestResult({
                        ok: false,
                        msg: err?.message || 'فشل الاتصال بـ Gemini.',
                      });
                    } finally {
                      setTestingKey(false);
                    }
                  }}
                  className="rounded-xl border border-indigo-300 bg-white px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                >
                  {testingKey ? 'جاري الاختبار...' : 'اختبار الاتصال'}
                </button>
              </div>
              {testResult && (
                <p
                  className={`mt-1.5 text-xs font-semibold ${
                    testResult.ok ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {testResult.msg}
                </p>
              )}
              <p className="text-[11px] text-slate-500 mt-1">
                يُحفظ المفتاح محلياً في متصفحك فقط. يقوم Gemini بقراءة البيانات، بينما يتولى محرك
                JavaScript التحقق الرياضي الصارم من HT وVAT وTTC وكشف التكرار.
              </p>
            </div>
          </div>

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
                لغة التعرف المحلي الاحتياطي (OCR)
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
                مسح مستنداتي فقط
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
        title="مسح مستندات العضو الحالي"
        message="سيؤدي هذا إلى حذف مستندات العضو المحدد وملفاتها فقط. تبقى مستندات بقية الأعضاء ومجموعاتهم محفوظة."
        confirmLabel="مسح مستنداتي"
        onCancel={() => setClearConfirmOpen(false)}
        onConfirm={async () => {
          await clearCurrentMemberDocuments();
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
  const clearCurrentMemberDocuments = useAppStore((s) => s.clearCurrentMemberDocuments);
  const addToast = useAppStore((s) => s.addToast);

  if (!open) return null;
  return (
    <SettingsModalForm
      key={JSON.stringify(settings)}
      settings={settings}
      onClose={onClose}
      updateSettings={updateSettings}
      restoreFromBackup={restoreFromBackup}
      clearCurrentMemberDocuments={clearCurrentMemberDocuments}
      addToast={addToast}
    />
  );
}
