import { AUDIT_STATUSES } from '../constants/auditConstants';
import { getArabicStatusLabel } from '../engine/auditEngine';

export function AuditStatusText({ doc }) {
  const label = getArabicStatusLabel(doc);
  let badgeCls = 'bg-emerald-50 text-emerald-700 ring-emerald-600/20';
  let dotCls = 'bg-emerald-500';

  if (doc.auditStatus === AUDIT_STATUSES.INCOMPLETE) {
    badgeCls = 'bg-amber-50 text-amber-800 ring-amber-600/20';
    dotCls = 'bg-amber-500';
  } else if (doc.auditStatus === AUDIT_STATUSES.NEEDS_REVIEW) {
    badgeCls = 'bg-rose-50 text-rose-700 ring-rose-600/20';
    dotCls = 'bg-rose-500';
  } else if (doc.auditStatus === AUDIT_STATUSES.DUPLICATE) {
    badgeCls = 'bg-purple-50 text-purple-700 ring-purple-600/20';
    dotCls = 'bg-purple-500';
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-bold ring-1 ring-inset ${badgeCls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${dotCls}`} />
      <span>{label}</span>
    </span>
  );
}

export function AuditStatusBadge({ status, manualVerified = false }) {
  const map = {
    [AUDIT_STATUSES.COMPLETE]: {
      cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
      dot: 'bg-emerald-500',
      label: 'مكتملة',
    },
    [AUDIT_STATUSES.INCOMPLETE]: {
      cls: 'bg-amber-50 text-amber-800 ring-amber-600/20',
      dot: 'bg-amber-500',
      label: 'ناقصة',
    },
    [AUDIT_STATUSES.NEEDS_REVIEW]: {
      cls: 'bg-rose-50 text-rose-700 ring-rose-600/20',
      dot: 'bg-rose-500',
      label: 'تحتاج مراجعة',
    },
    [AUDIT_STATUSES.DUPLICATE]: {
      cls: 'bg-purple-50 text-purple-700 ring-purple-600/20',
      dot: 'bg-purple-500',
      label: 'مكررة',
    },
  };
  const info = map[status] || map[AUDIT_STATUSES.NEEDS_REVIEW];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset whitespace-nowrap ${info.cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${info.dot}`} />
      {info.label}
      {manualVerified && <span>✓</span>}
    </span>
  );
}
