import { createMimeMessage, Mailbox } from 'mimetext';
import type { Env } from './checkout';

export async function sendEmail(
  env: Pick<Env, 'ORDER_EMAIL_FROM' | 'SEND_EMAIL'>,
  msg: { to: string; replyTo?: string; subject: string; text: string },
): Promise<void> {
  // Imported lazily: `cloudflare:email` only exists inside the Workers runtime.
  const { EmailMessage } = await import('cloudflare:email');
  const mime = createMimeMessage();
  mime.setSender({ name: 'Green Hollows Farm orders', addr: env.ORDER_EMAIL_FROM });
  mime.setRecipient(msg.to);
  if (msg.replyTo) mime.setHeader('Reply-To', new Mailbox({ addr: msg.replyTo }));
  mime.setSubject(msg.subject);
  mime.addMessage({ contentType: 'text/plain', data: msg.text });
  await env.SEND_EMAIL.send(new EmailMessage(env.ORDER_EMAIL_FROM, msg.to, mime.asRaw()));
}
