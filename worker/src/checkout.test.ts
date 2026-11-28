import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildSessionParams } from './checkout';
import { fetchCatalog } from './catalog';
import type { Box } from '../../shared/shipping';

const soaps = [
  { slug: 'lavender', name: 'Lavender', price: 8, currency: 'usd', status: 'available' as const },
  { slug: 'oat', name: 'Oatmeal', price: 9.99, currency: 'usd', status: 'available' as const },
  { slug: 'rose', name: 'Rose', price: 8, currency: 'usd', status: 'sold-out' as const },
  { slug: 'secret', name: 'Secret', price: 8, currency: 'usd', status: 'hidden' as const },
];
const boxes: Box[] = [
  { name: 'small', holdsBars: 3, priceCents: 600 },
  { name: 'medium', holdsBars: 6, priceCents: 900 },
];
const data = { soaps, boxes };
const cfg = { origin: 'https://greenhollowsfarm.com', maxPerScent: 6, pickupLabel: 'Pick up near Blacksburg', pickupCustomerId: 'cus_123' };
const build = (items: unknown[], fulfillment: 'ship' | 'pickup' = 'ship') =>
  buildSessionParams({ items: items as never, fulfillment }, data, cfg);

describe('buildSessionParams rejects', () => {
  it('unknown slug', () => {
    expect(build([{ slug: 'nope', qty: 1 }])).toMatchObject({ ok: false, status: 400 });
  });
  it('sold-out, naming the soap', () => {
    const r = build([{ slug: 'rose', qty: 1 }]);
    expect(r).toMatchObject({ ok: false, status: 400 });
    expect(!r.ok && r.error).toContain('Rose');
  });
  it('hidden, naming the soap', () => {
    const r = build([{ slug: 'secret', qty: 1 }]);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toContain('Secret');
  });
  it.each([0, -1, 1.5, 7])('qty %s', (qty) => {
    expect(build([{ slug: 'lavender', qty }])).toMatchObject({ ok: false, status: 400 });
  });
  it('empty items', () => {
    expect(build([])).toMatchObject({ ok: false, status: 400 });
  });
  it('bad fulfillment', () => {
    expect(buildSessionParams({ items: [{ slug: 'lavender', qty: 1 }], fulfillment: 'drone' as never }, data, cfg).ok).toBe(false);
  });
  it('duplicate slugs that together exceed the limit', () => {
    expect(build([{ slug: 'lavender', qty: 4 }, { slug: 'lavender', qty: 4 }]).ok).toBe(false);
  });
});

describe('buildSessionParams ship', () => {
  const r = build([{ slug: 'lavender', qty: 1, price: 0.01 }, { slug: 'oat', qty: 1 }]);
  it('uses catalog prices, ignoring client price', () => {
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const li = r.params.line_items!;
    expect(li[0].price_data!.unit_amount).toBe(800);
    expect(li[1].price_data!.unit_amount).toBe(999);
    expect(li[0].price_data!.product_data!.name).toBe('Lavender');
    expect(li[0].price_data!.product_data!.tax_code).toBe('txcd_99999999');
    expect(li[0].quantity).toBe(1);
  });
  it('adds one shipping rate and collects an address', () => {
    if (!r.ok) throw new Error();
    const opts = r.params.shipping_options!;
    expect(opts).toHaveLength(1);
    expect(opts[0].shipping_rate_data!.fixed_amount!.amount).toBe(600);
    expect(opts[0].shipping_rate_data!.display_name).toBe('Shipping (2 bars)');
    expect(r.params.shipping_address_collection).toEqual({ allowed_countries: ['US'] });
    expect(r.params.customer).toBeUndefined();
  });
  it('sets session basics and inclusive tax everywhere', () => {
    if (!r.ok) throw new Error();
    const p = r.params;
    expect(p.mode).toBe('payment');
    expect(p.automatic_tax).toEqual({ enabled: true });
    expect(p.phone_number_collection).toEqual({ enabled: true });
    expect(p.metadata).toEqual({ fulfillment: 'ship' });
    expect(p.success_url).toBe('https://greenhollowsfarm.com/thanks?session_id={CHECKOUT_SESSION_ID}');
    expect(p.cancel_url).toBe('https://greenhollowsfarm.com/shop');
    for (const l of p.line_items!) expect(l.price_data!.tax_behavior).toBe('inclusive');
    expect(p.shipping_options![0].shipping_rate_data!.tax_behavior).toBe('inclusive');
  });
  it('merges duplicate slugs into one line', () => {
    const m = build([{ slug: 'lavender', qty: 2 }, { slug: 'lavender', qty: 1 }]);
    if (!m.ok) throw new Error();
    expect(m.params.line_items).toHaveLength(1);
    expect(m.params.line_items![0].quantity).toBe(3);
  });
});

