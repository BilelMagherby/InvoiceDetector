import { create } from 'zustand';
import {
  AUDIT_STATUSES,
  DEFAULT_SETTINGS,
  DUPLICATE_FLAGS,
  SETTINGS_STORAGE_KEY,
} from '../constants/auditConstants';
import {
  ACTIVE_MEMBER_STORAGE_KEY,
  DEFAULT_PROJECT_ID,
  TEAM_MEMBERS,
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
    return TEAM_MEMBERS.some((member) => member.id === savedId) ? savedId : '';
  } catch {
    return '';
  }
}

export const useAppStore = create((set, get) => ({
  initialized: false,
  loading: false,
  projects: [],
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

  updateSettings: async (partialSettings) => {
    const nextSettings = { ...get().settings, ...partialSettings };
    saveSettings(nextSettings);
    const reAudited = auditAllDocuments(get().documents, nextSettings);
    await dbPutManyDocuments(reAudited);
    set({ settings: nextSettings, documents: reAudited });
    get().addToast('Settings saved and financial totals recalculated.', 'success');
  },

  setActiveMember: (memberId) => {
    if (memberId && !TEAM_MEMBERS.some((member) => member.id === memberId)) {
      get().addToast('العضو المحدد غير موجود في قائمة الفريق.', 'error');
      return false;
    }
    try {
      if (memberId) localStorage.setItem(ACTIVE_MEMBER_STORAGE_KEY, memberId);
      else localStorage.removeItem(ACTIVE_MEMBER_STORAGE_KEY);
    } catch (err) {
      get().addToast(`تعذر حفظ العضو الحالي محلياً: ${err.message}`, 'error');
      return false;
    }
    set({ activeMemberId: memberId });
    return true;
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
    const uploadedBy = docInput.uploadedBy || get().activeMemberId;
    if (!TEAM_MEMBERS.some((member) => member.id === uploadedBy)) {
      throw new Error('اختر عضواً من الفريق قبل رفع المستندات.');
    }
    const id = docInput.id || generateId('doc');
    const now = new Date().toISOString();
    const newDoc = {
      id,
      projectId: docInput.projectId || DEFAULT_PROJECT_ID,
      archiveCategory: docInput.archiveCategory || '',
      archivePeriod: docInput.archivePeriod || '',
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

    if (fileBlob) {
      await dbPutFileBlob({
        id,
        blob: fileBlob,
        mimeType: docInput.fileType,
        fileName: docInput.fileName,
      });
    }

    const nextDocs = [...get().documents, newDoc];
    const reAudited = auditAllDocuments(nextDocs, get().settings);
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    return reAudited.find((d) => d.id === id);
  },

  updateDocument: async (docId, updates) => {
    const existing = get().documents.find((d) => d.id === docId);
    if (!existing) return null;
    if (!get().activeMemberId || existing.uploadedBy !== get().activeMemberId) {
      get().addToast('يمكن للعضو تعديل مستنداته المنسوبة إليه فقط.', 'warning');
      return null;
    }
    const now = new Date().toISOString();

    const updated = {
      ...existing,
      ...updates,
      uploadedBy: existing.uploadedBy,
      updatedAt: now,
    };

    const nextDocs = get().documents.map((d) => (d.id === docId ? updated : d));
    const reAudited = auditAllDocuments(nextDocs, get().settings);
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    get().addToast(`"${updated.fileName}" updated and totals recalculated.`, 'success');
    return reAudited.find((d) => d.id === docId);
  },

  assignDocumentsToArchive: async (docIds, archiveCategory, categoryLabel = '', archivePeriod = '') => {
    const idSet = new Set(docIds || []);
    if (idSet.size === 0 || !archiveCategory) return 0;
    const now = new Date().toISOString();
    let updatedCount = 0;

    const nextDocs = get().documents.map((d) => {
      if (!idSet.has(d.id)) return d;
      updatedCount += 1;
      return {
        ...d,
        archiveCategory,
        archivePeriod: archivePeriod || d.archivePeriod || getAccountingPeriod(d),
        updatedAt: now,
      };
    });

    if (updatedCount === 0) return 0;
    const reAudited = auditAllDocuments(nextDocs, get().settings);
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    get().addToast(
      `تمت إضافة ${updatedCount} مستند إلى قسم "${categoryLabel || archiveCategory}".`,
      'success'
    );
    return updatedCount;
  },

  markDocumentVerified: async (docId) => {
    const existing = get().documents.find((d) => d.id === docId);
    if (!existing) return;
    if (!get().activeMemberId || existing.uploadedBy !== get().activeMemberId) {
      get().addToast('يمكن للعضو اعتماد مستنداته المنسوبة إليه فقط.', 'warning');
      return;
    }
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
    get().addToast(`"${existing.fileName}" marked as verified.`, 'success');
  },

  clearDuplicateFlag: async (docId) => {
    const existing = get().documents.find((d) => d.id === docId);
    if (!existing) return;
    if (!get().activeMemberId || existing.uploadedBy !== get().activeMemberId) {
      get().addToast('يمكن للعضو تعديل حالة التكرار لمستنداته فقط.', 'warning');
      return;
    }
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
    get().addToast(`Duplicate flag cleared for "${existing.fileName}".`, 'success');
  },

  deleteDocument: async (docId) => {
    const existing = get().documents.find((d) => d.id === docId);
    if (!existing) return;
    if (!get().activeMemberId || existing.uploadedBy !== get().activeMemberId) {
      get().addToast('يمكن للعضو حذف مستنداته المنسوبة إليه فقط.', 'warning');
      return;
    }
    await dbDeleteDocument(docId);
    const remaining = get().documents.filter((d) => d.id !== docId);
    const reAudited = auditAllDocuments(remaining, get().settings);
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    get().addToast(`Document "${existing?.fileName || docId}" deleted.`, 'success');
  },

  restoreFromBackup: async (backupData) => {
    const activeMemberId = get().activeMemberId;
    if (!activeMemberId) {
      get().addToast('اختر عضواً من الفريق قبل استعادة نسخة احتياطية.', 'warning');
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
      `تمت استعادة ${restoredDocs.length} مستند للعضو الحالي؛ تم تجاهل ${skippedCount} مستند غير منسوب إليه للحفاظ على ملفات بقية الأعضاء.`,
      skippedCount > 0 ? 'warning' : 'success'
    );
  },

  claimDocument: async (docId) => {
    const activeMemberId = get().activeMemberId;
    const existing = get().documents.find((doc) => doc.id === docId);
    if (!activeMemberId) {
      get().addToast('اختر عضواً من الفريق قبل إسناد المستند.', 'warning');
      return false;
    }
    if (!existing || existing.uploadedBy) {
      get().addToast('لا يمكن إسناد هذا المستند؛ فهو غير موجود أو منسوب بالفعل.', 'warning');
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
    get().addToast(`تم إسناد "${existing.fileName}" إلى العضو الحالي.`, 'success');
    return true;
  },

  clearCurrentMemberDocuments: async () => {
    const activeMemberId = get().activeMemberId;
    if (!activeMemberId) {
      get().addToast('اختر عضواً من الفريق قبل حذف مستنداته.', 'warning');
      return;
    }
    const ownedDocs = get().documents.filter((doc) => doc.uploadedBy === activeMemberId);
    await Promise.all(ownedDocs.map((doc) => dbDeleteDocument(doc.id)));
    const remaining = get().documents.filter((doc) => doc.uploadedBy !== activeMemberId);
    const reAudited = auditAllDocuments(remaining, get().settings);
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    get().addToast(`تم حذف ${ownedDocs.length} مستند للعضو الحالي دون التأثير على بقية الفريق.`, 'info');
  },
}));
