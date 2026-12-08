export const COMPANIES = [
  { id: 'natheel-khaleej', name: 'Natheel Khaleej' },
  { id: 'dani-square', name: 'Dani Square' },
  { id: 'hajiss', name: 'Hajiss' },
  { id: 'bakeology', name: 'Bakeology' },
  { id: 'ghalia-chocolate', name: 'Ghalia Chocolate (Ghalia)' },
  { id: 'yougoloun', name: 'Yougoloun' },
];

export const TEAM_MEMBERS = COMPANIES;

export const ACTIVE_MEMBER_STORAGE_KEY = 'smart_invoice_auditor_active_member_v1';
export const CUSTOM_COMPANIES_STORAGE_KEY = 'smart_invoice_auditor_custom_companies_v1';
export const DEFAULT_PROJECT_ID = 'default';

export function loadCustomCompanies() {
  try {
    const raw = localStorage.getItem(CUSTOM_COMPANIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seenIds = new Set(COMPANIES.map((c) => c.id));
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          item.id.trim() &&
          item.name.trim() &&
          !seenIds.has(item.id.trim())
      )
      .map((item) => {
        const cleanId = item.id.trim();
        seenIds.add(cleanId);
        return { id: cleanId, name: item.name.trim() };
      });
  } catch {
    return [];
  }
}

export function getAllCompanies() {
  return [...COMPANIES, ...loadCustomCompanies()];
}

export function isKnownCompanyId(companyId) {
  if (!companyId) return false;
  return getAllCompanies().some((company) => company.id === companyId);
}

function buildCompanyId(name, existingIds) {
  const asciiSlug = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  const base = asciiSlug || `project-${Date.now().toString(36)}`;
  let candidate = base;
  let counter = 2;
  while (existingIds.has(candidate)) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
}

export function addCustomCompany(name) {
  const cleanedName = String(name || '').trim();
  if (!cleanedName) {
    return { ok: false, error: 'أدخل اسم المشروع أو الشركة أولاً.' };
  }
  const allCompanies = getAllCompanies();
  if (
    allCompanies.some(
      (company) => company.name.toLocaleLowerCase() === cleanedName.toLocaleLowerCase()
    )
  ) {
    return { ok: false, error: 'يوجد مشروع أو شركة بهذا الاسم بالفعل.' };
  }
  const existingIds = new Set(allCompanies.map((company) => company.id));
  const company = {
    id: buildCompanyId(cleanedName, existingIds),
    name: cleanedName,
  };
  const nextCustom = [...loadCustomCompanies(), company];
  try {
    localStorage.setItem(CUSTOM_COMPANIES_STORAGE_KEY, JSON.stringify(nextCustom));
  } catch {
    // ignore storage quota errors
  }
  return { ok: true, company, companies: [...COMPANIES, ...nextCustom] };
}

export function getCompanyName(companyId) {
  return getAllCompanies().find((company) => company.id === companyId)?.name || 'غير منسوبة';
}

export const getTeamMemberName = getCompanyName;