describe('buildSessionParams pickup', () => {
  const r = build([{ slug: 'lavender', qty: 2 }], 'pickup');
  it('is free, has no address collection, and uses the pickup customer', () => {
    if (!r.ok) throw new Error();
    const rate = r.params.shipping_options![0].shipping_rate_data!;
    expect(rate.fixed_amount!.amount).toBe(0);
    expect(rate.display_name).toBe('Pick up near Blacksburg');
    expect(rate.tax_behavior).toBe('inclusive');
    expect(r.params.shipping_address_collection).toBeUndefined();
    expect(r.params.customer).toBe('cus_123');
    expect(r.params.customer_update).toEqual({ name: 'auto' });
    expect(r.params.metadata).toEqual({ fulfillment: 'pickup' });
  });
});

describe('fetchCatalog', () => {
  afterEach(() => vi.unstubAllGlobals());
  const cache = { match: async () => undefined, put: async () => {} };
  it('rejects when fetch fails', async () => {
    vi.stubGlobal('caches', { default: cache });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('down')));
    await expect(fetchCatalog('https://greenhollowsfarm.com')).rejects.toThrow();
  });
  it('rejects on a non-200', async () => {
    vi.stubGlobal('caches', { default: cache });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('no', { status: 500 })));
    await expect(fetchCatalog('https://greenhollowsfarm.com')).rejects.toThrow();
  });
  it('returns soaps and boxes in cents', async () => {
    vi.stubGlobal('caches', { default: cache });
    vi.stubGlobal('fetch', vi.fn(async (u: string) =>
      u.endsWith('/catalog.json')
        ? Response.json({ soaps })
        : Response.json({ estimated: true, boxes: [{ name: 'small', holdsBars: 3, price: 6 }] })));
    const d = await fetchCatalog('https://greenhollowsfarm.com');
    expect(d.soaps).toHaveLength(4);
    expect(d.boxes).toEqual([{ name: 'small', holdsBars: 3, priceCents: 600 }]);
  });
});

describe('POST /checkout when the catalog is unreachable', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('returns 503', async () => {
    vi.stubGlobal('caches', { default: { match: async () => undefined, put: async () => {} } });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('down')));
    const { default: worker } = await import('./index');
    const res = await worker.fetch(
      new Request('https://checkout.greenhollowsfarm.com/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: [{ slug: 'lavender', qty: 1 }], fulfillment: 'ship' }),
      }),
      { SITE_ORIGIN: 'https://greenhollowsfarm.com' } as never,
    );
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'catalog unavailable' });
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://greenhollowsfarm.com');
  });
});

describe('shipping fails closed', () => {
  const ship = (b: Box[]) =>
    buildSessionParams({ items: [{ slug: 'lavender', qty: 1 }], fulfillment: 'ship' }, { soaps, boxes: b }, cfg);
  it('no boxes -> 503', () => {
    expect(ship([])).toEqual({ ok: false, status: 503, error: 'shipping unavailable' });
  });
  it('zero-price boxes -> 503', () => {
    expect(ship([{ name: 's', holdsBars: 3, priceCents: 0 }])).toMatchObject({ ok: false, status: 503 });
  });
  it('unusable boxes -> 503', () => {
    expect(ship([{ name: 's', holdsBars: 0, priceCents: 600 }])).toMatchObject({ ok: false, status: 503 });
  });
  it('pickup does not need boxes', () => {
    expect(buildSessionParams({ items: [{ slug: 'lavender', qty: 1 }], fulfillment: 'pickup' }, { soaps, boxes: [] }, cfg).ok).toBe(true);
  });
});

describe('fetchCatalog resilience', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('survives a cache.put failure', async () => {
    vi.stubGlobal('caches', { default: { match: async () => undefined, put: async () => { throw new Error('quota'); } } });
    vi.stubGlobal('fetch', vi.fn(async (u: string) =>
      u.endsWith('/catalog.json') ? Response.json({ soaps }) : Response.json({ boxes: [] })));
    await expect(fetchCatalog('https://greenhollowsfarm.com')).resolves.toMatchObject({ boxes: [] });
  });
  it('passes an abort signal to fetch', async () => {
    vi.stubGlobal('caches', { default: { match: async () => undefined, put: async () => {} } });
    const f = vi.fn(async (u: string) =>
      u.endsWith('/catalog.json') ? Response.json({ soaps }) : Response.json({ boxes: [] }));
    vi.stubGlobal('fetch', f);
    await fetchCatalog('https://greenhollowsfarm.com');
    expect((f.mock.calls[0] as unknown[])[1]).toMatchObject({ signal: expect.anything() });
  });
});
