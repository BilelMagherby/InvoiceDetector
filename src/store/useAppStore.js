import { create } from 'zustand';
import {
  getDocumentRetention,
  normalizeArchiveCategoryId,
  suggestArchiveCategory,
} from '../constants/archivePolicy';
import {
  AUDIT_STATUSES,
  DEFAULT_SETTINGS,
  DUPLICATE_FLAGS,
  SETTINGS_STORAGE_KEY,
} from '../constants/auditConstants';
import {
  ACTIVE_MEMBER_STORAGE_KEY,
  addCustomCompany,
  DEFAULT_PROJECT_ID,
  getAllCompanies,
  getTeamMemberName,
  isKnownCompanyId,
} from '../constants/teamConstants';
import {
  dbDeleteDocument,
  dbGetAllDocuments,
  dbGetAllFileBlobs,
  dbGetAllProjects,
  dbPutFileBlob,
  dbPutManyDocuments,
  dbPutProject,
  dbRestoreBackup,
} from '../db/indexedDb';
import { auditAllDocuments } from '../engine/auditEngine';
import {
  ensureWorkspaceProjects,
  getAccountingPeriod,
  normalizeWorkspaceDocument,
} from '../engine/workspaceData';
import { generateId } from '../utils/formatters';

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    if (parsed.geminiModel === 'gemini-2.5-flash' || parsed.geminiModel === 'gemini-2.5-pro') {
      parsed.geminiModel = 'gemini-3.5-flash-lite';
    }
    return parsed;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

function loadActiveMember() {
  try {
    const savedId = localStorage.getItem(ACTIVE_MEMBER_STORAGE_KEY);
    return isKnownCompanyId(savedId) ? savedId : '';
  } catch {
    return '';
  }
}

function buildNewDocumentRecord(docInput, activeMemberId) {
  const uploadedBy = docInput.uploadedBy || activeMemberId;
  if (!isKnownCompanyId(uploadedBy)) {
    throw new Error('اختر الشركة التي تعمل عليها قبل رفع المستندات.');
  }
  const id = docInput.id || generateId('doc');
  const now = new Date().toISOString();
  const initialCategory = normalizeArchiveCategoryId(docInput.archiveCategory || '');
  const defaultZatcaStatus =
    docInput.zatcaStatus ||
    (docInput.documentType === 'POS Receipt' ||
    docInput.documentType === 'Mada Receipt' ||
    docInput.documentType === 'Payment Receipt'
      ? 'لا ينطبق (إيصال / مستند غير ضريبي)'
      : docInput.supplierVat
      ? 'متوافقة (المرحلة الأولى - حفظ إلكتروني)'
      : 'مستند ممسوح ضوئياً (يلزم حفظ الأصل الإلكتروني)');
  const retention = getDocumentRetention({
    ...docInput,
    archiveCategory: initialCategory,
  });
  return {
    id,
    projectId: docInput.projectId || DEFAULT_PROJECT_ID,
    archiveCategory: initialCategory,
    archivePeriod: docInput.archivePeriod || '',
    archiveOnly: Boolean(docInput.archiveOnly),
    assetTagData: docInput.assetTagData || null,
    uploadedBy,
    accountingPeriod: docInput.accountingPeriod || getAccountingPeriod(docInput),
    fileName: docInput.fileName,
    fileType: docInput.fileType,
    fileSize: docInput.fileSize,
    fileHash: docInput.fileHash || '',
    invoiceNumber: docInput.invoiceNumber || '',
    approvalCode: docInput.approvalCode || '',
    date: docInput.date || '',
    time: docInput.time || '',
    printDate: docInput.printDate || '',
    dateDiscrepancy: docInput.dateDiscrepancy || '',
    hasItemization: Boolean(docInput.hasItemization),
    description: docInput.description || '',
    supplierName: docInput.supplierName || '',
    supplierVat: docInput.supplierVat || '',
    documentType: docInput.documentType || 'Unknown Document',
    customerName: docInput.customerName || '',
    customerVat: docInput.customerVat || '',
    amountHT: docInput.amountHT ?? null,
    vatAmount: docInput.vatAmount ?? null,
    totalTTC: docInput.totalTTC ?? null,
    paymentMethod: docInput.paymentMethod || 'Not Specified',
    paymentStatus: docInput.paymentStatus || 'Not Specified',
    paymentDate: docInput.paymentDate || '',
    journalEntryNumber: docInput.journalEntryNumber || '',
    poNumber: docInput.poNumber || '',
    poMatched: Boolean(docInput.poMatched),
    zatcaStatus: defaultZatcaStatus,
    zatcaUuid: docInput.zatcaUuid || '',
    originalElectronicStored: docInput.originalElectronicStored ?? true,
    retentionYears: docInput.retentionYears || retention.years,
    reviewedBy: docInput.reviewedBy || getTeamMemberName(uploadedBy),
    reviewedAt: docInput.reviewedAt || now.slice(0, 10),
    calculationNote: docInput.calculationNote || '',
    needsManualReview: Boolean(docInput.needsManualReview),
    manualVerified: false,
    manualOverride: false,
    overrideReason: '',
    auditStatus: AUDIT_STATUSES.NEEDS_REVIEW,
    duplicateFlag: DUPLICATE_FLAGS.NONE,
    duplicateOfId: null,
    duplicateOfRef: '',
    rawText: docInput.rawText || '',
    ocrConfidence: docInput.ocrConfidence ?? null,
    extractionMethod: docInput.extractionMethod || '',
    createdAt: now,
    updatedAt: now,
  };
}

