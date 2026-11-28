import Stripe from 'stripe';
import site from '../../src/data/site.json';
import { fetchCatalog } from './catalog';
import { buildSessionParams, type Env } from './checkout';
import { handleWebhook } from './webhook';
import { handleSpecialOrder } from './special-order';
import { cors, json } from './http';

export type { Env };

async function handleCheckout(request: Request, env: Env): Promise<Response> {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return json(env, { error: 'Invalid request.' }, 400);
  }

  if (!body || typeof body !== 'object' || !Array.isArray(body.items) || body.items.length > MAX_ITEMS) {
    return json(env, { error: 'Invalid request.' }, 400);
  }

  let data;
  try {
    data = await fetchCatalog(env.SITE_ORIGIN);
  } catch {
    return json(env, { error: 'catalog unavailable' }, 503);
  }

  const cfg = { origin: env.SITE_ORIGIN, maxPerScent: site.maxPerScent, pickupLabel: site.pickupLabel };
  const built = buildSessionParams({ items: body?.items, fulfillment: body?.fulfillment }, data, cfg);
  if (!built.ok) return json(env, { error: built.error }, built.status);

  try {
    const stripe = new Stripe(env.STRIPE_SECRET_KEY, { httpClient: Stripe.createFetchHttpClient() });
    const params = built.params;
    if (body.fulfillment === 'pickup') {
      const customer = await stripe.customers.create({
        name: 'Pickup',
        shipping: {
          name: 'Pickup',
          address: { postal_code: env.PICKUP_POSTAL_CODE, state: 'VA', country: 'US' },
        },
      });
      params.customer = customer.id;
      params.customer_update = { name: 'auto' };
    }
    const session = await stripe.checkout.sessions.create(params);
    if (!session.url) throw new Error('no session url');
    return json(env, { url: session.url });
  } catch (e) {
    const err = e as { type?: string; code?: string };
    console.error('stripe error', { type: err?.type, code: err?.code });
    return json(env, { error: 'checkout unavailable' }, 502);
  }
}

const MAX_BODY_BYTES = 16 * 1024;
const MAX_ITEMS = 50;

async function gate(request: Request, env: Env): Promise<Response | null> {
  const origin = request.headers.get('Origin');
  if (origin !== null && origin !== env.SITE_ORIGIN) return json(env, { error: 'Forbidden.' }, 403);
  if (!(request.headers.get('Content-Type') ?? '').toLowerCase().startsWith('application/json')) {
    return json(env, { error: 'Unsupported content type.' }, 415);
  }
  const declared = Number(request.headers.get('Content-Length') ?? 0);
  if (declared > MAX_BODY_BYTES) return json(env, { error: 'Request too large.' }, 413);
  const text = await request.clone().text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return json(env, { error: 'Request too large.' }, 413);
  return null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/checkout') {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env) });
      if (request.method === 'POST') return (await gate(request, env)) ?? handleCheckout(request, env);
      return json(env, { error: 'Method not allowed.' }, 405);
    }
    if (pathname === '/special-order') {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env) });
      if (request.method === 'POST') return (await gate(request, env)) ?? handleSpecialOrder(request, env);
      return json(env, { error: 'Method not allowed.' }, 405);
    }
    if (pathname === '/stripe-webhook' && request.method === 'POST') return handleWebhook(request, env);
    return new Response('Not found', { status: 404 });
  },
};
