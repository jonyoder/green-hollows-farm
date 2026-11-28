import { describe, expect, it, vi } from 'vitest';

vi.mock('cloudflare:email', () => ({
  EmailMessage: class {
    constructor(public from: string, public to: string, public raw: string) {}
  },
}));

import { sendEmail } from './email';

function setup() {
  const send = vi.fn().mockResolvedValue(undefined);
  const env = { ORDER_EMAIL_FROM: 'orders@greenhollowsfarm.com', SEND_EMAIL: { send } } as never;
  return { send, env };
}

describe('sendEmail (real path)', () => {
  it('sets Reply-To when given', async () => {
    const { send, env } = setup();
    await sendEmail(env, { to: 'erin@greenhollowsfarm.com', replyTo: 'pat@example.com', subject: 'Hello there', text: 'Body line one' });
    expect(send).toHaveBeenCalledTimes(1);
    const m = send.mock.calls[0][0] as { from: string; to: string; raw: string };
    expect(m.from).toBe('orders@greenhollowsfarm.com');
    expect(m.to).toBe('erin@greenhollowsfarm.com');
    expect(m.raw).toMatch(/^From:.*<orders@greenhollowsfarm.com>/m);
    expect(m.raw).toMatch(/^To:.*erin@greenhollowsfarm.com/m);
    expect(m.raw).toMatch(/^Reply-To:.*<pat@example.com>/m);
    const subj = /^Subject: =\?utf-8\?B\?(.+)\?=$/m.exec(m.raw);
    expect(subj && Buffer.from(subj[1], 'base64').toString('utf8')).toBe('Hello there');
    expect(m.raw).toContain('Body line one');
  });
  it('omits Reply-To when unset', async () => {
    const { send, env } = setup();
    await sendEmail(env, { to: 'erin@greenhollowsfarm.com', subject: 'Hi', text: 'Body' });
    expect(send).toHaveBeenCalledTimes(1);
    const m = send.mock.calls[0][0] as { raw: string };
    expect(m.raw).not.toMatch(/Reply-To/i);
    expect(m.raw).toContain('Body');
  });
});
