import Stripe from 'stripe';
import site from '../../src/data/site.json';
import { fetchCatalog } from './catalog';
import { buildSessionParams, type Env } from './checkout';
import { handleWebhook } from './webhook';

export type { Env };

function cors(env: Env): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': env.SITE_ORIGIN,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

function json(env: Env, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...cors(env) },
  });
}

async function handleCheckout(request: Request, env: Env): Promise<Response> {
  let body: any;
  try {
    body = await request.json();
  } catch {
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
  } catch {
    return json(env, { error: 'catalog unavailable' }, 503);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/checkout') {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env) });
      if (request.method === 'POST') return handleCheckout(request, env);
      return json(env, { error: 'Method not allowed.' }, 405);
    }
    if (pathname === '/stripe-webhook' && request.method === 'POST') return handleWebhook(request, env);
    return new Response('Not found', { status: 404 });
  },
};
