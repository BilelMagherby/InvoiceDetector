import { useState } from 'react';
import { Calculator, CheckCircle2, X } from 'lucide-react';
import {
  AUDIT_STATUS_LIST,
  DOCUMENT_TYPES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
} from '../constants/auditConstants';
import { getTeamMemberName } from '../constants/teamConstants';
import { translateDocTypeAr } from '../engine/auditEngine';
import { getAccountingPeriod } from '../engine/workspaceData';
import { round2, toNumericOrNull } from '../utils/formatters';

function InvoiceEditForm({
  doc,
  projects = [],
  vatRate = 0.15,
  onClose,
  onSave,
  onMarkVerified,
  onClearDuplicate,
}) {
  const [form, setForm] = useState(() => ({
    invoiceNumber: doc.invoiceNumber || '',
    date: doc.date || '',
    time: doc.time || '',
    supplierName: doc.supplierName || '',
    supplierVat: doc.supplierVat || '',
    documentType: doc.documentType || 'Unknown Document',
    customerName: doc.customerName || '',
    customerVat: doc.customerVat || '',
    amountHT: doc.amountHT ?? '',
    vatAmount: doc.vatAmount ?? '',
    totalTTC: doc.totalTTC ?? '',
    paymentMethod: doc.paymentMethod || 'غير محدد',
    paymentStatus: doc.paymentStatus || 'غير محدد',
    auditStatus: doc.auditStatus || 'NEEDS REVIEW',
    projectId: doc.projectId || 'default',
    accountingPeriod: getAccountingPeriod(doc),
  }));

  const handleCalculateFromTTC = () => {
    const ttc = toNumericOrNull(form.totalTTC);
    if (ttc === null) return;
    const ht = round2(ttc / (1 + vatRate));
    const vat = round2(ttc - ht);
    setForm((prev) => ({
      ...prev,
      amountHT: ht,
      vatAmount: vat,
    }));
  };

  const handleCalculateFromHT = () => {
    const ht = toNumericOrNull(form.amountHT);
    if (ht === null) return;
    const vat = round2(ht * vatRate);
    const ttc = round2(ht + vat);
    setForm((prev) => ({
      ...prev,
      vatAmount: vat,
      totalTTC: ttc,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const statusChangedManually = form.auditStatus !== doc.auditStatus;
    await onSave(doc.id, {
      ...form,
      amountHT: toNumericOrNull(form.amountHT),
      vatAmount: toNumericOrNull(form.vatAmount),
      totalTTC: toNumericOrNull(form.totalTTC),
      needsManualReview: false,
      manualOverride: statusChangedManually ? true : doc.manualOverride,
      manualVerified: form.auditStatus === 'COMPLETE' ? true : doc.manualVerified,
    });
    onClose();
  };

  const statusArabicMap = {
    COMPLETE: 'مكتملة',
    INCOMPLETE: 'ناقصة',
    'NEEDS REVIEW': 'تحتاج مراجعة',
    DUPLICATE: 'مكررة',
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
          <div>
            <h3 className="text-base font-bold text-slate-900">تعديل بيانات الفاتورة والمبالغ</h3>
            <p className="text-xs text-slate-500 mt-0.5">{doc.fileName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">المجموعة</label>
              <select
                value={form.projectId}
                onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>{project.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">فترة المحاسبة</label>
              <input
                type="month"
                value={form.accountingPeriod}
                onChange={(e) => setForm({ ...form, accountingPeriod: e.target.value })}
                required
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">رفع بواسطة</label>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                {getTeamMemberName(doc.uploadedBy)}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">نوع المستند</label>
              <select
                value={form.documentType}
                onChange={(e) => setForm({ ...form, documentType: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:border-[#133b6c] focus:outline-none"
              >
                {DOCUMENT_TYPES.map((dt) => (
                  <option key={dt} value={dt}>
                    {translateDocTypeAr(dt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                رقم الفاتورة / الإيصال
              </label>
              <input
                type="text"
                value={form.invoiceNumber}
                onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })}
                placeholder="غير محدد"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#133b6c] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">التاريخ</label>
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm focus:border-[#133b6c] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">الوقت</label>
                <input
                  type="text"
                  placeholder="HH:MM"
                  value={form.time}
                  onChange={(e) => setForm({ ...form, time: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm focus:border-[#133b6c] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">اسم المزود</label>
              <input
                type="text"
                value={form.supplierName}
                onChange={(e) => setForm({ ...form, supplierName: e.target.value })}
                placeholder="غير مذكور"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#133b6c] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                الرقم الضريبي للمزود
              </label>
              <input
                type="text"
                value={form.supplierVat}
                onChange={(e) => setForm({ ...form, supplierVat: e.target.value })}
                placeholder="غير مذكور"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono focus:border-[#133b6c] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                اسم العميل (اختياري)
              </label>
              <input
                type="text"
                value={form.customerName}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#133b6c] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                الرقم الضريبي للعميل (اختياري)
              </label>
              <input
                type="text"
                value={form.customerVat}
                onChange={(e) => setForm({ ...form, customerVat: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono focus:border-[#133b6c] focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">المبالغ المالية (ر.س)</span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCalculateFromTTC}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-[#133b6c] hover:bg-slate-100"
                >
                  <Calculator className="h-3.5 w-3.5" />
                  حساب HT والضريبة ({(vatRate * 100).toFixed(0)}%) من المجموع TTC
                </button>
                <button
                  type="button"
                  onClick={handleCalculateFromHT}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <Calculator className="h-3.5 w-3.5" />
                  حساب الضريبة وTTC من HT
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  قبل الضريبة (HT)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.amountHT}
                  onChange={(e) => setForm({ ...form, amountHT: e.target.value })}
                  placeholder="غير محدد"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono focus:border-[#133b6c] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  الضريبة (%{(vatRate * 100).toFixed(0)})
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.vatAmount}
                  onChange={(e) => setForm({ ...form, vatAmount: e.target.value })}
                  placeholder="غير محدد"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono focus:border-[#133b6c] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">المجموع (TTC)</label>
                <input
                  type="number"
                  step="0.01"
                  value={form.totalTTC}
                  onChange={(e) => setForm({ ...form, totalTTC: e.target.value })}
                  placeholder="غير محدد"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono font-semibold focus:border-[#133b6c] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">طريقة الخلاص</label>
              <input
                type="text"
                list="payment-methods-list"
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#133b6c] focus:outline-none"
              />
              <datalist id="payment-methods-list">
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">حالة الدفع</label>
              <select
                value={form.paymentStatus}
                onChange={(e) => setForm({ ...form, paymentStatus: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#133b6c] focus:outline-none"
              >
                {PAYMENT_STATUSES.map((ps) => (
                  <option key={ps} value={ps}>
                    {ps}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">حالة التدقيق</label>
              <select
                value={form.auditStatus}
                onChange={(e) => setForm({ ...form, auditStatus: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#133b6c] focus:outline-none"
              >
                {AUDIT_STATUS_LIST.map((st) => (
                  <option key={st} value={st}>
                    {statusArabicMap[st] || st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center gap-2">
              {doc.auditStatus === 'DUPLICATE' && onClearDuplicate && (
                <button
                  type="button"
                  onClick={async () => {
                    await onClearDuplicate(doc.id);
                    onClose();
                  }}
                  className="rounded-lg border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-semibold text-purple-700 hover:bg-purple-100"
                >
                  ليست مكررة (استعادة)
                </button>
              )}
              {onMarkVerified && doc.auditStatus !== 'COMPLETE' && doc.auditStatus !== 'DUPLICATE' && (
                <button
                  type="button"
                  onClick={async () => {
                    await onMarkVerified(doc.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  اعتماد كمكتملة
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#133b6c] px-5 py-2 text-sm font-medium text-white hover:bg-[#0f2f57] shadow-xs"
              >
                حفظ وإعادة الحساب
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function InvoiceEditModal(props) {
  if (!props.doc) return null;
  return <InvoiceEditForm key={props.doc.id} {...props} />;
}
