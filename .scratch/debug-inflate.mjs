import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const base = 'http://127.0.0.1:49911';
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`${base}/pdf-tools/zip-to-pdf/`);

const result = await page.evaluate(async () => {
  const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('stage-timeout')), ms));
  // Make deflate-raw bytes of a 200KB payload (larger than typical RTF entries' inflation).
  const payload = new TextEncoder().encode('Hello Scribbleminds '.repeat(10000));
  const cs = new CompressionStream('deflate-raw');
  const compressed = await new Response(new Blob([payload]).stream().pipeThrough(cs)).arrayBuffer();
  const raw = new Uint8Array(compressed);

  async function inflateSequential(raw) {
    const stream = new DecompressionStream('deflate-raw');
    const writer = stream.writable.getWriter();
    await Promise.race([writer.write(raw), timeout(8000)]);
    await Promise.race([writer.close().catch(() => {}), timeout(8000)]);
    const reader = stream.readable.getReader();
    const chunks = [];
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), timeout(8000)]);
      if (done) break;
      chunks.push(value);
    }
    return chunks.reduce((n, c) => n + c.byteLength, 0);
  }

  async function inflateConcurrent(raw) {
    const stream = new DecompressionStream('deflate-raw');
    const reader = stream.readable.getReader();
    const reading = (async () => {
      const chunks = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
      }
      return chunks.reduce((n, c) => n + c.byteLength, 0);
    })();
    const writer = stream.writable.getWriter();
    await writer.write(raw);
    await writer.close().catch(() => {});
    return reading;
  }

  const out = { payload: payload.length, compressed: raw.length };
  try { out.sequential = await inflateSequential(raw); } catch (e) { out.sequentialError = String(e); }
  try { out.concurrent = await Promise.race([inflateConcurrent(raw), timeout(10000)]); } catch (e) { out.concurrentError = String(e); }
  return out;
});
console.log(JSON.stringify(result));
await browser.close();