export const useAppStore = create((set, get) => ({
  initialized: false,
  loading: false,
  projects: [],
  companies: getAllCompanies(),
  documents: [],
  activeMemberId: loadActiveMember(),
  settings: loadSettings(),
  toasts: [],

  addToast: (message, type = 'info') => {
    const id = generateId('toast');
    set((state) => ({
      toasts: [...state.toasts, { id, message, type }],
    }));
    setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.filter((t) => t.id !== id),
      }));
    }, 4500);
  },

  removeToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),

  initializeApp: async () => {
    if (get().initialized) return;
    set({ loading: true });
    try {
      const [storedProjects, rawDocs] = await Promise.all([
        dbGetAllProjects(),
        dbGetAllDocuments(),
      ]);
      const settings = get().settings;
      const workspaceDocs = rawDocs.map(normalizeWorkspaceDocument);
      const projects = ensureWorkspaceProjects(
        storedProjects,
        workspaceDocs,
        settings.companyName || 'المشروع العام'
      );
      await Promise.all(projects.map((project) => dbPutProject(project)));
      const auditedDocs = auditAllDocuments(workspaceDocs, settings);
      await dbPutManyDocuments(auditedDocs);
      set({
        projects,
        documents: auditedDocs.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '')),
        initialized: true,
        loading: false,
      });
    } catch (err) {
      set({ loading: false, initialized: true });
      get().addToast(`Failed to load local database: ${err.message}`, 'error');
    }
  },

  setLanguage: (language) => {
    const nextLang = language === 'en' ? 'en' : 'ar';
    const nextSettings = { ...get().settings, language: nextLang };
    saveSettings(nextSettings);
    set({ settings: nextSettings });
  },

  updateSettings: async (partialSettings) => {
    const nextSettings = { ...get().settings, ...partialSettings };
    saveSettings(nextSettings);
    const reAudited = auditAllDocuments(get().documents, nextSettings);
    await dbPutManyDocuments(reAudited);
    set({ settings: nextSettings, documents: reAudited });
    get().addToast('Settings saved and financial totals recalculated.', 'success');
  },

  setActiveMember: (memberId) => {
    if (memberId && !isKnownCompanyId(memberId)) {
      get().addToast('الشركة المحددة غير موجودة في القائمة.', 'error');
      return false;
    }
    try {
      if (memberId) localStorage.setItem(ACTIVE_MEMBER_STORAGE_KEY, memberId);
      else localStorage.removeItem(ACTIVE_MEMBER_STORAGE_KEY);
    } catch (err) {
      get().addToast(`تعذر حفظ الشركة النشطة محلياً: ${err.message}`, 'error');
      return false;
    }
    set({ activeMemberId: memberId });
    return true;
  },

  addCompanyProject: (name) => {
    const result = addCustomCompany(name);
    if (!result.ok) {
      get().addToast(result.error, 'warning');
      return null;
    }
    try {
      localStorage.setItem(ACTIVE_MEMBER_STORAGE_KEY, result.company.id);
    } catch {
      // ignore storage errors
    }
    set({
      companies: result.companies,
      activeMemberId: result.company.id,
    });
    get().addToast(`تمت إضافة المشروع "${result.company.name}" وتفعيله للعمل عليه.`, 'success');
    return result.company;
  },

  addProject: async (name) => {
    const cleanedName = String(name || '').trim();
    if (!cleanedName) {
      get().addToast('أدخل اسم المجموعة أولاً.', 'warning');
      return false;
    }
    if (get().projects.some(
      (project) => String(project.name || '').toLocaleLowerCase() === cleanedName.toLocaleLowerCase()
    )) {
      get().addToast('توجد مجموعة بهذا الاسم بالفعل.', 'warning');
      return false;
    }
    const project = {
      id: generateId('group'),
      name: cleanedName,
      createdAt: new Date().toISOString(),
    };
    await dbPutProject(project);
    set((state) => ({ projects: [...state.projects, project] }));
    get().addToast(`تم إنشاء مساحة المجموعة "${cleanedName}".`, 'success');
    return project;
  },

  /**
   * Automatically inserts a processed document directly into the audit table
   * and recalculates duplicates & totals immediately.
   */
  addDocumentWithBlob: async (docInput, fileBlob) => {
    const newDoc = buildNewDocumentRecord(docInput, get().activeMemberId);
    if (fileBlob) {
      await dbPutFileBlob({
        id: newDoc.id,
        blob: fileBlob,
        mimeType: docInput.fileType,
        fileName: docInput.fileName,
      });
    }

    const nextDocs = [...get().documents, newDoc];
    const reAudited = auditAllDocuments(nextDocs, get().settings);
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    return reAudited.find((d) => d.id === newDoc.id);
  },

  addDocumentsBatch: async (entries = []) => {
    if (!entries || entries.length === 0) return [];
    const activeMemberId = get().activeMemberId;
    const newDocs = [];

    for (const { docInput, fileBlob } of entries) {
      const newDoc = buildNewDocumentRecord(docInput, activeMemberId);
      newDocs.push({ newDoc, fileBlob, docInput });
    }

    await Promise.all(
      newDocs
        .filter((entry) => Boolean(entry.fileBlob))
        .map(({ newDoc, fileBlob, docInput }) =>
          dbPutFileBlob({
            id: newDoc.id,
            blob: fileBlob,
            mimeType: docInput.fileType,
            fileName: docInput.fileName,
          })
        )
    );

    const addedIds = new Set(newDocs.map((e) => e.newDoc.id));
    const nextDocs = [...get().documents, ...newDocs.map((e) => e.newDoc)];
    const reAudited = auditAllDocuments(nextDocs, get().settings);
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    return reAudited.filter((d) => addedIds.has(d.id));
  },

  updateDocument: async (docId, updates) => {
    const existing = get().documents.find((d) => d.id === docId);
    if (!existing) return null;
    const now = new Date().toISOString();

    const updated = {
      ...existing,
      ...updates,
      archiveCategory:
        updates.archiveCategory !== undefined
          ? normalizeArchiveCategoryId(updates.archiveCategory)
          : existing.archiveCategory,
      reviewedBy: updates.reviewedBy || existing.reviewedBy || getTeamMemberName(get().activeMemberId),
      reviewedAt: updates.reviewedAt || now.slice(0, 10),
      uploadedBy: updates.uploadedBy !== undefined ? updates.uploadedBy : existing.uploadedBy,
      updatedAt: now,
    };

    const nextDocs = get().documents.map((d) => (d.id === docId ? updated : d));
    const reAudited = auditAllDocuments(nextDocs, get().settings);
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    get().addToast(`تم حفظ التعديلات على "${updated.fileName}" وتحديث الجدول.`, 'success');
    return reAudited.find((d) => d.id === docId);
  },

  assignDocumentsToArchive: async (docIds, archiveCategory, categoryLabel = '', archivePeriod = '') => {
    const idSet = new Set(docIds || []);
    const normalizedCategory = normalizeArchiveCategoryId(archiveCategory);
    if (idSet.size === 0 || !normalizedCategory) return 0;
    const now = new Date().toISOString();
    const reviewer = getTeamMemberName(get().activeMemberId);
    let updatedCount = 0;

    const nextDocs = get().documents.map((d) => {
      if (!idSet.has(d.id)) return d;
      updatedCount += 1;
      const suggestedRetention = getDocumentRetention({
        ...d,
        archiveCategory: normalizedCategory,
        retentionYears: undefined,
      }).years;
      return {
        ...d,
        archiveCategory: normalizedCategory,
        archivePeriod: archivePeriod || d.archivePeriod || getAccountingPeriod(d),
        retentionYears:
          d.archiveCategory === normalizedCategory && d.retentionYears
            ? d.retentionYears
            : suggestedRetention,
        reviewedBy: d.reviewedBy || (reviewer !== 'غير منسوبة' ? reviewer : ''),
        reviewedAt: d.reviewedAt || now.slice(0, 10),
        updatedAt: now,
      };
    });

    if (updatedCount === 0) return 0;
    const reAudited = auditAllDocuments(nextDocs, get().settings);
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    get().addToast(
      `تمت إضافة ${updatedCount} مستند إلى قسم "${categoryLabel || normalizedCategory}".`,
      'success'
    );
    return updatedCount;
  },

  autoClassifyArchiveDocuments: async (docIds) => {
    const idSet = new Set(docIds || []);
    if (idSet.size === 0) return 0;
    const now = new Date().toISOString();
    const reviewer = getTeamMemberName(get().activeMemberId);
    let updatedCount = 0;

    const nextDocs = get().documents.map((d) => {
      if (!idSet.has(d.id)) return d;
      const targetCat = suggestArchiveCategory(d);
      const suggestedRetention = getDocumentRetention({
        ...d,
        archiveCategory: targetCat,
        retentionYears: undefined,
      }).years;
      updatedCount += 1;
      return {
        ...d,
        archiveCategory: targetCat,
        archivePeriod: d.archivePeriod || getAccountingPeriod(d),
        retentionYears: d.retentionYears || suggestedRetention,
        reviewedBy: d.reviewedBy || (reviewer !== 'غير منسوبة' ? reviewer : ''),
        reviewedAt: d.reviewedAt || now.slice(0, 10),
        updatedAt: now,
      };
    });

    if (updatedCount === 0) return 0;
    const reAudited = auditAllDocuments(nextDocs, get().settings);
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    get().addToast(`تم تصنيف ${updatedCount} مستند تلقائياً على مجلدات الأرشيف الرسمية.`, 'success');
    return updatedCount;
  },

  markDocumentVerified: async (docId) => {
    const existing = get().documents.find((d) => d.id === docId);
    if (!existing) return;
    const now = new Date().toISOString();
    const updated = {
      ...existing,
      manualVerified: true,
      manualOverride: true,
      auditStatus: AUDIT_STATUSES.COMPLETE,
      needsManualReview: false,
      updatedAt: now,
    };
    const nextDocs = get().documents.map((d) => (d.id === docId ? updated : d));
    const reAudited = auditAllDocuments(nextDocs, get().settings);
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    get().addToast(`تم اعتماد "${existing.fileName}" كمكتملة.`, 'success');
  },

  clearDuplicateFlag: async (docId) => {
    const existing = get().documents.find((d) => d.id === docId);
    if (!existing) return;
    const now = new Date().toISOString();
    const updated = {
      ...existing,
      duplicateFlag: DUPLICATE_FLAGS.CLEARED,
      duplicateOfId: null,
      duplicateOfRef: '',
      updatedAt: now,
    };
    const nextDocs = get().documents.map((d) => (d.id === docId ? updated : d));
    const reAudited = auditAllDocuments(nextDocs, get().settings);
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    get().addToast(`تمت استعادة "${existing.fileName}" وإلغاء وسم التكرار.`, 'success');
  },

  deleteDocument: async (docId) => {
    const existing = get().documents.find((d) => d.id === docId);
    if (!existing) return;
    await dbDeleteDocument(docId);
    const remaining = get().documents.filter((d) => d.id !== docId);
    const reAudited = auditAllDocuments(remaining, get().settings);
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    get().addToast(`تم حذف "${existing?.fileName || docId}" وإعادة حساب المجاميع.`, 'success');
  },

  restoreFromBackup: async (backupData) => {
    const activeMemberId = get().activeMemberId;
    if (!activeMemberId) {
      get().addToast('اختر الشركة أولاً قبل استعادة نسخة احتياطية.', 'warning');
      return;
    }
    const [currentProjects, currentDocs, currentBlobs] = await Promise.all([
      dbGetAllProjects(),
      dbGetAllDocuments(),
      dbGetAllFileBlobs(),
    ]);
    const currentOwnedIds = new Set(
      currentDocs.filter((doc) => doc.uploadedBy === activeMemberId).map((doc) => doc.id)
    );
    const restoredDocs = (backupData.documents || []).filter(
      (doc) => doc.uploadedBy === activeMemberId
    );
    const restoredIds = new Set(restoredDocs.map((doc) => doc.id));
    const mergedDocs = [
      ...currentDocs.filter((doc) => doc.uploadedBy !== activeMemberId),
      ...restoredDocs,
    ];
    const mergedBlobs = [
      ...currentBlobs.filter((blob) => !currentOwnedIds.has(blob.id)),
      ...(backupData.fileBlobs || []).filter((blob) => restoredIds.has(blob.id)),
    ];
    const mergedProjects = Array.from(
      new Map(
        [...currentProjects, ...(backupData.projects || [])].map((project) => [project.id, project])
      ).values()
    );
    await dbRestoreBackup({
      projects: mergedProjects,
      documents: mergedDocs,
      fileBlobs: mergedBlobs,
    });
    if (backupData.settings) {
      const nextSettings = { ...DEFAULT_SETTINGS, ...backupData.settings };
      saveSettings(nextSettings);
      set({ settings: nextSettings });
    }
    const [storedProjects, rawDocs] = await Promise.all([
      dbGetAllProjects(),
      dbGetAllDocuments(),
    ]);
    const workspaceDocs = rawDocs.map(normalizeWorkspaceDocument);
    const projects = ensureWorkspaceProjects(
      storedProjects,
      workspaceDocs,
      get().settings.companyName || 'المشروع العام'
    );
    await Promise.all(projects.map((project) => dbPutProject(project)));
    const reAudited = auditAllDocuments(workspaceDocs, get().settings);
    await dbPutManyDocuments(reAudited);
    set({
      projects,
      documents: reAudited.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '')),
    });
    const skippedCount = (backupData.documents || []).length - restoredDocs.length;
    get().addToast(
      `تمت استعادة ${restoredDocs.length} مستند للشركة الحالية؛ تم تجاهل ${skippedCount} مستند لبقية الشركات للحفاظ على ملفاتها.`,
      skippedCount > 0 ? 'warning' : 'success'
    );
  },

  claimDocument: async (docId) => {
    const activeMemberId = get().activeMemberId;
    const existing = get().documents.find((doc) => doc.id === docId);
    if (!activeMemberId) {
      get().addToast('اختر الشركة أولاً قبل إسناد المستند.', 'warning');
      return false;
    }
    if (!existing || existing.uploadedBy) {
      get().addToast('لا يمكن إسناد هذا المستند؛ فهو غير موجود أو منسوب لشركة بالفعل.', 'warning');
      return false;
    }
    const updated = {
      ...existing,
      uploadedBy: activeMemberId,
      updatedAt: new Date().toISOString(),
    };
    const reAudited = auditAllDocuments(
      get().documents.map((doc) => (doc.id === docId ? updated : doc)),
      get().settings
    );
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    get().addToast(`تم إسناد "${existing.fileName}" إلى الشركة الحالية.`, 'success');
    return true;
  },

  claimAllUnassignedDocuments: async () => {
    const activeMemberId = get().activeMemberId;
    if (!activeMemberId) {
      get().addToast('اختر الشركة أولاً قبل نقل المستندات غير المنسوبة.', 'warning');
      return 0;
    }
    const now = new Date().toISOString();
    let claimedCount = 0;
    const nextDocs = get().documents.map((doc) => {
      if (doc.uploadedBy) return doc;
      claimedCount += 1;
      return {
        ...doc,
        uploadedBy: activeMemberId,
        reviewedBy: doc.reviewedBy || getTeamMemberName(activeMemberId),
        updatedAt: now,
      };
    });
    if (claimedCount === 0) return 0;
    const reAudited = auditAllDocuments(nextDocs, get().settings);
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    get().addToast(
      `تم نقل ${claimedCount} مستند غير منسوب إلى شركة ${getTeamMemberName(activeMemberId)}.`,
      'success'
    );
    return claimedCount;
  },

  clearCurrentMemberDocuments: async () => {
    const activeMemberId = get().activeMemberId;
    if (!activeMemberId) {
      get().addToast('اختر الشركة أولاً قبل حذف مستنداتها.', 'warning');
      return;
    }
    const ownedDocs = get().documents.filter((doc) => doc.uploadedBy === activeMemberId);
    await Promise.all(ownedDocs.map((doc) => dbDeleteDocument(doc.id)));
    const remaining = get().documents.filter((doc) => doc.uploadedBy !== activeMemberId);
    const reAudited = auditAllDocuments(remaining, get().settings);
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    get().addToast(`تم حذف ${ownedDocs.length} مستند للشركة الحالية دون التأثير على بقية الشركات.`, 'info');
  },
}));
