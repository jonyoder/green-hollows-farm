import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      'astro:content': fileURLToPath(new URL('./test/astro-content-stub.ts', import.meta.url)),
    },
  },
  test: {
    include: ['shared/**/*.test.ts', 'src/**/*.test.ts', 'worker/**/*.test.ts', 'scripts/**/*.test.mjs'],
  },
});
