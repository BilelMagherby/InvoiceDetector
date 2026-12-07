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
      activeMemberId: 'asma',
      documents: [{
        id: 'existing',
        uploadedBy: 'asma',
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
      uploadedBy: 'asma',
      projectId: 'group-a',
      accountingPeriod: '2026-04',
    });
    expect(dbPutManyDocuments).toHaveBeenCalledOnce();
  });

  it('blocks editing and deleting another member’s records', async () => {
    useAppStore.setState({ activeMemberId: 'bilel' });

    await useAppStore.getState().updateDocument('existing', { invoiceNumber: 'changed' });
    await useAppStore.getState().deleteDocument('existing');

    expect(useAppStore.getState().documents[0].invoiceNumber).toBe('A-1');
    expect(dbPutManyDocuments).not.toHaveBeenCalled();
    expect(dbDeleteDocument).not.toHaveBeenCalled();
  });

  it('allows the owner to edit while keeping the original uploader immutable', async () => {
    await useAppStore.getState().updateDocument('existing', {
      invoiceNumber: 'A-2',
      uploadedBy: 'bilel',
    });

    expect(useAppStore.getState().documents[0]).toMatchObject({
      uploadedBy: 'asma',
      invoiceNumber: 'A-2',
    });
    expect(dbPutManyDocuments).toHaveBeenCalledOnce();
  });

  it('restores only the selected member’s records and preserves other members’ data', async () => {
    dbGetAllDocuments.mockResolvedValue([
      { id: 'existing-asma', uploadedBy: 'asma', projectId: 'default' },
      { id: 'existing-bilel', uploadedBy: 'bilel', projectId: 'default' },
    ]);
    dbGetAllProjects.mockResolvedValue([{ id: 'default', name: 'General' }]);
    dbGetAllFileBlobs.mockResolvedValue([
      { id: 'existing-asma', blob: new Blob(['a']) },
      { id: 'existing-bilel', blob: new Blob(['b']) },
    ]);

    await useAppStore.getState().restoreFromBackup({
      projects: [{ id: 'new-group', name: 'New Group' }],
      documents: [
        { id: 'restored-asma', uploadedBy: 'asma', projectId: 'new-group' },
        { id: 'restored-bilel', uploadedBy: 'bilel', projectId: 'default' },
        { id: 'legacy-unassigned', projectId: 'default' },
      ],
      fileBlobs: [
        { id: 'restored-asma', blob: new Blob(['restored']) },
        { id: 'restored-bilel', blob: new Blob(['other']) },
      ],
    });

    const restoredPayload = dbRestoreBackup.mock.calls[0][0];
    expect(restoredPayload.documents.map((doc) => doc.id)).toEqual([
      'existing-bilel',
      'restored-asma',
    ]);
    expect(restoredPayload.fileBlobs.map((blob) => blob.id)).toEqual([
      'existing-bilel',
      'restored-asma',
    ]);
  });

  it('assigns scanned documents into an archive category and persists to IndexedDB', async () => {
    const count = await useAppStore
      .getState()
      .assignDocumentsToArchive(['existing'], '01_PURCHASES', '01 - المشتريات');

    expect(count).toBe(1);
    expect(useAppStore.getState().documents[0].archiveCategory).toBe('01_PURCHASES');
    expect(useAppStore.getState().documents[0].archivePeriod).toBe('2026-03');
    expect(dbPutManyDocuments).toHaveBeenCalledOnce();
  });
});
