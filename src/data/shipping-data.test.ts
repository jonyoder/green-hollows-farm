import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { shippingDataProblems } from './shipping-check';

describe('src/data/shipping.json', () => {
  it('is valid as committed', () => {
    const data = JSON.parse(readFileSync(new URL('./shipping.json', import.meta.url), 'utf8'));
    expect(shippingDataProblems(data)).toEqual([]);
  });
  it('rejects a box that holds fewer than 1 bar, a fractional count, or a price of 0 or less', () => {
    const bad = (box: object) => shippingDataProblems({ estimated: true, boxes: [box] });
    expect(bad({ name: 'a', holdsBars: 0, price: 5 }).length).toBe(1);
    expect(bad({ name: 'a', holdsBars: 2.5, price: 5 }).length).toBe(1);
    expect(bad({ name: 'a', holdsBars: 3, price: 0 }).length).toBe(1);
    expect(bad({ name: 'a', holdsBars: 3, price: -1 }).length).toBe(1);
    expect(bad({ name: 'a', holdsBars: 3, price: 6 })).toEqual([]);
  });
  it('rejects an empty box list', () => {
    expect(shippingDataProblems({ estimated: true, boxes: [] }).length).toBe(1);
  });
});
