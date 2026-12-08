import {
  getDocumentRetention,
  normalizeArchiveCategoryId,
} from '../constants/archivePolicy';
import { DEFAULT_PROJECT_ID, isKnownCompanyId } from '../constants/teamConstants';

function getDatePeriod(date) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const [year, month, day] = date.split('-').map(Number);
  const checkedDate = new Date(Date.UTC(year, month - 1, day));
  if (
    checkedDate.getUTCFullYear() !== year ||
    checkedDate.getUTCMonth() !== month - 1 ||
    checkedDate.getUTCDate() !== day
  ) {
    return '';
  }
  return `${date.slice(0, 7)}`;
}

export function getAccountingPeriod(doc) {
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(doc.accountingPeriod || '')) {
    return doc.accountingPeriod;
  }
  return getDatePeriod(doc.date);
}

export function normalizeWorkspaceDocument(doc) {
  const normalizedCategory = normalizeArchiveCategoryId(doc.archiveCategory || '');
  const retention = getDocumentRetention({
    ...doc,
    archiveCategory: normalizedCategory,
  });

  return {
    ...doc,
    projectId: doc.projectId || DEFAULT_PROJECT_ID,
    archiveCategory: normalizedCategory,
    archivePeriod: doc.archivePeriod || '',
    uploadedBy: isKnownCompanyId(doc.uploadedBy) ? doc.uploadedBy : '',
    accountingPeriod: getAccountingPeriod(doc),
    journalEntryNumber: doc.journalEntryNumber || '',
    poNumber: doc.poNumber || '',
    poMatched: Boolean(doc.poMatched),
    paymentDate: doc.paymentDate || '',
    zatcaStatus: doc.zatcaStatus || 'بانتظار التحقق',
    zatcaUuid: doc.zatcaUuid || '',
    description: doc.description || '',
    originalElectronicStored: doc.originalElectronicStored ?? true,
    retentionYears: doc.retentionYears || retention.years,
    reviewedBy: doc.reviewedBy || '',
    reviewedAt: doc.reviewedAt || '',
  };
}

export function ensureWorkspaceProjects(projects = [], documents = [], defaultName = 'المشروع العام') {
  const knownProjects = new Map(projects.map((project) => [project.id, project]));
  const requiredIds = new Set([
    DEFAULT_PROJECT_ID,
    ...documents.map((doc) => doc.projectId || DEFAULT_PROJECT_ID),
  ]);
  const now = new Date().toISOString();

  for (const id of requiredIds) {
    if (knownProjects.has(id)) continue;
    knownProjects.set(id, {
      id,
      name: id === DEFAULT_PROJECT_ID ? defaultName : `مجموعة مستوردة (${id})`,
      createdAt: now,
    });
  }

  return Array.from(knownProjects.values());
}

export function getWorkspaceQualitySummary(documents = [], projects = []) {
  const projectIds = new Set(projects.map((project) => project.id));
  return documents.reduce(
    (summary, doc) => {
      if (!doc.uploadedBy) summary.unassignedMember += 1;
      if (!doc.projectId || !projectIds.has(doc.projectId)) summary.unassignedGroup += 1;
      if (!getAccountingPeriod(doc)) summary.unassignedPeriod += 1;
      if (!doc.invoiceNumber?.trim()) summary.missingInvoiceNumber += 1;
      if (!doc.date?.trim()) summary.missingDate += 1;
      if (!doc.supplierName?.trim()) summary.missingSupplier += 1;
      if (doc.totalTTC === null || doc.totalTTC === undefined || doc.totalTTC === '') {
        summary.missingTotal += 1;
      }
      if (doc.auditStatus === 'DUPLICATE') summary.duplicates += 1;
      return summary;
    },
    {
      total: documents.length,
      unassignedMember: 0,
      unassignedGroup: 0,
      unassignedPeriod: 0,
      missingInvoiceNumber: 0,
      missingDate: 0,
      missingSupplier: 0,
      missingTotal: 0,
      duplicates: 0,
    }
  );
}

export function filterWorkspaceDocuments(
  documents = [],
  { memberId = 'all', projectId = 'all', period = 'all', archiveCategory = 'all', archiveMonth = 'all' } = {}
) {
  return documents.filter((doc) => {
    const memberMatches =
      memberId === 'all' ||
      (memberId === 'unassigned' ? !doc.uploadedBy : doc.uploadedBy === memberId);
    const projectMatches =
      projectId === 'all' ||
      (projectId === 'unassigned' ? !doc.projectId : doc.projectId === projectId);
    const periodMatches =
      period === 'all' ||
      (period === 'unassigned' ? !getAccountingPeriod(doc) : getAccountingPeriod(doc) === period);
    const categoryMatches =
      archiveCategory === 'all' ||
      (archiveCategory === 'unclassified'
        ? !doc.archiveCategory
        : doc.archiveCategory === archiveCategory);
    const archiveMonthMatches =
      archiveMonth === 'all' ||
      doc.archivePeriod === archiveMonth ||
      getAccountingPeriod(doc) === archiveMonth;
    return memberMatches && projectMatches && periodMatches && categoryMatches && archiveMonthMatches;
  });
}
