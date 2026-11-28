import { describe, expect, it } from 'vitest';
import { formatMoney, toCents } from './money';

describe('money', () => {
  it('converts dollars to cents without drift', () => {
    expect(toCents(9.99)).toBe(999);
    expect(toCents(8)).toBe(800);
    expect(toCents(0.1 + 0.2)).toBe(30);
  });
  it('formats cents', () => {
    expect(formatMoney(800)).toBe('$8');
    expect(formatMoney(950)).toBe('$9.50');
  });
});
