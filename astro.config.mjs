// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://greenhollowsfarm.com',
  output: 'static',
  build: {
    inlineStylesheets: 'auto',
  },
  trailingSlash: 'never',
});
