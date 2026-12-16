// Probe for grayscale-image. The processor in
// src/tools/suite/images-workbench-suite.ts (slug 'grayscale-image') does NOT loop
// pixels itself; it sets ctx.filter = 'grayscale(100%)' and drawImage()s the
// decoded bitmap onto a same-size canvas, then encodes PNG. So "code math" is
// the CSS Filter Effects grayscale() matrix at amount 1. Candidates:
//   Rec.601 (0.299/0.587/0.114), Rec.709/CSS (0.2126/0.7152/0.0722),
//   simple average (R+G+B)/3, lightness (max+min)/2.
// This script: (1) builds the fixture, (2) reads it back via sharp raw and
// applies each candidate in Node, (3) replays the processor's exact canvas
// steps in headless Chromium (and WebKit if installed) including a
// toBlob('image/png') round-trip decoded with sharp, and prints all values.
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtureDir = path.resolve(here, '../../tests/fixtures/examples/grayscale-image');
await mkdir(fixtureDir, { recursive: true });

const BLOCKS = [
  { name: 'black', rgb: [0, 0, 0] },
  { name: 'red', rgb: [255, 0, 0] },
  { name: 'green', rgb: [0, 255, 0] },
  { name: 'blue', rgb: [0, 0, 255] },
  { name: 'gray128', rgb: [128, 128, 128] },
  { name: 'rust', rgb: [200, 120, 60] },
  { name: 'orange', rgb: [255, 128, 0] },
  { name: 'white', rgb: [255, 255, 255] },
];
const BW = 60, BH = 60;
const W = BW * BLOCKS.length, H = BH;
const raw = Buffer.alloc(W * H * 4);
BLOCKS.forEach((b, i) => {
  for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
    const o = (y * W + (i * BW + x)) * 4;
    raw[o] = b.rgb[0]; raw[o + 1] = b.rgb[1]; raw[o + 2] = b.rgb[2]; raw[o + 3] = 255;
  }
});
const fixturePng = path.join(fixtureDir, 'swatches.png');
await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).png().toFile(fixturePng);
console.log('fixture', fixturePng, W + 'x' + H);

// Semi-transparent strip (alpha probe only, not the landing fixture):
// opaque red, red@128, green@128, transparent green-ish (0,255,0,0 handled specially:
const ALPHA = [
  { name: 'red255a', rgba: [255, 0, 0, 255] },
  { name: 'red128a', rgba: [255, 0, 0, 128] },
  { name: 'green128a', rgba: [0, 255, 0, 128] },
  { name: 'rust64a', rgba: [200, 120, 60, 64] },
];
const AW = 60 * ALPHA.length, AH = 60;
const araw = Buffer.alloc(AW * AH * 4);
ALPHA.forEach((b, i) => {
  for (let y = 0; y < AH; y++) for (let x = 0; x < 60; x++) {
    const o = (y * AW + (i * 60 + x)) * 4;
    araw[o] = b.rgba[0]; araw[o + 1] = b.rgba[1]; araw[o + 2] = b.rgba[2]; araw[o + 3] = b.rgba[3];
  }
});
const alphaPng = await sharp(araw, { raw: { width: AW, height: AH, channels: 4 } }).png().toBuffer();

// --- Node candidate math on sharp-raw pixels ---
async function centresFromPng(buf, xs) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return xs.map((x) => { const o = (30 * info.width + x) * 4; return [...data.subarray(o, o + 4)]; });
}
const xs = BLOCKS.map((_, i) => i * BW + 30);
const inPx = await centresFromPng(await sharp(fixturePng).png().toBuffer(), xs);
const formulas = {
  rec601: ([r, g, b]) => Math.round(0.299 * r + 0.587 * g + 0.114 * b),
  rec709css: ([r, g, b]) => Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b),
  average: ([r, g, b]) => Math.round((r + g + b) / 3),
  lightness: ([r, g, b]) => Math.round((Math.max(r, g, b) + Math.min(r, g, b)) / 2),
  // Uint8ClampedArray rounding (= truncation-ish ties-to-even) variant of rec709:
  rec709clamped: ([r, g, b]) => { const a = new Uint8ClampedArray(1); a[0] = 0.2126 * r + 0.7152 * g + 0.0722 * b; return a[0]; },
};
console.log('\nNODE candidates (sharp raw input -> gray):');
BLOCKS.forEach((b, i) => {
  const px = inPx[i];
  console.log(b.name, 'in', px.slice(0, 3), Object.fromEntries(Object.entries(formulas).map(([k, f]) => [k, f(px)])));
});

// --- Browser replay of the processor's exact steps ---
async function browserRun(browserObj, label) {
  const browser = await browserObj.launch();
  try {
    const page = await browser.newPage();
    await page.goto('about:blank');
    const run = async (pngBuf) => page.evaluate(async (b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const file = new File([bytes], 'in.png', { type: 'image/png' });
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width));
      canvas.height = Math.max(1, Math.round(bitmap.height));
      const ctx = canvas.getContext('2d');
      ctx.filter = 'grayscale(100%)';
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const xs2 = [];
      for (let i = 0; i < canvas.width / 60; i++) xs2.push(i * 60 + 30);
      const centres = xs2.map((x) => { const o = (30 * canvas.width + x) * 4; return [img[o], img[o + 1], img[o + 2], img[o + 3]]; });
      const blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode image.'))), 'image/png'));
      const buf = new Uint8Array(await blob.arrayBuffer());
      let bin = ''; for (const byte of buf) bin += String.fromCharCode(byte);
      return { filterReadback: ctx.filter, centres, pngB64: btoa(bin), w: canvas.width, h: canvas.height };
    }, pngBuf.toString('base64'));
    const fixtureBuf = await import('node:fs/promises').then((fs) => fs.readFile(fixturePng));
    const main = await run(fixtureBuf);
    const alpha = await run(alphaPng);
    console.log('\nBROWSER', label, 'filterReadback=', JSON.stringify(main.filterReadback), main.w + 'x' + main.h);
    console.log(' getImageData centres:', JSON.stringify(main.centres));
    const pngCentres = await centresFromPng(Buffer.from(main.pngB64, 'base64'), xs);
    console.log(' toBlobPNG centres  :', JSON.stringify(pngCentres));
    console.log(' alpha getImageData :', JSON.stringify(alpha.centres), 'inputs:', JSON.stringify(ALPHA.map((a) => a.rgba)));
    const alphaPngCentres = await centresFromPng(Buffer.from(alpha.pngB64, 'base64'), [30, 90, 150, 210]);
    console.log(' alpha toBlob centres:', JSON.stringify(alphaPngCentres));
  } finally { await browser.close(); }
}

const { chromium, webkit } = await import('@playwright/test').catch(async () => import('playwright'));
try { await browserRun(chromium, 'chromium'); } catch (e) { console.log('chromium failed:', e.message); }
try { await browserRun(webkit, 'webkit'); } catch (e) { console.log('webkit failed:', e.message); }
console.log('\nDone. Fixture bytes:', (await import('node:fs/promises')).stat ? '' : '');
