import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// Exported so tests can parse against it. `image` is Astro's image() helper.
export const soapSchemaShape = (image: () => z.ZodTypeAny) => ({
  name: z.string(),
  price: z.number().positive().refine(
    (p) => Math.abs(Math.round(p * 100) - p * 100) < 1e-9,
    { message: 'price must be dollars and cents, e.g. 9 or 9.50' },
  ),
  currency: z.string().default('USD'),
  status: z.enum(['available', 'sold-out', 'hidden']).default('available'),
  batch: z.string().optional(),
  scentNotes: z.array(z.string()).default([]),
  ingredients: z.string(),
  description: z.string(),
  photos: z.array(image()).min(1),
  order: z.number().default(100),
});

const soaps = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/soaps' }),
  schema: ({ image }) => z.object(soapSchemaShape(image)),
});

export const collections = { soaps };
