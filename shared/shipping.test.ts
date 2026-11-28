import { describe, expect, it } from 'vitest';
import { packBoxes, type Box } from './shipping';

const boxes: Box[] = [
  { name: 'small', holdsBars: 3, priceCents: 600 },
  { name: 'medium', holdsBars: 6, priceCents: 900 },
];

describe('packBoxes', () => {
  it('packs one bar into a small box', () => {
    expect(packBoxes(1, boxes)).toEqual({ boxes: [{ name: 'small', count: 1 }], totalCents: 600 });
  });
  it('packs three bars into a small box', () => {
    expect(packBoxes(3, boxes)).toEqual({ boxes: [{ name: 'small', count: 1 }], totalCents: 600 });
  });
  it('packs four bars into a medium box', () => {
    expect(packBoxes(4, boxes)).toEqual({ boxes: [{ name: 'medium', count: 1 }], totalCents: 900 });
  });
  it('packs seven bars into medium + small', () => {
    expect(packBoxes(7, boxes)).toEqual({
      boxes: [{ name: 'medium', count: 1 }, { name: 'small', count: 1 }],
      totalCents: 1500,
    });
  });
  it('packs twelve bars into two mediums', () => {
    expect(packBoxes(12, boxes)).toEqual({ boxes: [{ name: 'medium', count: 2 }], totalCents: 1800 });
  });
  it('returns empty packing for zero bars', () => {
    expect(packBoxes(0, boxes)).toEqual({ boxes: [], totalCents: 0 });
  });
  it('picks the cheaper box when small costs more than medium', () => {
    const odd: Box[] = [
      { name: 'small', holdsBars: 3, priceCents: 1000 },
      { name: 'medium', holdsBars: 6, priceCents: 900 },
    ];
    expect(packBoxes(2, odd)).toEqual({ boxes: [{ name: 'medium', count: 1 }], totalCents: 900 });
  });
});

describe('packBoxes with bad boxes', () => {
  it('ignores boxes that hold fewer than one bar or have bad prices', () => {
    const bad: Box[] = [
      { name: 'zero', holdsBars: 0, priceCents: 100 },
      { name: 'neg', holdsBars: 3, priceCents: -5 },
      { name: 'nan', holdsBars: 3, priceCents: NaN },
      { name: 'ok', holdsBars: 3, priceCents: 600 },
    ];
    expect(packBoxes(2, bad)).toEqual({ boxes: [{ name: 'ok', count: 1 }], totalCents: 600 });
  });
  it('returns empty packing when no usable box exists', () => {
    expect(packBoxes(2, [{ name: 'zero', holdsBars: 0, priceCents: 100 }])).toEqual({ boxes: [], totalCents: 0 });
  });
});
