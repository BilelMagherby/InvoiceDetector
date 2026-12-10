import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../constants/auditConstants';
import {
  dbDeleteDocument,
  dbGetAllDocuments,
  dbGetAllFileBlobs,
  dbGetAllProjects,
  dbPutManyDocuments,
  dbRestoreBackup,
} from '../../db/indexedDb';
import { useAppStore } from '../useAppStore';

vi.mock('../../db/indexedDb', () => ({
  dbDeleteDocument: vi.fn(async () => {}),
  dbGetAllDocuments: vi.fn(async () => []),
  dbGetAllFileBlobs: vi.fn(async () => []),
  dbGetAllProjects: vi.fn(async () => []),
  dbPutFileBlob: vi.fn(async () => {}),
  dbPutManyDocuments: vi.fn(async () => {}),
  dbPutProject: vi.fn(async () => {}),
  dbRestoreBackup: vi.fn(async () => {}),
}));

describe('Member-owned invoice actions', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    useAppStore.setState({
      activeMemberId: 'natheel-khaleej',
      documents: [{
        id: 'existing',
        uploadedBy: 'natheel-khaleej',
        projectId: 'default',
        accountingPeriod: '2026-03',
        fileName: 'receipt.pdf',
        date: '2026-03-15',
        createdAt: '2026-03-15T10:00:00.000Z',
        invoiceNumber: 'A-1',
      }],
      settings: DEFAULT_SETTINGS,
      toasts: [],
    });
  });

  it('attributes new uploads to the selected member, group, and accounting month', async () => {
    const doc = await useAppStore.getState().addDocumentWithBlob({
      fileName: 'new.pdf',
      fileType: 'application/pdf',
      fileSize: 100,
      date: '2026-04-04',
      projectId: 'group-a',
    });

    expect(doc).toMatchObject({
      uploadedBy: 'natheel-khaleej',
      projectId: 'group-a',
      accountingPeriod: '2026-04',
    });
    expect(dbPutManyDocuments).toHaveBeenCalledOnce();
  });

  it('allows editing all invoice fields including company and deleting any document directly', async () => {
    useAppStore.setState({ activeMemberId: 'dani-square' });

    await useAppStore.getState().updateDocument('existing', {
      invoiceNumber: 'INV-UPDATED',
      supplierName: 'المزود المعدل',
      totalTTC: 230,
      uploadedBy: 'dani-square',
    });

    expect(useAppStore.getState().documents[0]).toMatchObject({
      invoiceNumber: 'INV-UPDATED',
      supplierName: 'المزود المعدل',
      totalTTC: 230,
      uploadedBy: 'dani-square',
    });
    expect(dbPutManyDocuments).toHaveBeenCalledOnce();

    await useAppStore.getState().deleteDocument('existing');
    expect(useAppStore.getState().documents).toHaveLength(0);
    expect(dbDeleteDocument).toHaveBeenCalledWith('existing');
  });

  it('restores only the selected member’s records and preserves other members’ data', async () => {
    dbGetAllDocuments.mockResolvedValue([
      { id: 'existing-natheel', uploadedBy: 'natheel-khaleej', projectId: 'default' },
      { id: 'existing-dani', uploadedBy: 'dani-square', projectId: 'default' },
    ]);
    dbGetAllProjects.mockResolvedValue([{ id: 'default', name: 'General' }]);
    dbGetAllFileBlobs.mockResolvedValue([
      { id: 'existing-natheel', blob: new Blob(['a']) },
      { id: 'existing-dani', blob: new Blob(['b']) },
    ]);

    await useAppStore.getState().restoreFromBackup({
      projects: [{ id: 'new-group', name: 'New Group' }],
      documents: [
        { id: 'restored-natheel', uploadedBy: 'natheel-khaleej', projectId: 'new-group' },
        { id: 'restored-dani', uploadedBy: 'dani-square', projectId: 'default' },
        { id: 'legacy-unassigned', projectId: 'default' },
      ],
      fileBlobs: [
        { id: 'restored-natheel', blob: new Blob(['restored']) },
        { id: 'restored-dani', blob: new Blob(['other']) },
      ],
    });

    const restoredPayload = dbRestoreBackup.mock.calls[0][0];
    expect(restoredPayload.documents.map((doc) => doc.id)).toEqual([
      'existing-dani',
      'restored-natheel',
    ]);
    expect(restoredPayload.fileBlobs.map((blob) => blob.id)).toEqual([
      'existing-dani',
      'restored-natheel',
    ]);
  });

  it('assigns scanned documents into an archive category (including legacy migration) and persists to IndexedDB', async () => {
    const count = await useAppStore
      .getState()
      .assignDocumentsToArchive(['existing'], '01_PURCHASES', '02_فواتير_المشتريات');

    expect(count).toBe(1);
    expect(useAppStore.getState().documents[0].archiveCategory).toBe('02_فواتير_المشتريات');
    expect(useAppStore.getState().documents[0].archivePeriod).toBe('2026-03');
    expect(useAppStore.getState().documents[0].retentionYears).toBe(6);
    expect(dbPutManyDocuments).toHaveBeenCalledOnce();
  });

  it('auto-classifies documents across the official archive folders based on document type', async () => {
    useAppStore.setState((state) => ({
      documents: [
        { ...state.documents[0], documentType: 'Mada Receipt', archiveCategory: '' },
      ],
    }));

    const count = await useAppStore.getState().autoClassifyArchiveDocuments(['existing']);
    expect(count).toBe(1);
    expect(useAppStore.getState().documents[0].archiveCategory).toBe('05_المصروفات_والإيصالات');
  });

  it('adds multiple extracted documents atomically in a single audit & DB batch', async () => {
    const saved = await useAppStore.getState().addDocumentsBatch([
      {
        docInput: { fileName: 'batch1.pdf', fileType: 'application/pdf', fileSize: 100, date: '2026-12-01' },
        fileBlob: new Blob(['1']),
      },
      {
        docInput: { fileName: 'batch2.pdf', fileType: 'application/pdf', fileSize: 200, date: '2026-12-02' },
        fileBlob: new Blob(['2']),
      },
    ]);

    expect(saved).toHaveLength(2);
    expect(useAppStore.getState().documents).toHaveLength(3);
    expect(dbPutManyDocuments).toHaveBeenCalledOnce();
  });

  it('claims only unassigned legacy documents into the active company without touching other companies', async () => {
    useAppStore.setState({
      activeMemberId: 'hajiss',
      documents: [
        {
          id: 'legacy-1',
          fileName: 'old.pdf',
          uploadedBy: '',
          projectId: 'default-general',
          date: '2026-04-01',
          totalTTC: 100,
          vatAmount: 13.04,
          amountHT: 86.96,
        },
        {
          id: 'other-co',
          fileName: 'dani.pdf',
          uploadedBy: 'dani-square',
          projectId: 'default-general',
          date: '2026-04-01',
          totalTTC: 200,
          vatAmount: 26.09,
          amountHT: 173.91,
        },
      ],
    });

    const claimed = await useAppStore.getState().claimAllUnassignedDocuments();
    expect(claimed).toBe(1);
    const docs = useAppStore.getState().documents;
    expect(docs.find((d) => d.id === 'legacy-1')?.uploadedBy).toBe('hajiss');
    expect(docs.find((d) => d.id === 'other-co')?.uploadedBy).toBe('dani-square');
  });

  it('adds a custom project/company via addCompanyProject, activates it, and rejects duplicates', () => {
    const created = useAppStore.getState().addCompanyProject('مخبز النخبة');
    expect(created).toBeTruthy();
    expect(created.name).toBe('مخبز النخبة');
    expect(useAppStore.getState().activeMemberId).toBe(created.id);
    expect(
      useAppStore.getState().companies.some((company) => company.id === created.id)
    ).toBe(true);

    const dup = useAppStore.getState().addCompanyProject('Natheel Khaleej');
    expect(dup).toBeNull();
  });

  it('saves designed asset tags and uploaded asset-tag files under asset-tags category cleanly', async () => {
    useAppStore.setState({ activeMemberId: 'natheel-khaleej', documents: [] });
    const saved = await useAppStore.getState().addDocumentsBatch([
      {
        fileBlob: new Blob(['tag-png'], { type: 'image/png' }),
        docInput: {
          fileName: 'asset-tag-NT-001.png',
          fileType: 'image/png',
          fileSize: 120,
          archiveCategory: 'asset-tags',
          archiveOnly: true,
          assetTagData: {
            assetCode: 'NT-001',
            description: 'Split A/C',
            department: 'Administration',
            acquisitionDate: '2026-12-10',
            companyTitle: 'Natheelco',
          },
        },
      },
    ]);

    expect(saved).toHaveLength(1);
    expect(saved[0].archiveCategory).toBe('asset-tags');
    expect(saved[0].archiveOnly).toBe(true);
    expect(saved[0].assetTagData?.assetCode).toBe('NT-001');
  });
});
