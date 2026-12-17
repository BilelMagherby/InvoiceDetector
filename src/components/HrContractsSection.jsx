import { useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  FilePlus2,
  FileText,
  GraduationCap,
  Loader2,
  Pencil,
  Printer,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  computeEmploymentTotalWage,
  createDefaultContractData,
  getContractDisplaySummary,
  getContractSections,
  HR_CONTRACT_TYPE_META,
  HR_CONTRACT_TYPES,
  loadStoredHrContracts,
  saveStoredHrContracts,
} from '../constants/hrContracts';
import {
  buildHrContractHtml,
  exportHrContractPdf,
  exportHrRegistryPdf,
  printHrContract,
} from '../exports/hrContractPdf';
import { formatDateDdMmYyyy } from '../utils/formatters';

function buildInitialOpenSections(contractKind) {
  const sections = getContractSections(contractKind);
  const map = {};
  for (const s of sections) {
    map[s.id] = Boolean(s.defaultOpen);
  }
  return map;
}

export function HrContractsSection({
  activeMemberId,
  activeCompanyText,
  language = 'ar',
  addToast,
}) {
  const isEn = language === 'en';
  const tr = (ar, en) => (isEn ? en : ar);
  const companyId = activeMemberId || '__unassigned';

  const [contracts, setContracts] = useState(() => loadStoredHrContracts());
  const [activeTab, setActiveTab] = useState('editor'); // 'editor' | 'registry'
  const [contractKind, setContractKind] = useState(HR_CONTRACT_TYPES.EMPLOYMENT);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(() =>
    createDefaultContractData(HR_CONTRACT_TYPES.EMPLOYMENT, activeCompanyText)
  );
  const [openSections, setOpenSections] = useState(() =>
    buildInitialOpenSections(HR_CONTRACT_TYPES.EMPLOYMENT)
  );
  const [registryFilter, setRegistryFilter] = useState('all'); // 'all' | 'employment' | 'training'
  const [registrySearch, setRegistrySearch] = useState('');
  const [previewContract, setPreviewContract] = useState(null);
  const [busyPdfId, setBusyPdfId] = useState(null);
  const [deleteCandidate, setDeleteCandidate] = useState(null);

  const companyContracts = useMemo(
    () => contracts.filter((c) => c.companyId === companyId),
    [contracts, companyId]
  );

  const employmentCount = useMemo(
    () => companyContracts.filter((c) => c.contractKind === HR_CONTRACT_TYPES.EMPLOYMENT).length,
    [companyContracts]
  );

  const trainingCount = useMemo(
    () => companyContracts.filter((c) => c.contractKind === HR_CONTRACT_TYPES.TRAINING).length,
    [companyContracts]
  );

  const filteredContracts = useMemo(() => {
    const q = registrySearch.trim().toLowerCase();
    return companyContracts.filter((contract) => {
      if (registryFilter !== 'all' && contract.contractKind !== registryFilter) {
        return false;
      }
      if (!q) return true;
      const summary = getContractDisplaySummary(contract);
      const haystack = [
        summary.personName,
        summary.referenceNo,
        summary.jobTitle,
        summary.location,
        summary.idNo,
        summary.nationality,
        HR_CONTRACT_TYPE_META[contract.contractKind]?.label || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [companyContracts, registryFilter, registrySearch]);

  const sections = useMemo(() => getContractSections(contractKind), [contractKind]);

  const handleSelectContractKind = (nextKind) => {
    if (nextKind === contractKind && !editingId) return;
    setContractKind(nextKind);
    setEditingId(null);
    setFormData(createDefaultContractData(nextKind, activeCompanyText));
    setOpenSections(buildInitialOpenSections(nextKind));
  };

  const handleFieldChange = (key, value) => {
    setFormData((prev) => {
      const next = { ...prev, [key]: value };
      if (
        contractKind === HR_CONTRACT_TYPES.EMPLOYMENT &&
        (key === 'basicWage' || key === 'housingAllowance' || key === 'transportationAllowance')
      ) {
        next.totalWage = computeEmploymentTotalWage(next);
      }
      return next;
    });
  };

  const toggleSection = (sectionId) => {
    setOpenSections((prev) => ({ ...prev, [sectionId]: !prev[sectionId] }));
  };

  const setAllSectionsOpen = (isOpen) => {
    const next = {};
    for (const s of sections) next[s.id] = isOpen;
    setOpenSections(next);
  };

  const jumpToSection = (sectionId) => {
    setOpenSections((prev) => ({ ...prev, [sectionId]: true }));
    setTimeout(() => {
      const el = document.getElementById(`hr-sec-${sectionId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleResetDefaults = () => {
    setFormData(createDefaultContractData(contractKind, activeCompanyText));
    addToast('تمت استعادة النصوص الافتراضية القياسية للعقد.', 'info');
  };

  const handleClearFields = () => {
    const empty = {};
    for (const s of sections) {
      for (const f of s.fields) {
        empty[f.key] = '';
      }
    }
    setFormData(empty);
    addToast('تم تفريغ جميع حقول النموذج.', 'info');
  };

  const validateContract = () => {
    if (contractKind === HR_CONTRACT_TYPES.EMPLOYMENT) {
      if (!String(formData.employeeName || '').trim()) {
        addToast('يرجى إدخال اسم الموظف (الطرف الثاني) قبل الحفظ.', 'warning');
        jumpToSection('secondParty');
        return false;
      }
      if (!String(formData.contractNumber || '').trim()) {
        addToast('يرجى إدخال رقم العقد قبل الحفظ.', 'warning');
        jumpToSection('contractInfo');
        return false;
      }
    } else {
      if (!String(formData.recipientName || '').trim()) {
        addToast('يرجى إدخال اسم المتدرب / المستلم قبل الحفظ.', 'warning');
        jumpToSection('headerOfferDetails');
        return false;
      }
      if (!String(formData.offerTitle || '').trim()) {
        addToast('يرجى إدخال عنوان العرض التدريبي قبل الحفظ.', 'warning');
        jumpToSection('headerOfferDetails');
        return false;
      }
    }
    return true;
  };

  const handleSaveContract = (event) => {
    event.preventDefault();
    if (!validateContract()) return;

    const now = new Date().toISOString();
    const cleanedData = Object.fromEntries(
      Object.entries(formData).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])
    );

    let nextContracts;
    if (editingId) {
      nextContracts = contracts.map((c) =>
        c.id === editingId
          ? {
              ...c,
              contractKind,
              data: cleanedData,
              updatedAt: now,
            }
          : c
      );
      addToast('تم تحديث بيانات العقد بنجاح.', 'success');
    } else {
      const newContract = {
        id:
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `hr-contract-${Date.now()}`,
        companyId,
        contractKind,
        data: cleanedData,
        createdAt: now,
        updatedAt: now,
      };
      nextContracts = [newContract, ...contracts];
      addToast(
        contractKind === HR_CONTRACT_TYPES.TRAINING
          ? 'تم حفظ عقد التدريب بنجاح.'
          : 'تم حفظ عقد العمل بنجاح.',
        'success'
      );
    }

    setContracts(nextContracts);
    saveStoredHrContracts(nextContracts);
    setEditingId(null);
    setFormData(createDefaultContractData(contractKind, activeCompanyText));
    setOpenSections(buildInitialOpenSections(contractKind));
    setActiveTab('registry');
  };

  const handleEditContract = (contract) => {
    setContractKind(contract.contractKind);
    setEditingId(contract.id);
    setFormData({
      ...createDefaultContractData(contract.contractKind, activeCompanyText),
      ...(contract.data || {}),
    });
    setOpenSections(buildInitialOpenSections(contract.contractKind));
    setActiveTab('editor');
  };

  const handleDuplicateContract = (contract) => {
    setContractKind(contract.contractKind);
    setEditingId(null);
    const clonedData = {
      ...createDefaultContractData(contract.contractKind, activeCompanyText),
      ...(contract.data || {}),
    };
    if (contract.contractKind === HR_CONTRACT_TYPES.EMPLOYMENT) {
      clonedData.contractNumber = '';
      clonedData.employeeName = '';
      clonedData.idNo = '';
    } else {
      clonedData.recipientName = '';
    }
    setFormData(clonedData);
    setOpenSections(buildInitialOpenSections(contract.contractKind));
    setActiveTab('editor');
    addToast('تم نسخ العقد كقالب جديد. أدخل بيانات الموظف/المتدرب الجديد ثم احفظ.', 'info');
  };

  const handleDeleteContract = (contractId) => {
    const nextContracts = contracts.filter((c) => c.id !== contractId);
    setContracts(nextContracts);
    saveStoredHrContracts(nextContracts);
    setDeleteCandidate(null);
    if (editingId === contractId) {
      setEditingId(null);
      setFormData(createDefaultContractData(contractKind, activeCompanyText));
    }
    addToast('تم حذف العقد من سجل الموارد البشرية.', 'success');
  };

  const handleDownloadSinglePdf = async (contract) => {
    setBusyPdfId(contract.id || 'draft');
    try {
      await exportHrContractPdf(contract, activeCompanyText);
      addToast('تم تنزيل العقد بصيغة PDF بنجاح.', 'success');
    } catch (error) {
      addToast(`تعذر إنشاء ملف PDF: ${error.message}`, 'error');
    } finally {
      setBusyPdfId(null);
    }
  };

  const handlePrintSingle = (contract) => {
    try {
      printHrContract(contract, activeCompanyText);
    } catch (error) {
      addToast(error.message, 'warning');
    }
  };

  const handleDownloadRegistryPdf = async () => {
    if (companyContracts.length === 0) {
      addToast('لا توجد عقود محفوظة لتصديرها في سجل PDF.', 'warning');
      return;
    }
    setBusyPdfId('registry');
    try {
      await exportHrRegistryPdf({
        contracts: companyContracts,
        companyName: activeCompanyText,
      });
      addToast('تم تنزيل سجل عقود الموارد البشرية بصيغة PDF.', 'success');
    } catch (error) {
      addToast(`تعذر إنشاء ملف PDF: ${error.message}`, 'error');
    } finally {
      setBusyPdfId(null);
    }
  };

  const draftContractObj = useMemo(
    () => ({
      id: editingId || 'draft',
      companyId,
      contractKind,
      data: formData,
    }),
    [editingId, companyId, contractKind, formData]
  );

  const previewHtml = useMemo(
    () => (previewContract ? buildHrContractHtml(previewContract, activeCompanyText) : ''),
    [previewContract, activeCompanyText]
  );

  return (
    <div id="human-resources-section" className="space-y-5" dir={isEn ? 'ltr' : 'rtl'}>
      {/* Top Header & KPI Summary */}
      <section className="rounded-2xl bg-white p-5 sm:p-6 shadow-xs ring-1 ring-slate-900/5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0f294a] text-white shadow-xs">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#0f294a]">
                {tr('الموارد البشرية — إدارة العقود', 'Human Resources — Contract Management')}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {tr(
                  `إنشاء وحفظ وطباعة عقود العمل وعقود التدريب الخاصة بـ ${activeCompanyText}`,
                  `Create, save, and print employment & training contracts for ${activeCompanyText}`
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadRegistryPdf}
              disabled={busyPdfId === 'registry'}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 transition-colors"
            >
              {busyPdfId === 'registry' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {tr('تنزيل سجل العقود PDF', 'Export Contracts PDF')}
            </button>
          </div>
        </div>

        {/* Stats + Main View Tabs */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700">
              <FileText className="h-3.5 w-3.5 text-slate-500" />
              {tr('إجمالي العقود:', 'Total Contracts:')} {companyContracts.length}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50 px-3 py-1.5 text-xs font-bold text-[#0f294a] ring-1 ring-sky-200/70">
              <Briefcase className="h-3.5 w-3.5 text-sky-700" />
              {tr('عقود العمل:', 'Employment:')} {employmentCount}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 ring-1 ring-amber-200/70">
              <GraduationCap className="h-3.5 w-3.5 text-amber-700" />
              {tr('عقود التدريب:', 'Training:')} {trainingCount}
            </span>
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${
                activeTab === 'editor'
                  ? 'bg-[#0f294a] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              {editingId
                ? tr('تعديل العقد الحالي', 'Edit Current Contract')
                : tr('إنشاء عقد جديد', 'New Contract')}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('registry')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${
                activeTab === 'registry'
                  ? 'bg-[#0f294a] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              {tr(`سجل العقود المحفوظة (${companyContracts.length})`, `Saved Contracts (${companyContracts.length})`)}
            </button>
          </div>
        </div>
      </section>

      {/* TAB 1: CONTRACT EDITOR */}
      {activeTab === 'editor' && (
        <form onSubmit={handleSaveContract} className="space-y-4">
          {/* Contract Type Selector */}
          <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-900/5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-extrabold text-[#0f294a]">
                  {editingId ? 'تعديل العقد' : 'اختر نوع العقد'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  اختر بين عقد العمل الموحد (16 بنداً) أو عقد التدريب والتأهيل المهني
                </p>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setFormData(createDefaultContractData(contractKind, activeCompanyText));
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  <X className="h-3.5 w-3.5" />
                  إلغاء التعديل
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleSelectContractKind(HR_CONTRACT_TYPES.EMPLOYMENT)}
                className={`flex items-start gap-3.5 rounded-2xl border-2 p-4 text-right transition-all ${
                  contractKind === HR_CONTRACT_TYPES.EMPLOYMENT
                    ? 'border-[#0f294a] bg-sky-50/50 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    contractKind === HR_CONTRACT_TYPES.EMPLOYMENT
                      ? 'bg-[#0f294a] text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <Briefcase className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-slate-900">
                      {HR_CONTRACT_TYPE_META.employment.label}
                    </span>
                    {contractKind === HR_CONTRACT_TYPES.EMPLOYMENT && (
                      <CheckCircle2 className="h-4 w-4 text-[#0f294a] shrink-0" />
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {HR_CONTRACT_TYPE_META.employment.subtitle}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSelectContractKind(HR_CONTRACT_TYPES.TRAINING)}
                className={`flex items-start gap-3.5 rounded-2xl border-2 p-4 text-right transition-all ${
                  contractKind === HR_CONTRACT_TYPES.TRAINING
                    ? 'border-amber-600 bg-amber-50/50 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    contractKind === HR_CONTRACT_TYPES.TRAINING
                      ? 'bg-amber-600 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <GraduationCap className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-slate-900">
                      {HR_CONTRACT_TYPE_META.training.label}
                    </span>
                    {contractKind === HR_CONTRACT_TYPES.TRAINING && (
                      <CheckCircle2 className="h-4 w-4 text-amber-600 shrink-0" />
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {HR_CONTRACT_TYPE_META.training.subtitle}
                  </p>
                </div>
              </button>
            </div>

            {/* Section Navigator & Quick Controls */}
            <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-600">
                  التنقل السريع بين بنود العقد ({sections.length} أقسام):
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAllSectionsOpen(true)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                  >
                    توسيع الكل
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllSectionsOpen(false)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                  >
                    طي الكل
                  </button>
                  <button
                    type="button"
                    onClick={handleResetDefaults}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-[#0f294a] hover:bg-sky-100"
                  >
                    <RotateCcw className="h-3 w-3" />
                    تعبئة البنود القياسية
                  </button>
                  <button
                    type="button"
                    onClick={handleClearFields}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                  >
                    تفريغ الحقول
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {sections.map((section) => {
                  const filledCount = section.fields.filter(
                    (f) => String(formData[f.key] ?? '').trim() !== ''
                  ).length;
                  const allFilled = filledCount === section.fields.length;
                  return (
                    <button
                      key={section.id}
                      type="button"
                      onClick={() => jumpToSection(section.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        allFilled
                          ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100'
                          : 'bg-slate-50 text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {section.number !== '0' && (
                        <span className="font-mono text-[10px] opacity-75">{section.number}.</span>
                      )}
                      <span>{section.title}</span>
                      <span className="font-mono text-[10px] opacity-70">
                        ({filledCount}/{section.fields.length})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Dynamic Contract Sections */}
          <div className="space-y-3">
            {sections.map((section) => {
              const isOpen = Boolean(openSections[section.id]);
              const filledCount = section.fields.filter(
                (f) => String(formData[f.key] ?? '').trim() !== ''
              ).length;

              return (
                <section
                  key={section.id}
                  id={`hr-sec-${section.id}`}
                  className="overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ring-slate-900/5"
                >
                  <button
                    type="button"
                    onClick={() => toggleSection(section.id)}
                    className="flex w-full items-center justify-between gap-3 bg-slate-50/80 px-5 py-3.5 text-right hover:bg-slate-100/80 transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                          contractKind === HR_CONTRACT_TYPES.TRAINING
                            ? 'bg-amber-600 text-white'
                            : 'bg-[#0f294a] text-white'
                        }`}
                      >
                        {section.number === '0' ? '★' : section.number}
                      </span>
                      <h4 className="text-sm font-extrabold text-slate-900">{section.title}</h4>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-slate-600 ring-1 ring-slate-200">
                        {filledCount} / {section.fields.length}
                      </span>
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 text-slate-500" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-500" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div
                      className={`p-5 ${
                        section.layout === 'grid'
                          ? 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3'
                          : 'space-y-4'
                      }`}
                    >
                      {section.fields.map((field) => {
                        const val = formData[field.key] ?? '';
                        const colSpanClass =
                          section.layout === 'grid' && field.type === 'textarea'
                            ? 'sm:col-span-2 xl:col-span-3'
                            : '';

                        return (
                          <label key={field.key} className={`block space-y-1.5 ${colSpanClass}`}>
                            <span className="flex items-center gap-1 text-xs font-bold text-slate-700">
                              <span>{field.label}</span>
                              {field.required && <span className="text-rose-500">*</span>}
                            </span>

                            {field.type === 'select' ? (
                              <select
                                value={val}
                                onChange={(e) => handleFieldChange(field.key, e.target.value)}
                                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0f294a] focus:outline-none"
                              >
                                <option value="">— اختر —</option>
                                {(field.options || []).map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            ) : field.type === 'textarea' ? (
                              <textarea
                                rows={field.rows || 3}
                                value={val}
                                onChange={(e) => handleFieldChange(field.key, e.target.value)}
                                placeholder={field.placeholder || ''}
                                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 focus:border-[#0f294a] focus:outline-none"
                              />
                            ) : (
                              <input
                                type={field.type || 'text'}
                                step={field.type === 'number' ? 'any' : undefined}
                                dir={field.dir || 'rtl'}
                                value={val}
                                onChange={(e) => handleFieldChange(field.key, e.target.value)}
                                placeholder={field.placeholder || ''}
                                className={`w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0f294a] focus:outline-none ${
                                  field.dir === 'ltr' ? 'text-right font-mono' : ''
                                }`}
                              />
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          {/* Bottom Action Bar */}
          <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/95 p-4 shadow-lg ring-1 ring-slate-900/10 backdrop-blur">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0f294a] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#173b69] transition-colors"
              >
                <Save className="h-4 w-4" />
                {editingId ? 'حفظ التعديلات' : 'حفظ العقد في السجل'}
              </button>

              <button
                type="button"
                onClick={() => setPreviewContract(draftContractObj)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <Eye className="h-4 w-4 text-sky-700" />
                معاينة العقد
              </button>

              <button
                type="button"
                onClick={() => handleDownloadSinglePdf(draftContractObj)}
                disabled={busyPdfId === (editingId || 'draft')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 transition-colors"
              >
                {busyPdfId === (editingId || 'draft') ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                تنزيل العقد PDF
              </button>

              <button
                type="button"
                onClick={() => handlePrintSingle(draftContractObj)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <Printer className="h-4 w-4" />
                طباعة
              </button>
            </div>

            <span className="text-[11px] font-semibold text-slate-500">
              النوع المحدد:{' '}
              <strong className="text-[#0f294a]">
                {HR_CONTRACT_TYPE_META[contractKind]?.label}
              </strong>
            </span>
          </div>
        </form>
      )}

      {/* TAB 2: SAVED CONTRACTS REGISTRY */}
      {activeTab === 'registry' && (
        <section className="overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ring-slate-900/5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'all', label: `الكل (${companyContracts.length})` },
                { id: HR_CONTRACT_TYPES.EMPLOYMENT, label: `عقد عمل (${employmentCount})` },
                { id: HR_CONTRACT_TYPES.TRAINING, label: `عقد تدريب (${trainingCount})` },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRegistryFilter(item.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                    registryFilter === item.id
                      ? 'bg-[#0f294a] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={registrySearch}
                onChange={(e) => setRegistrySearch(e.target.value)}
                placeholder="بحث بالاسم، رقم العقد، الهوية، الوظيفة..."
                className="w-full rounded-xl border border-slate-200 py-2 pr-9 pl-3 text-xs focus:border-[#0f294a] focus:outline-none"
              />
            </div>
          </div>

          {filteredContracts.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-3">
              <p className="text-sm font-bold text-slate-600">
                {companyContracts.length === 0
                  ? 'لا توجد عقود محفوظة لهذه الشركة بعد.'
                  : 'لا توجد عقود مطابقة لمعايير البحث الحالية.'}
              </p>
              {companyContracts.length === 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('editor')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f294a] px-4 py-2 text-xs font-bold text-white hover:bg-[#173b69]"
                >
                  <FilePlus2 className="h-4 w-4" />
                  إنشاء أول عقد الآن
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-right text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-bold">نوع العقد</th>
                    <th className="px-4 py-3 font-bold">الاسم (الموظف / المتدرب)</th>
                    <th className="px-4 py-3 font-bold">رقم العقد / المرجع</th>
                    <th className="px-4 py-3 font-bold">الهوية / الإقامة</th>
                    <th className="px-4 py-3 font-bold">المسمى الوظيفي</th>
                    <th className="px-4 py-3 font-bold">تاريخ المباشرة</th>
                    <th className="px-4 py-3 font-bold">الأجر / المكافأة</th>
                    <th className="px-4 py-3 font-bold text-center">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredContracts.map((contract) => {
                    const summary = getContractDisplaySummary(contract);
                    const meta =
                      HR_CONTRACT_TYPE_META[contract.contractKind] ||
                      HR_CONTRACT_TYPE_META.employment;
                    const formattedDate = /^\d{4}-\d{2}-\d{2}$/.test(summary.startDate)
                      ? formatDateDdMmYyyy(summary.startDate)
                      : summary.startDate;

                    return (
                      <tr key={contract.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${meta.badgeClass}`}
                          >
                            {contract.contractKind === HR_CONTRACT_TYPES.TRAINING ? (
                              <GraduationCap className="h-3 w-3" />
                            ) : (
                              <Briefcase className="h-3 w-3" />
                            )}
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-extrabold text-slate-900">
                          {summary.personName}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-700">
                          {summary.referenceNo}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-700">{summary.idNo}</td>
                        <td className="px-4 py-3 text-slate-700">{summary.jobTitle}</td>
                        <td className="px-4 py-3 font-mono text-slate-600">{formattedDate}</td>
                        <td className="px-4 py-3 font-bold text-emerald-700">
                          {summary.compensation}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewContract(contract)}
                              title="معاينة العقد"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditContract(contract)}
                              title="تعديل العقد"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicateContract(contract)}
                              title="نسخ كقالب جديد"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadSinglePdf(contract)}
                              disabled={busyPdfId === contract.id}
                              title="تنزيل PDF"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-60"
                            >
                              {busyPdfId === contract.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Download className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePrintSingle(contract)}
                              title="طباعة العقد"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteCandidate(contract)}
                              title="حذف العقد"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* CONTRACT PREVIEW MODAL */}
      {previewContract && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6 backdrop-blur-xs"
          onClick={() => setPreviewContract(null)}
        >
          <div
            className="flex h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-[#0f294a]">
                  معاينة {HR_CONTRACT_TYPE_META[previewContract.contractKind]?.label}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {getContractDisplaySummary(previewContract).personName}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadSinglePdf(previewContract)}
                  disabled={busyPdfId === (previewContract.id || 'draft')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {busyPdfId === (previewContract.id || 'draft') ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  تنزيل PDF
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintSingle(previewContract)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f294a] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#173b69]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  طباعة
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewContract(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  aria-label="إغلاق المعاينة"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-200/70 p-3 sm:p-5 overflow-hidden">
              <iframe
                title="معاينة العقد"
                srcDoc={previewHtml}
                className="h-full w-full rounded-xl bg-white shadow-md border border-slate-300"
              />
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteCandidate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onClick={() => setDeleteCandidate(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-extrabold text-slate-900">تأكيد حذف العقد</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              هل أنت متأكد من حذف{' '}
              <strong>{HR_CONTRACT_TYPE_META[deleteCandidate.contractKind]?.label}</strong> الخاص بـ{' '}
              <strong>{getContractDisplaySummary(deleteCandidate).personName}</strong>؟ لا يمكن
              التراجع عن هذا الإجراء.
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
                onClick={() => handleDeleteContract(deleteCandidate.id)}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                حذف العقد نهائياً
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
