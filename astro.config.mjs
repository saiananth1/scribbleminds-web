import node from '@astrojs/node';
import { defineConfig } from 'astro/config';
import pdfAssets from './src/tools/pdf/bundle-assets.mjs';

export default defineConfig({
  output: 'static',
  integrations: [pdfAssets()],
  adapter: node({ mode: 'standalone' }),
  trailingSlash: 'always',
});
