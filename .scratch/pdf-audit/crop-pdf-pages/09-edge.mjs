// Edge cases: pre-existing CropBox, rotated page with CropBox, repeated runs, unicode filename.
import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { PDFDocument, degrees } from 'pdf-lib';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const CORPUS = new URL('../../pdf-edge-corpus/files/', import.meta.url).pathname;
const OUT = new URL('.', import.meta.url).pathname;
const log = [];
const errors = [];
const rec = (name, value) => { log.push({ name, value }); console.log(name, '=>', JSON.stringify(value)); };
const M = { top: 10, right: 5, bottom: 15, left: 20 };

function visibleBox(p) {
  const crop = p.getCropBox();
  const media = p.getMediaBox();
  const x = Math.max(crop.x, media.x);
  const y = Math.max(crop.y, media.y);
  const width = Math.min(crop.x + crop.width, media.x + media.width) - x;
  const height = Math.min(crop.y + crop.height, media.y + media.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : media;
}
function expectedCropBox(p, m) {
  const { x, y, width, height } = visibleBox(p);
  const rotation = ((Math.round(p.getRotation().angle / 90) * 90) % 360 + 360) % 360;
  const [west, south, east, north] = { 0: [m.left, m.bottom, m.right, m.top], 90: [m.top, m.left, m.bottom, m.right], 180: [m.right, m.top, m.left, m.bottom], 270: [m.bottom, m.right, m.top, m.left] }[rotation];
  return { x: x + width * west / 100, y: y + height * south / 100, width: width * (1 - (west + east) / 100), height: height * (1 - (south + north) / 100) };
}
const close = (a, b) => Math.abs(a - b) <= 0.05;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
await page.goto(`${BASE}/app/crop-pdf-pages/`, { waitUntil: 'networkidle' });
await page.addStyleTag({ content: 'astro-dev-toolbar{display:none !important}' }).catch(() => {});

// Fixture with a pre-existing CropBox on a normal and a rotated page.
const pre = await PDFDocument.create();
const p0 = pre.addPage([612, 792]);
p0.setCropBox(50, 60, 500, 650);
const p1 = pre.addPage([612, 792]);
p1.setRotation(degrees(90));
p1.setCropBox(30, 40, 520, 700);
const preBytes = await pre.save();
await page.locator('[data-picker]').setInputFiles({ name: 'existing-cropbox.pdf', mimeType: 'application/pdf', buffer: Buffer.from(preBytes) });
await page.waitForSelector('[data-list] > li', { timeout: 20000 });
await page.waitForTimeout(700);
for (const [side, value] of Object.entries(M)) await page.locator(`[data-margin="${side}"]`).fill(String(value));
await page.locator('[data-run]').click();
await page.waitForSelector('[data-downloads] a[download]', { timeout: 30000 });
let [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-downloads] a[download]').click()]);
let saved = `${OUT}edge-existing-cropbox-cropped.pdf`;
await dl.saveAs(saved);
let out = await PDFDocument.load(await readFile(saved));
let orig = await PDFDocument.load(preBytes);
rec('existing-cropbox', {
  filename: dl.suggestedFilename(),
  rotations: orig.getPages().map(p => p.getRotation().angle),
  mismatches: out.getPages().map((p, i) => {
    const exp = expectedCropBox(orig.getPage(i), M);
    const act = p.getCropBox();
    const ok = close(exp.x, act.x) && close(exp.y, act.y) && close(exp.width, act.width) && close(exp.height, act.height);
    return ok ? 'ok' : { page: i + 1, exp, act: { x: act.x, y: act.y, width: act.width, height: act.height } };
  }),
});

// Repeated runs must not compound.
await page.locator('[data-picker]').setInputFiles(`${CORPUS}/simple-3p.pdf`);
await page.waitForSelector('[data-list] > li');
await page.waitForTimeout(600);
const runCrop = async (top, tag) => {
  await page.locator('[data-margin="top"]').fill(String(top));
  await page.locator('[data-run]').click();
  await page.waitForSelector('[data-downloads] a[download]', { timeout: 30000 });
  const [d] = await Promise.all([page.waitForEvent('download'), page.locator('[data-downloads] a[download]').click()]);
  const s = `${OUT}edge-repeat-${tag}.pdf`;
  await d.saveAs(s);
  const doc = await PDFDocument.load(await readFile(s));
  const c = doc.getPage(0).getCropBox();
  return { top, height: c.height, expectedHeight: 792 * (1 - top / 100) };
};
rec('repeat-run-10', await runCrop(10, '10'));
rec('repeat-run-20', await runCrop(20, '20'));

// Unicode filename.
const unicodeName = 'café 日本語 spaces.pdf';
await page.locator('[data-picker]').setInputFiles({ name: unicodeName, mimeType: 'application/pdf', buffer: await readFile(`${CORPUS}/simple-3p.pdf`) });
await page.waitForSelector('[data-list] > li');
await page.waitForTimeout(600);
await page.locator('[data-margin="top"]').fill('5');
await page.locator('[data-run]').click();
await page.waitForSelector('[data-downloads] a[download]', { timeout: 30000 });
const [udl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-downloads] a[download]').click()]);
rec('unicode-filename', { suggested: udl.suggestedFilename(), label: await page.locator('[data-downloads] a[download]').getAttribute('aria-label'), status: await page.locator('[data-status]').textContent() });

await browser.close();
await writeFile(`${OUT}09-edge.json`, JSON.stringify({ log, errors }, null, 2));
console.log('ERRORS:', errors);
