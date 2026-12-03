export const TEAM_MEMBERS = [
  { id: 'asma', name: 'Asma' },
  { id: 'bilel', name: 'Bilel' },
  { id: 'dalel-elleuch', name: 'Mrs. Dalel Elleuch' },
  { id: 'nourah', name: 'Mrs. Nourah' },
];

export const ACTIVE_MEMBER_STORAGE_KEY = 'smart_invoice_auditor_active_member_v1';
export const DEFAULT_PROJECT_ID = 'default';

export function getTeamMemberName(memberId) {
  return TEAM_MEMBERS.find((member) => member.id === memberId)?.name || 'غير منسوب';
}
