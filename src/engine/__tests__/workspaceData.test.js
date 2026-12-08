import { describe, expect, it } from 'vitest';
import {
  ensureWorkspaceProjects,
  filterWorkspaceDocuments,
  getAccountingPeriod,
  getWorkspaceQualitySummary,
  normalizeWorkspaceDocument,
} from '../workspaceData';

describe('Workspace metadata migration', () => {
  it('keeps legacy records unassigned to members and derives valid accounting months', () => {
    const migrated = normalizeWorkspaceDocument({
      id: 'legacy',
      date: '2026-11-29',
    });

    expect(migrated.projectId).toBe('default');
    expect(migrated.uploadedBy).toBe('');
    expect(migrated.accountingPeriod).toBe('2026-11');
    expect(getAccountingPeriod({ date: '2026-02-31' })).toBe('');
  });

  it('does not trust uploader IDs outside the team roster during migration', () => {
    expect(normalizeWorkspaceDocument({
      id: 'legacy',
      uploadedBy: 'unknown-user',
    }).uploadedBy).toBe('');
  });

  it('preserves existing group IDs and creates a placeholder for historical groups', () => {
    const groups = ensureWorkspaceProjects(
      [{ id: 'group-a', name: 'Group A' }],
      [{ projectId: 'old-group' }],
      'General'
    );

    expect(groups.map((group) => group.id)).toEqual(['group-a', 'default', 'old-group']);
    expect(groups.find((group) => group.id === 'old-group').name).toContain('old-group');
  });

  it('summarizes unresolved ownership and invoice data without modifying records', () => {
    const summary = getWorkspaceQualitySummary(
      [{ projectId: 'missing', auditStatus: 'DUPLICATE' }],
      []
    );

    expect(summary).toMatchObject({
      total: 1,
      unassignedMember: 1,
      unassignedGroup: 1,
      unassignedPeriod: 1,
      missingInvoiceNumber: 1,
      missingDate: 1,
      missingSupplier: 1,
      missingTotal: 1,
      duplicates: 1,
    });
  });

  it('filters records independently by uploader, group, and accounting month', () => {
    const records = [
      { id: 'one', uploadedBy: 'natheel-khaleej', projectId: 'group-a', accountingPeriod: '2026-01' },
      { id: 'two', uploadedBy: 'natheel-khaleej', projectId: 'group-b', accountingPeriod: '2026-01' },
      { id: 'three', uploadedBy: 'dani-square', projectId: 'group-a', accountingPeriod: '2026-02' },
    ];

    expect(filterWorkspaceDocuments(records, {
      memberId: 'natheel-khaleej',
      projectId: 'group-a',
      period: '2026-01',
    }).map((doc) => doc.id)).toEqual(['one']);
    expect(filterWorkspaceDocuments(records, {
      memberId: 'all',
      projectId: 'all',
      period: '2026-02',
    }).map((doc) => doc.id)).toEqual(['three']);
  });
});
