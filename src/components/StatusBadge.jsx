import { AUDIT_STATUSES } from '../constants/auditConstants';
import { getArabicStatusLabel } from '../engine/auditEngine';

export function AuditStatusText({ doc }) {
  const label = getArabicStatusLabel(doc);
  let colorCls = 'text-emerald-700';
  if (doc.auditStatus === AUDIT_STATUSES.INCOMPLETE) colorCls = 'text-amber-800';
  else if (doc.auditStatus === AUDIT_STATUSES.NEEDS_REVIEW) colorCls = 'text-rose-700';
  else if (doc.auditStatus === AUDIT_STATUSES.DUPLICATE) colorCls = 'text-purple-700';

  return <span className={`font-semibold text-[11px] ${colorCls}`}>{label}</span>;
}

export function AuditStatusBadge({ status, manualVerified = false }) {
  const map = {
    [AUDIT_STATUSES.COMPLETE]: {
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      label: 'مكتملة',
    },
    [AUDIT_STATUSES.INCOMPLETE]: {
      cls: 'bg-amber-50 text-amber-800 border-amber-200',
      label: 'ناقصة',
    },
    [AUDIT_STATUSES.NEEDS_REVIEW]: {
      cls: 'bg-rose-50 text-rose-700 border-rose-200',
      label: 'تحتاج مراجعة',
    },
    [AUDIT_STATUSES.DUPLICATE]: {
      cls: 'bg-purple-50 text-purple-700 border-purple-200',
      label: 'مكررة',
    },
  };
  const info = map[status] || map[AUDIT_STATUSES.NEEDS_REVIEW];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${info.cls}`}
    >
      {info.label}
      {manualVerified && <span>✓</span>}
    </span>
  );
}
