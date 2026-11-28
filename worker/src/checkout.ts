import type Stripe from 'stripe';
import type { CartLine, CatalogSoap, Fulfillment } from '../../src/lib/cart';
import { packBoxes, type Box } from '../../shared/shipping';
import { toCents } from '../../shared/money';

export type Env = {
  STRIPE_SECRET_KEY: string;
  STRIPE_WEBHOOK_SECRET: string;
  TURNSTILE_SECRET: string;
  SITE_ORIGIN: string;
  ORDER_EMAIL_TO: string;
  ORDER_EMAIL_FROM: string;
  PICKUP_POSTAL_CODE: string;
  SEND_EMAIL: SendEmail;
};

type Cfg = { origin: string; maxPerScent: number; pickupLabel: string; pickupCustomerId?: string };
type Result =
  | { ok: true; params: Stripe.Checkout.SessionCreateParams }
  | { ok: false; status: 400 | 503; error: string };

const fail = (error: string): Result => ({ ok: false, status: 400, error });

export function buildSessionParams(
  req: { items: CartLine[]; fulfillment: Fulfillment },
  data: { soaps: CatalogSoap[]; boxes: Box[] },
  cfg: Cfg,
): Result {
  if (req.fulfillment !== 'ship' && req.fulfillment !== 'pickup') return fail('Choose shipping or pickup.');
  if (!Array.isArray(req.items) || req.items.length === 0) return fail('Your cart is empty.');

  // Merge repeated slugs so the per-scent limit applies to the total.
  const qtyBySlug = new Map<string, number>();
  for (const item of req.items) {
    const qty = item?.qty;
    if (typeof item?.slug !== 'string' || !Number.isInteger(qty) || qty < 1) return fail('Invalid quantity.');
    qtyBySlug.set(item.slug, (qtyBySlug.get(item.slug) ?? 0) + qty);
  }

  const line_items: Stripe.Checkout.SessionCreateParams.LineItem[] = [];
  let bars = 0;
  for (const [slug, qty] of qtyBySlug) {
    const soap = data.soaps.find((s) => s.slug === slug);
    if (!soap) return fail('Unknown soap.');
    if (soap.status !== 'available') return fail(`${soap.name} is sold out for now.`);
    if (qty > cfg.maxPerScent) return fail(`The limit is ${cfg.maxPerScent} bars of ${soap.name}.`);
    bars += qty;
    line_items.push({
      quantity: qty,
      price_data: {
        currency: 'usd',
        unit_amount: toCents(soap.price),
        tax_behavior: 'inclusive',
        product_data: { name: soap.name, tax_code: 'txcd_99999999' },
      },
    });
  }

  const params: Stripe.Checkout.SessionCreateParams = {
    mode: 'payment',
    line_items,
    automatic_tax: { enabled: true },
    phone_number_collection: { enabled: true },
    metadata: { fulfillment: req.fulfillment },
    success_url: `${cfg.origin}/thanks?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${cfg.origin}/shop`,
  };

  if (req.fulfillment === 'ship') {
    const packing = packBoxes(bars, data.boxes);
    if (packing.boxes.length === 0 || !Number.isFinite(packing.totalCents) || packing.totalCents <= 0) {
      return { ok: false, status: 503, error: 'shipping unavailable' };
    }
    params.shipping_address_collection = { allowed_countries: ['US'] };
    params.shipping_options = [
      {
        shipping_rate_data: {
          type: 'fixed_amount',
          display_name: `Shipping (${bars} bars)`,
          fixed_amount: { amount: packing.totalCents, currency: 'usd' },
          tax_behavior: 'inclusive',
        },
      },
    ];
  } else {
    params.shipping_options = [
      {
        shipping_rate_data: {
          type: 'fixed_amount',
          display_name: cfg.pickupLabel,
          fixed_amount: { amount: 0, currency: 'usd' },
          tax_behavior: 'inclusive',
        },
      },
    ];
    if (cfg.pickupCustomerId) {
      params.customer = cfg.pickupCustomerId;
      params.customer_update = { name: 'auto' };
    }
  }
  return { ok: true, params };
}
