import { describe, expect, it } from 'vitest';
import {
  addToCart, cartTotals, loadCart, reconcileCart, removeLine, saveCart, setQty,
  type Cart, type CatalogSoap,
} from './cart';
import type { Box } from '../../shared/shipping';

const boxes: Box[] = [
  { name: 'small', holdsBars: 3, priceCents: 600 },
  { name: 'medium', holdsBars: 6, priceCents: 900 },
];
const catalog: CatalogSoap[] = [
  { slug: 'a', name: 'A', price: 8, currency: 'USD', status: 'available' },
  { slug: 'b', name: 'B', price: 8, currency: 'USD', status: 'sold-out' },
  { slug: 'c', name: 'C', price: 9.5, currency: 'USD', status: 'available' },
];
const empty: Cart = { lines: [], fulfillment: 'ship' };

describe('loadCart', () => {
  it('returns empty for corrupt JSON', () => {
    expect(loadCart({ getItem: () => '{not json' }, 6)).toEqual(empty);
  });
  it('returns empty when getItem throws', () => {
    expect(loadCart({ getItem: () => { throw new Error('denied'); } }, 6)).toEqual(empty);
  });
  it('returns empty for null storage, missing key, or bad shape', () => {
    expect(loadCart(null, 6)).toEqual(empty);
    expect(loadCart({ getItem: () => null }, 6)).toEqual(empty);
    expect(loadCart({ getItem: () => JSON.stringify({ lines: 'x' }) }, 6)).toEqual(empty);
  });
  it('round-trips a saved cart', () => {
    let stored: string | null = null;
    const cart: Cart = { lines: [{ slug: 'a', qty: 2 }], fulfillment: 'pickup' };
    saveCart({ setItem: (_k: string, v: string) => { stored = v; } } as any, cart);
    expect(loadCart({ getItem: () => stored }, 6)).toEqual(cart);
  });
  it('saveCart swallows errors', () => {
    expect(() => saveCart({ setItem: () => { throw new Error('full'); } } as any, empty)).not.toThrow();
    expect(() => saveCart(null, empty)).not.toThrow();
  });
});

describe('loadCart clamping', () => {
  const load = (lines: unknown) => loadCart({ getItem: () => JSON.stringify({ lines, fulfillment: 'ship' }) }, 6);
  it('merges duplicate slugs and clamps to max', () => {
    expect(load([{ slug: 'a', qty: 50 }, { slug: 'a', qty: 2 }]).lines).toEqual([{ slug: 'a', qty: 6 }]);
  });
  it('clamps absurd quantities', () => {
    expect(load([{ slug: 'a', qty: 1e9 }]).lines).toEqual([{ slug: 'a', qty: 6 }]);
  });
});

describe('non-finite qty', () => {
  it('setQty treats NaN and Infinity as zero', () => {
    const c = addToCart(empty, 'a', 2, 6);
    expect(setQty(c, 'a', NaN, 6).lines).toEqual([]);
    expect(setQty(c, 'a', Infinity, 6).lines).toEqual([]);
  });
  it('addToCart ignores non-finite qty', () => {
    const c = addToCart(empty, 'a', 2, 6);
    expect(addToCart(c, 'a', NaN, 6)).toEqual(c);
    expect(addToCart(c, 'a', Infinity, 6)).toEqual(c);
  });
});

describe('cartTotals defensive clamp', () => {
  it('clamps duplicate and oversized lines', () => {
    const cart: Cart = { lines: [{ slug: 'a', qty: 50 }, { slug: 'a', qty: 2 }], fulfillment: 'pickup' };
    const t = cartTotals(cart, catalog, boxes, 6);
    expect(t.bars).toBe(6);
    expect(t.atLimit).toEqual(['a']);
  });
});

describe('cart edits', () => {
  it('clamps to max when adding past it', () => {
    let c = addToCart(empty, 'a', 4, 6);
    c = addToCart(c, 'a', 4, 6);
    expect(c.lines).toEqual([{ slug: 'a', qty: 6 }]);
  });
  it('setQty zero removes the line', () => {
    const c = setQty(addToCart(empty, 'a', 2, 6), 'a', 0, 6);
    expect(c.lines).toEqual([]);
  });
  it('setQty clamps to max', () => {
    expect(setQty(addToCart(empty, 'a', 2, 6), 'a', 99, 6).lines[0].qty).toBe(6);
  });
  it('removeLine removes', () => {
    expect(removeLine(addToCart(empty, 'a', 1, 6), 'a').lines).toEqual([]);
  });
});

describe('reconcileCart', () => {
  it('marks sold-out and missing soaps unavailable', () => {
    const cart: Cart = { lines: [{ slug: 'a', qty: 1 }, { slug: 'b', qty: 1 }, { slug: 'zzz', qty: 1 }], fulfillment: 'ship' };
    const r = reconcileCart(cart, catalog).lines;
    expect(r.map((l) => l.available)).toEqual([true, false, false]);
    expect(r[0].soap?.name).toBe('A');
    expect(r[2].soap).toBeUndefined();
  });
});

describe('cartTotals', () => {
  it('excludes unavailable lines', () => {
    const cart: Cart = { lines: [{ slug: 'a', qty: 1 }, { slug: 'b', qty: 3 }], fulfillment: 'ship' };
    const t = cartTotals(cart, catalog, boxes, 6);
    expect(t.bars).toBe(1);
    expect(t.subtotalCents).toBe(800);
  });
  it('uses the catalog price when repriced', () => {
    const t = cartTotals({ lines: [{ slug: 'c', qty: 2 }], fulfillment: 'pickup' }, catalog, boxes, 6);
    expect(t.subtotalCents).toBe(1900);
  });
  it('ships 2 bars for 600, pickup for 0, total adds up', () => {
    const lines = [{ slug: 'a', qty: 2 }];
    const ship = cartTotals({ lines, fulfillment: 'ship' }, catalog, boxes, 6);
    expect(ship.shippingCents).toBe(600);
    expect(ship.totalCents).toBe(ship.subtotalCents + ship.shippingCents);
    const pick = cartTotals({ lines, fulfillment: 'pickup' }, catalog, boxes, 6);
    expect(pick.shippingCents).toBe(0);
    expect(pick.totalCents).toBe(1600);
  });
  it('lists slugs at the limit', () => {
    const t = cartTotals({ lines: [{ slug: 'a', qty: 6 }, { slug: 'c', qty: 2 }], fulfillment: 'ship' }, catalog, boxes, 6);
    expect(t.atLimit).toEqual(['a']);
  });
});
