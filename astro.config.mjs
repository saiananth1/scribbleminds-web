import node from '@astrojs/node';
import { defineConfig } from 'astro/config';
import officeAssets from './src/tools/office/bundle-assets.mjs';
import pdfAssets from './src/tools/pdf/bundle-assets.mjs';

// Hostinger terminates HTTPS before forwarding requests to the Node process.
const sharingOrigin = process.env.SHARING_ORIGIN && new URL(process.env.SHARING_ORIGIN);
const allowedDomains = sharingOrigin ? [{
  protocol: sharingOrigin.protocol.slice(0, -1),
  hostname: sharingOrigin.hostname,
  port: sharingOrigin.port || (sharingOrigin.protocol === 'https:' ? '443' : '80'),
}] : [];

export default defineConfig({
  site: sharingOrigin?.origin,
  // The development toolbar covers the PDF viewer's zoom controls in Playwright.
  devToolbar: { enabled: process.env.NODE_ENV !== 'test' },
  // Astro's built-in cross-site POST check is off: the Office job API does
  // its own Host-based same-origin validation (see office/server/origin.ts),
  // and sharing validates against its configured origin. Prerendered pages
  // are unaffected (the check only gates on-demand POST routes).
  security: { allowedDomains, checkOrigin: false },
  output: 'static',
  integrations: [pdfAssets(), officeAssets()],
  adapter: node({ mode: 'standalone' }),
  trailingSlash: 'always',
});
