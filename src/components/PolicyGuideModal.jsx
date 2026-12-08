import { BookOpen, CheckSquare, FolderTree, ShieldCheck, Users, X } from 'lucide-react';
import {
  OFFICIAL_ARCHIVE_FOLDERS,
  POLICY_RESPONSIBILITIES,
  WORKFLOW_STAGES_GUIDE,
} from '../constants/archivePolicy';

export function PolicyGuideContent() {
  return (
    <div className="space-y-6 text-xs text-slate-800 leading-relaxed">
          {/* 5-Stage Workflow */}
          <section className="space-y-3">
            <h4 className="flex items-center gap-2 text-sm font-bold text-[#133b6c]">
              <CheckSquare className="h-4 w-4" />
              مراحل العمل الـ 5 (من الاستلام إلى الأرشفة النهائية)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
              {WORKFLOW_STAGES_GUIDE.map((stage) => (
                <div
                  key={stage.step}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1"
                >
                  <div className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#133b6c] text-[10px] font-bold text-white">
                    {stage.step}
                  </div>
                  <div className="font-bold text-slate-900">{stage.title}</div>
                  <div className="text-[11px] text-slate-600">{stage.detail}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Standard Naming Rule + Examples */}
          <section className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 space-y-2.5">
            <h4 className="text-sm font-bold text-[#133b6c]">
              قاعدة تسمية الملفات الموحدة (يُولدها النظام تلقائياً لكل مستند)
            </h4>
            <div
              dir="ltr"
              className="rounded-lg border border-sky-200 bg-white px-3 py-2 font-mono text-xs font-semibold text-sky-900"
            >
              YYYY-MM-DD_نوع-المستند-رقم-الفاتورة_اسم-المورد-أو-العميل_المبلغ-العملة.pdf
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              {[
                ['2026-12-05_فاتورة-شراء-125_شركة-ABC_1500-SAR.pdf', 'فاتورة مشتريات من المورد ABC بمبلغ 1,500 ريال'],
                ['2026-12-05_فاتورة-بيع-025_عميل-XYZ_800-SAR.pdf', 'فاتورة مبيعات للعميل XYZ بمبلغ 800 ريال'],
                ['2026-12-06_إشعار-دائن-012_شركة-ABC_200-SAR.pdf', 'إشعار دائن من المورد ABC بمبلغ 200 ريال'],
                ['2026-12-06_إشعار-مدين-004_عميل-XYZ_100-SAR.pdf', 'إشعار مدين للعميل XYZ بمبلغ 100 ريال'],
              ].map(([file, desc]) => (
                <div key={file} className="rounded-lg border border-white bg-white px-3 py-2">
                  <div dir="ltr" className="font-mono font-bold text-[#133b6c]">{file}</div>
                  <div className="text-slate-500 mt-0.5">{desc}</div>
                </div>
              ))}
            </div>
          </section>

          {/* 12 Official Folders + Retention */}
          <section className="space-y-2.5">
            <h4 className="flex items-center gap-2 text-sm font-bold text-[#133b6c]">
              <FolderTree className="h-4 w-4" />
              هيكل المجلدات الرسمي (الشركة / السنة المالية / الشهر / التصنيف)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {OFFICIAL_ARCHIVE_FOLDERS.map((folder) => (
                <div
                  key={folder.id}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 flex flex-col justify-between"
                >
                  <div>
                    <div className="font-bold text-slate-900">{folder.label}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{folder.description}</div>
                  </div>
                  <div className="mt-2 pt-1.5 border-t border-slate-100 text-[10px] font-semibold text-emerald-700">
                    الحفظ النظامي: {folder.retentionYears} سنوات ({folder.retentionBasis})
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* ZATCA + VAT + Zakat Compliance Rules */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-2">
              <h4 className="flex items-center gap-2 text-sm font-bold text-amber-950">
                <ShieldCheck className="h-4 w-4 text-amber-700" />
                ضوابط الفوترة الإلكترونية (ZATCA) وضريبة القيمة المضافة
              </h4>
              <ul className="list-disc pr-4 space-y-1.5 text-[11px] text-amber-950">
                <li>المرحلة الأولى (الحفظ الإلكتروني) والمرحلة الثانية (الربط والتكامل مع منصة الهيئة).</li>
                <li>صورة الفاتورة الورقية أو الـ PDF الممسوح ضوئياً لا تعد وحدها فاتورة إلكترونية متوافقة؛ يجب حفظ الملف الإلكتروني الأصلي (XML/PDF-A3).</li>
                <li>يُحظر تعديل أو حذف فاتورة إلكترونية مصدرة لتصحيح خطأ؛ يتم التصحيح عبر إشعار دائن أو إشعار مدين.</li>
                <li>مدد الحفظ لضريبة القيمة المضافة: <strong>6 سنوات</strong> عموماً، <strong>11 سنة</strong> للأصول المنقولة، و<strong>15 سنة</strong> للأصول غير المنقولة.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
              <h4 className="flex items-center gap-2 text-sm font-bold text-emerald-950">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                متطلبات الزكاة والأمن السيبراني للأرشيف
              </h4>
              <ul className="list-disc pr-4 space-y-1.5 text-[11px] text-emerald-950">
                <li>وفقاً للائحة التنفيذية لجباية الزكاة: الاحتفاظ بالمستندات والقوائم وميزان المراجعة والأصول والذمم داخل المملكة لمدة <strong>لا تقل عن 10 سنوات</strong>.</li>
                <li>إرفاق أمر الشراء ومحضر استلام البضاعة/اعتماد الخدمة مع فواتير المشتريات قبل تسجيل القيد.</li>
                <li>منع التكرار عبر التحقق من رقم الفاتورة، رمز الموافقة، التطابق المالي، وبصمة الملف SHA-256.</li>
                <li>حفظ نسخة احتياطية مستقلة (JSON / Excel الفهرس الإلكتروني) واختبار استرجاعها دورياً.</li>
              </ul>
            </div>
          </section>

          {/* Responsibilities Matrix */}
          <section className="space-y-2">
            <h4 className="flex items-center gap-2 text-sm font-bold text-[#133b6c]">
              <Users className="h-4 w-4" />
              توزيع المسؤوليات
            </h4>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="px-3 py-2 border-b border-slate-200 w-48">الجهة المسؤولة</th>
                    <th className="px-3 py-2 border-b border-slate-200">المهام والضوابط</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {POLICY_RESPONSIBILITIES.map((item) => (
                    <tr key={item.role} className="bg-white">
                      <td className="px-3 py-2 font-bold text-[#133b6c]">{item.role}</td>
                      <td className="px-3 py-2 text-slate-700">{item.duties}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
    </div>
  );
}

export function PolicyGuideModal({ open, onClose }) {
  if (!open) return null;

  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-6 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#133b6c] text-white">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                دليل تصنيف الفواتير الرقمية وتسميتها وأرشفتها (ZATCA &amp; الزكاة)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                المرجع التشغيلي المعتمد لتسمية الملفات، هيكلة المجلدات الـ 12، مدد الحفظ النظامية، وتوزيع المسؤوليات
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <PolicyGuideContent />
        </div>

        <div className="border-t border-slate-200 px-6 py-3 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#133b6c] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0f2f57]"
          >
            إغلاق الدليل
          </button>
        </div>
      </div>
    </div>
  );
}
