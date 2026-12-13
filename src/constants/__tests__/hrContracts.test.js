import { describe, expect, it } from 'vitest';
import {
  computeEmploymentTotalWage,
  createDefaultContractData,
  EMPLOYMENT_CONTRACT_SECTIONS,
  getContractDisplaySummary,
  HR_CONTRACT_TYPES,
  TRAINING_CONTRACT_SECTIONS,
} from '../hrContracts';

describe('HR contracts schema & helpers', () => {
  it('defines all 16 employment contract sections with complete fields', () => {
    expect(EMPLOYMENT_CONTRACT_SECTIONS).toHaveLength(16);
    const totalFields = EMPLOYMENT_CONTRACT_SECTIONS.reduce(
      (sum, section) => sum + section.fields.length,
      0
    );
    expect(totalFields).toBeGreaterThanOrEqual(85);

    const defaults = createDefaultContractData(HR_CONTRACT_TYPES.EMPLOYMENT, 'شركة الاختبار');
    expect(defaults.establishmentName).toBe('شركة الاختبار');
    for (const section of EMPLOYMENT_CONTRACT_SECTIONS) {
      for (const field of section.fields) {
        expect(Object.prototype.hasOwnProperty.call(defaults, field.key)).toBe(true);
      }
    }
  });

  it('defines all training contract sections (Header + 5 clauses + Signatures)', () => {
    expect(TRAINING_CONTRACT_SECTIONS).toHaveLength(7);
    const defaults = createDefaultContractData(HR_CONTRACT_TYPES.TRAINING, 'شركة التصميم');
    expect(defaults.establishmentNameAndLocation).toContain('شركة التصميم');
    for (const section of TRAINING_CONTRACT_SECTIONS) {
      for (const field of section.fields) {
        expect(Object.prototype.hasOwnProperty.call(defaults, field.key)).toBe(true);
      }
    }
  });

  it('calculates total employment wage accurately', () => {
    expect(
      computeEmploymentTotalWage({
        basicWage: '8000',
        housingAllowance: '2000',
        transportationAllowance: '800',
      })
    ).toBe('10800');
    expect(computeEmploymentTotalWage({})).toBe('');
  });

  it('builds display summary for both employment and training contracts', () => {
    const empSummary = getContractDisplaySummary({
      contractKind: HR_CONTRACT_TYPES.EMPLOYMENT,
      data: {
        employeeName: 'أحمد العتيبي',
        contractNumber: 'EMP-2026-10',
        jobTitle: 'مهندس معماري',
        totalWage: '12000',
        idNo: '1012345678',
      },
    });
    expect(empSummary.personName).toBe('أحمد العتيبي');
    expect(empSummary.referenceNo).toBe('EMP-2026-10');
    expect(empSummary.compensation).toContain('12,000');

    const trSummary = getContractDisplaySummary({
      contractKind: HR_CONTRACT_TYPES.TRAINING,
      data: {
        recipientName: 'سارة القحطاني',
        offerTitle: 'برنامج تدريب تصميم داخلي',
        jobTitle: 'متدربة تصميم داخلي',
        monthlyBasicSalary: '3000',
      },
    });
    expect(trSummary.personName).toBe('سارة القحطاني');
    expect(trSummary.jobTitle).toBe('متدربة تصميم داخلي');
    expect(trSummary.compensation).toContain('3,000');
  });
});
