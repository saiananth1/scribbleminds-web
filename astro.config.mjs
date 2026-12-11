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
  security: { allowedDomains },
  output: 'static',
  integrations: [pdfAssets(), officeAssets()],
  adapter: node({ mode: 'standalone' }),
  trailingSlash: 'always',
});
