// @ts-check
import { defineConfig } from 'astro/config';

import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://greenhollowsfarm.com',
  output: 'static',

  build: {
    inlineStylesheets: 'auto',
  },

  trailingSlash: 'never',
  integrations: [sitemap({ filter: (page) => !/\/(thanks|404)\/?$/.test(page) })],
});