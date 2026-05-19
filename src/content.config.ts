import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const soaps = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/soaps' }),
  schema: ({ image }) => z.object({
    name: z.string(),
    price: z.number().positive(),
    currency: z.string().default('USD'),
    inStock: z.boolean().default(true),
    batch: z.string().optional(),
    scentNotes: z.array(z.string()).default([]),
    ingredients: z.string(),
    description: z.string(),
    story: z.string().optional(),
    photos: z.array(image()).min(1),
    stripePaymentLink: z.string().url(),
    featured: z.boolean().default(false),
    order: z.number().default(100),
  }),
});

export const collections = { soaps };
