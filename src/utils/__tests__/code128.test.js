import { describe, expect, it } from 'vitest';
import { CODE128_PATTERNS, encodeCode128B } from '../code128';

describe('Code 128B barcode encoder', () => {
  it('has valid unique width patterns for every symbol index 0..106', () => {
    expect(CODE128_PATTERNS).toHaveLength(107);
    expect(new Set(CODE128_PATTERNS).size).toBe(107);

    for (let i = 0; i <= 105; i += 1) {
      const pat = CODE128_PATTERNS[i];
      expect(pat).toHaveLength(6);
      const sum = pat.split('').reduce((acc, d) => acc + Number(d), 0);
      expect(sum).toBe(11);
    }

    const stopSum = CODE128_PATTERNS[106].split('').reduce((acc, d) => acc + Number(d), 0);
    expect(CODE128_PATTERNS[106]).toHaveLength(7);
    expect(stopSum).toBe(13);
  });

  it('encodes asset codes with Start B, check digit, and Stop widths', () => {
    const encoded = encodeCode128B('NT-CLI-AC-001');
    expect(encoded.text).toBe('NT-CLI-AC-001');
    // 1 (start B) + 13 (chars) + 1 (check) = 15 symbols * 11 modules + 13 (stop) = 178 modules
    expect(encoded.totalModules).toBe(15 * 11 + 13);
    expect(encoded.bars.length).toBeGreaterThan(20);
  });

  it('returns empty output when asset code is blank', () => {
    expect(encodeCode128B('')).toEqual({ text: '', totalModules: 0, bars: [] });
  });
});
