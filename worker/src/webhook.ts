import Stripe from 'stripe';
import { formatMoney } from '../../shared/money';
import { sendEmail } from './email';
import type { Env } from './checkout';

type Address = Stripe.Address | null | undefined;

function addressLines(a: Address): string[] {
  if (!a) return [];
  const cityLine = [a.city, [a.state, a.postal_code].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return [a.line1, a.line2, cityLine, a.country].filter((l): l is string => !!l);
}

export function formatOrderEmail(
  session: Stripe.Checkout.Session,
  lineItems: Stripe.LineItem[],
): { subject: string; text: string } {
  const bars = lineItems.reduce((n, l) => n + (l.quantity ?? 0), 0);
  const pickup = session.metadata?.fulfillment === 'pickup';
  const customer = session.customer_details;
  const shipping = (session as any).collected_information?.shipping_details ?? (session as any).shipping_details;
  const shipName: string = shipping?.name ?? customer?.name ?? 'customer';
  const subject = pickup ? `New order: ${bars} bars, pickup` : `New order: ${bars} bars, ship to ${shipName}`;

  const lines: string[] = [];
  lines.push('Items:');
  for (const l of lineItems) lines.push(`  ${l.quantity} x ${l.description ?? 'Soap'} (${formatMoney(l.amount_total)})`);
  lines.push('');
  if (pickup) {
    lines.push('Pickup: email the customer to arrange a time.');
  } else {
    lines.push('Ship to:');
    lines.push(`  ${shipName}`);
    for (const l of addressLines(shipping?.address ?? customer?.address)) lines.push(`  ${l}`);
  }
  lines.push('');
  lines.push(`Customer: ${customer?.name ?? ''}`);
  lines.push(`Email: ${customer?.email ?? ''}`);
  lines.push(`Phone: ${customer?.phone ?? ''}`);
  lines.push('');
  lines.push(`Shipping: ${formatMoney(session.total_details?.amount_shipping ?? 0)}`);
  lines.push(`Tax (included): ${formatMoney(session.total_details?.amount_tax ?? 0)}`);
  lines.push(`Total: ${formatMoney(session.amount_total ?? 0)}`);
  const pi = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
  if (pi) {
    lines.push('');
    lines.push(`Stripe: https://dashboard.stripe.com/payments/${pi}`);
  }
  return { subject, text: lines.join('\n') + '\n' };
}

export type WebhookDeps = {
  sendEmail: typeof sendEmail;
  listLineItems: (env: Env, sessionId: string) => Promise<Stripe.LineItem[]>;
};

export const defaultDeps: WebhookDeps = {
  sendEmail,
  async listLineItems(env, sessionId) {
    const stripe = new Stripe(env.STRIPE_SECRET_KEY, { httpClient: Stripe.createFetchHttpClient() });
    const items = await stripe.checkout.sessions.listLineItems(sessionId, { limit: 100 });
    return items.data;
  },
};

export async function handleWebhook(request: Request, env: Env, deps: WebhookDeps = defaultDeps): Promise<Response> {
  const sig = request.headers.get('stripe-signature');
  const body = await request.text();
  let event: Stripe.Event;
  try {
    if (!sig) throw new Error('missing signature');
    const stripe = new Stripe(env.STRIPE_SECRET_KEY, { httpClient: Stripe.createFetchHttpClient() });
    event = await stripe.webhooks.constructEventAsync(
      body,
      sig,
      env.STRIPE_WEBHOOK_SECRET,
      undefined,
      Stripe.createSubtleCryptoProvider(),
    );
  } catch {
    return new Response('Bad signature', { status: 400 });
  }
  if (event.type !== 'checkout.session.completed') return new Response('ok');

  try {
    const session = event.data.object as Stripe.Checkout.Session;
    const items = await deps.listLineItems(env, session.id);
    const { subject, text } = formatOrderEmail(session, items);
    await deps.sendEmail(env, {
      to: env.ORDER_EMAIL_TO,
      replyTo: session.customer_details?.email ?? undefined,
      subject,
      text,
    });
  } catch (e) {
    console.error('order email failed', { name: (e as Error)?.name });
    return new Response('Failed', { status: 500 });
  }
  return new Response('ok');
}
