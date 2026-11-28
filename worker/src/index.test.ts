import { beforeEach, describe, expect, it, vi } from 'vitest';

const stripeMock = vi.hoisted(() => ({
  customersCreate: vi.fn(),
  sessionsCreate: vi.fn(),
}));
vi.mock('stripe', () => {
  class Stripe {
    static createFetchHttpClient() { return {}; }
    customers = { create: stripeMock.customersCreate };
    checkout = { sessions: { create: stripeMock.sessionsCreate } };
  }
  return { default: Stripe };
});

import worker from './index';

const ORIGIN = 'https://greenhollowsfarm.com';
const env = {
  SITE_ORIGIN: ORIGIN,
  STRIPE_SECRET_KEY: 'sk_test_x',
  PICKUP_POSTAL_CODE: '24086',
  ORDER_EMAIL_TO: 'erin@x.com',
  TURNSTILE_SECRET: '',
} as never;

const soaps = [{ slug: 'lavender', name: 'Lavender', price: 8, currency: 'usd', status: 'available' }];
function stubSite() {
  vi.stubGlobal('caches', { default: { match: async () => undefined, put: async () => {} } });
  vi.stubGlobal('fetch', vi.fn(async (u: string) =>
    u.endsWith('/catalog.json')
      ? Response.json({ soaps })
      : Response.json({ boxes: [{ name: 'small', holdsBars: 3, price: 6 }] })));
}
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`https://checkout.greenhollowsfarm.com${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const cart = (fulfillment: string) => ({ items: [{ slug: 'lavender', qty: 1 }], fulfillment });

beforeEach(() => {
  vi.unstubAllGlobals();
  stripeMock.customersCreate.mockReset().mockResolvedValue({ id: 'cus_pickup' });
  stripeMock.sessionsCreate.mockReset().mockResolvedValue({ url: 'https://stripe.test/s' });
  stubSite();
});

describe('routing', () => {
  it('OPTIONS preflight is 204 with exact CORS headers', async () => {
    const res = await worker.fetch(new Request('https://x/checkout', { method: 'OPTIONS' }), env);
    expect(res.status).toBe(204);
    expect(Object.fromEntries(res.headers)).toMatchObject({
      'access-control-allow-origin': ORIGIN,
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'Content-Type',
      vary: 'Origin',
    });
  });
  it('GET is 405', async () => {
    expect((await worker.fetch(new Request('https://x/checkout'), env)).status).toBe(405);
  });
  it('unknown path is 404', async () => {
    expect((await worker.fetch(new Request('https://x/nope'), env)).status).toBe(404);
  });
});

describe('request gating', () => {
  it.each(['/checkout', '/special-order'])('%s rejects a foreign Origin with 403', async (p) => {
    const res = await worker.fetch(post(p, cart('ship'), { Origin: 'https://evil.example' }), env);
    expect(res.status).toBe(403);
  });
  it('allows the site Origin and a missing Origin', async () => {
    expect((await worker.fetch(post('/checkout', cart('ship'), { Origin: ORIGIN }), env)).status).toBe(200);
    expect((await worker.fetch(post('/checkout', cart('ship')), env)).status).toBe(200);
  });
  it.each(['/checkout', '/special-order'])('%s requires JSON content type (415)', async (p) => {
    const res = await worker.fetch(post(p, cart('ship'), { 'Content-Type': 'text/plain' }), env);
    expect(res.status).toBe(415);
  });
  it.each(['/checkout', '/special-order'])('%s rejects bodies over 16 KB (413)', async (p) => {
    const res = await worker.fetch(post(p, JSON.stringify({ pad: 'a'.repeat(17000) })), env);
    expect(res.status).toBe(413);
  });
  it('rejects more than 50 items (400)', async () => {
    const items = Array.from({ length: 51 }, () => ({ slug: 'lavender', qty: 1 }));
    expect((await worker.fetch(post('/checkout', { items, fulfillment: 'ship' }), env)).status).toBe(400);
  });
});

describe('POST /checkout', () => {
  it('invalid JSON is 400', async () => {
    expect((await worker.fetch(post('/checkout', '{nope'), env)).status).toBe(400);
  });
  it('non-array items is 400', async () => {
    expect((await worker.fetch(post('/checkout', { items: 'x', fulfillment: 'ship' }), env)).status).toBe(400);
  });
  it('non-object body is 400', async () => {
    expect((await worker.fetch(post('/checkout', '[1]'), env)).status).toBe(400);
  });
  it('ship returns the session url without creating a customer', async () => {
    const res = await worker.fetch(post('/checkout', cart('ship')), env);
    expect(await res.json()).toEqual({ url: 'https://stripe.test/s' });
    expect(stripeMock.customersCreate).not.toHaveBeenCalled();
  });
  it('pickup creates a customer and sets params.customer', async () => {
    const res = await worker.fetch(post('/checkout', cart('pickup')), env);
    expect(res.status).toBe(200);
    expect(stripeMock.customersCreate).toHaveBeenCalledWith({
      name: 'Pickup',
      shipping: { name: 'Pickup', address: { postal_code: '24086', state: 'VA', country: 'US' } },
    });
    expect(stripeMock.sessionsCreate.mock.calls[0][0]).toMatchObject({
      customer: 'cus_pickup',
      customer_update: { name: 'auto' },
    });
  });
  it('Stripe failure is 502 checkout unavailable and logs only type and code', async () => {
    const err = Object.assign(new Error('secret sk_test_x leaked'), { type: 'StripeAPIError', code: 'rate_limit' });
    stripeMock.sessionsCreate.mockRejectedValue(err);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await worker.fetch(post('/checkout', cart('ship')), env);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'checkout unavailable' });
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).toContain('StripeAPIError');
    expect(logged).toContain('rate_limit');
    expect(logged).not.toContain('sk_test_x');
    spy.mockRestore();
  });
  it('empty shipping table is 503 shipping unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) =>
      u.endsWith('/catalog.json') ? Response.json({ soaps }) : Response.json({ boxes: [] })));
    const res = await worker.fetch(post('/checkout', cart('ship')), env);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'shipping unavailable' });
  });
});
