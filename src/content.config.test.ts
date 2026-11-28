import { describe, expect, it } from 'vitest';
import { z } from 'astro/zod';
import { soapSchemaShape } from './content.config';

const schema = z.object(soapSchemaShape(() => z.string()));

const valid = {
  name: 'Test',
  price: 8,
  ingredients: 'Olive oil',
  description: 'A soap',
  photos: ['./x.jpg'],
};

describe('soap schema', () => {
  it('rejects a string price with a message naming price', () => {
    const r = schema.safeParse({ ...valid, price: '9.00' });
    expect(r.success).toBe(false);
    if (!r.success) expect(JSON.stringify(r.error.issues)).toContain('price');
  });
  it('rejects an unknown status', () => {
    expect(schema.safeParse({ ...valid, status: 'gone' }).success).toBe(false);
  });
  it('parses a minimal soap with status available', () => {
    const r = schema.safeParse(valid);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.status).toBe('available');
  });
});
