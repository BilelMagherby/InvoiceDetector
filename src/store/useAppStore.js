import { create } from 'zustand';
import {
  AUDIT_STATUSES,
  DEFAULT_SETTINGS,
  DUPLICATE_FLAGS,
  SETTINGS_STORAGE_KEY,
} from '../constants/auditConstants';
import {
  dbClearAll,
  dbDeleteDocument,
  dbGetAllDocuments,
  dbGetAllProjects,
  dbPutFileBlob,
  dbPutManyDocuments,
  dbRestoreBackup,
} from '../db/indexedDb';
import { auditAllDocuments } from '../engine/auditEngine';
import { generateId } from '../utils/formatters';

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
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

export const useAppStore = create((set, get) => ({
  initialized: false,
  loading: false,
  projects: [],
  documents: [],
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
      const [projects, rawDocs] = await Promise.all([
        dbGetAllProjects(),
        dbGetAllDocuments(),
      ]);
      const settings = get().settings;
      const auditedDocs = auditAllDocuments(rawDocs, settings);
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

  /**
   * Automatically inserts a processed document directly into the audit table
   * and recalculates duplicates & totals immediately.
   */
  addDocumentWithBlob: async (docInput, fileBlob) => {
    const id = docInput.id || generateId('doc');
    const now = new Date().toISOString();
    const newDoc = {
      id,
      projectId: docInput.projectId || 'default',
      fileName: docInput.fileName,
      fileType: docInput.fileType,
      fileSize: docInput.fileSize,
      fileHash: docInput.fileHash || '',
      invoiceNumber: docInput.invoiceNumber || '',
      approvalCode: docInput.approvalCode || '',
      date: docInput.date || '',
      time: docInput.time || '',
      printDate: docInput.printDate || '',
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
    const now = new Date().toISOString();

    const updated = {
      ...existing,
      ...updates,
      updatedAt: now,
    };

    const nextDocs = get().documents.map((d) => (d.id === docId ? updated : d));
    const reAudited = auditAllDocuments(nextDocs, get().settings);
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    get().addToast(`"${updated.fileName}" updated and totals recalculated.`, 'success');
    return reAudited.find((d) => d.id === docId);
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
    get().addToast(`"${existing.fileName}" marked as verified.`, 'success');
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
    get().addToast(`Duplicate flag cleared for "${existing.fileName}".`, 'success');
  },

  deleteDocument: async (docId) => {
    const existing = get().documents.find((d) => d.id === docId);
    await dbDeleteDocument(docId);
    const remaining = get().documents.filter((d) => d.id !== docId);
    const reAudited = auditAllDocuments(remaining, get().settings);
    await dbPutManyDocuments(reAudited);
    set({ documents: reAudited });
    get().addToast(`Document "${existing?.fileName || docId}" deleted.`, 'success');
  },

  restoreFromBackup: async (backupData) => {
    await dbRestoreBackup(backupData);
    if (backupData.settings) {
      const nextSettings = { ...DEFAULT_SETTINGS, ...backupData.settings };
      saveSettings(nextSettings);
      set({ settings: nextSettings });
    }
    const [projects, rawDocs] = await Promise.all([
      dbGetAllProjects(),
      dbGetAllDocuments(),
    ]);
    const reAudited = auditAllDocuments(rawDocs, get().settings);
    await dbPutManyDocuments(reAudited);
    set({
      projects,
      documents: reAudited.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '')),
    });
    get().addToast('Local backup restored successfully.', 'success');
  },

  clearAllLocalData: async () => {
    await dbClearAll();
    set({ projects: [], documents: [] });
    get().addToast('All local documents cleared.', 'info');
  },
}));
