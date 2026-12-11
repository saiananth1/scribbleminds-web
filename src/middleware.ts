import { defineMiddleware } from 'astro:middleware';
import { needsOfficeIsolation, officeIsolationHeaders } from './tools/office/bundle-assets.mjs';

// The LibreOffice WASM engine (Tickets 10/11 Office/ODF->PDF, Ticket 13
// PDF->PDF/A-2b) needs cross-origin isolation for its SharedArrayBuffer
// worker. Dev pages get these headers from the officeAssets() integration;
// this covers the built Node server (Hostinger). Only the engine-backed
// pages are isolated so the rest of the catalog keeps its default policy.
export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  if (context.request.method === 'GET' && needsOfficeIsolation(new URL(context.request.url).pathname)) {
    officeIsolationHeaders((name: string, value: string) => response.headers.set(name, value));
  }
  return response;
});
