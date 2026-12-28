import { describe, expect, it } from 'vitest';
import {
  addMinor,
  applyBasisPoints,
  formatMoney,
  fromMinorUnits,
  multiplyMinorByQty,
  subtractMinor,
  toMinorUnits,
} from './money';

describe('exact minor-unit money utilities', () => {
  it('converts major amounts to integer minor units and back', () => {
    expect(toMinorUnits('125.50')).toBe(12550);
    expect(toMinorUnits(100)).toBe(10000);
    expect(toMinorUnits('-42.05')).toBe(-4205);
    expect(fromMinorUnits(12550)).toBe('125.50');
    expect(fromMinorUnits(-4205)).toBe('-42.05');
  });

  it('rejects invalid monetary inputs or extra decimals', () => {
    expect(() => toMinorUnits('12.345')).toThrow();
    expect(() => toMinorUnits('abc')).toThrow();
  });

  it('performs exact addition, subtraction, quantity multiply, and tax bps', () => {
    expect(addMinor(10, 20)).toBe(30);
    expect(subtractMinor(500, 175)).toBe(325);
    expect(multiplyMinorByQty(250, 3)).toBe(750);
    // 17% GST = 1700 basis points on 10000 (100.00) = 1700 (17.00)
    expect(applyBasisPoints(10000, 1700)).toBe(1700);
  });

  it('formats currency strings cleanly', () => {
    expect(formatMoney(150000, 'PKR')).toContain('1,500');
  });
});
