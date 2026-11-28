import { describe, expect, it, vi } from 'vitest';
import Stripe from 'stripe';
import { formatOrderEmail, handleWebhook, type WebhookDeps } from './webhook';

const items = [
  { quantity: 2, description: 'Lavender', amount_total: 1600 },
  { quantity: 1, description: 'Oatmeal', amount_total: 999 },
] as Stripe.LineItem[];

const shipSession = {
  id: 'cs_1',
  metadata: { fulfillment: 'ship' },
  payment_intent: 'pi_123',
  amount_total: 3199,
  total_details: { amount_shipping: 600, amount_tax: 150 },
  customer_details: { name: 'Pat Doe', email: 'pat@example.com', phone: '+15405550100', address: null },
  collected_information: {
    shipping_details: {
      name: 'Pat Doe',
      address: { line1: '1 Main St', line2: 'Apt 2', city: 'Roanoke', state: 'VA', postal_code: '24011', country: 'US' },
    },
  },
} as unknown as Stripe.Checkout.Session;

describe('formatOrderEmail', () => {
  it('formats a ship order', () => {
    const { subject, text } = formatOrderEmail(shipSession, items);
    expect(subject).toBe('New order: 3 bars, ship to Pat Doe');
    for (const s of ['2 x Lavender', '1 x Oatmeal', '1 Main St', 'Apt 2', 'Roanoke, VA 24011', '+15405550100',
      'pat@example.com', 'Shipping: $6', 'Tax (included): $1.50', 'Total: $31.99',
      'https://dashboard.stripe.com/payments/pi_123']) expect(text).toContain(s);
    expect(text).not.toContain('Pickup:');
  });
  it('formats a pickup order', () => {
    const s = { ...shipSession, metadata: { fulfillment: 'pickup' }, collected_information: undefined } as unknown as Stripe.Checkout.Session;
    const { subject, text } = formatOrderEmail(s, items.slice(0, 1));
    expect(subject).toBe('New order: 2 bars, pickup');
    expect(text).toContain('Pickup: email the customer to arrange a time.');
  });
});

describe('formatOrderEmail null description', () => {
  it('falls back to Soap, never null', () => {
    const { text } = formatOrderEmail(shipSession, [{ quantity: 1, description: null, amount_total: 800 }] as unknown as Stripe.LineItem[]);
    expect(text).toContain('1 x Soap');
    expect(text).not.toContain('null');
  });
});

describe('handleWebhook', () => {
  const env = { STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_test', ORDER_EMAIL_TO: 'erin@x.com' } as never;
  const stripe = new Stripe('sk_test_x');
  const signed = (type: string) => {
    const payload = JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object: shipSession } });
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret: 'whsec_test' });
    return new Request('https://x/stripe-webhook', { method: 'POST', body: payload, headers: { 'stripe-signature': header } });
  };
  const deps = (send = vi.fn().mockResolvedValue(undefined)): WebhookDeps & { send: typeof send } => ({
    send,
    sendEmail: send,
    listLineItems: async () => items,
  });

  it('400 on invalid signature, no email', async () => {
    const d = deps();
    const req = new Request('https://x/stripe-webhook', { method: 'POST', body: '{}', headers: { 'stripe-signature': 't=1,v1=bad' } });
    expect((await handleWebhook(req, env, d)).status).toBe(400);
    expect(d.send).not.toHaveBeenCalled();
  });
  it('400 on missing signature', async () => {
    const d = deps();
    expect((await handleWebhook(new Request('https://x', { method: 'POST', body: '{}' }), env, d)).status).toBe(400);
  });
  it('200 and no email for other event types', async () => {
    const d = deps();
    expect((await handleWebhook(signed('charge.succeeded'), env, d)).status).toBe(200);
    expect(d.send).not.toHaveBeenCalled();
  });
  it('sends the email on checkout.session.completed', async () => {
    const d = deps();
    expect((await handleWebhook(signed('checkout.session.completed'), env, d)).status).toBe(200);
    expect(d.send).toHaveBeenCalledTimes(1);
    expect(d.send.mock.calls[0][1]).toMatchObject({ to: 'erin@x.com', replyTo: 'pat@example.com', subject: 'New order: 3 bars, ship to Pat Doe' });
  });
  it('500 when sending throws so Stripe retries', async () => {
    const d = deps(vi.fn().mockRejectedValue(new Error('smtp')));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await handleWebhook(signed('checkout.session.completed'), env, d)).status).toBe(500);
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).toContain('Error');
    expect(logged).not.toContain('smtp');
    expect(logged).not.toContain('pat@example.com');
    spy.mockRestore();
  });
});
