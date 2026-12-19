import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:4361';
const ROOT = '/Users/sai/Documents/Scribbleminds';
const FIX = path.join(ROOT, 'tests/fixtures/image-tools');
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const OUT = path.join(ROOT, '.scratch/pdf-audit/images-to-pdf');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[console.${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
page.on('requestfailed', (r) => logs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
await page.screenshot({ path: path.join(OUT, 'app-desktop-initial.png'), fullPage: true });
const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, bw: document.body.scrollWidth }));
console.log('overflow desktop', JSON.stringify(overflow));

const picker = page.locator('input[type=file][data-picker]');
console.log('picker accept =', await picker.getAttribute('accept'));
console.log('picker multiple =', await picker.getAttribute('multiple'));
console.log('choose disabled =', await page.locator('[data-choose]').isDisabled());

const accepted = [
  'rgb.jpg', 'scene.png', 'red-and-transparent.bmp', 'rgba.gif', 'rgba.webp',
  'still.heic', 'phone-size.heic', 'rgba.tiff', 'gray.tiff', 'two-pages.tiff', 'sixteen-bit.tiff', 'oriented.jpg',
];
const rejected = ['local.svg', 'multi-size-largest-first.ico', 'red-and-transparent.ico', 'red-and-transparent.tga', 'rgba.avif', 'motion-apng.png', 'bayer.dng', 'canon-eos-20d.cr2', 'layers.psd'];

async function uploadOne(p) {
  await picker.setInputFiles(p);
  await page.waitForTimeout(600);
  const err = (await page.locator('[data-error]').textContent())?.trim() ?? '';
  const status = (await page.locator('[data-status]').textContent())?.trim() ?? '';
  const rows = await page.locator('[data-list] > li').count();
  return { err, status, rows };
}

for (const name of accepted) {
  const r = await uploadOne(path.join(FIX, name));
  console.log('ACCEPT?', name, JSON.stringify(r));
  // clear between probes
  const clear = page.locator('[data-clear]');
  if (await clear.isVisible()) { await clear.click(); await page.waitForTimeout(150); }
}

for (const name of rejected) {
  const r = await uploadOne(path.join(FIX, name));
  console.log('REJECT?', name, JSON.stringify(r));
  const clear = page.locator('[data-clear]');
  if (await clear.isVisible()) { await clear.click(); await page.waitForTimeout(150); }
}

// PDF as input and zero-byte / corrupt image
const corruptJpg = path.join(OUT, 'corrupt.jpg');
fs.writeFileSync(corruptJpg, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]));
const zeroPng = path.join(OUT, 'zero-byte.png');
fs.writeFileSync(zeroPng, Buffer.alloc(0));
const corruptPng = path.join(OUT, 'corrupt.png');
fs.writeFileSync(corruptPng, Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'));
for (const [label, p] of [
  ['pdf-as-input', path.join(CORPUS, 'one-page.pdf')],
  ['zero-byte.png', zeroPng],
  ['corrupt.jpg', corruptJpg],
  ['corrupt.png', corruptPng],
]) {
  const r = await uploadOne(p);
  console.log('INVALID', label, JSON.stringify(r));
  const clear = page.locator('[data-clear]');
  if (await clear.isVisible()) { await clear.click(); await page.waitForTimeout(150); }
}

console.log('LOGS', JSON.stringify(logs, null, 2));
await browser.close();
