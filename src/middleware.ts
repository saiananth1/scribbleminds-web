import { defineMiddleware } from 'astro:middleware';
import { needsOfficeIsolation, officeIsolationHeaders } from './tools/office/bundle-assets.mjs';

// The LibreOffice WASM engine (Ticket 10, Word/ODT->PDF) needs
// cross-origin isolation for its SharedArrayBuffer worker. Dev pages get
// these headers from the officeAssets() integration; this covers the built
// Node server (Hostinger). Only the two Office pages are isolated so the
// rest of the catalog keeps its default policy.
export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  if (context.request.method === 'GET' && needsOfficeIsolation(new URL(context.request.url).pathname)) {
    officeIsolationHeaders((name: string, value: string) => response.headers.set(name, value));
  }
  return response;
});
