// Vitest stand-in for the `astro:content` virtual module.
export { z } from 'astro/zod';
export const defineCollection = <T>(c: T) => c;
