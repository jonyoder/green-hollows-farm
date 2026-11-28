import type { Env } from './checkout';
import { sendEmail } from './email';
import { json } from './http';

export type SpecialOrder = {
  name: string;
  email: string;
  phone?: string;
  request: string;
  neededBy?: string;
  notes?: string;
};

const MAX = 2000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateSpecialOrder(
  body: unknown,
): { ok: true; value: SpecialOrder } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Invalid request.' };
  const b = body as Record<string, unknown>;
  const read = (k: string): string | null => {
    const v = b[k];
    if (v === undefined || v === null) return '';
    return typeof v === 'string' ? v.trim() : null;
  };
  const f: Record<string, string> = {};
  for (const k of ['name', 'email', 'phone', 'request', 'neededBy', 'notes']) {
    const v = read(k);
    if (v === null) return { ok: false, error: `Check the ${k} field.` };
    if (v.length > MAX) return { ok: false, error: `The ${k} field is too long.` };
    f[k] = v;
  }
  if (!f.name) return { ok: false, error: 'Please tell us your name.' };
  if (!EMAIL_RE.test(f.email)) return { ok: false, error: 'Please enter a valid email address.' };
  if (!f.request) return { ok: false, error: 'Please tell us what you would like.' };
  const value: SpecialOrder = { name: f.name, email: f.email, request: f.request };
  if (f.phone) value.phone = f.phone;
  if (f.neededBy) value.neededBy = f.neededBy;
  if (f.notes) value.notes = f.notes;
  return { ok: true, value };
}

export function formatSpecialOrderEmail(o: SpecialOrder): { subject: string; text: string } {
  const text = [
    `Name: ${o.name}`,
    `Email: ${o.email}`,
    `Phone: ${o.phone ?? ''}`,
    `Needed by: ${o.neededBy ?? 'not given'}`,
    '',
    'Request:',
    o.request,
    ...(o.notes ? ['', 'Notes:', o.notes] : []),
    '',
    'Reply to this email to answer the customer.',
  ].join('\n');
  return { subject: `Special order request from ${o.name}`, text: text + '\n' };
}

async function turnstileOk(token: unknown, secret: string): Promise<boolean> {
  if (typeof token !== 'string' || !token) return false;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret, response: token }),
    });
    return ((await res.json()) as { success?: boolean }).success === true;
  } catch {
    return false;
  }
}

export async function handleSpecialOrder(
  request: Request,
  env: Env,
  deps: { sendEmail: typeof sendEmail } = { sendEmail },
): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(env, { error: 'Invalid request.' }, 400);
  }
  const v = validateSpecialOrder(body);
  if (!v.ok) return json(env, { error: v.error }, 400);

  if (env.TURNSTILE_SECRET) {
    const token = (body as Record<string, unknown>).turnstileToken;
    if (!(await turnstileOk(token, env.TURNSTILE_SECRET))) {
      return json(env, { error: 'Spam check failed. Please try again.' }, 403);
    }
  }

  try {
    const { subject, text } = formatSpecialOrderEmail(v.value);
    await deps.sendEmail(env, { to: env.ORDER_EMAIL_TO, replyTo: v.value.email, subject, text });
  } catch (e) {
    console.error('special-order email failed', { name: (e as Error)?.name });
    return json(env, { error: 'Could not send your request. Please email erin@greenhollowsfarm.com.' }, 500);
  }
  return json(env, { ok: true });
}
