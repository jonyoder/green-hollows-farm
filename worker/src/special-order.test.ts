import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatSpecialOrderEmail, handleSpecialOrder, validateSpecialOrder } from './special-order';

const good = { name: 'Pat Doe', email: 'pat@example.com', request: '24 lavender bars', neededBy: '2027-03-01' };

describe('validateSpecialOrder', () => {
  it.each([
    ['missing name', { ...good, name: '' }],
    ['no name key', { email: good.email, request: good.request }],
    ['invalid email', { ...good, email: 'not-an-email' }],
    ['empty request', { ...good, request: '   ' }],
    ['non-object', 'hello'],
    ['null', null],
    ['name too long', { ...good, name: 'a'.repeat(2001) }],
    ['request too long', { ...good, request: 'a'.repeat(2001) }],
    ['notes too long', { ...good, notes: 'a'.repeat(2001) }],
    ['non-string field', { ...good, phone: 5 }],
  ])('rejects %s', (_n, body) => {
    expect(validateSpecialOrder(body)).toMatchObject({ ok: false });
  });
  it('accepts a valid body and trims', () => {
    const r = validateSpecialOrder({ ...good, name: '  Pat Doe ', phone: '', notes: 'gift' });
    expect(r).toEqual({ ok: true, value: { name: 'Pat Doe', email: 'pat@example.com', request: '24 lavender bars', neededBy: '2027-03-01', notes: 'gift' } });
  });
});

describe('formatSpecialOrderEmail', () => {
  it('includes subject, request and needed-by', () => {
    const { subject, text } = formatSpecialOrderEmail({ name: 'Pat Doe', email: 'pat@example.com', phone: '555', request: '24 lavender bars', neededBy: '2027-03-01' });
    expect(subject).toBe('Special order request from Pat Doe');
    expect(text).toContain('24 lavender bars');
    expect(text).toContain('2027-03-01');
    expect(text).toContain('pat@example.com');
  });
});

describe('handleSpecialOrder', () => {
  afterEach(() => vi.unstubAllGlobals());
  const env = { SITE_ORIGIN: 'https://greenhollowsfarm.com', ORDER_EMAIL_TO: 'erin@x.com', TURNSTILE_SECRET: 'ts' } as never;
  const req = (body: unknown) => new Request('https://x/special-order', { method: 'POST', body: JSON.stringify(body) });
  const mk = () => ({ sendEmail: vi.fn().mockResolvedValue(undefined) });

  it('400 on invalid body, no email', async () => {
    const d = mk();
    expect((await handleSpecialOrder(req({ ...good, email: 'x' }), env, d)).status).toBe(400);
    expect(d.sendEmail).not.toHaveBeenCalled();
  });
  it('403 and no email when Turnstile fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ success: false })));
    const d = mk();
    expect((await handleSpecialOrder(req({ ...good, turnstileToken: 'bad' }), env, d)).status).toBe(403);
    expect(d.sendEmail).not.toHaveBeenCalled();
  });
  it('403 when the token is missing and a secret is set', async () => {
    vi.stubGlobal('fetch', vi.fn());
    const d = mk();
    expect((await handleSpecialOrder(req(good), env, d)).status).toBe(403);
  });
  it('sends with reply-to on success', async () => {
    const f = vi.fn().mockResolvedValue(Response.json({ success: true }));
    vi.stubGlobal('fetch', f);
    const d = mk();
    const res = await handleSpecialOrder(req({ ...good, turnstileToken: 'ok' }), env, d);
    expect(res.status).toBe(200);
    expect(f.mock.calls[0][0]).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
    expect(d.sendEmail.mock.calls[0][1]).toMatchObject({ to: 'erin@x.com', replyTo: 'pat@example.com', subject: 'Special order request from Pat Doe' });
  });
  it('skips Turnstile when no secret is set', async () => {
    const d = mk();
    const res = await handleSpecialOrder(req(good), { ...(env as object), TURNSTILE_SECRET: '' } as never, d);
    expect(res.status).toBe(200);
  });
  it('500 when sending throws', async () => {
    const d = { sendEmail: vi.fn().mockRejectedValue(new Error('x')) };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await handleSpecialOrder(req(good), { ...(env as object), TURNSTILE_SECRET: '' } as never, d)).status).toBe(500);
    expect(JSON.stringify(spy.mock.calls)).not.toContain('pat@example.com');
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
